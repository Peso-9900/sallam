/* اختبارات دائرة الأمان وأعطال المخارج: بتتطبق على المعدة، والمحقق بيشوفها */
'use strict';
const PlcSim = require('../sim.js');
const PROGRAMS = require('../programs-v68.js');
const PROJECTS = require('../projects.js');
const Verify = require('../verify.js');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}
function section(t) { console.log('\n' + t); }

const lineProg = () => JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === 'bottling-line')[0]));

section('١) E-stop بيقطع المخارج على المعدة مش على البرنامج');
{
  const sim = PlcSim.createSim({ stepMs: 20 });
  sim.load(lineProg()); sim.setRunning(false);
  sim.press('start'); for (let i = 0; i < 3; i++) sim.stepOnce(); sim.release('start');
  for (let i = 0; i < 40; i++) sim.stepOnce();
  ok('السير شغال قبل الأمان', sim.plant.state.conveyor === true);
  ok('البرنامج بيكتب Q0.0', sim.engine.getBit('Q0.0') === true);
  sim.command({ t: 'estop', v: true });
  for (let i = 0; i < 5; i++) sim.stepOnce();
  ok('المعدة وقفت', sim.plant.state.conveyor === false);
  ok('البرنامج لسه بيكتب Q0.0', sim.engine.getBit('Q0.0') === true);
  sim.command({ t: 'estop', v: false });
  for (let i = 0; i < 5; i++) sim.stepOnce();
  ok('بعد فك الأمان رجع شغال', sim.plant.state.conveyor === true);
}

section('٢) عطل «قطع» على صمام التعبئة');
{
  const sim = PlcSim.createSim({ stepMs: 20 });
  sim.load(lineProg()); sim.setRunning(false);
  sim.command({ t: 'fault', addr: 'Q0.1', kind: 'open' });
  ok('العطل اتسجل', sim.plant.faultOf('Q0.1') === 'open');
  sim.press('start'); for (let i = 0; i < 3; i++) sim.stepOnce(); sim.release('start');
  let everOpen = false;
  for (let i = 0; i < 400; i++) { sim.stepOnce(); if (sim.plant.state.valve) everOpen = true; }
  ok('الصمام مافتحش خالص', !everOpen);
  ok('الأزاز متملاش', (sim.plant.state.fillPct || 0) < 5, sim.plant.state.fillPct);
}

section('٣) عطل «قصر» على الصمام: ملزوق شغال');
{
  const sim = PlcSim.createSim({ stepMs: 20 });
  sim.load(lineProg()); sim.setRunning(false);
  sim.command({ t: 'fault', addr: 'Q0.1', kind: 'short' });
  for (let i = 0; i < 5; i++) sim.stepOnce();
  ok('الصمام شغال والبرنامج مش طالبه', sim.plant.state.valve === true && !sim.engine.getBit('Q0.1'));
}

section('٤) المحقق بيشوف السيناريوهات الجديدة');
{
  const p = (PROJECTS.projects || PROJECTS).filter(x => x.id === 'proj-line')[0];
  const r = Verify.run(lineProg(), p);
  ok('مشروع الخط كله بيعدّي بالحل المرجعي', r.ok, r.checks.filter(c => !c.ok));
  const estopCheck = r.checks.filter(c => /دائرة الأمان/.test(c.title || ''));
  ok('فحص الأمان موجود', estopCheck.length >= 1, r.checks.map(c => c.title));
}

console.log('\n' + (fail ? 'فشل ' + fail : 'نجح: ' + pass));
process.exit(fail ? 1 : 0);
