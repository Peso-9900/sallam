/* الفرض (forcing) على المدخلات */
'use strict';
const PlcSim = require('../sim.js');
const PROGRAMS = require('../programs.js');
let pass = 0, fail = 0;
function ok(n, c, x) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x) : '')); } }

const prog = JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === 'motor-start-stop')[0]));
const sim = PlcSim.createSim({ stepMs: 20 });
sim.load(prog);
sim.setRunning(false);
sim.stepOnce();
ok('قبل الفرض: الموتور واقف', sim.engine.getBit('Q0.0') === false, sim.engine.getBit('Q0.0'));

sim.command({ t: 'force', addr: 'I0.0', v: 1 });
sim.stepOnce(); sim.stepOnce();
ok('فرض I0.0 = ١ شغّل الموتور', sim.engine.getBit('I0.0') === true && sim.engine.getBit('Q0.0') === true,
  { i00: sim.engine.getBit('I0.0'), q00: sim.engine.getBit('Q0.0') });
ok('الفرض ظاهر في لقطة الحالة', sim.snapshot().forces['I0.0'] === 1, sim.snapshot().forces);

sim.command({ t: 'force', addr: 'I0.0', v: null });
sim.stepOnce();
ok('إلغاء الفرض بيرجّع المدخل للماكينة', sim.engine.getBit('I0.0') === false, sim.engine.getBit('I0.0'));
ok('الفرض اتشال من اللقطة', sim.snapshot().forces['I0.0'] === undefined, sim.snapshot().forces);

sim.command({ t: 'force', addr: 'I0.1', v: 1 });
sim.stepOnce();
ok('فرض الإيقاف بيقطع القفل الذاتي', sim.engine.getBit('Q0.0') === false, sim.engine.getBit('Q0.0'));
sim.command({ t: 'force', addr: 'I0.1', v: null });

ok('عنوان غلط بيترفض', sim.command({ t: 'force', addr: 'X9.9', v: 1 }) === false);
ok('MW مش مدخل — بتترفض', sim.command({ t: 'force', addr: 'MW10', v: 1 }) === false);

const stProg = JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === 'st-bottling')[0]));
const sim2 = PlcSim.createSim({ stepMs: 20 });
sim2.load(stProg);
sim2.setRunning(false);
sim2.command({ t: 'force', addr: 'I0.0', v: 1 });
for (let i = 0; i < 5; i++) sim2.stepOnce();
ok('كود ST بيقرا المدخل المفروض', sim2.engine.getBit('I0.0') === true, sim2.engine.getBit('I0.0'));

console.log('\n' + (fail ? 'فشل: ' + fail : 'نجح: ' + pass));
process.exit(fail ? 1 : 0);
