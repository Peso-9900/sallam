const puppeteer = require('/workspace/plc/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = process.argv[2];
const CAMS = [
  ['a', [3.60,1.62,4.60, 0.60,1.55,-0.20, 42]],
  ['b', [7.40,1.58,2.20, 5.40,1.28,-0.10, 40]],
  ['c', [-6.60,1.60,2.80, -2.40,1.48,-0.50, 44]]
];
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: 'new',
    args: ['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG','--hide-scrollbars','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1000, height: 700, deviceScaleFactor: 1 });
  if (p.setBypassServiceWorker) await p.setBypassServiceWorker(true);
  const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0,200)));
  await p.goto(BASE, { waitUntil: 'networkidle2' });
  await sleep(2500);
  await p.evaluate(() => window.__sallam.load('line-fill'));
  await sleep(800);
  await p.evaluate(() => window.__sallam.setTab('plant3d'));
  await sleep(4000);
  await p.evaluate(() => window.__sallam.line3d.setQuality(1));
  await sleep(1500);
  const t0 = Date.now(); let frames = 0;
  await p.evaluate(() => { window.__f = 0; (function t(){ window.__f++; requestAnimationFrame(t); })(); });
  await sleep(4000);
  frames = await p.evaluate(() => window.__f);
  for (const [name, c] of CAMS) {
    await p.evaluate(v => window.__sallam.line3d.setCam(v[0],v[1],v[2],v[3],v[4],v[5],v[6]), c);
    await sleep(2500);
    await p.screenshot({ path: '/tmp/cap' + name + '.png' });
  }
  console.log(JSON.stringify({ fps: (frames/4).toFixed(2), errs: errs.slice(0,3) }));
  await b.close();
})();
