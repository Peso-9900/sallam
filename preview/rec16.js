const puppeteer = require('/workspace/plc/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = process.argv[2];
const SHOTS = [
  [[-4.35,2.05,6.35, 1.35,1.32,-1.55, 47], [-3.45,1.92,5.45, 1.10,1.28,-1.75, 45]],
  [[8.60,2.25,4.30, 3.00,1.10,-0.20, 44], [8.05,2.12,3.70, 3.25,1.14,-0.35, 42]],
  [[2.70,1.66,-5.60, 4.60,1.22,-9.15, 52], [2.35,1.60,-5.05, 4.75,1.26,-9.25, 50]]
];
const DUR = 13;

async function shot(idx) {
  const OUT = '/tmp/shot' + idx;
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
  await sleep(3000);
  await p.evaluate(() => window.__sallam.line3d.setQuality(0));
  const A = SHOTS[idx][0], B = SHOTS[idx][1];
  await p.evaluate(a => window.__sallam.line3d.setCam(a[0],a[1],a[2],a[3],a[4],a[5],a[6]), A);
  await sleep(1200);
  await p.evaluate(() => { window.__sallam.rt.press('start'); setTimeout(() => window.__sallam.rt.release('start'), 260); });
  await client.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 1000, maxHeight: 700 });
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
  await sleep(DUR * 1000 + 500);
  await client.send('Page.stopScreencast');
  await b.close();
  return n;
}

(async () => {
  const counts = [];
  for (let i = 0; i < 3; i++) counts.push(await shot(i));
  console.log(JSON.stringify({ counts }));
})();
