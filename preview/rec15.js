const puppeteer = require('/workspace/plc/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = process.argv[2], OUT = '/tmp/shots';
const SHOTS = [
  [[-4.35,2.05,6.35, 1.35,1.32,-1.55, 47], [-3.45,1.92,5.45, 1.10,1.28,-1.75, 45]],
  [[8.60,2.25,4.30, 3.00,1.10,-0.20, 44], [8.05,2.12,3.70, 3.25,1.14,-0.35, 42]],
  [[2.70,1.66,-5.60, 4.60,1.22,-9.15, 52], [2.35,1.60,-5.05, 4.75,1.26,-9.25, 50]]
];
const STEPS = 40;
(async () => {
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: 'new',
    args: ['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG','--hide-scrollbars','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1100, height: 760, deviceScaleFactor: 1 });
  if (p.setBypassServiceWorker) await p.setBypassServiceWorker(true);
  const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 160)));
  await p.goto(BASE, { waitUntil: 'networkidle2' });
  await sleep(2500);
  await p.evaluate(() => window.__sallam.load('line-fill'));
  await sleep(900);
  await p.evaluate(() => window.__sallam.setTab('plant3d'));
  await sleep(3500);
  await p.evaluate(() => window.__sallam.line3d.setQuality(1));
  await p.evaluate(a => window.__sallam.line3d.setCam(a[0][0],a[0][1],a[0][2],a[0][3],a[0][4],a[0][5],a[0][6]), SHOTS);
  await sleep(1500);
  await p.evaluate(() => { window.__sallam.rt.press('start'); setTimeout(() => window.__sallam.rt.release('start'), 260); });
  await sleep(1200);
  let f = 0;
  for (let s = 0; s < 3; s++) {
    const A = SHOTS[s][0], B = SHOTS[s][1];
    for (let i = 0; i < STEPS; i++) {
      const k = i / (STEPS - 1), e = k * k * (3 - 2 * k);
      const v = A.map((x, j) => x + (B[j] - x) * e);
      await p.evaluate(vv => window.__sallam.line3d.setCam(vv[0],vv[1],vv[2],vv[3],vv[4],vv[5],vv[6]), v);
      f++;
      await p.screenshot({ path: `${OUT}/f${String(f).padStart(5,'0')}.jpg`, type: 'jpeg', quality: 92 });
    }
  }
  fs.writeFileSync('/tmp/shotmarks.json', JSON.stringify({ frames: f, per: STEPS }));
  console.log(JSON.stringify({ frames: f, errs: errs.slice(0,2) }));
  await b.close();
})();
