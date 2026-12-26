/* اختبارات ضوضاء الحساس: القراءة بتتذبذب بمقدار مضبوط، والمتوسط بيرجع للمنسوب الحقيقي */
'use strict';
const PlcSim = require('../sim.js');
const PROGRAMS = require('../programs-v68.js');
const Verify = require('../verify.js');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}
function section(t) { console.log('\n' + t); }
const lineProg = () => JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === 'bottling-line')[0]));

function run(pct, ms) {
  const sim = PlcSim.createSim({ stepMs: 20 });
  sim.load(lineProg()); sim.setRunning(false);
  if (pct != null) sim.command({ t: 'noise', cfg: { levelPct: pct } });
  sim.press('start'); for (let i = 0; i < 3; i++) sim.stepOnce(); sim.release('start');
  const reads = [];
  for (let t = 0; t <= ms; t += 20) {
    sim.stepOnce();
    if (t > 1000) reads.push({ mw10: sim.engine.getWord('MW10'), true: sim.plant.state.tankPct, dev: sim.plant.state.noiseDev || 0 });
  }
  return reads;
}

section('١) من غير ضوضاء: القراءة = المنسوب بالظبط');
{
  const r = run(0, 6000);
  const maxDev = Math.max.apply(null, r.map(x => Math.abs(x.mw10 - x.true)));
  ok('صفر انحراف', maxDev < 1.01, maxDev);
}

section('٢) ضوضاء ٥٪: انحراف مضبوط السعة');
{
  const r = run(5, 8000);
  const devs = r.map(x => x.mw10 - x.true);
  const maxDev = Math.max.apply(null, devs.map(Math.abs));
  const avg = devs.reduce((a, b) => a + b, 0) / devs.length;
  ok('الانحراف مابيعديش ٥٪ + التقريب', maxDev <= 5.6, maxDev);
  ok('الانحراف ملحوظ (أكبر من ١.٥٪)', maxDev > 1.5, maxDev);
  ok('المتوسط قريب من الصفر (ضوضاء مش انحياز)', Math.abs(avg) < 1.2, avg);
  ok('في عيّنات مختلفة الاتجاه (تذبذب فعلي)', devs.some(d => d > 0.5) && devs.some(d => d < -0.5), { avg });
}

section('٣) الحتمية: نفس البذرة = نفس الأرقام');
{
  const a = run(5, 4000), b = run(5, 4000);
  ok('نفس القراءات بالظبط', JSON.stringify(a.map(x => x.mw10)) === JSON.stringify(b.map(x => x.mw10)));
}

section('٤) سيناريو المحقق');
{
  const P = require('../projects.js');
  const proj = P.filter(p => p.id === 'proj-line')[0];
  const res = Verify.run(lineProg(), proj);
  const sc = (res.checks || []).filter(c => String(c.id).indexOf('sensor-noise') === 0);
  ok('السيناريو اتنفّذ', sc.length > 0, (res.checks || []).map(c => c.id).filter(i => /noise/.test(i)));
  ok('ونجح مع الحل المرجعي', sc.length > 0 && sc.every(c => c.ok), sc);
  ok('وكل فحوص مشروع الخط نجحت', res.ok && res.failed === 0, { passed: res.passed, total: res.total });
}

console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
process.exit(fail ? 1 : 0);
