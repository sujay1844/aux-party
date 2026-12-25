// usage: node seek.mjs <label> <videoId> <rateFirst 0|1> <comma-separated seek targets>
import http from 'node:http'; import fs from 'node:fs'; import { chromium } from 'playwright-core';
const [label, vid, rateFirst, targets] = process.argv.slice(2);
const say = (...a) => console.log(`[${label}]`, ...a);
const html = fs.readFileSync(new URL('./index.html', import.meta.url));
const srv = http.createServer((_, r) => { r.setHeader('content-type','text/html'); r.end(html); }).listen(0);
const b = await chromium.launch({ channel:'chrome', headless:false, args:['--mute-audio','--autoplay-policy=no-user-gesture-required','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding'] });
const cap = setTimeout(async () => { say('HIT 55s CAP'); await b.close(); process.exit(1); }, 55000);
try {
  const p = await b.newPage(); const bad = [];
  p.on('response', r => { if (r.status() >= 400) bad.push(`${r.status()} ${new URL(r.url()).host}${new URL(r.url()).pathname}`); });
  p.on('requestfailed', r => bad.push(`failed ${new URL(r.url()).host} ${r.failure()?.errorText}`));
  await p.goto(`http://localhost:${srv.address().port}/?v=${vid}`);
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => player.playVideo());
  await p.waitForFunction(() => player.getPlayerState() === 1 && player.getCurrentTime() > 1.5, null, { timeout: 20000 });
  if (rateFirst === '1') { await p.evaluate(async () => { for (const r of [1.05, 0.95, 1]) { player.setPlaybackRate(r); await new Promise(r => setTimeout(r, 400)); } }); }
  const inner = p.frames().find(f => f.url().includes('/embed/'));
  for (const t of targets.split(',').map(Number)) {
    const r = await p.evaluate(async t => {
      const w0 = performance.now(); player.seekTo(t, true);
      while (performance.now() - w0 < 8000) {
        await new Promise(r => setTimeout(r, 5));
        const c = player.getCurrentTime();
        if (player.getPlayerState() === 1 && c > t + 0.3 && c < t + 9) { const w = performance.now(); return { lagMs: Math.round((w - w0) - (c - t) * 1000) }; }
      }
      return { stuck: true, state: player.getPlayerState(), at: player.getCurrentTime() };
    }, t);
    const v = await inner.evaluate(() => { const e = document.querySelector('video'); return { ready: e.readyState, net: e.networkState, paused: e.paused, err: e.error?.code ?? null, buf: [...Array(e.buffered.length)].map((_, i) => [e.buffered.start(i) | 0, e.buffered.end(i) | 0]) }; });
    say('seek', t, JSON.stringify(r), JSON.stringify(v));
    if (r.stuck) break;
  }
  say('http problems', JSON.stringify([...new Set(bad)].slice(0, 8)));
  say('player text', JSON.stringify((await inner.evaluate(() => document.querySelector('.ytp-error,.ytp-ad-text,.ytp-ad-player-overlay')?.innerText ?? null))));
} catch (e) { say('FAILED', e.message.split('\n')[0]); }
finally { clearTimeout(cap); await b.close(); srv.close(); }
