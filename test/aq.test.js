/* اختبارات المخرج التناظري: سرعة المضخة % → ٤..٢٠ مللي + كشف قطع السلك */
'use strict';
const PlcSim = require('../sim.js');
const PROGRAMS = require('../programs-v68.js');
let pass = 0, fail = 0;
function ok(n, c, e) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (e !== undefined ? '  → ' + JSON.stringify(e) : '')); } }
function section(t) { console.log('\n' + t); }
const prog = () => JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === 'pid-level')[0]));
function boot() {
  const sim = PlcSim.createSim({ stepMs: 20 });
  sim.load(prog()); sim.setRunning(false);
  sim.press('start'); for (let i = 0; i < 3; i++) sim.stepOnce(); sim.release('start');
  return sim;
}
section('١) صفر ٪ = ٤ مللي');
{
  const sim = boot();
  sim.writeBit('M0.4', true); sim.writeWord('MW16', 0);
  for (let i = 0; i < 5; i++) sim.stepOnce();
  ok('٤ مللي عند ٠٪', Math.abs(sim.plant.state.aqMa - 4) < 0.2, sim.plant.state.aqMa);
}
section('٢) ١٠٠٪ = ٢٠ مللي و٥٠٪ = ١٢');
{
  const sim = boot();
  sim.writeBit('M0.4', true); sim.writeWord('MW16', 100);
  for (let i = 0; i < 5; i++) sim.stepOnce();
  ok('٢٠ مللي عند ١٠٠٪', Math.abs(sim.plant.state.aqMa - 20) < 0.2, sim.plant.state.aqMa);
  sim.writeWord('MW16', 50);
  for (let i = 0; i < 5; i++) sim.stepOnce();
  ok('١٢ مللي عند ٥٠٪', Math.abs(sim.plant.state.aqMa - 12) < 0.2, sim.plant.state.aqMa);
}
section('٣) قطع سلك المخرج بيتكشف');
{
  const sim = boot();
  sim.plant.setFault('Q0.3', 'open');
  for (let i = 0; i < 3; i++) sim.stepOnce();
  ok('الحالة open', sim.plant.state.aqStatus === 'open', sim.plant.state.aqStatus);
  sim.plant.setFault('Q0.3', '');
  for (let i = 0; i < 3; i++) sim.stepOnce();
  ok('ورجعت ok', sim.plant.state.aqStatus === 'ok', sim.plant.state.aqStatus);
}
console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
process.exit(fail ? 1 : 0);
