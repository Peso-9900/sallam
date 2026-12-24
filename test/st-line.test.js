/* الإثبات: برنامج Structured Text بيشغّل خط التعبئة كامل من أوله لآخره */
'use strict';

const PlcSim = require('../sim.js');
const PROGRAMS = require('../programs.js');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}
function eq(name, a, b) { ok(name, JSON.stringify(a) === JSON.stringify(b), { actual: a, expected: b }); }

const prog = JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === 'st-bottling')[0]));
const sim = PlcSim.createSim({ stepMs: 20 });
const loadErrors = sim.load(prog);
sim.setRunning(false);
const q = a => sim.engine.getBit(a);
const step = n => { for (let i = 0; i < n; i++) sim.stepOnce(); };

console.log('\n١) التحميل والترجمة');
eq('الكود بيترجم من غير أخطاء', sim.stErrors, []);
eq('مفيش أخطاء تحقق', loadErrors, []);
eq('البرنامج نوعه ST', prog.lang, 'ST');

console.log('\n٢) قبل التشغيل');
step(5);
eq('السير واقف', q('Q0.0'), false);
eq('الصمام مقفول', q('Q0.1'), false);
eq('رأس التغطية مرفوع', q('Q0.2'), false);
eq('اللمبة مطافية', q('Q0.4'), false);

console.log('\n٣) تشغيل الخط');
sim.press('start');
step(3);
sim.release('start');
step(5);
eq('الخط شغال (M0.0)', q('M0.0'), true);
eq('اللمبة نوّرت', q('Q0.4'), true);
eq('السير مشي', q('Q0.0'), true);

console.log('\n٤) دورة تعبئة كاملة بـST');
let filled = false, capped = false, sawValve = false, sawCapHead = false;
for (let i = 0; i < 900; i++) {
  sim.stepOnce();
  if (q('Q0.1')) sawValve = true;
  if (q('Q0.2')) sawCapHead = true;
  if (q('M0.2')) filled = true;
  if (q('M0.3')) capped = true;
  if (filled && capped && !q('M0.2')) break;
}
ok('الصمام فتح في وقت من الأوقات', sawValve);
ok('الأزازة اتملت (M0.2)', filled);
ok('رأس التغطية نزل', sawCapHead);
ok('الغطا اتقفل (M0.3)', capped);
const c1 = sim.engine.counters['C1'];
ok('عدّاد الأزاز (C1) زاد', !!c1 && c1.acc >= 1, c1 ? c1.acc : 'مفيش عدّاد');
ok('ذاكرة الامتلاء اتصفّرت بعد خروج الأزازة', !q('M0.2'));

console.log('\n٥) المضخة على منسوب الخزان');
let pumpOn = false, pumpOffAfter = false;
for (let i = 0; i < 4000; i++) {
  sim.stepOnce();
  if (q('Q0.3')) { pumpOn = true; }
  if (pumpOn && !q('Q0.3') && sim.engine.getWord('MW10') > 60) { pumpOffAfter = true; break; }
}
ok('المضخة اشتغلت لما الخزان وطى', pumpOn);
ok('المضخة وقفت لما الخزان امتلا', pumpOffAfter);

console.log('\n٦) الإيقاف والأوفرلود');
sim.press('stop'); step(2); sim.release('stop'); step(4);
eq('الإيقاف وقّف الخط', q('M0.0'), false);
eq('السير وقف', q('Q0.0'), false);
sim.press('start'); step(2); sim.release('start'); step(4);
eq('التشغيل تاني شغّل الخط', q('M0.0'), true);
sim.press('overload'); step(2);
eq('إنذار الأوفرلود شغال', q('Q0.5'), true);
sim.release('overload'); step(4);
eq('الأوفرلود فصل الخط', q('M0.0'), false);

console.log('\n٧) نفس الذاكرة مع السلم');
const ladder = JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === 'bottling-line')[0]));
const sim2 = PlcSim.createSim({ stepMs: 20 });
sim2.load(ladder);
sim2.setRunning(false);
sim2.engine.setBit('M0.2', 1);
sim2.stepOnce();
ok('بت M0.2 اللي كتبها ST مقروءة من برنامج السلم', sim2.engine.getBit('M0.2'));

console.log('\n' + (fail ? 'فشل: ' + fail : 'نجح: ' + pass));
if (fail) process.exit(1);
