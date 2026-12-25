// Keeps a real host open in Chrome, playing a long video, so a phone or simulator can join room SAFAR.
// Create the file named by AUX_NEXT to make the host switch to another song.
import { existsSync, rmSync } from 'node:fs'
import { chromium } from 'playwright-core'
const MINUTES = Number(process.argv[2] ?? 12)
const b = await chromium.launch({ channel: 'chrome', headless: false, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'] })
const p = await b.newPage({ viewport: { width: 1360, height: 820 } })
await p.addInitScript(() => sessionStorage.setItem('aux-hosting', 'SAFAR'))
await p.goto('http://127.0.0.1:5199/')
await p.locator('.banner').waitFor({ state: 'detached', timeout: 20_000 })
await p.getByLabel('Add a song').fill('https://youtu.be/M7lc1UVf-VE'); await p.getByRole('button', { name: 'Add', exact: true }).click()
await p.getByRole('button', { name: 'Play', exact: true }).click()
console.log('hosting SAFAR')
let last = ''
const end = Date.now() + MINUTES * 60_000
while (Date.now() < end && b.isConnected()) {
  const now = `${await p.locator('.people').innerText()} | ${(await p.locator('.sync').innerText()).replace(/\d+/, '#')} | queue: ${(await p.locator('.queue li').allInnerTexts()).join(' ; ').replace(/\n/g, ' ')}`
  if (now !== last) console.log(new Date().toISOString().slice(11, 19), (last = now))
  if (process.env.AUX_NEXT && existsSync(process.env.AUX_NEXT)) {
    rmSync(process.env.AUX_NEXT)
    await p.getByLabel('Add a song').fill('https://youtu.be/jNQXAC9IVRw'); await p.getByRole('button', { name: 'Add', exact: true }).click()
    await p.getByRole('button', { name: 'Play', exact: true }).first().click()
    console.log(new Date().toISOString().slice(11, 19), 'host switched song')
  }
  await p.waitForTimeout(1000)
}
await b.close()
