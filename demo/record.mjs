// Films the real app: a host and two guests over WebRTC, playing real YouTube, with their sound. ~75s.
// Needs `npx vite --port 5199 --host 127.0.0.1` and ffmpeg. Writes demo/aux-demo.mp4.
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright-core'
const PORT = 5199, OUT = new URL('aux-demo.mp4', import.meta.url).pathname
const FUNKORAMA = 'dmIO-dT5BFw', PARTY = 'NkTsgMSteoI'
const app = (who) => `http://${who === 'host' ? 'aux' : who}.localhost:${PORT}/`
const t0 = Date.now(), say = (...a) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(5)}s`, ...a)

const browser = await chromium.launch({ channel: 'chrome', headless: !process.env.HEADED, args: ['--auto-accept-this-tab-capture', '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--window-size=1920,1200'], ignoreDefaultArgs: ['--mute-audio', '--hide-scrollbars'] })
const cap = setTimeout(() => { say('HIT 150s CAP'); browser.close().then(() => process.exit(1)) }, 150_000)
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })).newPage()
// Three players are recorded into one track, so each plays quieter. YouTube search would open over the stage.
await page.addInitScript(() => { localStorage.setItem('aux-volume', '45'); window.open = () => null })
page.on('pageerror', (e) => say('page error', e.message))

const stage = (method, ...args) => page.evaluate(([m, a]) => window.stage[m](...a), [method, args])
const wait = (ms) => page.waitForTimeout(ms)
const frame = (who) => page.frame({ name: who })
const tap = async (who, locator) => {
  const [x, y] = await locator.evaluate((el) => { el.scrollIntoView({ block: 'nearest' }); const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })
  await stage('tap', who, x, y); await wait(220)
  await locator.evaluate((el) => el.click())
}
const type = async (locator, text, gap = 40) => { for (let i = 1; i <= text.length; i++) { await locator.fill(text.slice(0, i)); await wait(gap) } }
const button = (who, name) => frame(who).getByRole('button', { name, exact: true })
const songBox = (who) => frame(who).getByLabel('Add a song')
const inQueue = (who, title) => frame(who).locator('.queue li', { hasText: title })
const paste = async (who, id) => {
  await songBox(who).fill(`https://youtu.be/${id}`); await wait(700)
  await tap(who, button(who, 'Add')); await frame(who).getByText(/^Added /).waitFor({ timeout: 15_000 })
}
const spread = async () => {
  const bases = await Promise.all(['host', 'maya', 'leo'].map((who) => frame(who).childFrames().find((f) => f.url().includes('/embed/'))?.evaluate(() => { const v = document.querySelector('video'); return v && !v.paused && v.currentTime > 0 ? v.currentTime * 1000 - Date.now() : null }).catch(() => null)))
  return bases.every((b) => typeof b === 'number') ? Math.round(Math.max(...bases) - Math.min(...bases)) : null
}
const watch = async (seconds) => {
  const seen = []
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await wait(400)) {
    const ms = await spread()
    if (ms !== null) seen.push(ms)
    await stage('meter', ms === null ? '' : `3 players, ${ms} ms apart`)
  }
  say('ms apart', seen.join(' '))
}

try {
  await page.goto(`http://stage.localhost:${PORT}/demo/stage.html`)
  await page.evaluate(() => document.fonts.ready)
  await stage('card', 'One song.\nEvery phone.', 'Aux: a party queue that plays YouTube in sync.')
  await stage('open', 'host', app('host'))
  await button('host', 'Host a room').waitFor()
  await stage('shot', 'host')
  say('recording', await stage('record'))
  await wait(2200)

  await stage('caption', 'Host a party. No sign-in, just a room code.')
  await stage('card', ''); await wait(1000)
  await tap('host', button('host', 'Host a room'))
  const code = await frame('host').locator('.big-code').innerText()
  await frame('host').locator('.banner').waitFor({ state: 'detached', timeout: 20_000 })
  await stage('open', 'maya', `${app('maya')}#${code}`); await stage('open', 'leo', app('leo'))
  await wait(1500)

  await stage('caption', 'Friends scan the QR code or type the room code.')
  await stage('shot', 'phones'); await wait(900)
  await type(frame('leo').getByLabel('Room code'), code, 90)
  await type(frame('maya').getByLabel('Your name'), 'Maya', 60); await type(frame('leo').getByLabel('Your name'), 'Leo', 60)
  await tap('maya', button('maya', 'Join the party')); await tap('leo', button('leo', 'Join the party'))
  await wait(600); await stage('cut', true)
  await Promise.all(['maya', 'leo'].map((who) => frame(who).getByText('3 here').waitFor({ timeout: 25_000 })))
  await wait(1500); await stage('cut', false); await wait(300)

  await stage('caption', 'Find a song on YouTube, then paste its link. No API key.')
  await type(songBox('maya'), 'enter the party'); await wait(300)
  await tap('maya', button('maya', 'Find on YouTube')); await wait(1500)
  await paste('maya', PARTY); await wait(300)
  await paste('leo', FUNKORAMA); await wait(500)

  await stage('caption', 'Everyone votes.')
  await tap('maya', inQueue('maya', 'Funkorama').locator('.vote')); await wait(1500)

  await stage('caption', 'The host has the final say.')
  await stage('shot', 'requests'); await wait(1700)
  await tap('host', inQueue('host', 'Enter the Party').getByRole('button', { name: 'Play', exact: true })); await wait(700)
  await stage('caption', 'It plays on every screen, in time.')
  await stage('shot', 'all')
  await watch(15)

  await stage('meter', ''); await stage('caption', 'Pause once, and everyone pauses.')
  await tap('host', button('host', 'Pause')); await wait(2300)
  await tap('host', button('host', 'Resume')); await watch(6)
  await stage('meter', ''); await stage('caption', 'Next song, everywhere at once.')
  await tap('host', button('host', 'Skip')); await wait(2500); await watch(13)

  await stage('card', 'Aux', 'The host’s browser runs the whole party.\nGuests connect straight to it over WebRTC.', 'Recorded live: three browser windows on one Mac.\n“Enter the Party” and “Funkorama” by Kevin MacLeod (incompetech.com)\nLicensed under Creative Commons: By Attribution 4.0, creativecommons.org/licenses/by/4.0')
  await wait(4500)
  const [download] = await Promise.all([page.waitForEvent('download'), stage('stop')])
  const raw = process.env.RAW ?? '/tmp/aux-demo.webm'
  await download.saveAs(raw)
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', raw, '-af', 'areverse,afade=d=2.5,areverse', '-vf', 'fps=30,scale=1920:1080,format=yuv420p', '-c:v', 'libx264', '-crf', '20', '-preset', 'veryfast', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', OUT])
  say('wrote', OUT)
} catch (e) { say('ERROR', e.message.split('\n').slice(0, 4).join(' ')); await page.screenshot({ path: `${process.env.SHOTS ?? '/tmp'}/record-error.png` }); process.exitCode = 1 }
finally { clearTimeout(cap); await browser.close() }
