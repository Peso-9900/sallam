const puppeteer = require('/workspace/plc/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = process.argv[2];
const ONLY = process.argv[3] ? Number(process.argv[3]) : -1;
const SHOTS = [
  [[4.40,1.60,5.20, 0.80,1.50,-0.40, 38], [3.95,1.59,4.70, 0.70,1.51,-0.40, 37]],
  [[10.60,1.60,3.40, 5.90,1.22,0.00, 36], [10.20,1.58,3.00, 5.90,1.22,0.00, 35]],
  [[-6.60,1.60,2.80, -2.40,1.48,-0.50, 44], [-6.00,1.58,2.25, -2.20,1.49,-0.50, 43]],
  [[9.45,1.62,2.25, 6.05,1.06,0.00, 44], [9.00,1.60,1.85, 6.15,1.06,0.05, 43]]
];
const DUR = 16;

async function shot(idx) {
  const OUT = '/tmp/f' + idx;
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: 'new',
    args: ['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG','--hide-scrollbars','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1000, height: 700, deviceScaleFactor: 1 });
  if (p.setBypassServiceWorker) await p.setBypassServiceWorker(true);
  const client = await p.target().createCDPSession();
  await client.send('Page.enable');
  let n = 0;
  client.on('Page.screencastFrame', async (f) => {
    const i = ++n;
    fs.writeFileSync(`${OUT}/f${String(i).padStart(5,'0')}.jpg`, Buffer.from(f.data, 'base64'));
    try { await client.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch (e) {}
  });
  await p.goto(BASE, { waitUntil: 'networkidle2' });
  await sleep(2200);
  await p.evaluate(() => window.__sallam.load('line-fill'));
  await sleep(800);
  await p.evaluate(() => window.__sallam.setTab('plant3d'));
  await sleep(3200);
  await p.evaluate(() => window.__sallam.line3d.setQuality(1));
  await p.evaluate(() => { if (window.__capture) window.__capture(true); });
  await sleep(900);
  await p.evaluate(() => { if (window.__capture) window.__capture(true); window.dispatchEvent(new Event('resize')); });
  await sleep(900);
  const A = SHOTS[idx][0], B = SHOTS[idx][1];
  await p.evaluate(a => window.__sallam.line3d.setCam(a[0],a[1],a[2],a[3],a[4],a[5],a[6]), A);
  await sleep(1200);
  await p.evaluate(() => { window.__sallam.rt.press('start'); setTimeout(() => window.__sallam.rt.release('start'), 260); });
  await sleep(20000);   // نخلي الخط يلف والعبوات تتملى قبل التسجيل
  await p.evaluate(() => { window.__sallam.setTab('plant3d'); });
  await sleep(1200);
  await p.evaluate(() => { if (window.__capture) window.__capture(true); window.dispatchEvent(new Event('resize')); });
  await sleep(1200);
  await p.evaluate(a => window.__sallam.line3d.setCam(a[0],a[1],a[2],a[3],a[4],a[5],a[6]), SHOTS[idx][0]);
  await sleep(800);
  await client.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1000, maxHeight: 700 });
  await p.evaluate(([A2, B2, dur]) => {
    const L = window.__sallam.line3d, t0 = performance.now();
    (function tick() {
      const k = Math.min(1, (performance.now() - t0) / (dur * 1000));
      const e = k * k * (3 - 2 * k);
      const v = A2.map((x, j) => x + (B2[j] - x) * e);
      L.setCam(v[0], v[1], v[2], v[3], v[4], v[5], v[6]);
      if (k < 1) requestAnimationFrame(tick);
    })();
  }, [A, B, DUR]);
  await sleep(DUR * 1000 + 600);
  await client.send('Page.stopScreencast');
  await b.close();
  return n;
}

(async () => {
  const idxs = ONLY >= 0 ? [ONLY] : [0, 1, 2];
  const counts = {};
  for (const i of idxs) counts[i] = await shot(i);
  console.log(JSON.stringify(counts));
})();
