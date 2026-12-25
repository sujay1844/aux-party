import http from 'node:http'; import fs from 'node:fs'; import { chromium } from 'playwright-core';
const html = fs.readFileSync(new URL('./index.html', import.meta.url));
const srv = http.createServer((_, r) => { r.setHeader('content-type','text/html'); r.end(html); }).listen(0);
const url = `http://localhost:${srv.address().port}/`;
const b = await chromium.launch({ channel:'chrome', headless:false, args:['--mute-audio','--autoplay-policy=no-user-gesture-required'] });
try {
  const p = await b.newPage(); await p.goto(url);
  await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
  await p.evaluate(() => player.playVideo());
  await p.waitForFunction(() => player.getPlayerState() === 1, null, { timeout: 45000 });
  await p.waitForTimeout(3000);
  const inner = p.frames().find(f => f.url().includes('/embed/'));
  console.log('duration', await p.evaluate(() => player.getDuration()), 'rates', await p.evaluate(() => player.getAvailablePlaybackRates()));
  // API clock vs wall clock
  console.log('api clock', await p.evaluate(async () => {
    const s=[]; const t0=performance.now();
    while(performance.now()-t0<8000){ s.push([performance.now(),player.getCurrentTime()*1000]); await new Promise(r=>setTimeout(r,5)); }
    const off=s.map(([w,c])=>c-w).sort((a,b)=>a-b); const med=off[off.length>>1];
    const steps=s.slice(1).map((x,i)=>x[1]-s[i][1]).filter(d=>d!==0);
    return {samples:s.length,distinctSteps:steps.length,maxStep:Math.max(...steps),minStep:Math.min(...steps),p5:off[off.length*.05|0]-med,p95:off[off.length*.95|0]-med};
  }));
  // API clock vs the real <video> element, both stamped with epoch time
  const pair = async () => {
    const f = () => performance.timeOrigin + performance.now();
    const a = await p.evaluate(() => ({ w: performance.timeOrigin+performance.now(), c: player.getCurrentTime()*1000 }));
    const v = await inner.evaluate(() => { const e=document.querySelector('video'); return { w: performance.timeOrigin+performance.now(), c: e.currentTime*1000, r: e.playbackRate }; });
    return { err: (a.c-a.w)-(v.c-v.w), rate: v.r };
  };
  const errs=[]; for(let i=0;i<60;i++){ errs.push((await pair()).err); await p.waitForTimeout(37); }
  errs.sort((a,b)=>a-b); console.log('api minus true video ms: min/med/max', errs[0], errs[30], errs[59]);
  for (const r of [1.25, 1.05, 1.02, 0.98, 1]) {
    await p.evaluate(r => player.setPlaybackRate(r), r); await p.waitForTimeout(700);
    console.log('asked rate', r, 'video element rate', (await pair()).rate, 'api says', await p.evaluate(() => player.getPlaybackRate()));
  }
  for (const target of [60.123, 61.5, 200.777, 90.25, 95.4]) {
    const r = await p.evaluate(async t => { const w0=performance.now(); player.seekTo(t,true); await new Promise(r=>setTimeout(r,4000)); return { w0:performance.timeOrigin+w0 }; }, target);
    const v = await inner.evaluate(() => ({ w: performance.timeOrigin+performance.now(), c: document.querySelector('video').currentTime*1000 }));
    console.log('seek', target, 'startup lag ms', Math.round((v.w-r.w0)-(v.c-target*1000)));
  }
  console.log('events', JSON.stringify(await p.evaluate(() => log)));
} catch (e) { console.log('FAILED', e.message, JSON.stringify(await b.contexts()[0]?.pages()[0]?.evaluate(() => log).catch(()=>null))); }
finally { await b.close(); srv.close(); }
