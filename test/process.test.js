/* اختبارات محطة الضخ — الفيزياء والحمايات والإنترلوكس
 * الفيزياء بتختبر على المعدة لوحدها (من غير برنامج)، والتكامل مع المحرك على برنامج حقيقي.
 */
'use strict';

const Plc = require('../engine.js');
const PROGRAMS = require('../programs.js');
const Sim = require('../sim.js');
const { createProcessPlant, CONST } = require('../process.js');

let pass = 0, fail = 0;
const fails = [];
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; fails.push(name); console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}
function near(name, actual, expected, tol) {
  ok(name + ' (≈' + expected + ')', Math.abs(actual - expected) <= tol, { actual, expected, tol });
}
function section(t) { console.log('\n' + t); }

// محرك مزيّف للمعدة لوحدها: بنحدد المخرجات بإيدنا ونقرا المدخلات
function rig(outputs) {
  const plant = createProcessPlant();
  const inputs = {};
  const engine = {
    getBit: (a) => !!outputs[a],
    forceInput: (a, v) => { inputs[a] = v; }
  };
  return { plant, engine, inputs, set: (a, v) => { outputs[a] = v; } };
}
function run(r, ms, step = 20) {
  for (let t = 0; t < ms; t += step) {
    r.plant.readInputs(r.engine);
    r.plant.update(r.engine, step);
  }
}

/* ------------------------------------------------------------------ */
section('١) الحالة الابتدائية');
{
  const r = rig({});
  ok('منسوب ابتدائي ٠.٧٠ م (٢٩٪)', Math.abs(r.plant.state.level - 0.70) < 1e-6, r.plant.state.level);
  ok('الضغط صفر', r.plant.state.pressure === 0);
  ok('حرارة الموتور ٢٨', r.plant.state.temp === 28);
  ok('مفيش حمايات فاصلة', !r.plant.state.tripDry && !r.plant.state.tripOverload);
}

/* ------------------------------------------------------------------ */
section('٢) المضخة بترفع الضغط والمنسوب بينزل');
{
  const r = rig({ 'Q0.0': true, 'Q0.2': true });
  r.plant.state.volume = 1.8 * CONST.TANK_AREA * 1000;   // نص الخزان تقريبًا
  r.plant.state.level = 1.8;
  run(r, 2000);
  ok('المضخة سحبت', r.plant.state.qOut > 10, r.plant.state.qOut);
  ok('الضغط طلع فوق ٤ بار', r.plant.state.pressure > 4, r.plant.state.pressure);
  ok('المنسوب نزل', r.plant.state.level < 1.79, r.plant.state.level);
  ok('حرارة الموتور طلعت', r.plant.state.temp > 28.5, r.plant.state.temp);
}

/* ------------------------------------------------------------------ */
section('٣) صمام التغذية بيملأ الخزان');
{
  const r = rig({ 'Q0.1': true });
  const before = r.plant.state.level;
  run(r, 5000);
  ok('المنسوب طلع', r.plant.state.level > before + 0.02, { before, after: r.plant.state.level });
  near('٤٤ لتر/ث × ٥ ث = ٢٢٠ لتر', r.plant.state.volume - (before * CONST.TANK_AREA * 1000), 220, 2.5);
}

/* ------------------------------------------------------------------ */
section('٤) الامتلاء بيتوقف عند الحد (صمام العوامة)');
{
  const r = rig({ 'Q0.1': true });
  r.plant.state.volume = 2.35 * CONST.TANK_AREA * 1000;
  r.plant.state.level = 2.35;
  run(r, 60000, 20);
  ok('المنسوب ماعدّاش سقف الخزان', r.plant.state.level <= CONST.TANK_H + 1e-6, r.plant.state.level);
  ok('صمام التغذية اتقفل ميكانيكيًا', r.plant.state.inletOpen === false);
}

/* ------------------------------------------------------------------ */
section('٥) حماية السحب الجاف');
{
  const r = rig({ 'Q0.0': true, 'Q0.2': true });
  r.plant.state.volume = 0.05 * CONST.TANK_AREA * 1000;   // منسوب واطي جدًا
  r.plant.state.level = 0.05;
  run(r, 1000);
  ok('لسه مافصلش بعد ثانية', !r.plant.state.tripDry);
  run(r, 1500);
  ok('فصل بعد ثانيتين سحب جاف', r.plant.state.tripDry === true);
  ok('والمضخة وقفت رغم إن الأمر واصل', r.plant.state.pumpOn === false);
  ok('وعدّاد الفصل زاد', r.plant.state.trips >= 1);
  // الريست بيرجّعها لو المنسوب بقى سليم
  r.plant.state.volume = 2.0 * CONST.TANK_AREA * 1000;
  r.plant.state.level = 2.0;
  r.plant.press('reset');
  run(r, 200);
  ok('الريست شال الفصل', r.plant.state.tripDry === false);
}

/* ------------------------------------------------------------------ */
section('٦) حماية التشغيل على صمام مقفول (أوفرلود)');
{
  const r = rig({ 'Q0.0': true, 'Q0.2': false });
  run(r, 4000);
  ok('مفصلش قبل ٦ ثواني', !r.plant.state.tripOverload);
  run(r, 2600);
  ok('فصل بعد ٦ ثواني على صمام مقفول', r.plant.state.tripOverload === true);
}

/* ------------------------------------------------------------------ */
section('٧) صمام الأمان عند ٧ بار (مضخة على صمام مقفول)');
{
  const r = rig({ 'Q0.0': true, 'Q0.2': false });
  r.plant.state.volume = 3.5 * CONST.TANK_AREA * 1000;
  r.plant.state.level = 3.5;
  run(r, 4000);
  ok('الضغط ماعدّاش ٧ بار', r.plant.state.pressure <= CONST.RELIEF_BAR + 1e-6, r.plant.state.pressure);
  ok('صمام الأمان فتح', r.plant.state.reliefOpen === true);
}

