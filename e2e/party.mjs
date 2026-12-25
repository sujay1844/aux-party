// One host and two guests in separate windows, real WebRTC and real YouTube, muted. ~50s.
import { chromium } from 'playwright-core'
const URL_ = process.env.AUX_URL ?? 'http://127.0.0.1:5199/', SHOTS = process.env.SHOTS
const ZOO = 'jNQXAC9IVRw', TALK = 'M7lc1UVf-VE'
const t0 = Date.now(), say = (...a) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(5)}s`, ...a)
const failures = [], check = (ok, what) => { say(ok ? 'PASS' : 'FAIL', what); if (!ok) failures.push(what) }
const b = await chromium.launch({ channel: 'chrome', headless: false, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'] })
const cap = setTimeout(async () => { say('HIT 85s CAP'); await b.close(); process.exit(1) }, 85_000)
const open = async (who, viewport) => {
  const p = await (await b.newContext({ viewport, deviceScaleFactor: 1 })).newPage()
  p.on('pageerror', (e) => { say(who, 'page error', e.message); failures.push(`${who} page error`) })
  p.on('console', (m) => { if (m.type() === 'error' && !/youtube|ERR_|Failed to load|postMessage/i.test(m.text())) say(who, 'console', m.text().slice(0, 160)) })
  return p
}
const add = async (p, id) => { await p.getByLabel('Add a song').fill(`https://youtu.be/${id}`); await p.getByRole('button', { name: 'Add', exact: true }).click(); await p.getByText(/^Added /).waitFor({ timeout: 10_000 }) }
const video = async (p) => {
  const f = p.frames().find((f) => f.url().includes('/embed/'))
  return f?.evaluate(() => { const v = document.querySelector('video'); return v && { base: v.currentTime * 1000 - Date.now(), at: v.currentTime, paused: v.paused, ready: v.readyState } }).catch(() => null)
}
try {
  const host = await open('host', { width: 1360, height: 820 })
  await host.goto(URL_)
  if (SHOTS) await host.screenshot({ path: `${SHOTS}/home.png` })
  await host.getByRole('button', { name: 'Host a room' }).click()
  const code = await host.locator('.big-code').innerText()
  await host.locator('.banner').waitFor({ state: 'detached', timeout: 15_000 })
  const guests = await Promise.all(['Maya', 'Leo'].map(async (name) => {
    const g = await open(name, { width: 390, height: 844 })
    await g.goto(`${URL_}#${code}`)
    await g.getByLabel('Your name').fill(name)
    await g.getByRole('button', { name: 'Join the party' }).click()
    await g.getByText('3 here').waitFor({ timeout: 25_000 })
    return g
  }))
  const [maya, leo] = guests, all = [host, maya, leo]
  check(true, `both guests joined room by code`)
  await maya.getByLabel('Add a song').fill('me at the zoo')
  const [tab] = await Promise.all([maya.context().waitForEvent('page'), maya.getByRole('button', { name: 'Find on YouTube' }).click()])
  await tab.waitForURL(/youtube\.com.*search_query(=|%3D)me/, { waitUntil: 'commit', timeout: 15_000 }); await tab.close()
  check(true, 'a song name opens YouTube search, no API key')
  await add(maya, ZOO); await add(leo, TALK)
  await maya.getByRole('button', { name: /^Vote for YouTube Dev/ }).click()
  await host.locator('.queue li').first().getByText('YouTube Developers').waitFor({ timeout: 5000 })
  check((await host.locator('.vote').first().innerText()).includes('2'), 'vote reached the host and reordered the queue')
  check(await maya.locator('.actions').count() === 0, 'guests have no play controls')
  await host.locator('.queue li', { hasText: 'zoo' }).getByRole('button', { name: 'Play', exact: true }).click()
  say('host pressed play on the lower-voted song')
  for (let i = 0; i < 7; i++) {
    await host.waitForTimeout(2000)
    const v = await Promise.all(all.map(video))
    say('position', v.map((x) => x?.at.toFixed(2)).join(' / '), ' spread', v.every(Boolean) ? `${(Math.max(...v.map((x) => x.base)) - Math.min(...v.map((x) => x.base))).toFixed(0)}ms` : 'n/a', ' app says:', (await Promise.all(all.map((p) => p.locator('.sync').innerText()))).join(' | '))
  }
  const spreads = []
  for (let i = 0; i < 10; i++) { const v = await Promise.all(all.map(video)); spreads.push(Math.max(...v.map((x) => x.base)) - Math.min(...v.map((x) => x.base))); await host.waitForTimeout(100) }
  spreads.sort((a, b) => a - b); check(spreads[5] < 40, `three real players within 40ms (median spread ${spreads[5].toFixed(0)}ms)`)
  if (SHOTS) await Promise.all([host.screenshot({ path: `${SHOTS}/host.png` }), maya.screenshot({ path: `${SHOTS}/guest.png` })])
  await maya.locator('h2', { hasText: 'YouTube Developers' }).waitFor({ timeout: 20_000 })
  check(true, 'song ended and the top vote took over')
  await host.waitForTimeout(7000)
  const v = await Promise.all(all.map(video)); const s = Math.max(...v.map((x) => x.base)) - Math.min(...v.map((x) => x.base))
  say('second song', v.map((x) => `${x.at.toFixed(2)} ready ${x.ready}`).join(' / '), (await Promise.all(all.map((p) => p.locator('.sync').innerText()))).join(' | ')); check(s < 40 && v.every((x) => x.at > 1), `second song in sync (spread ${s.toFixed(0)}ms)`)
  await host.getByRole('button', { name: 'Pause' }).click(); await host.waitForTimeout(1200)
  check((await Promise.all(all.map(video))).every((x) => x.paused), 'host pause stops every phone')
  await host.reload(); await maya.getByText(/Lost the host|here/).first().waitFor()
  await maya.locator('.banner').waitFor({ state: 'detached', timeout: 20_000 }).catch(() => {})
  await host.waitForTimeout(3000)
  say('banners', (await Promise.all(all.map((p) => p.locator('.banner').allInnerTexts()))).map((t) => t[0] ?? 'none').join(' | '))
  check(await maya.locator('.banner').count() === 0, 'guests reconnect after the host reloads')
} catch (e) { say('ERROR', e.message.split('\n').slice(0, 3).join(' ')); failures.push('error') }
finally { clearTimeout(cap); await b.close(); console.log(failures.length ? `FAILURES: ${failures.join('; ')}` : 'ALL PASSED') }
