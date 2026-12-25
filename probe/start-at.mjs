// usage: node start-at.mjs <label> <fresh|switch>   can a player begin at 200s, and then make a small seek?
import http from 'node:http'; import fs from 'node:fs'; import { chromium } from 'playwright-core';
const [label, mode] = process.argv.slice(2);
const say = (...a) => console.log(`[${label}]`, ...a);
const html = fs.readFileSync(new URL('./index.html', import.meta.url));
const srv = http.createServer((_, r) => { r.setHeader('content-type','text/html'); r.end(html); }).listen(0);
const b = await chromium.launch({ channel:'chrome', headless:false, args:['--mute-audio','--autoplay-policy=no-user-gesture-required','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding'] });
const cap = setTimeout(async () => { say('HIT 50s CAP'); await b.close(); process.exit(1); }, 50000);
try {
  const p = await b.newPage();
  await p.goto(`http://localhost:${srv.address().port}/?v=${mode === 'switch' ? 'jNQXAC9IVRw' : 'M7lc1UVf-VE'}`);
  await p.waitForFunction(() => window.ready, null, { timeout: 12000 });
  if (mode === 'switch') { await p.evaluate(() => player.playVideo()); await p.waitForFunction(() => player.getPlayerState() === 1 && player.getCurrentTime() > 1, null, { timeout: 12000 }); }
  // resolves once the position is truly advancing near `t`; lag = wall time elapsed minus media time gained
  const run = (kind, t) => p.evaluate(async ([kind, t]) => {
    const w0 = performance.now();
    if (kind === 'load') player.loadVideoById({ videoId: 'M7lc1UVf-VE', startSeconds: t }); else player.seekTo(t, true);
    while (performance.now() - w0 < 12000) {
      await new Promise(r => setTimeout(r, 5));
      const c = player.getCurrentTime(), el = (performance.now() - w0) / 1000;
      if (player.getPlayerState() === 1 && c > t + 0.3 && c < t + el + 0.05) return { lagMs: Math.round((el - (c - t)) * 1000) };
    }
    return { stuck: true, state: player.getPlayerState(), at: player.getCurrentTime() };
  }, [kind, t]);
  say('load at 200s', JSON.stringify(await run('load', 200)));
  await p.waitForTimeout(4000);
  const inner = p.frames().find(f => f.url().includes('/embed/'));
  say('buffer', JSON.stringify(await inner.evaluate(() => { const e = document.querySelector('video'); return [...Array(e.buffered.length)].map((_, i) => [e.buffered.start(i) | 0, e.buffered.end(i) | 0]); })));
  for (const d of [2, -1.5, 3]) { const at = await p.evaluate(() => player.getCurrentTime()); say(`small seek ${d}s`, JSON.stringify(await run('seek', at + d))); await p.waitForTimeout(1200); }
  say('reload at 600s', JSON.stringify(await run('load', 600)));
} catch (e) { say('FAILED', e.message.split('\n')[0]); }
finally { clearTimeout(cap); await b.close(); srv.close(); }
