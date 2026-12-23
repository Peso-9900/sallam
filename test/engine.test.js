/* اختبارات محرك التنفيذ — بتشتغل بـ node مباشرة، من غير متصفح */
'use strict';

const Plc = require('../engine.js');
const PROGRAMS = require('../programs.js');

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
function run(e, n, dt = 20) { for (let i = 0; i < n; i++) e.scan(dt); }
function in_(e, addr, v) { e.forceInput(addr, v); }
function q(e, addr) { return e.getBit(addr); }

/* ------------------------------------------------------------------ */
section('١) القفل الذاتي: تشغيل / إيقاف');
{
  const e = mk('motor-start-stop');
  eq('قبل أي حاجة الموتور واقف', q(e, 'Q0.0'), false);

  in_(e, 'I0.0', 1); run(e, 1); in_(e, 'I0.0', 0); run(e, 1);
  eq('دوس تشغيل مرة → الموتور شدّ', q(e, 'Q0.0'), true);

  run(e, 25);
  eq('سيبت الزرار ٢٥ دورة → الموتور لسه شغال (قفل ذاتي)', q(e, 'Q0.0'), true);

  in_(e, 'I0.1', 1); run(e, 1);
  eq('دوس إيقاف → الموتور فصل في نفس الدورة', q(e, 'Q0.0'), false);
  in_(e, 'I0.1', 0); run(e, 10);
  eq('سيبت الإيقاف → الموتور فضل واقف', q(e, 'Q0.0'), false);

  in_(e, 'I0.0', 1); run(e, 1); in_(e, 'I0.0', 0); run(e, 1);
  eq('تشغيل تاني شغال', q(e, 'Q0.0'), true);
  in_(e, 'I0.2', 1); run(e, 1);
  eq('الأوفرلود فصل → الموتور وقع', q(e, 'Q0.0'), false);
  in_(e, 'I0.2', 0); run(e, 5);
  eq('الأوفرلود رجع سليم لوحده من غير تشغيل → مش هيقوم', q(e, 'Q0.0'), false);
  in_(e, 'I0.0', 1); run(e, 1); in_(e, 'I0.0', 0); run(e, 1);
  eq('تشغيل بعد رجوع الأوفرلود → قام', q(e, 'Q0.0'), true);
}

/* ------------------------------------------------------------------ */
section('٢) مؤقت TON: تأخير ٣ ثواني');
{
  const e = mk('ton-delay');
  in_(e, 'I0.0', 1); run(e, 1); in_(e, 'I0.0', 0);
  eq('الموتور شغال', q(e, 'Q0.0'), true);
  eq('اللمبة لسه مطفيّة في أول دورة', q(e, 'Q0.1'), false);

  run(e, 147); // 1 + 147 = 148 دورة = 2960ms
  eq('بعد 2.96 ثانية: لسه مطفيّة', q(e, 'Q0.1'), false);
  run(e, 2); // 150 دورة = 3000ms
  eq('بعد 3.0 ثانية: نوّرت', q(e, 'Q0.1'), true);
  eq('مؤقت T1 وصل .DN', e.timers['T1'].dn, true);

  run(e, 50);
  eq('فضلت نوّرة', q(e, 'Q0.1'), true);

  in_(e, 'I0.1', 1); run(e, 1); in_(e, 'I0.1', 0); run(e, 1);
  eq('إيقاف → الموتور فصل', q(e, 'Q0.0'), false);
  eq('اللمبة طفت مع المؤقت', q(e, 'Q0.1'), false);
  eq('عداد المؤقت رجع صفر', e.timers['T1'].acc, 0);
}

