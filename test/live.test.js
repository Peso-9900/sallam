/* اختبار حي في متصفح حقيقي — بيفتح التطبيق، بيدوس على الأزرار زي المستخدم،
 * وبيتأكد إن الماكينة والسلم بيعملوا اللي المفروض. */
'use strict';

const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const CHROME = '/usr/bin/google-chrome-stable';
const BASE = process.env.BASE || 'http://127.0.0.1:8080/';
const SHOTS = path.join(__dirname, '..', 'shots');

let pass = 0, fail = 0;
const fails = [];
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; fails.push(name); console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}
function eq(n, a, b) { ok(n, a === b, { actual: a, expected: b }); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--lang=ar-EG']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('requestfailed', r => errors.push('requestfailed: ' + r.url() + ' ' + (r.failure() || {}).errorText));

  console.log('\n١) تحميل الصفحة');
  await page.goto(BASE, { waitUntil: 'networkidle2', timeout: 30000 });
  await sleep(800);

  const title = await page.title();
  ok('العنوان فيه سلم', title.includes('سلم'), title);
  eq('مفيش أخطاء JS', errors.length, 0);
  if (errors.length) console.log(errors.join('\n'));

  const scanTxt = await page.$eval('#scan-text', el => el.textContent);
  ok('عدّاد الدورة شغال', /#\d+/.test(scanTxt), scanTxt);

  // تأكيد إن الدورة بتزيد فعلاً
  const c1 = await page.evaluate(() => window.__sallam.engine.scanCount);
  await sleep(500);
  const c2 = await page.evaluate(() => window.__sallam.engine.scanCount);
  ok('المحرك بيلف (~٢٥ دورة في نص ثانية)', c2 - c1 >= 15, { c1, c2 });

  const rungs = await page.$$eval('#ladder-mini .rung', els => els.length);
  eq('الرنق اترسم في السلم', rungs, 1);

  await page.screenshot({ path: path.join(SHOTS, '01-idle.png') });

  /* ------------------------- القفل الذاتي ------------------------- */
  console.log('\n٢) الماكينة: تشغيل وقفل ذاتي وإيقاف');
  await page.click('#btn-start');
  await sleep(600);
  let st = await page.evaluate(() => ({
    q: window.__sallam.engine.getBit('Q0.0'),
    chip: document.querySelector('#motor-chip').textContent,
    rpm: parseInt(document.querySelector('#motor-rpm').textContent, 10)
  }));
  eq('Q0.0 اتشدّ بعد زرار التشغيل', st.q, true);
  eq('الشرائح بتقول شغّال', st.chip, 'شغّال');
  ok('الموتور بيلف (RPM > 1000)', st.rpm > 1000, st.rpm);

  const flow = await page.$$eval('#ladder-mini .contact-node.flow', els => els.length);
  ok('تلامسات السلم نوّرت بالكهربا', flow >= 2, flow);

  await page.screenshot({ path: path.join(SHOTS, '02-running.png') });

  // سيبه شوية: القفل الذاتي لازم يفضل
  await sleep(1500);
  st = await page.evaluate(() => ({ q: window.__sallam.engine.getBit('Q0.0') }));
  eq('سيبت الزرار ١.٥ ثانية → لسه شغال', st.q, true);

  await page.click('#btn-stop');
  await sleep(500);
  st = await page.evaluate(() => ({
    q: window.__sallam.engine.getBit('Q0.0'),
    chip: document.querySelector('#motor-chip').textContent,
    rpm: parseInt(document.querySelector('#motor-rpm').textContent, 10)
  }));
  eq('زرار الإيقاف فصل الموتور', st.q, false);
  eq('الشرائح بتقول واقف', st.chip, 'واقف');
  ok('الموتور بيهدى (RPM قل)', st.rpm < 1450, st.rpm);

  await sleep(1200);
  const stopped = await page.evaluate(() => parseInt(document.querySelector('#motor-rpm').textContent, 10));
  ok('الموتور وقف خالص', stopped < 40, stopped);
  await page.screenshot({ path: path.join(SHOTS, '03-stopped.png') });

  /* --------------------------- TON ------------------------------- */
  console.log('\n٣) مؤقت TON: لمبة بعد ٣ ثواني');
  await page.select('#prog-select', 'ton-delay');
  await sleep(300);
  await page.click('#btn-start');
  await sleep(1200);
  let lamp = await page.evaluate(() => window.__sallam.engine.getBit('Q0.1'));
  eq('بعد ١.٢ ثانية: اللمبة مطفيّة', lamp, false);
  await sleep(2400);
  lamp = await page.evaluate(() => window.__sallam.engine.getBit('Q0.1'));
  eq('بعد ٣.٦ ثانية: اللمبة نوّرت', lamp, true);
  const tAcc = await page.evaluate(() => window.__sallam.engine.timers['T1'].acc);
  ok('عداد المؤقت قرب الـ ٣٠٠٠', tAcc >= 3000 && tAcc < 3600, tAcc);
  const timerText = await page.$$eval('#ladder-mini .block-val', els => els.map(e => e.textContent));
  ok('قيمة المؤقت ظاهرة على البلوك', timerText.some(t => /\d\.\d\/3\.0s/.test(t)), timerText);
  await page.screenshot({ path: path.join(SHOTS, '04-ton.png') });

  // إيقاف قبل الـ preset → يصفّر
  await page.click('#btn-stop');
  await sleep(200);
  const resetAcc = await page.evaluate(() => window.__sallam.engine.timers['T1'].acc);
  eq('الإيقاف صفّر المؤقت', resetAcc, 0);
  await page.click('#btn-start');
  await sleep(1500);
  await page.click('#btn-stop');
  await sleep(200);
  const midAcc = await page.evaluate(() => window.__sallam.engine.timers['T1'].acc);
  eq('إيقاف قبل الـ ٣ ثواني → صفر (مش بيكمّل)', midAcc, 0);

  /* --------------------------- CTU ------------------------------- */
  console.log('\n٤) عداد CTU: السير والقطع');
  await page.select('#prog-select', 'ctu-batch');
  await sleep(300);
  await page.screenshot({ path: path.join(SHOTS, '05-ctu-idle.png') });
  await page.click('#btn-start');
  await sleep(1200);
  const convOn = await page.evaluate(() => window.__sallam.engine.getBit('Q0.2'));
  eq('السير ماشي', convOn, true);
  const partsVisible = await page.$$eval('#parts-layer .part', els => els.length);
  ok('القطع ظاهرة على السير', partsVisible >= 1, partsVisible);
  await page.screenshot({ path: path.join(SHOTS, '06-ctu-running.png') });

  // استنى لحد ما ٥ قطع يعدّوا (كل قطعة ~٩٠٠ مللي + مشوار)
  let counted = 0;
  for (let i = 0; i < 60; i++) {
    counted = await page.evaluate(() => window.__sallam.engine.counters['C1'].acc);
    if (counted >= 5) break;
    await sleep(200);
  }
  ok('العداد وصل ٥ قطع', counted >= 5, counted);
  await sleep(400);
  const afterFull = await page.evaluate(() => ({
    conv: window.__sallam.engine.getBit('Q0.2'),
    lamp: window.__sallam.engine.getBit('Q0.1'),
    dn: window.__sallam.engine.counters['C1'].dn
  }));
  eq('السير وقف لوحده عند الحد', afterFull.conv, false);
  eq('لمبة "امتلت" نوّرت', afterFull.lamp, true);
  eq('العداد .DN', afterFull.dn, true);
  await page.screenshot({ path: path.join(SHOTS, '07-ctu-full.png') });

  await page.click('#btn-reset');
  await sleep(300);
  const afterReset = await page.evaluate(() => ({
    acc: window.__sallam.engine.counters['C1'].acc,
    lamp: window.__sallam.engine.getBit('Q0.1')
  }));
  eq('إعادة الضبط صفّرت العداد', afterReset.acc, 0);
  eq('واللمبة طفت', afterReset.lamp, false);

  await page.click('#btn-start');
  await sleep(600);
  const convAgain = await page.evaluate(() => window.__sallam.engine.getBit('Q0.2'));
  eq('السير مشي تاني بعد الضبط', convAgain, true);
  await page.click('#btn-stop');
  await sleep(200);

  /* --------------------------- TOF ------------------------------- */
  console.log('\n٥) مؤقت TOF: مروحة بعد الإيقاف');
  await page.select('#prog-select', 'tof-fan');
  await sleep(300);
  await page.click('#btn-start');
  await sleep(700);
  let fan = await page.evaluate(() => window.__sallam.engine.getBit('Q0.3'));
  eq('المروحة شغالة مع الموتور', fan, true);
  await page.click('#btn-stop');
  await sleep(900);
  fan = await page.evaluate(() => window.__sallam.engine.getBit('Q0.3'));
  eq('بعد الإيقاف بـ ٠.٩ ثانية: المروحة لسه شغالة', fan, true);
  await page.screenshot({ path: path.join(SHOTS, '08-tof.png') });
  await sleep(4600);
  fan = await page.evaluate(() => window.__sallam.engine.getBit('Q0.3'));
  eq('بعد ٥ ثواني: المروحة وقفت', fan, false);

  /* ---------------------- الأوفرلود والمحرر ---------------------- */
  console.log('\n٦) الأوفرلود');
  await page.select('#prog-select', 'motor-start-stop');
  await sleep(300);
  await page.click('#btn-start');
  await sleep(400);
  await page.click('#btn-overload');
  await sleep(400);
  const ov = await page.evaluate(() => ({
    q: window.__sallam.engine.getBit('Q0.0'),
    state: document.querySelector('#overload-state').textContent
  }));
  eq('الأوفرلود فصل الموتور', ov.q, false);
  eq('حالة الأوفرلود ظاهرة', ov.state, 'فاصل');
  await page.screenshot({ path: path.join(SHOTS, '09-overload.png') });
  await page.click('#btn-overload');
  await sleep(200);

  console.log('\n٧) تبويب السلم والمحرر');
  await page.evaluate(() => window.__sallam.setTab('ladder'));
  await sleep(400);
  const ladderBig = await page.$$eval('#ladder-full .rung', els => els.length);
  eq('السلم الكبير فيه الرنق', ladderBig, 1);
  const legend = await page.$$eval('.legend span', els => els.length);
  ok('المفتاح (legend) ظاهر', legend === 4, legend);
  await page.screenshot({ path: path.join(SHOTS, '10-ladder.png') });

  await page.evaluate(() => window.__sallam.setTab('editor'));
  await sleep(400);
  const rows = await page.$$eval('#rungs-editor .contact-row', els => els.length);
  ok('المحرر عرض التلامسات', rows >= 3, rows);
  await page.screenshot({ path: path.join(SHOTS, '11-editor.png') });

  // بدّل تلامس لـ NC وأضف فرع
  const before = await page.evaluate(() => JSON.stringify(window.__sallam.state.program.rungs[0].nodes[0]));
  await page.evaluate(() => {
    const btn = document.querySelector('#rungs-editor .group-ed .toggle-type');
    btn.click();
  });
  await sleep(400);
  const after = await page.evaluate(() => {
    const p = window.__sallam.state.program;
    return { type: p.rungs[0].nodes[0].branches[0][0].type, errs: Plc.validate(p).length };
  });
  eq('تبديل NO/NC اشتغل', after.type, 'NC');
  eq('البرنامج لسه سليم بعد التعديل', after.errs, 0);
  await page.screenshot({ path: path.join(SHOTS, '12-editor-edit.png') });

  // المحرر بيتحفظ
  const saved = await page.evaluate(() => {
    const raw = localStorage.getItem('sallam.v1');
    return raw ? JSON.parse(raw).programs.length : 0;
  });
  ok('الحفظ في المتصفح شغال', saved >= 5, saved);

  console.log('\n٨) الرجوع للأصل والتبويب الأخير');
  await page.evaluate(() => document.querySelector('#btn-restore').click());
  await sleep(400);
  const restored = await page.evaluate(() => window.__sallam.state.program.rungs[0].nodes[0].branches[0][0].type);
  eq('الرجوع للنسخة الأصلية رجّع NO', restored, 'NO');
  await page.evaluate(() => window.__sallam.setTab('about'));
  await sleep(300);
  await page.screenshot({ path: path.join(SHOTS, '13-about.png') });

  console.log('\n٩) أخطاء الكونسول');
  eq('مفيش أخطاء طول الاختبار', errors.length, 0);
  if (errors.length) console.log(errors.slice(0, 10).join('\n'));

  await browser.close();
  console.log('\n' + (fail === 0 ? '✅ كله تمام' : '❌ فيه فشل') + ': ' + pass + ' نجح، ' + fail + ' فشل');
  if (fail) { console.log(fails.join('\n')); process.exit(1); }
})().catch(e => { console.error('انهار:', e); process.exit(1); });
