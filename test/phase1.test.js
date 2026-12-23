/* اختبارات المرحلة ١ — الساعة الافتراضية، الـ Worker، التعليمات الحسابية، الشاشة
 * بتشتغل بـ node مباشرة (من غير متصفح). */
'use strict';

const Plc = require('../engine.js');
const PROGRAMS = require('../programs.js');
const Sim = require('../sim.js');

let pass = 0, fail = 0;
const fails = [];

function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; fails.push(name); console.log('  ✗ ' + name + (extra ? '  → ' + JSON.stringify(extra) : '')); }
}
function eq(name, actual, expected) { ok(name, actual === expected, { actual, expected }); }
function section(t) { console.log('\n' + t); }

function prog(id) {
  const p = JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === id)[0]));
  Plc.indexNodes(p);
  const errs = Plc.validate(p);
  if (errs.length) throw new Error('برنامج مش سليم: ' + errs.join(' | '));
  return p;
}
function mk(id, dt = 20) {
  const e = new Plc.Engine({ scanMs: dt });
  e.load(prog(id));
  return e;
}

/* ------------------------------------------------------------------ */
section('١) كلمات الذاكرة والعناوين');
{
  const e = new Plc.Engine({ scanMs: 20 });
  ok('MW0 عنوان صحيح', !!Plc.parseWord('MW0'));
  ok('mw12 بحروف صغيرة', !!Plc.parseWord('mw12'));
  ok('MW999 مش موجود', Plc.parseWord('MW999') === null);
  ok('M0 مش كلمة', Plc.parseWord('M0') === null);

  e.setWord('MW10', 42);
  eq('كتابة وقراءة كلمة', e.getWord('MW10'), 42);
  e.setWord('MW10', 1e12);
  eq('الكلمة بتتقصّ عند حد ٣٢ بت', e.getWord('MW10'), 2147483647);
  e.setWord('MW10', -1e12);
  eq('الحد السالب', e.getWord('MW10'), -2147483648);
  e.reset();
  eq('التصفير بيصفّر الكلمات', e.getWord('MW10'), 0);
}

/* ------------------------------------------------------------------ */
section('٢) التعليمات الحسابية: MOV / ADD / SUB / MUL / DIV');
{
  function mathProg(kind, a, b, dest = 'MW10') {
    return {
      id: 'm', name: 'm',
      rungs: [{ id: 'r1', comment: '', nodes: [{ id: 'n1', kind: 'contact', addr: 'I0.0', type: 'NO' }],
        out: { id: 'o1', kind: kind, addr: dest, a: a, b: b } }]
    };
  }
  function runMath(kind, a, b, seed) {
    const e = new Plc.Engine({ scanMs: 20 });
    e.load(mathProg(kind, a, b));
    if (seed) Object.keys(seed).forEach(k => e.setWord(k, seed[k]));
    e.forceInput('I0.0', 1);
    e.scan(20);
    return e.getWord('MW10');
  }

  eq('MOV رقم ثابت', runMath('MOV', 7), 7);
  eq('ADD ٣ + ٤', runMath('ADD', 3, 4), 7);
  eq('SUB ١٠ - ٣', runMath('SUB', 10, 3), 7);
  eq('MUL ٦ × ٧', runMath('MUL', 6, 7), 42);
  eq('DIV ٢٠ ÷ ٤', runMath('DIV', 20, 4), 5);
  eq('DIV بتقطع الكسر', runMath('DIV', 7, 2), 3);
  eq('ADD بيقرا من كلمة', runMath('ADD', 'MW1', 'MW2', { MW1: 10, MW2: 5 }), 15);
  eq('MOV من كلمة لكلمة', runMath('MOV', 'MW1', null, { MW1: 99 }), 99);

  // القسمة على صفر
  const e2 = new Plc.Engine({ scanMs: 20 });
  e2.load(mathProg('DIV', 10, 0));
  e2.forceInput('I0.0', 1);
  e2.scan(20);
  eq('القسمة على صفر = ٠', e2.getWord('MW10'), 0);
  eq('وفيها عدّاد للأخطاء', e2.divZero, 1);

  // التعليمات مابتشتغلش والرنق مقطوع
  const e3 = new Plc.Engine({ scanMs: 20 });
  e3.load(mathProg('MOV', 55));
  e3.forceInput('I0.0', 0);
  e3.scan(20);
  eq('رنق مقطوع = مفيش تنفيذ', e3.getWord('MW10'), 0);

  // قراءة بت كمعامل
  eq('بت مقفول = ١', runMath('MOV', 'I0.0'), 1);
}