section('٢ب) TON بيفقد التمكين قبل الـ preset → يصفّر (الحالة الحرجة)');
{
  const e = mk('ton-delay');
  in_(e, 'I0.0', 1); run(e, 1); in_(e, 'I0.0', 0);
  run(e, 99); // 1 + 99 = 100 دورة = 2000ms
  ok('العداد وصل 2000ms', e.timers['T1'].acc === 2000, { acc: e.timers['T1'].acc });
  eq('لسه مش .DN', e.timers['T1'].dn, false);

  in_(e, 'I0.1', 1); run(e, 1); in_(e, 'I0.1', 0); run(e, 1);
  eq('فصل التمكين → العداد صفر', e.timers['T1'].acc, 0);
  eq('و .DN فضل مطفي', e.timers['T1'].dn, false);

  // تشغيل تاني: لازم يعدّ من الأول، مش يكمّل من 2000
  in_(e, 'I0.0', 1); run(e, 1); in_(e, 'I0.0', 0);
  run(e, 100);
  eq('تشغيل تاني وبعد 2 ثانية: لسه مطفيّة', q(e, 'Q0.1'), false);
  run(e, 51);
  eq('وبعد 3 ثواني كاملة: نوّرت', q(e, 'Q0.1'), true);
}

/* ------------------------------------------------------------------ */
section('٣) عداد CTU: عدّ على الحافة الصاعدة');
{
  const e = mk('ctu-batch');
  eq('العداد صفر', e.counters['C1'].acc, 0);

  // القطعة بتعدّي: الحساس بيفضل شايفها كذا دورة
  in_(e, 'I0.3', 1); run(e, 5);
  eq('حساس شايف ٥ دورات → عدّة واحدة بس', e.counters['C1'].acc, 1);
  run(e, 5);
  eq('فضل شايف → مفيش عدّ زيادة', e.counters['C1'].acc, 1);
  in_(e, 'I0.3', 0); run(e, 3);
  eq('القطعة عدّت → لسه ١', e.counters['C1'].acc, 1);

  for (let i = 0; i < 3; i++) { in_(e, 'I0.3', 1); run(e, 2); in_(e, 'I0.3', 0); run(e, 2); }
  eq('٤ قطع → ٤', e.counters['C1'].acc, 4);
  eq('لسه مش .DN (الحد ٥)', e.counters['C1'].dn, false);

  in_(e, 'I0.3', 1); run(e, 2); in_(e, 'I0.3', 0); run(e, 2);
  eq('القطعة الخامسة → ٥', e.counters['C1'].acc, 5);
  eq('وصل للحد → .DN', e.counters['C1'].dn, true);
  eq('اللمبة نوّرت', q(e, 'Q0.1'), true);

  in_(e, 'I0.3', 1); run(e, 3); in_(e, 'I0.3', 0); run(e, 2);
  eq('قطعة زيادة → ٦', e.counters['C1'].acc, 6);
  eq('.DN فضل شغال', e.counters['C1'].dn, true);
}

section('٣ب) السير بيقف لوحده عند الحد + إعادة الضبط');
{
  const e = mk('ctu-batch');
  in_(e, 'I0.0', 1); run(e, 1); in_(e, 'I0.0', 0); run(e, 1);
  eq('دوس تشغيل → السير ماشي', q(e, 'Q0.2'), true);
  for (let i = 0; i < 5; i++) { in_(e, 'I0.3', 1); run(e, 2); in_(e, 'I0.3', 0); run(e, 2); }
  eq('بعد ٥ قطع → السير وقف لوحده', q(e, 'Q0.2'), false);
  eq('والقفل الذاتي اتفك (مش هيرجع لوحده)', q(e, 'Q0.2'), false);

  in_(e, 'I0.4', 1); run(e, 1); in_(e, 'I0.4', 0); run(e, 1);
  eq('إعادة الضبط → العداد صفر', e.counters['C1'].acc, 0);
  eq('و .DN اتفك', e.counters['C1'].dn, false);
  eq('اللمبة طفت', q(e, 'Q0.1'), false);

  in_(e, 'I0.0', 1); run(e, 1); in_(e, 'I0.0', 0); run(e, 1);
  eq('تشغيل تاني → السير مشي', q(e, 'Q0.2'), true);
}

