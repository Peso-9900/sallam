/* اختبارات تحويل المدخل التناظري: ٤..٢٠ مللي لوحدات هندسية + كشف القطع/تحت المدى */
'use strict';
const PlcSim = require('../sim.js');
const PROGRAMS = require('../programs-v68.js');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}
function section(t) { console.log('\n' + t); }
const lineProg = () => JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === 'bottling-line')[0]));

function run(cfg, ms, mutate) {
  const sim = PlcSim.createSim({ stepMs: 20 });
  sim.load(lineProg()); sim.setRunning(false);
  if (cfg) sim.command({ t: 'scale', cfg: cfg });
  for (let i = 0; i < 5; i++) sim.stepOnce();
  if (mutate) { mutate(sim.plant.state); for (let i = 0; i < 5; i++) sim.stepOnce(); }
  for (let t = 0; t < ms; t += 20) sim.stepOnce();
  return { eu: sim.plant.state.eu, st: sim.plant.state.euStatus, raw: sim.plant.state.mw20, tank: sim.plant.state.tankPct };
}

section('١) المدى الافتراضي ٠..١٠٠ = نسبة المنسوب');
{
  const r = run(null, 200);
  ok('القيمة الهندسية قريبة من المنسوب', Math.abs(r.eu - r.tank) < 1.5, r);
  ok('المدى سليم', r.st === 'ok', r);
}

section('٢) مدى هندسي ٠..١٠٠٠ لتر');
{
  const r = run({ lo: 0, hi: 1000 }, 200);
  ok('٦٥٪ من ١٠٠٠ ≈ ٦٥٠ لتر', Math.abs(r.eu - r.tank * 10) < 15, r);
}

section('٣) مدى مزحّف ٤..٢٠ مللي = ٢٠٠..٤٠٠ لتر');
{
  const r = run({ lo: 200, hi: 400 }, 200);
  ok('التحويل بيحترم الحد الأدنى', r.eu > 200 && r.eu < 400, r);
  ok('والقيمة = ٢٠٠ + النسبة×٢٠٠', Math.abs(r.eu - (200 + r.tank * 2)) < 3, r);
}

section('٤) كشف السلك المقطوع وتحت المدى');
{
  const wire = run(null, 200, st => { });
  const sim = PlcSim.createSim({ stepMs: 20 });
  sim.load(lineProg()); sim.setRunning(false);
  sim.command({ t: 'analog', cfg: { on: true, mA: 12, noise: 0, fault: 'wire' } });
  for (let i = 0; i < 10; i++) sim.stepOnce();
  ok('سلك مقطوع: الحالة wire', sim.plant.state.euStatus === 'wire', { st: sim.plant.state.euStatus, raw: sim.plant.state.mw20 });
  const under = run(null, 200, st => { st.tankL = 1.0; });
  ok('منسوب منخفض: تحت المدى', under.st === 'under' || under.st === 'wire', under);
  const over = run(null, 200, st => { st.tankL = 999; st.tankPct = 105; });
  ok('فوق المدى: over', over.st === 'over', over);
}

console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
process.exit(fail ? 1 : 0);
