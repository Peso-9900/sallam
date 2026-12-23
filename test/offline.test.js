/* اختبار الأوفلاين على اللينك الحي: بيفتح الموقع، بيستنى الـ Service Worker،
 * بيقفل النت، وبيرجع يفتح — لازم التطبيق يشتغل ويكمّل مسح. */
'use strict';
const puppeteer = require('puppeteer-core');
const BASE = process.env.BASE || 'https://peso-9900.github.io/sallam/';
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome-stable',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(BASE, { waitUntil: 'networkidle2', timeout: 40000 });

  const sw = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return 'no-sw';
    const reg = await navigator.serviceWorker.ready.catch(() => null);
    return reg ? 'ready' : 'failed';
  });
  console.log('service worker:', sw);
  await sleep(2500);

  await page.setOfflineMode(true);
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 }).catch(e => console.log('reload err', e.message));
  await sleep(1500);

  const state = await page.evaluate(() => ({
    title: document.title,
    hasEngine: !!window.__sallam,
    scans: window.__sallam ? window.__sallam.engine.scanCount : -1,
    online: navigator.onLine
  }));
  console.log('offline state:', JSON.stringify(state));
  await page.screenshot({ path: __dirname + '/../shots/14-offline.png' });

  const ok = state.hasEngine && state.scans > 3 && state.online === false;
  console.log(ok ? '✅ التطبيق شغال أوفلاين' : '❌ الأوفلاين مش شغال');
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
