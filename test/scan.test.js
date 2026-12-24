/* اختبارات الدورة الحقيقية: صورة المدخلات، صورة المخرجات، الحواف، CTD، OSF
 *
 * الاختبارات دي بتثبت اللي بيتميّز بيه المحرك عن أي «لعبة»: البرنامج بيقرا من
 * صورة المدخلات اللي اتقفلت في أول الدورة، وبيكتب في صورة المخرجات اللي بتنزل
 * على المخارج الفيزيائية مرة واحدة في آخر الدورة.
 */
'use strict';

const Plc = require('../engine.js');
const PROGRAMS = require('../programs.js');

let pass = 0, fail = 0;
const fails = [];
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; fails.push(name); console.log('  ✗ ' + name + (extra ? '  → ' + JSON.stringify(extra) : '')); }
}
function eq(name, actual, expected) {
  const same = JSON.stringify(actual) === JSON.stringify(expected);
  ok(name, same, same ? null : { actual, expected });
}
function section(t) { console.log('\n' + t); }

let seq = 0;
const c = (addr, type) => ({ id: 'c' + (++seq), kind: 'contact', addr, type: type || 'NO' });
const edge = (addr, type) => ({ id: 'e' + (++seq), kind: 'edge', addr, type });
const grp = (b) => ({ id: 'g' + (++seq), kind: 'group', branches: b });
const out = (kind, addr, preset) => ({ id: 'o' + (++seq), kind, addr, preset });

function eng(rungs) {
  const e = new Plc.Engine({ scanMs: 20 });
  e.load({ rungs });
  return e;
}
function prog(id) {
  const p = JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === id)[0]));
  Plc.indexNodes(p);
  const errs = Plc.validate(p);
  if (errs.length) throw new Error('برنامج مش سليم: ' + errs.join(' | '));
  return p;
}

/* ------------------------------------------------------------------ */
section('١) صورة المدخلات: البرنامج بيقرا صورة، مش الطرف الفيزيائي');
{
  const e = eng([{ id: 'r1', nodes: [c('I0.0')], out: out('coil', 'Q0.0') }]);
  e.bits.I[0] = 1;                       // الماكينة ضغطت الزرار
  eq('المدخل الفيزيائي اتغيّر، لكن البرنامج لسه شايف الصورة القديمة', e.getBit('I0.0'), false);
  e.scan(20);
  eq('بعد أول دورة الصورة اتحدّثت والبرنامج شاف المدخل', e.getBit('I0.0'), true);

  // تغيير المدخل في نص الدورة مايوصلش للرنقات اللي بعدها في نفس الدورة
  const e2 = eng([
    { id: 'r1', nodes: [c('M9')], out: out('coil', 'M10') },
    { id: 'r2', nodes: [c('I0.0')], out: out('coil', 'Q0.1') }
  ]);
  const orig = e2._evalSeries;
  let injected = false;
  e2._evalSeries = function (nodes, power, live) {
    if (!injected && nodes && nodes[0] && nodes[0].addr === 'I0.0') { injected = true; e2.forceInput('I0.0', 1); }
    return orig.call(this, nodes, power, live);
  };
  e2.scan(20);
  eq('مدخل اتغيّر في نص الدورة ماوصلش لنفس الدورة', e2.getBit('Q0.1'), false);
  e2.scan(20);
  eq('وصل في الدورة اللي بعدها', e2.getBit('Q0.1'), true);
}

section('٢) صورة المخرجات: الماكينة بتشوف المخرج بعد نهاية الدورة بس');
{
  const e = eng([{ id: 'r1', nodes: [c('I0.0')], out: out('coil', 'Q0.0') }]);
  e.forceInput('I0.0', 1);
  let atWrite = null;
  const orig = e._applyOutput;
  e._applyOutput = function (o, p, dt, live) {
    const r = orig.call(this, o, p, dt, live);
    atWrite = { image: !!this.images.Q[0], physical: !!this.bits.Q[0] };
    return r;
  };
  e.scan(20);
  eq('لحظة كتابة الملف: الصورة اتكتبت', atWrite.image, true);
  eq('لحظة كتابة الملف: المخرج الفيزيائي لسه زي ما هو', atWrite.physical, false);
  eq('بعد نهاية الدورة: المخرج الفيزيائي اتحدّث', e.outputBit('Q0.0'), true);

  // الرنق اللي بعده بيشوف القيمة الجديدة في نفس الدورة (سلوك PLC حقيقي)
  const e2 = eng([
    { id: 'r1', nodes: [c('I0.0')], out: out('coil', 'Q0.0') },
    { id: 'r2', nodes: [c('Q0.0')], out: out('coil', 'Q0.1') }
  ]);
  e2.forceInput('I0.0', 1);
  e2.scan(20);
  eq('الرنق التاني شاف Q0.0 اللي الرنق الأول كتبه في نفس الدورة', e2.getBit('Q0.1'), true);
}

