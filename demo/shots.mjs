// Takes the README's phone screenshots from a real party: the live site hosts, two local guests join.
// Needs `npx vite --port 5199 --host 127.0.0.1`. Also needs ffmpeg. Writes demo/{join,vote,host}.png.
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright-core'
const LIVE = process.env.LIVE ?? 'https://playaux.vercel.app/'
const SONGS = { maya: ['RJHKmEu0tIQ', 'K4DyBUG242c'], leo: ['C5fLxtJH2Qs', 'yJg-Y5byMMw'] }
const X = { maya: 440, host: 1320, leo: 2200 }
const press = (el) => el.click()

const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] })
const cap = setTimeout(() => { console.log('HIT 80s CAP'); process.exit(1) }, 80_000)
const page = await (await browser.newContext({ viewport: { width: 2640, height: 1800 }, deviceScaleFactor: 1 })).newPage()
await page.goto('http://stage.localhost:5199/demo/stage.html')
const frame = (who) => page.frame({ name: who })
const button = (who, name) => frame(who).getByRole('button', { name, exact: true })
const inQueue = (who, title) => frame(who).locator('.queue li', { hasText: title })
const shoot = async (who, name) => {
  const { x, y, width, height } = await page.locator(`#${who} .bezel`).boundingBox()
  const png = await page.screenshot({ omitBackground: true, clip: { x: x - 4, y: y - 4, width: width + 8, height: height + 8 } })
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', '-', '-vf', 'scale=640:-1:flags=lanczos', new URL(`${name}.png`, import.meta.url).pathname], { input: png })
}

await page.evaluate((url) => window.stage.open('host', url), LIVE)
for (const who of ['maya', 'leo']) await page.evaluate(([w]) => window.stage.open(w, `http://${w}.localhost:5199/`), [who])
await button('host', 'Host a room').evaluate(press)
await page.evaluate(() => window.stage.flip('pocket'))
await page.addStyleTag({ content: `body, #floor { background: none !important } .drift { animation: none !important } .device { transition: none !important } ${Object.entries(X).map(([who, x]) => `#${who} { transform: translate(${x}px, 900px) scale(2) !important }`).join(' ')}` })
const code = await frame('host').locator('.big-code').innerText()
await frame('host').locator('.banner').waitFor({ state: 'detached', timeout: 20_000 })

for (const [who, name] of [['maya', 'Maya'], ['leo', 'Leo']]) {
  await frame(who).getByLabel('Room code').fill(code); await frame(who).getByLabel('Your name').fill(name)
}
await frame('leo').getByLabel('Your name').blur()
await shoot('leo', 'join')
for (const who of ['maya', 'leo']) await button(who, 'Join the party').evaluate(press)
for (const who of ['maya', 'leo']) await frame(who).getByText('3 here').waitFor({ timeout: 25_000 })

for (const [who, ids] of Object.entries(SONGS)) for (const id of ids) {
  await frame(who).getByLabel('Add a song').fill(`https://youtu.be/${id}`); await button(who, 'Add').evaluate(press)
  await frame('host').locator(`.queue img[src*="${id}"]`).waitFor()
}
await inQueue('maya', 'Royalty').locator('.vote').evaluate(press)
await inQueue('host', 'Royalty').locator('.vote').evaluate(press)
await inQueue('leo', 'On & On').locator('.vote').evaluate(press)
await inQueue('host', 'Dreamer').getByRole('button', { name: 'Play', exact: true }).evaluate(press)
const inTime = async () => { for (const who of ['host', 'maya']) await frame(who).getByText(/^In time/).waitFor({ timeout: 30_000 }) }
await inTime()
await page.waitForTimeout(12_000)
await inTime()
await frame('maya').locator(':focus').blur().catch(() => {})
await shoot('maya', 'vote'); await inTime(); await shoot('host', 'host')
clearTimeout(cap); await browser.close()