/* ------------------------------------------------------------------ */
section('٨) الإنذارات بتقرا من القيم مش من بت');
{
  const r = rig({});
  r.plant.state.volume = 3.5 * CONST.TANK_AREA * 1000;
  r.plant.state.level = 3.5;
  run(r, 40);
  ok('إنذار منسوب عالي', r.plant.state.alarms.highLevel === true);
  ok('ومدخل العوامة العالية وصل للمحرك', r.inputs['I0.4'] === 1);

  r.plant.state.volume = 0.2 * CONST.TANK_AREA * 1000;
  r.plant.state.level = 0.2;
  run(r, 40);
  ok('إنذار منسوب واطي', r.plant.state.alarms.lowLevel === true);
  ok('ومدخل العوامة الواطية وصل', r.inputs['I0.3'] === 1);
}

/* ------------------------------------------------------------------ */
section('٩) التكامل: البرنامج بيشغّل المحطة والحمايات بتشتغل');
{
  const p = JSON.parse(JSON.stringify(PROGRAMS.filter(x => x.id === 'process-pump')[0]));
  Plc.indexNodes(p);
  const sim = Sim.createSim({ stepMs: 20 });
  sim.load(p);
  sim.setRunning(false);
  ok('المعدة اتغيّرت لمحطة ضخ', sim.plantKind === 'process');

  // نبدأ والخزان مليان (فوق العوامة الواطية) عشان الإنترلوك مايمنعش التشغيل
  sim.plant.state.level = 1.9;
  sim.plant.state.volume = 1.9 * CONST.TANK_AREA * 1000;

  sim.press('start');
  for (let i = 0; i < 10; i++) sim.stepOnce();
  sim.release('start');
  for (let i = 0; i < 100; i++) sim.stepOnce();   // ٢ ثانية
  ok('المضخة اشتغلت', sim.plant.state.pumpOn === true);
  ok('صمام الطرد فتح', sim.plant.state.outletOpen === true);
  ok('الضغط طلع', sim.plant.state.pressure > 2, sim.plant.state.pressure);

  const levelStart = sim.plant.state.level;
  for (let i = 0; i < 200; i++) sim.stepOnce();   // ٤ ثواني
  ok('المنسوب نزل', sim.plant.state.level < levelStart, { levelStart, now: sim.plant.state.level });

  // نكمل لحد ما العوامة الواطية تقطع المضخة (وقتها التغذية بتفتح بدلها)
  let guard = 0, pumpCut = false, inletOn = false, beaconSeen = false, lowLevel = Infinity, ranOnce = sim.plant.state.pumpOn;
  while (guard < 16000) {
    sim.stepOnce(); guard++;
    const st = sim.plant.state;
    lowLevel = Math.min(lowLevel, st.level);
    if (st.pumpOn) ranOnce = true;
    if (ranOnce && !st.pumpOn) pumpCut = true;
    if (st.inletOpen) inletOn = true;
    if (st.beacon) beaconSeen = true;
    if (pumpCut && inletOn && beaconSeen) break;
  }
  ok('المنسوب نزل لحد العوامة الواطية', lowLevel < CONST.LEVEL_LOW + 0.03, lowLevel);
  ok('البرنامج قطع المضخة (إنترلوك)', pumpCut);
  ok('وصمام التغذية فتح بدل المضخة', inletOn);
  ok('والإنذار نوّر', beaconSeen);
}

/* ------------------------------------------------------------------ */
section('١٠) الحتمية: نفس السيناريو = نفس الأرقام');
{
  function runOnce() {
    const p = JSON.parse(JSON.stringify(PROGRAMS.filter(x => x.id === 'process-pump')[0]));
    Plc.indexNodes(p);
    const sim = Sim.createSim({ stepMs: 20 });
    sim.load(p);
    sim.setRunning(false);
    sim.press('start');
    for (let i = 0; i < 600; i++) sim.stepOnce();
    return {
      level: sim.plant.state.level,
      pressure: sim.plant.state.pressure,
      temp: sim.plant.state.temp,
      litres: sim.plant.state.litresPumped
    };
  }
  const a = runOnce(), b = runOnce();
  ok('نفس المنسوب', a.level === b.level, { a: a.level, b: b.level });
  ok('نفس الضغط', a.pressure === b.pressure);
  ok('نفس الحرارة', a.temp === b.temp);
  ok('نفس اللترات المسحوبة', a.litres === b.litres);
}

/* ------------------------------------------------------------------ */
section('١١) اتزان الكتلة: اللي دخل ناقص اللي خرج = اللي في الخزان');
{
  const r = rig({ 'Q0.0': true, 'Q0.2': true, 'Q0.1': true });
  r.plant.state.volume = 2.0 * CONST.TANK_AREA * 1000;
  r.plant.state.level = 2.0;
  const v0 = r.plant.state.volume;
  let inL = 0, outL = 0;
  for (let t = 0; t < 3000; t += 20) {
    r.plant.readInputs(r.engine);
    r.plant.update(r.engine, 20);
    inL += r.plant.state.qIn * 0.02;
    outL += r.plant.state.qOut * 0.02;
  }
  const expected = v0 + inL - outL;
  near('الفرق أقل من لتر', r.plant.state.volume, expected, 1.0);
}

/* ------------------------------------------------------------------ */
console.log('\n' + '─'.repeat(50));
console.log('نجح: ' + pass + '   فشل: ' + fail);
if (fail) { console.log('اللي فشل:\n  - ' + fails.join('\n  - ')); process.exit(1); }