section('٣ج) الريست والحساس لسه شايف: مفيش عدّة كاذبة');
{
  const e = mk('ctu-batch');
  in_(e, 'I0.3', 1); run(e, 4);
  eq('عدّ ١', e.counters['C1'].acc, 1);
  in_(e, 'I0.4', 1); run(e, 1);
  eq('ريست والحساس لسه شايف → صفر', e.counters['C1'].acc, 0);
  run(e, 5);
  eq('فضل شايف → مفيش عدّة جديدة', e.counters['C1'].acc, 0);
  in_(e, 'I0.4', 0); run(e, 2);
  eq('لسه شايف بعد الريست → لسه صفر', e.counters['C1'].acc, 0);
  in_(e, 'I0.3', 0); run(e, 2);
  in_(e, 'I0.3', 1); run(e, 2);
  eq('قطعة جديدة → ١', e.counters['C1'].acc, 1);
}

/* ------------------------------------------------------------------ */
section('٤) مؤقت TOF: بيفضل شغال بعد الفصل');
{
  const e = mk('tof-fan');
  in_(e, 'I0.0', 1); run(e, 1); in_(e, 'I0.0', 0); run(e, 1);
  eq('الموتور شغال', q(e, 'Q0.0'), true);
  eq('المروحة شغالة فورًا', q(e, 'Q0.3'), true);
  eq('مؤقت T2 .DN', e.timers['T2'].dn, true);

  in_(e, 'I0.1', 1); run(e, 1); in_(e, 'I0.1', 0);
  eq('إيقاف → الموتور وقف', q(e, 'Q0.0'), false);
  eq('المروحة لسه شغالة', q(e, 'Q0.3'), true);

  run(e, 248); // ~4960ms
  eq('بعد 4.96 ثانية: المروحة لسه شغالة', q(e, 'Q0.3'), true);
  run(e, 3);
  eq('بعد 5 ثواني: المروحة وقفت', q(e, 'Q0.3'), false);

  // إعادة التشغيل قبل ما المؤقت يخلص بتصفّره
  in_(e, 'I0.0', 1); run(e, 1); in_(e, 'I0.0', 0);
  run(e, 100);
  in_(e, 'I0.1', 1); run(e, 1); in_(e, 'I0.1', 0);
  run(e, 100); // 2 ثانية من الـ 5
  in_(e, 'I0.0', 1); run(e, 1); in_(e, 'I0.0', 0); run(e, 1);
  eq('تشغيل تاني → المؤقت صفر والمروحة شغالة', e.timers['T2'].acc, 0);
  eq('المروحة شغالة', q(e, 'Q0.3'), true);
}

/* ------------------------------------------------------------------ */
section('٥) SET / RESET');
{
  const e = mk('set-reset');
  in_(e, 'I0.0', 1); run(e, 1); in_(e, 'I0.0', 0); run(e, 20);
  eq('SET ثبّت الموتور بعد ما الزرار اتفك', q(e, 'Q0.0'), true);
  in_(e, 'I0.1', 1); run(e, 1); in_(e, 'I0.1', 0); run(e, 20);
  eq('RESET شاله', q(e, 'Q0.0'), false);
  in_(e, 'I0.0', 1); in_(e, 'I0.1', 1); run(e, 1);
  eq('الاتنين مع بعض: RESET بياخد الأولوية (تحت)', q(e, 'Q0.0'), false);
}