/* ------------------------------------------------------------------ */
section('٣) المقارنة (CMP) جوه السلم');
{
  function cmpProg(op, b) {
    return {
      id: 'c', name: 'c',
      rungs: [{ id: 'r1', comment: '',
        nodes: [{ id: 'k1', kind: 'compare', a: 'MW10', op: op, b: b }],
        out: { id: 'o1', kind: 'coil', addr: 'Q0.0' } }]
    };
  }
  function runCmp(op, b, val) {
    const e = new Plc.Engine({ scanMs: 20 });
    e.load(cmpProg(op, b));
    e.setWord('MW10', val);
    e.scan(20);
    return e.getBit('Q0.0');
  }
  eq('٦ > ٥', runCmp('>', 5, 6), true);
  eq('٥ > ٥', runCmp('>', 5, 5), false);
  eq('٥ >= ٥', runCmp('>=', 5, 5), true);
  eq('٤ >= ٥', runCmp('>=', 5, 4), false);
  eq('٣ < ٥', runCmp('<', 5, 3), true);
  eq('٥ <= ٥', runCmp('<=', 5, 5), true);
  eq('٥ == ٥', runCmp('==', 5, 5), true);
  eq('٦ == ٥', runCmp('==', 5, 6), false);
  eq('٦ <> ٥', runCmp('<>', 5, 6), true);
  eq('٥ <> ٥', runCmp('<>', 5, 5), false);

  // مقارنة مع بت
  const e = new Plc.Engine({ scanMs: 20 });
  e.load({
    id: 'c2', name: 'c2',
    rungs: [{ id: 'r1', comment: '', nodes: [{ id: 'k1', kind: 'compare', a: 'I0.0', op: '==', b: 1 }],
      out: { id: 'o1', kind: 'coil', addr: 'Q0.1' } }]
  });
  e.forceInput('I0.0', 1);
  e.scan(20);
  eq('مقارنة بت بمدخل', e.getBit('Q0.1'), true);
}

/* ------------------------------------------------------------------ */
section('٤) برنامج الوزن: عدّ ← حساب ← مقارنة');
{
  const e = mk('arith-weight');
  eq('الوزن في الأول صفر', e.getWord('MW12'), 0);

  for (let i = 0; i < 5; i++) {
    e.forceInput('I0.3', 1); e.scan(20);
    e.forceInput('I0.3', 0); e.scan(20);
  }
  eq('العدّاد وصل ٥', e.counters.C1.acc, 5);
  eq('عدد القطع في MW10', e.getWord('MW10'), 5);
  eq('الوزن = ٥ × ٢٥٠٠', e.getWord('MW12'), 12500);
  eq('لمبة الوزن الزيادة نوّرت', e.getBit('Q0.1'), true);

  // إعادة الضبط بتصفّر العدّاد والكلمتين
  e.forceInput('I0.4', 1); e.scan(20); e.forceInput('I0.4', 0); e.scan(20);
  eq('العدّاد اتصفّر', e.counters.C1.acc, 0);
  eq('MW10 اتصفّرت', e.getWord('MW10'), 0);
  eq('MW12 اتصفّرت', e.getWord('MW12'), 0);
  eq('لمبة الوزن طفت', e.getBit('Q0.1'), false);
}

