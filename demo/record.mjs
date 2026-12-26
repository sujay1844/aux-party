// Films the real app in drawn device frames: the live site hosts and two local guests join over WebRTC, playing real YouTube, with their sound. ~85s.
// Needs `npx vite --port 5199 --host 127.0.0.1` and ffmpeg. Writes demo/aux-demo.mp4.
import { execFileSync, spawnSync } from 'node:child_process'
import { chromium } from 'playwright-core'
const PORT = 5199, OUT = new URL('aux-demo.mp4', import.meta.url).pathname
const DREAMER = 'RJHKmEu0tIQ', ROYALTY = 'C5fLxtJH2Qs'
const LIVE = process.env.LIVE ?? 'https://playaux.vercel.app/'
const app = (who) => (who === 'host' ? LIVE : `http://${who}.localhost:${PORT}/`)
const t0 = Date.now(), say = (...a) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(5)}s`, ...a)

const browser = await chromium.launch({ channel: 'chrome', headless: !process.env.HEADED, args: ['--auto-accept-this-tab-capture', '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--window-size=1920,1200'], ignoreDefaultArgs: ['--mute-audio', '--hide-scrollbars'] })
const cap = setTimeout(() => { say('HIT 150s CAP'); browser.close().then(() => process.exit(1)) }, 150_000)
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })).newPage()
// Three players are recorded into one track, so each plays quieter. YouTube search would open over the stage.
await page.addInitScript(() => { localStorage.setItem('aux-volume', '40'); window.open = () => null })
page.on('pageerror', (e) => say('page error', e.message))

const stage = (method, ...args) => page.evaluate(([m, a]) => window.stage[m](...a), [method, args])
const wait = (ms) => page.waitForTimeout(ms)
const frame = (who) => page.frame({ name: who })
const tap = async (who, locator) => {
  const [x, y] = await locator.evaluate((el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })
  await stage('tap', who, x, y); await wait(220)
  await locator.evaluate((el) => el.click())
}
// 0 is the top of the page.
const scroll = async (who, locator) => {
  const y = locator ? await locator.evaluate((el) => el.getBoundingClientRect().top + scrollY - 190) : 0
  await frame(who).evaluate((top) => scrollTo({ top, behavior: 'smooth' }), y); await wait(800)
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
const caption = (text) => stage('caption', text)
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
  await stage('pose', 'title')
  await stage('title', 'One song.\nEvery phone.', 'Aux: a party queue that plays YouTube in sync.')
  for (const who of ['host', 'maya', 'leo']) await stage('open', who, app(who))
  await Promise.all(['host', 'maya', 'leo'].map((who) => button(who, 'Host a room').waitFor()))
  await wait(1500)
  say('recording', await stage('record'))
  await wait(2000)

  await stage('title', ''); await stage('pose', 'host'); await wait(700)
  await caption('Host a party. No sign-in, just a room code.'); await wait(900)
  await tap('host', button('host', 'Host a room'))
  const code = await frame('host').locator('.big-code').innerText()
  await wait(500); await stage('cut', true)
  await frame('host').locator('.banner').waitFor({ state: 'detached', timeout: 20_000 })
  await stage('cut', false)
  await wait(1300)

  await stage('pose', 'join'); await caption('Friends scan the QR code or type the room code.')
  await stage('open', 'maya', `${app('maya')}#${code}`); await wait(1300)
  await type(frame('leo').getByLabel('Room code'), code, 90)
  await type(frame('maya').getByLabel('Your name'), 'Maya', 60); await type(frame('leo').getByLabel('Your name'), 'Leo', 60)
  await tap('maya', button('maya', 'Join the party')); await tap('leo', button('leo', 'Join the party'))
  await wait(600); await stage('cut', true)
  await Promise.all(['maya', 'leo'].map((who) => frame(who).getByText('3 here').waitFor({ timeout: 25_000 })))
  await wait(1500); await stage('cut', false); await wait(300)

  await stage('pose', 'maya'); await caption('Find a song on YouTube, then paste its link.'); await wait(700)
  await type(songBox('maya'), 'alan walker dreamer'); await wait(300)
  await tap('maya', button('maya', 'Find on YouTube')); await wait(1300)
  await paste('maya', DREAMER); await wait(300)
  await stage('pose', 'leo'); await wait(700)
  await paste('leo', ROYALTY); await wait(400)
  await stage('pose', 'maya'); await caption('Everyone votes.'); await wait(1000)
  await tap('maya', inQueue('maya', 'Royalty').locator('.vote')); await wait(1300)

  await stage('pose', 'pick'); await caption('The host has the final say.'); await wait(2100)
  await tap('host', inQueue('host', 'Dreamer').getByRole('button', { name: 'Play', exact: true })); await wait(800)
  await stage('pose', 'play'); await caption('It plays on every screen, in time.')
  await watch(9); await stage('pose', 'swing'); await watch(6)

  await stage('meter', ''); await caption('You can host from your phone, too.')
  await stage('flip', 'pocket'); await wait(1600)
  await caption('Pause once, and everyone pauses.')
  await tap('host', button('host', 'Pause')); await wait(1900)
  await tap('host', button('host', 'Resume')); await watch(4)
  await stage('meter', ''); await caption('Pick the next song from the queue.')
  await scroll('host', inQueue('host', 'Royalty')); await wait(700)
  await tap('host', inQueue('host', 'Royalty').getByRole('button', { name: 'Play', exact: true })); await wait(700)
  await scroll('host'); await stage('pose', 'line'); await wait(700)
  await caption('Every phone moves on together.'); await watch(13)

  await stage('meter', ''); await caption(''); await stage('pose', 'end')
  await stage('title', 'Aux', 'The host’s browser runs the whole party.\nGuests connect straight to it over WebRTC.', 'Recorded live in Chrome on a Mac. The device frames are drawn.\n“Dreamer” by Alan Walker, BEAUZ & Heleen Remix, ncs.io/bh_dreamer\n“Royalty” by Egzod, Maestro Chives and Neoni, ncs.io/royalty\nMusic provided by NoCopyrightSounds')
  await wait(5500)
  const [download] = await Promise.all([page.waitForEvent('download'), stage('stop')])
  const raw = process.env.RAW ?? '/tmp/aux-demo.raw'
  await download.saveAs(raw)
  const peak = Number(spawnSync('ffmpeg', ['-i', raw, '-af', 'volumedetect', '-vn', '-f', 'null', '-']).stderr.toString().match(/max_volume: (\S+)/)[1])
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', raw, '-af', `volume=${-1.5 - peak}dB,areverse,afade=d=2.5,areverse`, '-vf', 'fps=30,scale=1920:1080,format=yuv420p', '-c:v', 'libx264', '-crf', '20', '-preset', 'veryfast', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', OUT])
  say('wrote', OUT, `(sound raised ${(-1.5 - peak).toFixed(1)} dB)`)
} catch (e) { say('ERROR', e.message.split('\n').slice(0, 4).join(' ')); await page.screenshot({ path: `${process.env.SHOTS ?? '/tmp'}/record-error.png` }); process.exitCode = 1 }
finally { clearTimeout(cap); await browser.close() }