/* ------------------------------------------------------------------ */
section('٦) تفريع متوازي (OR) وتلامس NC');
{
  const p = {
    id: 'test-or', name: 'test', rungs: [
      { id: 'r1', comment: '', nodes: [
        { id: 'g1', kind: 'group', branches: [
          [{ id: 'a', kind: 'contact', addr: 'I0.0', type: 'NO' }],
          [{ id: 'b', kind: 'contact', addr: 'I0.1', type: 'NO' }]
        ] },
        { id: 'd', kind: 'contact', addr: 'I0.3', type: 'NO' }
      ], out: { id: 'o1', kind: 'coil', addr: 'Q0.0' } },
      { id: 'r2', comment: '', nodes: [
        { id: 'e', kind: 'contact', addr: 'I0.2', type: 'NC' }
      ], out: { id: 'o2', kind: 'coil', addr: 'Q0.1' } }
    ]
  };
  Plc.indexNodes(p);
  const e = new Plc.Engine({ scanMs: 20 });
  e.load(p);
  eq('كله صفر → مفيش خرج', q(e, 'Q0.0'), false);
  in_(e, 'I0.0', 1); in_(e, 'I0.3', 1); run(e, 1);
  eq('الفرع الأول + التلامس اللي بعده → خرج', q(e, 'Q0.0'), true);
  in_(e, 'I0.0', 0); run(e, 1);
  eq('الفرع الأول اتفصل → خرج فصل', q(e, 'Q0.0'), false);
  in_(e, 'I0.1', 1); run(e, 1);
  eq('الفرع التاني لوحده كفاية', q(e, 'Q0.0'), true);
  in_(e, 'I0.1', 0); run(e, 1);
  eq('رجع فصل', q(e, 'Q0.0'), false);
  in_(e, 'I0.3', 0); in_(e, 'I0.0', 1); run(e, 1);
  eq('التلامس اللي بعد التفريع لازم يكون مقفول كمان', q(e, 'Q0.0'), false);

  eq('NC والمدخل صفر → الخرج شغال', q(e, 'Q0.1'), true);
  in_(e, 'I0.2', 1); run(e, 1);
  eq('NC بيفتح لما المدخل يبقى ١ → مفيش خرج', q(e, 'Q0.1'), false);
  in_(e, 'I0.2', 0); run(e, 1);
  eq('NC مقفول تاني → خرج', q(e, 'Q0.1'), true);
}

/* ------------------------------------------------------------------ */
section('٧) لقطة المدخلات: التغيير أثناء الدورة ميأثرش على نفس الدورة');
{
  const p = {
    id: 'test-latch', name: 'test', rungs: [
      { id: 'r1', comment: '', nodes: [
        { id: 'g1', kind: 'group', branches: [
          [{ id: 'a', kind: 'contact', addr: 'I0.0', type: 'NO' }],
          [{ id: 'b', kind: 'contact', addr: 'Q0.0', type: 'NO' }]
        ] },
        { id: 'c', kind: 'contact', addr: 'I0.1', type: 'NC' }
      ], out: { id: 'o1', kind: 'coil', addr: 'Q0.0' } }
    ]
  };
  Plc.indexNodes(p);
  const e = new Plc.Engine({ scanMs: 20 });
  e.load(p);
  in_(e, 'I0.0', 1); run(e, 1); in_(e, 'I0.0', 0); run(e, 1);
  eq('قفل ذاتي بـ Q0.0 كتلامس', q(e, 'Q0.0'), true);
}

/* ------------------------------------------------------------------ */
section('٨) التحقق من البرامج');
{
  eq('كل البرامج المرفقة سليمة', PROGRAMS.every(p => Plc.validate(JSON.parse(JSON.stringify(p))).length === 0), true);
  const bad = { rungs: [{ nodes: [{ id: 'x', kind: 'contact', addr: 'Z9.9', type: 'NO' }], out: { id: 'o', kind: 'coil', addr: 'I0.0' } }] };
  const errs = Plc.validate(bad);
  ok('عنوان غلط + كتابة على مدخل = أخطاء', errs.length >= 2, errs);
  eq('عناوين: I0.0 صح', !!Plc.parseAddr('I0.0'), true);
  eq('عناوين: M12 صح', !!Plc.parseAddr('M12'), true);
  eq('عناوين: T1 صح', !!Plc.parseAddr('T1'), true);
  eq('عناوين: I9.0 غلط', !!Plc.parseAddr('I9.0'), false);
  eq('عناوين: I0.8 غلط', !!Plc.parseAddr('I0.8'), false);
}

/* ------------------------------------------------------------------ */
section('٩) زمن الدورة');
{
  const e = mk('motor-start-stop');
  run(e, 1000);
  eq('١٠٠٠ دورة = ١٠٠٠ عدّ', e.scanCount, 1000);
  ok('زمن الحل أقل من ٢ مللي في الدورة', e.scanUs < 2000, { us: e.scanUs });
}

console.log('\n' + (fail === 0 ? '✅ كل الاختبارات نجحت' : '❌ فيه فشل') + ': ' + pass + ' نجح، ' + fail + ' فشل');
if (fail) { console.log(fails.join('\n')); process.exit(1); }
