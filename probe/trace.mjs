// Traces one host's real player: true error, rate and seeks over ~14s, plus the video's layout.
import { chromium } from 'playwright-core'
const b = await chromium.launch({ channel: 'chrome', headless: false, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'] })
const cap = setTimeout(async () => { console.log('CAP'); await b.close(); process.exit(1) }, 50_000)
try {
  const p = await b.newPage({ viewport: { width: 1360, height: 820 } })
  await p.goto('http://127.0.0.1:5199/'); await p.getByRole('button', { name: 'Host a room' }).click()
  await p.locator('.banner').waitFor({ state: 'detached', timeout: 15_000 })
  await p.getByLabel('Add a song').fill('https://youtu.be/M7lc1UVf-VE'); await p.getByRole('button', { name: 'Add', exact: true }).click()
  await p.getByRole('button', { name: 'Play', exact: true }).click()
  await p.waitForTimeout(3500)
  const f = p.frames().find((f) => f.url().includes('/embed/'))
  console.log('iframe', JSON.stringify(await p.evaluate(() => { const r = (s) => { const { x, y, width, height } = document.querySelector(s).getBoundingClientRect(); return [x, y, width, height].map(Math.round) }; return { box: r('.video'), iframe: r('.video iframe') } })))
  console.log('inside', JSON.stringify(await f.evaluate(() => { const v = document.querySelector('video'), r = v.getBoundingClientRect(); return { inner: [innerWidth, innerHeight], video: [r.x, r.y, r.width, r.height].map(Math.round), natural: [v.videoWidth, v.videoHeight] } })))
  const at = JSON.parse(await p.evaluate(() => localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('aux-room-'))))).now.at
  const rows = await f.evaluate(async (at) => {
    const v = document.querySelector('video'), out = [], t0 = performance.now(); let seeks = 0
    v.addEventListener('seeking', () => seeks++)
    while (performance.now() - t0 < 14_000) { out.push([Math.round(performance.now() - t0), +(v.currentTime * 1000 - (performance.timeOrigin + performance.now() - at)).toFixed(1), v.playbackRate, seeks]); await new Promise((r) => setTimeout(r, 50)) }
    return out
  }, at)
  let last = null
  for (const r of rows) { if (r[2] !== last) { console.log(`t=${r[0]}ms rate ${last ?? '-'} -> ${r[2]}  true error ${r[1]}ms  seeks ${r[3]}`); last = r[2] } }
  const tail = rows.slice(-100).map((r) => r[1]).sort((a, b) => a - b); console.log('last 5s true error min/med/max', tail[0], tail[50], tail[99])
  console.log('app label', await p.locator('.sync').innerText())
} finally { clearTimeout(cap); await b.close() }
