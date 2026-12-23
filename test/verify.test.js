/* اختبارات المحقق — لازم يحكم على السلوك، مش على شكل الكود */
'use strict';

const Plc = require('../engine.js');
const V = require('../verify.js');
const PROGRAMS = require('../programs.js');
const PROJECTS = require('../projects.js');

let pass = 0, fail = 0;
const fails = [];
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; fails.push(name); console.log('  ✗ ' + name + (extra ? '  → ' + JSON.stringify(extra) : '')); }
}
function section(t) { console.log('\n' + t); }

function prog(id) {
  const p = JSON.parse(JSON.stringify(PROGRAMS.filter(x => x.id === id)[0]));
  Plc.indexNodes(p);
  return p;
}
const proj = id => PROJECTS.filter(p => p.id === id)[0];

/* ------------------------------------------------------------------ */
section('١) البرامج الصح بتعدّي');
{
  const a = V.run(prog('motor-start-stop'), proj('proj-motor'));
  ok('مشروع الموتور: كله ناجح', a.ok, { passed: a.passed, total: a.total });
  ok('عدد الفحوصات معقول', a.total >= 8, a.total);

  const b = V.run(prog('ctu-batch'), proj('proj-counter'));
  ok('مشروع العدّاد: كله ناجح', b.ok, { passed: b.passed, total: b.total });
}

/* ------------------------------------------------------------------ */
section('٢) برنامج من غير قفل ذاتي بيفشل في المكان الصح');
{
  const p = prog('motor-start-stop');
  // نشيل التفريع المتوازي اللي فيه القفل الذاتي
  p.rungs[0].nodes = p.rungs[0].nodes.filter(n => n.kind !== 'group');
  const r = V.run(p, proj('proj-motor'));
  ok('المحقق رفض البرنامج', !r.ok, { passed: r.passed, total: r.total });
  const titles = r.checks.filter(c => !c.ok).map(c => c.title).join(' | ');
  ok('الفشل في فحوصات القفل الذاتي/الإيقاف', /قفل ذاتي|يفضل واقف/.test(titles), titles);
}

/* ------------------------------------------------------------------ */
section('٣) برنامج بـ SET بدل الملف بيفشل في الأوفرلود');
{
  const p = prog('set-reset');
  const r = V.run(p, proj('proj-motor'));
  ok('SET مابيعدّيش اختبار الأوفرلود', !r.ok);
  const titles = r.checks.filter(c => !c.ok).map(c => c.title).join(' | ');
  ok('والسبب مكتوب بالعربي', titles.length > 0, titles);
}

/* ------------------------------------------------------------------ */
section('٤) فحص ثابت: برنامج فيه عنوان غلط');
{
  const bad = { id: 'x', name: 'x', rungs: [{ id: 'r1', comment: '', nodes: [{ id: 'n1', kind: 'contact', addr: 'I9.9', type: 'NO' }], out: { id: 'o1', kind: 'coil', addr: 'Q0.0' } }] };
  const r = V.run(bad, proj('proj-motor'));
  const st = r.checks.filter(c => c.id === 'static:valid')[0];
  ok('العنوان الغلط اتكشف قبل التشغيل', st && st.ok === false);
}

/* ------------------------------------------------------------------ */
section('٥) الحتمية: نفس البرنامج = نفس النتيجة');
{
  const p = prog('ctu-batch');
  const a = V.run(p, proj('proj-counter'));
  const b = V.run(p, proj('proj-counter'));
  ok('نفس عدد النجاح', a.passed === b.passed);
  ok('نفس ترتيب الفحوصات ونتايجها',
    JSON.stringify(a.checks.map(c => [c.id, c.ok])) === JSON.stringify(b.checks.map(c => [c.id, c.ok])));
}

/* ------------------------------------------------------------------ */
section('٦) سيناريو مكتوب بالإيد');
{
  const p = prog('motor-start-stop');
  const sc = {
    id: 's', title: 's', duration: 1000,
    steps: [
      { at: 100, press: 'start' },
      { at: 300, release: 'start' },
      { at: 600, expect: [{ addr: 'Q0.0', eq: true, msg: 'شغال' }] }
    ]
  };
  const r = V.runScenario(p, sc);
  ok('فحص واحد ونجح', r.length === 1 && r[0].ok === true, r);
}

/* ------------------------------------------------------------------ */
console.log('\n' + '─'.repeat(50));
console.log('نجح: ' + pass + '   فشل: ' + fail);
if (fail) { console.log('اللي فشل:\n  - ' + fails.join('\n  - ')); process.exit(1); }
