/* اختبارات المشغّل: DOL / Soft starter / VFD — منحدر سرعة وتيار بدء */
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

function runDrive(mode, rampMs, ms) {
  const sim = PlcSim.createSim({ stepMs: 20 });
  sim.load(lineProg()); sim.setRunning(false);
  sim.command({ t: 'drive', cfg: { mode: mode, rampMs: rampMs } });
  sim.press('start'); for (let i = 0; i < 3; i++) sim.stepOnce(); sim.release('start');
  const samples = {};
  for (let t = 0; t <= ms; t += 20) {
    sim.stepOnce();
    if ([400, 1000, 2000, 3000, 4000].indexOf(t) !== -1) samples[t] = { rpm: Math.round(sim.plant.state.motorRpm), a: sim.plant.state.motorA };
  }
  return samples;
}

section('١) مباشر DOL: سرعة فورًا');
{
  const s = runDrive('dol', 300, 4000);
  ok('وصل ١٤٢٠ لفة عند ٠.٤ث', s[400].rpm > 1300, s[400]);
}

section('٢) Soft starter: منحدر وتيار محدود');
{
  const s = runDrive('soft', 2000, 4000);
  ok('لسه بيسرّع عند ٠.٤ث', s[400].rpm < 900, s[400]);
  ok('بين ٤٠٠ و١٤٢٠ عند ١ث', s[1000].rpm > 400 && s[1000].rpm < 1300, s[1000]);
  ok('وصل سرعته عند ٢ث', s[2000].rpm > 1300, s[2000]);
  ok('التيار ماتعداش ٣× المقنن (١٢.٦)', s[1000].a <= 12.6 + 0.01, s[1000]);
}

section('٣) VFD: منحدر أطول وتيار أقل');
{
  const s = runDrive('vfd', 3000, 4000);
  ok('بطيء عند ٠.٤ث', s[400].rpm < 700, s[400]);
  ok('نص السرعة تقريبًا عند ١.٥ث', s[2000].rpm > 700 && s[2000].rpm < 1200, s[2000]);
  ok('وصل سرعته عند ٣ث', s[3000].rpm > 1300, s[3000]);
  ok('التيار ماتعداش ١.٥× المقنن (٦.٣)', Math.max(s[400].a, s[1000].a, s[2000].a) <= 6.3 + 0.01, [s[400].a, s[1000].a, s[2000].a]);
}

section('٤) المحقق بيقيس المنحدر');
{
  const p = (PROJECTS.projects || PROJECTS).filter(x => x.id === 'proj-line')[0];
  const r = Verify.run(lineProg(), p);
  ok('مشروع الخط كله بيعدّي', r.ok, r.checks.filter(c => !c.ok));
  const ramp = r.checks.filter(c => /الموتور بيسرّع|وصل لسرعته الكاملة/.test(c.title || ''));
  ok('فحوص المنحدر موجودة', ramp.length >= 2, ramp.map(c => c.title));
}

console.log('\n' + (fail ? 'فشل ' + fail : 'نجح: ' + pass));
process.exit(fail ? 1 : 0);
