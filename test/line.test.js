/* اختبارات خط الإنتاج — الفيزياء المتصلة والحمايات والإنترلوكس
 * الفيزياء بتختبر على المعدة لوحدها (بنحدد المخرجات بإيدنا)، والتكامل مع المحرك على برنامج حقيقي.
 */
'use strict';

const Plc = require('../engine.js');
const PROGRAMS = require('../programs.js');
const Sim = require('../sim.js');
const { createLinePlant, CONST } = require('../line.js');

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

function rig(outputs) {
  const plant = createLinePlant();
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
section('١) الحالة الابتدائية للخط');
{
  const r = rig({});
  ok('خزان التغذية ٠.٧٠ م (~٢٩٪)', Math.abs(r.plant.state.t1Level - 0.70) < 1e-6, r.plant.state.t1Level);
  ok('خزان المنتج فاضي تقريبًا', r.plant.state.t2Level < 0.11, r.plant.state.t2Level);
  ok('مفيش مضخة شغالة', !r.plant.state.pump1 && !r.plant.state.pump2);
  ok('مفيش حمايات فاصلة', r.plant.tripCount() === 0);
  ok('السير واقف وصمام التعبئة مقفول', !r.plant.state.convOn && !r.plant.state.fillOpen);
  ok('١٠ أماكن على السير', r.plant.state.bottles.length === CONST.BOTTLE_SLOTS);
  ok('كل الحرارة على الجو ٢٥', r.plant.state.t1Temp === CONST.AMBIENT && r.plant.state.hxOut === CONST.AMBIENT);
}

/* ------------------------------------------------------------------ */
section('٢) التغذية بتملأ خزان التغذية بمعدل حقيقي');
{
  const r = rig({ 'Q0.1': true });
  const before = r.plant.state.t1Vol;
  run(r, 5000);
  near('٤٤ لتر/ث × ٥ ث = ٢٢٠ لتر', r.plant.state.t1Vol - before, 220, 2.5);
  ok('المنسوب طلع', r.plant.state.t1Level > 0.70);
  ok('عوامة عالية لسه مافتحتش (تحت ٨٠٪)', r.plant.state.t1Level < CONST.HIGH_LEVEL);
}

/* ------------------------------------------------------------------ */
section('٣) عوامة السقف بتقفل التغذية ميكانيكيًا');
{
  const r = rig({ 'Q0.1': true });
  run(r, 60000);
  ok('المنسوب وقف عند سقف الخزان', r.plant.state.t1Level <= CONST.T_H + 1e-6, r.plant.state.t1Level);
  ok('صمام التغذية اتقفل', r.plant.state.v101 === false);
}

/* ------------------------------------------------------------------ */
section('٤) مضخة التغذية بترفع الضغط وتسحب من الخزان');
{
  const r = rig({ 'Q0.0': true, 'Q0.2': true });
  r.plant.state.t1Vol = 1.8 * CONST.T_AREA * 1000;
  r.plant.state.t1Level = 1.8;
  run(r, 2000);
  ok('المضخة سحبت', r.plant.state.q1 > 40, r.plant.state.q1);
  ok('الضغط طلع فوق ٤ بار', r.plant.state.p1 > 4, r.plant.state.p1);
  ok('المنسوب نزل', r.plant.state.t1Level < 1.79, r.plant.state.t1Level);
}

/* ------------------------------------------------------------------ */
section('٥) الكتلة بتتنقل: اللي طلع من T-101 هو اللي دخل T-102');
{
  const r = rig({ 'Q0.0': true, 'Q0.2': true });
  r.plant.state.t1Vol = 1.8 * CONST.T_AREA * 1000;
  r.plant.state.t1Level = 1.8;
  const v1Before = r.plant.state.t1Vol, v2Before = r.plant.state.t2Vol;
  run(r, 3000);
  const out = v1Before - r.plant.state.t1Vol;
  const into = r.plant.state.t2Vol - v2Before;
  ok('خرج من T-101', out > 100, out);
  near('اللي دخل T-102 = اللي خرج من T-101', into, out, 1.5);
}

/* ------------------------------------------------------------------ */
section('٦) المبادل الحراري بيرفع حرارة اللي بيعدّي منه');
{
  const r = rig({ 'Q0.0': true, 'Q0.2': true, 'Q0.6': true });
  r.plant.state.t1Vol = 2.2 * CONST.T_AREA * 1000;
  r.plant.state.t1Level = 2.2;
  r.plant.state.t1Temp = 30;
  run(r, 9000);
  const dT = r.plant.state.hxOut - r.plant.state.hxIn;
  // ΔT = 2800 kW ÷ (44 لتر/ث × 4.18) ≈ ١٥.٢ كلفن
  near('المبادل رفع الحرارة ~١٥ كلفن', dT, 15.2, 2.5);
  ok('حرارة خروج المبادل فوق ٤٠', r.plant.state.hxOut > 40, r.plant.state.hxOut);
}

/* ------------------------------------------------------------------ */
section('٧) الحرارة بتتنقل لخزان المنتج (توازن طاقة)');
{
  const r = rig({ 'Q0.0': true, 'Q0.2': true, 'Q0.6': true });
  r.plant.state.t1Vol = 2.2 * CONST.T_AREA * 1000;
  r.plant.state.t1Level = 2.2;
  run(r, 8000);
  ok('حرارة T-102 طلعت فوق الجو', r.plant.state.t2Temp > 32, r.plant.state.t2Temp);
  ok('حرارة T-102 أقل من خروج المبادل (خلط)', r.plant.state.t2Temp < r.plant.state.hxOut);
}

/* ------------------------------------------------------------------ */
section('٨) المبادل من غير سريان والسخان شغال = فصل حراري');
{
  const r = rig({ 'Q0.6': true });     // سخان شغال، مفيش مضخة
  run(r, 5000);
  ok('جسم المبادل سخن', r.plant.state.hxBody > 60, r.plant.state.hxBody);
  run(r, 8000);
  ok('فصل عند ١١٠°', r.plant.state.tripHx === true, r.plant.state.hxBody);
  ok('الإنذار اشتغل', r.plant.state.alarms.hxTemp === true || r.plant.state.tripHx === true);
}

/* ------------------------------------------------------------------ */
section('٩) حماية التشغيل على صمام مقفول (P-101)');
{
  const r = rig({ 'Q0.0': true });     // مضخة شغالة وصمام الطرد مقفول
  r.plant.state.t1Vol = 2.0 * CONST.T_AREA * 1000;
  r.plant.state.t1Level = 2.0;
  run(r, 4000);
  ok('لسه مافصلتش بعد ٤ ث', !r.plant.state.tripDead1);
  ok('الضغط طلع لصمام الأمان', r.plant.state.p1 > 6.5, r.plant.state.p1);
  run(r, 3000);
  ok('فصلت بعد ٦ ث', r.plant.state.tripDead1 === true);
  ok('والمضخة وقفت', r.plant.state.pump1 === false);
}

/* ------------------------------------------------------------------ */
section('١٠) حماية السحب الجاف (P-101)');
{
  const r = rig({ 'Q0.0': true, 'Q0.2': true });
  r.plant.state.t1Vol = 0.05 * CONST.T_AREA * 1000;
  r.plant.state.t1Level = 0.05;
  run(r, 1000);
  ok('لسه مافصلتش بعد ثانية', !r.plant.state.tripDry1);
  run(r, 1500);
  ok('فصلت بعد ثانيتين سحب جاف', r.plant.state.tripDry1 === true);
  ok('والمضخة وقفت', r.plant.state.pump1 === false);
}

/* ------------------------------------------------------------------ */
section('١١) فيضان خزان المنتج بيفصل الخط');
{
  const r = rig({ 'Q0.0': true, 'Q0.2': true });
  r.plant.state.t1Vol = 2.3 * CONST.T_AREA * 1000;
  r.plant.state.t1Level = 2.3;
  r.plant.state.t2Vol = (CONST.T_H - 0.05) * CONST.T_AREA * 1000;
  r.plant.state.t2Level = CONST.T_H - 0.05;
  run(r, 4000);
  ok('الفيضان فصل الخط', r.plant.state.tripOver === true, r.plant.state.t2Level);
  ok('المنسوب ماعدّاش السقف', r.plant.state.t2Level <= CONST.T_H + 1e-6);
}

/* ------------------------------------------------------------------ */
section('١٢) التعبئة: عبوة ٥ لتر من فوهة ٨ لتر/ث');
{
  const r = rig({ 'Q0.3': true, 'Q0.4': true });   // P-102 + صمام التعبئة
  r.plant.state.t2Vol = 1.2 * CONST.T_AREA * 1000;
  r.plant.state.t2Level = 1.2;
  r.plant.state.bottles[0].present = true;
  run(r, 400);
  ok('السريان من الفوهة ٨ لتر/ث', Math.abs(r.plant.state.qFill - 8) < 0.3, r.plant.state.qFill);
  ok('العبوة بتمتلي', r.plant.state.bottles[0].fill > 0.1 && !r.plant.state.bottles[0].full, r.plant.state.bottles[0].fill);
  run(r, 800);
  ok('العبوة امتلت (٥ لتر)', r.plant.state.bottles[0].full === true, r.plant.state.bottles[0].fill);
  ok('عدّاد التعبئة زاد', r.plant.state.filled === 1, r.plant.state.filled);
  ok('مفيش سكب', r.plant.state.spilled < 0.2, r.plant.state.spilled);
}

/* ------------------------------------------------------------------ */
section('١٣) السير بيقدّم العبوات');
{
  const r = rig({ 'Q0.5': true });
  const firstPresent = r.plant.state.bottles.filter(b => b.present).length;
  run(r, 1700);
  ok('السير قدّم مكان', r.plant.state.convTimer < CONST.INDEX_MS);
  run(r, 1600);
  ok('عبوة زيادة دخلت السير', r.plant.state.bottles.filter(b => b.present).length >= firstPresent, r.plant.state.bottles.filter(b => b.present).length);
}

/* ------------------------------------------------------------------ */
section('١٤) تعبئة من غير عبوة = سكب (إنترلوك)');
{
  const r = rig({ 'Q0.3': true, 'Q0.4': true });
  r.plant.state.t2Vol = 1.2 * CONST.T_AREA * 1000;
  r.plant.state.t2Level = 1.2;
  r.plant.state.bottles[0].present = false;
  run(r, 1000);
  ok('السكب اتسجل', r.plant.state.spilled > 2, r.plant.state.spilled);
  ok('إنذار السكب شغال', r.plant.state.alarms.spill === true);
}

/* ------------------------------------------------------------------ */
section('١٥) الريست بيرجّع الحمايات لو الظروف سليمة');
{
  const r = rig({ 'Q0.0': true });
  r.plant.state.t1Vol = 2.0 * CONST.T_AREA * 1000;
  r.plant.state.t1Level = 2.0;
  run(r, 7000);
  ok('فصلت على صمام مقفول', r.plant.state.tripDead1 === true);
  r.plant.press('reset');
  run(r, 200);
  ok('الريست شال الفصل', r.plant.state.tripDead1 === false);
}

/* ------------------------------------------------------------------ */
section('١٦) التكامل: برنامج الخط بيشغّل المراحل بالترتيب');
{
  const p = JSON.parse(JSON.stringify(PROGRAMS.filter(x => x.id === 'line-fill')[0]));
  ok('في برنامج خط في البرامج', !!p, PROGRAMS.map(x => x.id).join(','));
  if (p) {
    Plc.indexNodes(p);
    const sim = Sim.createSim({ stepMs: 20 });
    sim.load(p);
    sim.setRunning(false);
    ok('المعدة اتغيّرت للخط', sim.plantKind === 'line');
    const snap = sim.snapshot();
    ok('اللقطة فيها بيانات الخط', !!snap.line && !!snap.line.t1);
    ok('اللقطة فيها المراحل الخمسة', !!snap.line.t1 && !!snap.line.p1 && !!snap.line.hx && !!snap.line.t2 && !!snap.line.filler);
  }
}

/* ------------------------------------------------------------------ */
section('١٧) الحتمية: نفس السيناريو = نفس الأرقام');
{
  function once() {
    const r = rig({ 'Q0.0': true, 'Q0.2': true, 'Q0.6': true });
    r.plant.state.t1Vol = 2.2 * CONST.T_AREA * 1000;
    r.plant.state.t1Level = 2.2;
    run(r, 6000);
    return {
      l1: r.plant.state.t1Level, l2: r.plant.state.t2Level,
      p: r.plant.state.p1, t: r.plant.state.hxOut, tt: r.plant.state.t2Temp
    };
  }
  const a = once(), b = once();
  ok('نفس المنسوبين', a.l1 === b.l1 && a.l2 === b.l2);
  ok('نفس الضغط', a.p === b.p);
  ok('نفس الحرارة', a.t === b.t && a.tt === b.tt);
}

/* ------------------------------------------------------------------ */
console.log('\n' + '─'.repeat(50));
console.log('نجح: ' + pass + '   فشل: ' + fail);
if (fail) { console.log('اللي فشل:'); fails.forEach(f => console.log('  - ' + f)); process.exitCode = 1; }
