// usage: node buffer.mjs <label> <videoId> <seekTo|none>   samples playback for ~35s
import http from 'node:http'; import fs from 'node:fs'; import { chromium } from 'playwright-core';
const [label, vid, seekTo] = process.argv.slice(2);
const html = fs.readFileSync(new URL('./index.html', import.meta.url));
const srv = http.createServer((_, r) => { r.setHeader('content-type','text/html'); r.end(html); }).listen(0);
const b = await chromium.launch({ channel:'chrome', headless:false, args:['--mute-audio','--autoplay-policy=no-user-gesture-required','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding'] });
const cap = setTimeout(async () => { console.log(`[${label}] HIT 55s CAP`); await b.close(); process.exit(1); }, 55000);
try {
  const p = await b.newPage(); const media = [];
  const t0 = Date.now(); const s = () => ((Date.now() - t0) / 1000).toFixed(1);
  p.on('response', async r => { if (/videoplayback/.test(r.url())) media.push(`${s()}s ${r.status()} ${r.headers()['content-type']} len=${r.headers()['content-length'] ?? '?'}`); });
  p.on('requestfailed', r => { if (/videoplayback/.test(r.url())) media.push(`${s()}s FAILED ${r.failure()?.errorText}`); });
  await p.goto(`http://localhost:${srv.address().port}/?v=${vid}`);
  await p.waitForFunction(() => window.ready, null, { timeout: 12000 });
  await p.evaluate(() => player.playVideo());
  await p.waitForFunction(() => player.getPlayerState() === 1 && player.getCurrentTime() > 1, null, { timeout: 12000 });
  const inner = p.frames().find(f => f.url().includes('/embed/'));
  if (seekTo !== 'none') await p.evaluate(t => player.seekTo(t, true), Number(seekTo));
  for (let i = 0; i < 6; i++) {
    await p.waitForTimeout(5000);
    const v = await inner.evaluate(() => { const e = document.querySelector('video'); return { at: +e.currentTime.toFixed(1), ready: e.readyState, buf: [...Array(e.buffered.length)].map((_, i) => [e.buffered.start(i) | 0, e.buffered.end(i) | 0]), msg: document.querySelector('.ytp-error')?.innerText ?? null }; });
    console.log(`[${label}] ${s()}s state=${await p.evaluate(() => player.getPlayerState())} ${JSON.stringify(v)}`);
  }
  console.log(`[${label}] webdriver=${await inner.evaluate(() => navigator.webdriver)} media:\n  ` + media.slice(-14).join('\n  '));
} catch (e) { console.log(`[${label}] FAILED`, e.message.split('\n')[0]); }
finally { clearTimeout(cap); await b.close(); srv.close(); }
