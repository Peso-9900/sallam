const puppeteer = require('/workspace/plc/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = process.argv[2], OUT = '/tmp/frames25';
const SHOTS = [
  [[-4.35,2.05,6.35, 1.35,1.32,-1.55, 47], [-3.45,1.92,5.45, 1.10,1.28,-1.75, 45]],
  [[8.60,2.25,4.30, 3.00,1.10,-0.20, 44], [8.05,2.12,3.70, 3.25,1.14,-0.35, 42]],
  [[2.70,1.66,-5.60, 4.60,1.22,-9.15, 52], [2.35,1.60,-5.05, 4.75,1.26,-9.25, 50]]
];
(async () => {
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: 'new',
    args: ['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG','--hide-scrollbars','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1100, height: 760, deviceScaleFactor: 1 });
  const client = await p.target().createCDPSession();
  await client.send('Page.enable');
  let n = 0;
  client.on('Page.screencastFrame', async (f) => {
    const i = ++n;
    fs.writeFileSync(`${OUT}/f${String(i).padStart(5,'0')}.jpg`, Buffer.from(f.data, 'base64'));
    try { await client.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch (e) {}
  });
  const press = name => p.evaluate(n2 => { window.__sallam.rt.press(n2); setTimeout(() => window.__sallam.rt.release(n2), 260); }, name);
  await p.goto(BASE, { waitUntil: 'networkidle2' });
  await sleep(2500);
  await p.evaluate(() => window.__sallam.load('line-fill'));
  await sleep(900);
  await p.evaluate(() => window.__sallam.setTab('plant3d'));
  await sleep(3000);
  await p.evaluate(() => window.__sallam.line3d.setQuality(1));
  await p.evaluate(a => window.__sallam.line3d.setCam(a[0][0],a[0][1],a[0][2],a[0][3],a[0][4],a[0][5],a[0][6]), SHOTS);
  await sleep(2000);
  await client.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1100, maxHeight: 760 });
  await sleep(1500);
  await press('start');
  const marks = [];
  for (let s = 0; s < 3; s++) {
    const A = SHOTS[s][0], B = SHOTS[s][1];
    const steps = 110, dtms = 110;
    for (let i = 0; i <= steps; i++) {
      const k = i / steps, e = k * k * (3 - 2 * k);
      const v = A.map((x, j) => x + (B[j] - x) * e);
      await p.evaluate(vv => window.__sallam.line3d.setCam(vv[0],vv[1],vv[2],vv[3],vv[4],vv[5],vv[6]), v);
      await sleep(dtms);
    }
    marks.push(n);
  }
  await client.send('Page.stopScreencast');
  fs.writeFileSync('/tmp/marks.json', JSON.stringify({ frames: n, marks }));
  console.log(JSON.stringify({ frames: n, marks }));
  await b.close();
})();