/* ------------------------------------------------------------------ */
section('٥) برنامج الشاشة: M20 / M21');
{
  const e = mk('hmi-panel');
  e.setBit('M20', true);
  e.scan(20);
  e.setBit('M20', false);
  e.scan(20);
  eq('تشغيل من الشاشة بيشد الكونتاكتور', e.getBit('Q0.0'), true);

  for (let i = 0; i < 100; i++) e.scan(20); // ٢ ثانية
  eq('مؤقت التسخين خلص', e.timers.T1.dn, true);
  eq('لمبة جاهز نوّرت', e.getBit('Q0.1'), true);

  e.setBit('M21', true);
  e.scan(20);
  eq('إيقاف من الشاشة بيفصل', e.getBit('Q0.0'), false);
}

/* ------------------------------------------------------------------ */
section('٦) الساعة الافتراضية');
{
  // نفس الزمن الافتراضي بأجزاء مختلفة = نفس النتيجة بالظبط
  function runChunks(chunks, speed) {
    const s = Sim.createSim({ stepMs: 20 });
    s.load(prog('ton-delay'));
    s.setSpeed(speed);
    s.plant.press('start');
    chunks.forEach(dt => s.tick(dt));
    return { scans: s.engine.scanCount, clock: s.engine.clockMs, t1: s.engine.timers.T1.acc };
  }

  // ١٠٠٠ مللي افتراضي، مرة على ٤ أجزاء ومرة على ١٠٠ جزء
  const a = runChunks([250, 250, 250, 250], 1);
  const b = runChunks(Array(100).fill(10), 1);
  eq('١٠٠٠ مللي = ٥٠ دورة', a.scans, 50);
  eq('نفس عدد الدورات لو اتقسمت ١٠٠ مرة', b.scans, a.scans);
  eq('نفس الزمن الافتراضي', b.clock, a.clock);
  eq('نفس قيمة المؤقت', b.t1, a.t1);
  eq('الزمن الافتراضي ١٠٠٠', a.clock, 1000);

  const fast = runChunks([200], 5);
  eq('سرعة ×٥: ٢٠٠ مللي حقيقي = ١٠٠٠ افتراضي', fast.scans, 50);
  eq('ونفس المؤقت', fast.t1, a.t1);

  // القفزة الكبيرة بتتقصّ عند ٢٥٠ مللي (حماية التاب في الخلفية)
  const jump = runChunks([1000], 1);
  eq('قفزة ١٠٠٠ مللي بتتقصّ لـ ٢٥٠', jump.clock, 240);

  // الإيقاف المؤقت
  const s2 = Sim.createSim({ stepMs: 20 });
  s2.load(prog('motor-start-stop'));
  s2.setRunning(false);
  s2.tick(5000);
  eq('الساعة واقفة = صفر دورات', s2.engine.scanCount, 0);

  // خطوة واحدة
  s2.stepOnce();
  eq('خطوة واحدة = دورة واحدة', s2.engine.scanCount, 1);
  eq('والزمن زاد ٢٠ مللي', s2.engine.clockMs, 20);

  // حماية من القفزة الكبيرة (تاب في الخلفية)
  const s3 = Sim.createSim({ stepMs: 20 });
  s3.load(prog('motor-start-stop'));
  s3.tick(60000);
  ok('القفزة الكبيرة مابتعلّقش المحرك', s3.engine.scanCount <= 400, { scans: s3.engine.scanCount });
}

/* ------------------------------------------------------------------ */
section('٧) صورة الحالة (snapshot)');
{
  const s = Sim.createSim({ stepMs: 20 });
  s.load(prog('arith-weight'));
  s.tick(200);
  const snap = s.snapshot();
  eq('الصورة فيها عدد الدورات', typeof snap.scanCount, 'number');
  eq('الصورة فيها الزمن الافتراضي', typeof snap.clockMs, 'number');
  ok('الصورة فيها بتات Q', Array.isArray(snap.Q) && snap.Q.length === 64);
  ok('الصورة فيها بتات M', Array.isArray(snap.M) && snap.M.length === 256);
  ok('الصورة فيها كلمات مستخدمة', 'MW10' in snap.words || 'MW12' in snap.words, snap.words);
  ok('الصورة فيها حالة الرنقات', Object.keys(snap.rungLive).length === 8, snap.rungLive);
  ok('الصورة فيها الماكينة', typeof snap.plant.rpm === 'number');
}

