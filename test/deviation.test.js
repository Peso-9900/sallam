/* اختبارات إنذار انحراف الحلقة: PV بعيد عن SP مدة كافية = حدث، والرجوع بيتسجل */
'use strict';
const PlcSim = require('../sim.js');
const PROGRAMS = require('../programs-v68.js');
let pass = 0, fail = 0;
function ok(n, c, e) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (e !== undefined ? '  → ' + JSON.stringify(e) : '')); } }
function section(t) { console.log('\n' + t); }
const prog = () => JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === 'pid-level')[0]));

function boot(band, delayMs) {
  const sim = PlcSim.createSim({ stepMs: 20 });
  sim.load(prog()); sim.setRunning(false);
  sim.command({ t: 'devAlarm', cfg: { band: band, delayMs: delayMs } });
  sim.press('start'); for (let i = 0; i < 3; i++) sim.stepOnce(); sim.release('start');
  return sim;
}

section('١) انحراف كبير ومستمر = إنذار في السجل');
{
  const sim = boot(5, 2000);
  sim.engine.setWord('MW13', 95);          // SP بعيد عن المنسوب (~٦٥)
  for (let i = 0; i < 200; i++) sim.stepOnce();  // ٤ ث
  const ev = (sim.plant.state.events || []).filter(e => e.kind === 'deviation');
  ok('فيه حدث انحراف', ev.length >= 1, ev);
  ok('ونصه بيوضح PV و SP', /انحراف الحلقة/.test(ev[0].text), ev[0]);
}

section('٢) الانحراف القصير مايعملش إنذار');
{
  const sim = boot(5, 5000);
  sim.engine.setWord('MW13', 95);
  for (let i = 0; i < 50; i++) sim.stepOnce();   // ثانية واحدة بس
  ok('مفيش إنذار', (sim.plant.state.events || []).filter(e => e.kind === 'deviation').length === 0, sim.plant.state.events);
}

section('٣) الرجوع جوه النطاق بيتسجل');
{
  const sim = boot(20, 1000);
  sim.engine.setWord('MW13', 95);
  for (let i = 0; i < 120; i++) sim.stepOnce();
  const first = (sim.plant.state.events || []).filter(e => e.kind === 'deviation').length;
  sim.engine.setWord('MW13', 60);
  for (let i = 0; i < 40; i++) sim.stepOnce();
  const all = (sim.plant.state.events || []).filter(e => e.kind === 'deviation');
  ok('اتسجل الأول', first >= 1, first);
  ok('واتسجل الرجوع', all.some(e => /رجعت جوه النطاق/.test(e.text)), all);
}

section('٤) الإنذار مايتكررش وهو لسه منحرف');
{
  const sim = boot(5, 1000);
  sim.engine.setWord('MW13', 95);
  for (let i = 0; i < 300; i++) sim.stepOnce();  // ٦ ث
  const ev = (sim.plant.state.events || []).filter(e => e.kind === 'deviation' && /انحراف الحلقة/.test(e.text));
  ok('حدث واحد بس', ev.length === 1, ev.length);
}

console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
process.exit(fail ? 1 : 0);