section('٣) تلامس الحافة P و N');
{
  const e = eng([{ id: 'r1', nodes: [edge('I0.0', 'P')], out: out('coil', 'Q0.1') }]);
  e.forceInput('I0.0', 1);
  e.scan(20);
  const p1 = e.getBit('Q0.1');
  e.scan(20);
  const p2 = e.getBit('Q0.1');
  eq('P بيدّي كهربا في أول دورة بعد ما البت يصحى', p1, true);
  eq('P مابيدّيش تاني والبتب لسه شغال', p2, false);

  const e2 = eng([{ id: 'r1', nodes: [edge('I0.0', 'N')], out: out('coil', 'Q0.1') }]);
  e2.forceInput('I0.0', 1);
  e2.scan(20); e2.scan(20);
  eq('N مابيدّيش والبتب شغال', e2.getBit('Q0.1'), false);
  e2.forceInput('I0.0', 0);
  e2.scan(20);
  const n1 = e2.getBit('Q0.1');
  e2.scan(20);
  eq('N بيدّي في أول دورة بعد ما البت ينام', n1, true);
  eq('N مابيدّيش تاني', e2.getBit('Q0.1'), false);

  // برنامج الحواف الجاهز
  const e3 = new Plc.Engine({ scanMs: 20 });
  e3.load(prog('edges'));
  e3.forceInput('I0.0', 1); e3.scan(20);
  eq('برنامج P/N: اللمبة نوّرت والزرار ماسك', e3.getBit('Q0.1'), true);
  e3.scan(20); e3.scan(20);
  eq('برنامج P/N: اللمبة لسه نوّرة طول ما هو ماسك', e3.getBit('Q0.1'), true);
  e3.forceInput('I0.0', 0); e3.scan(20);
  eq('برنامج P/N: سيبت الزرار → اللمبة طفت', e3.getBit('Q0.1'), false);
}

section('٤) OSF — نبضة على الحافة الهابطة');
{
  const e = eng([{ id: 'r1', nodes: [c('I0.0')], out: out('OSF', 'M5') }]);
  e.forceInput('I0.0', 1); e.scan(20); e.scan(20);
  eq('OSF مابيدّيش والبتب شغال', e.getBit('M5'), false);
  e.forceInput('I0.0', 0); e.scan(20);
  const f1 = e.getBit('M5');
  e.scan(20);
  eq('OSF بيدّي دورة واحدة بعد ما البت ينام', [f1, e.getBit('M5')], [true, false]);
}

section('٥) العدّاد التنازلي CTD');
{
  const e = eng([
    { id: 'r1', nodes: [c('I0.3')], out: out('CTD', 'C1', 3) },
    { id: 'r2', nodes: [c('C1.DN')], out: out('coil', 'Q0.1') }
  ]);
  eq('CTD بيبدأ محمّل بالـ preset', e.counters.C1.acc, 3);
  eq('CTD مش واصل الصفر في الأول', e.getBit('C1.DN'), false);
  for (let i = 0; i < 3; i++) {
    e.forceInput('I0.3', 1); e.scan(20);
    e.forceInput('I0.3', 0); e.scan(20);
  }
  eq('CTD نزل لصفر بعد ٣ حواف صاعدة', e.counters.C1.acc, 0);
  eq('CTD .DN اشتغل واللمبة نوّرت', [e.getBit('C1.DN'), e.getBit('Q0.1')], [true, true]);
  e.forceInput('I0.3', 1); e.scan(20);
  eq('CTD بينزل تحت الصفر لو كمّلت (زي PLC حقيقي)', e.counters.C1.acc, -1);
  eq('CTD .DN فاضل شغال', e.getBit('C1.DN'), true);

  const e2 = eng([
    { id: 'r1', nodes: [c('I0.3')], out: out('CTD', 'C1', 2) },
    { id: 'r2', nodes: [c('I0.4')], out: out('RES', 'C1') }
  ]);
  e2.forceInput('I0.3', 1); e2.scan(20); e2.forceInput('I0.3', 0); e2.scan(20);
  e2.forceInput('I0.4', 1); e2.scan(20);
  eq('RES بيرجّع CTD للـ preset', e2.counters.C1.acc, 2);
}

section('٦) بتات المؤقت والعداد: T1.DN / T1.EN / T1.TT / C1.DN');
{
  const e = eng([{ id: 'r1', nodes: [c('I0.0')], out: out('TON', 'T1', 60) }]);
  e.forceInput('I0.0', 1); e.scan(20);
  eq('T1.EN شغال والمؤقت بيلف', [e.getBit('T1.EN'), e.getBit('T1.TT'), e.getBit('T1.DN')], [true, true, false]);
  e.scan(20); e.scan(20);
  eq('T1.TT طفى وT1.DN شغال بعد الـ preset', [e.getBit('T1.TT'), e.getBit('T1.DN')], [false, true]);
  e.forceInput('I0.0', 0); e.scan(20);
  eq('فصل التمكين: EN وTT وDN كلهم طفوا', [e.getBit('T1.EN'), e.getBit('T1.TT'), e.getBit('T1.DN')], [false, false, false]);
  eq('C1.EN عنوان مش موجود (العداد مالوش EN)', Plc.parseAddr('C1.EN'), null);
}

section('٧) برنامج العدّ التنازلي الجاهز');
{
  const e = new Plc.Engine({ scanMs: 20 });
  e.load(prog('countdown'));
  e.forceInput('I0.0', 1); e.scan(20); e.scan(20);
  e.forceInput('I0.0', 0); e.scan(20);
  eq('السير مشي', e.getBit('Q0.2'), true);
  for (let i = 0; i < 5; i++) {
    e.forceInput('I0.3', 1); e.scan(20);
    e.forceInput('I0.3', 0); e.scan(20);
  }
  eq('بعد ٥ قطع العدّاد وصل صفر والسير وقف واللمبة نوّرت',
    [e.counters.C1.acc, e.getBit('Q0.2'), e.getBit('Q0.1')], [0, false, true]);
}

console.log('\n' + '─'.repeat(50));
console.log('نجح: ' + pass + '   فشل: ' + fail);
if (fail) { console.log('اللي فشل: ' + fails.join(' | ')); process.exit(1); }