/* ------------------------------------------------------------------ */
section('٨) الشاشة بتكتب في العناوين');
{
  const s = Sim.createSim({ stepMs: 20 });
  s.load(prog('hmi-panel'));

  s.writeBit('M20', true);
  s.stepOnce();
  s.writeBit('M20', false);
  s.stepOnce();
  eq('كتابة في بت ذاكرة من الشاشة', s.engine.getBit('Q0.0'), true);

  // زرار مربوط بمدخل = زرار على اللوحة (بيمرّ على فلتر اللمسة)
  s.writeBit('I0.1', true);
  for (let i = 0; i < 5; i++) s.stepOnce();
  eq('كتابة في مدخل من الشاشة بتفصل', s.engine.getBit('Q0.0'), false);

  ok('كتابة في كلمة', s.writeWord('MW10', 77) && s.engine.getWord('MW10') === 77);
  ok('كتابة في عنوان غلط بترجع false', s.writeWord('MWX', 1) === false);
}

/* ------------------------------------------------------------------ */
section('٩) المؤقت الحافظ RTO وتصفيره RTR');
{
  const e = mk('rto-starts');
  e.forceInput('I0.0', 1); e.scan(20); e.forceInput('I0.0', 0);
  for (let i = 0; i < 200; i++) e.scan(20);
  // دورة التشغيل نفسها بتحسب ٢٠ مللي، فالمجموع ٢٠١ دورة = ٤٠٢٠
  eq('RTO جمع ٤ ثواني', e.timers.T3.acc, 4020);
  eq('لمبة الصيانة لسه مطفت', e.getBit('Q0.1'), false);

  e.forceInput('I0.1', 1); e.scan(20); e.forceInput('I0.1', 0); e.scan(20);
  eq('الموتور وقف', e.getBit('Q0.0'), false);
  eq('RTO حافظ القيمة بعد الوقفة', e.timers.T3.acc, 4020);

  e.forceInput('I0.0', 1); e.scan(20); e.forceInput('I0.0', 0);
  for (let i = 0; i < 200; i++) e.scan(20);
  eq('RTO كمّل لـ ٨ ثواني متراكمة', e.timers.T3.acc, 8000);
  eq('لمبة الصيانة نوّرت', e.getBit('Q0.1'), true);

  // التصفير والموتور واقف
  e.forceInput('I0.1', 1); e.scan(20); e.forceInput('I0.1', 0); e.scan(20);
  e.forceInput('I0.4', 1); e.scan(20); e.forceInput('I0.4', 0); e.scan(20);
  eq('RTR صفّر المؤقت الحافظ', e.timers.T3.acc, 0);
  eq('واللمبة طفت', e.getBit('Q0.1'), false);
  ok('والمؤقت بيفضل صفر طالما الموتور واقف', (function () {
    for (let i = 0; i < 50; i++) e.scan(20);
    return e.timers.T3.acc === 0;
  })());
}

/* ------------------------------------------------------------------ */
section('١٠) النبضة ONS');
{
  const e = mk('rto-starts');
  e.forceInput('I0.0', 1);
  for (let i = 0; i < 10; i++) e.scan(20);   // الزرار ماسك ١٠ دورات
  eq('ONS عدّ مرة واحدة بس مهما مسكت الزرار', e.counters.C2.acc, 1);
  eq('M3 رجعت صفر بعد دورة واحدة', e.getBit('M3'), false);
  eq('الموتور شغال', e.getBit('Q0.0'), true);

  e.forceInput('I0.0', 0); e.scan(20);
  e.forceInput('I0.1', 1); e.scan(20); e.forceInput('I0.1', 0); e.scan(20);
  e.forceInput('I0.0', 1); e.scan(20); e.forceInput('I0.0', 0);
  eq('ONS عدّ التشغيل التاني', e.counters.C2.acc, 2);
}

/* ------------------------------------------------------------------ */
console.log('\n' + '─'.repeat(50));
console.log('نجح: ' + pass + '   فشل: ' + fail);
if (fail) { console.log('اللي فشل:\n  - ' + fails.join('\n  - ')); process.exit(1); }
