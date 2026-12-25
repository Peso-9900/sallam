/* اختبارات التعليمات الجديدة: CTUD، BSL/BSR، حساب REAL في السلم */
'use strict';
const Plc = require('../engine.js');
const PlcSim = require('../sim.js');

let pass = 0, fail = 0;
const fails = [];
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; fails.push(name); console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}
function eq(name, a, b) { const s = JSON.stringify(a) === JSON.stringify(b); ok(name, s, s ? null : { actual: a, expected: b }); }
function section(t) { console.log('\n' + t); }

function mk(out, nodes) {
  return { id: 'p' + Math.random().toString(36).slice(2), plant: 'bottling', rungs: [{ id: 'r1', nodes: nodes || [], out: out }] };
}
function run(prog, setup) {
  const sim = PlcSim.createSim({ stepMs: 20 });
  sim.load(prog); sim.setRunning(false);
  if (setup) setup(sim);
  const pulse = (addr) => { sim.writeBit(addr, true); sim.stepOnce(); sim.writeBit(addr, false); sim.stepOnce(); };
  return { sim, pulse, step: (n) => { for (let i = 0; i < n; i++) sim.stepOnce(); } };
}

section('١) CTUD — عدّاد طالع ونازل');
{
  const prog = mk({ id: 'o1', kind: 'CTUD', addr: 'C1', preset: 3, b: 'M0.1' }, [{ id: 'c1', kind: 'contact', addr: 'M0.0', type: 'NO' }]);
  eq('التحقق سليم', Plc.validate(prog), []);
  const { sim, pulse } = run(prog);
  pulse('M0.0'); pulse('M0.0'); pulse('M0.0');
  eq('٣ نبضات = ٣', sim.engine.counters.C1.acc, 3);
  eq('الحد وصل (DN)', sim.engine.counters.C1.dn, true);
  pulse('M0.1');
  eq('نبضة نازل = ٢', sim.engine.counters.C1.acc, 2);
  eq('DN فصل', sim.engine.counters.C1.dn, false);
}

section('٢) BSL / BSR — إزاحة سجل بت');
{
  const bsl = mk({ id: 'o1', kind: 'BSL', addr: 'MW0', a: '1' }, [{ id: 'c1', kind: 'contact', addr: 'M0.0', type: 'NO' }]);
  eq('التحقق سليم (BSL)', Plc.validate(bsl), []);
  const r1 = run(bsl, (s) => s.engine.setWord('MW0', 5));
  r1.pulse('M0.0');
  eq('إزاحة شمال ١: ٥ → ١٠', r1.sim.engine.getWord('MW0'), 10);
  r1.pulse('M0.0');
  eq('مرة تانية: ٢٠', r1.sim.engine.getWord('MW0'), 20);

  const bsr = mk({ id: 'o1', kind: 'BSR', addr: 'MW0', a: '1' }, [{ id: 'c1', kind: 'contact', addr: 'M0.0', type: 'NO' }]);
  const r2 = run(bsr, (s) => s.engine.setWord('MW0', 20));
  r2.pulse('M0.0');
  eq('إزاحة يمين ١: ٢٠ → ١٠', r2.sim.engine.getWord('MW0'), 10);
  r2.pulse('M0.0');
  eq('ومرة تانية: ٥', r2.sim.engine.getWord('MW0'), 5);
}

section('٣) حساب عائم على MD');
{
  const prog = { id: 'realprog', plant: 'bottling', rungs: [
    { id: 'r1', nodes: [], out: { id: 'o1', kind: 'RMOV', addr: 'MD0', a: '1.5' } },
    { id: 'r2', nodes: [], out: { id: 'o2', kind: 'RADD', addr: 'MD1', a: 'MD0', b: '2.25' } },
    { id: 'r3', nodes: [], out: { id: 'o3', kind: 'RMUL', addr: 'MD2', a: 'MD1', b: 'MW5' } },
    { id: 'r4', nodes: [], out: { id: 'o4', kind: 'RDIV', addr: 'MD3', a: 'MD2', b: '3' } },
    { id: 'r5', nodes: [], out: { id: 'o5', kind: 'RSUB', addr: 'MD4', a: 'MD3', b: '0.25' } }
  ] };
  eq('التحقق سليم (REAL)', Plc.validate(prog), []);
  const { sim, step } = run(prog, (s) => s.engine.setWord('MW5', 2));
  step(2);
  eq('RMOV 1.5', Math.round(sim.engine.getReal('MD0') * 100) / 100, 1.5);
  eq('RADD 1.5+2.25 = 3.75', Math.round(sim.engine.getReal('MD1') * 100) / 100, 3.75);
  eq('RMUL مع كلمة MW5=2 → 7.5', Math.round(sim.engine.getReal('MD2') * 100) / 100, 7.5);
  eq('RDIV ÷3 = 2.5', Math.round(sim.engine.getReal('MD3') * 100) / 100, 2.5);
  eq('RSUB −0.25 = 2.25', Math.round(sim.engine.getReal('MD4') * 100) / 100, 2.25);
}

section('٤) التحقق بيرفض الغلط');
{
  const bad = mk({ id: 'o1', kind: 'RADD', addr: 'MW0', a: 'MD0', b: '1' }, []);
  ok('ناتج عائم على MW مرفوض', Plc.validate(bad).some(e => /MD0/.test(e)), Plc.validate(bad));
  const bad2 = mk({ id: 'o1', kind: 'CTUD', addr: 'MW0', preset: 2 }, []);
  ok('عداد على MW مرفوض', Plc.validate(bad2).length > 0, Plc.validate(bad2));
  const bad3 = mk({ id: 'o1', kind: 'BSL', addr: 'MW0', a: '1', b: 'x' }, []);
  ok('BSL مابيطلبش معامل تاني', !Plc.validate(bad3).some(e => /الثاني/.test(e)), Plc.validate(bad3));
}

console.log('\n' + (fail ? 'فشل ' + fail : 'نجح: ' + pass));
process.exit(fail ? 1 : 0);
