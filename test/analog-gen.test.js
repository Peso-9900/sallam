/* مولّد الإشارة التناظرية: ٤–٢٠ مللي أمبير، تشويش، وأعطال على مدخل MW20 */
'use strict';
const PlcSim = require('../sim.js');
const PROGRAMS = require('../programs.js');
let pass = 0, fail = 0;
function ok(n, c, x) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x) : '')); } }

const prog = JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === 'st-analog')[0]));
const sim = PlcSim.createSim({ stepMs: 20 });
sim.load(prog);
sim.setRunning(false);

// المولّد مطفي: القراءة من الخزان نفسه
sim.stepOnce();
const rawTank = sim.engine.getWord('MW20');
ok('المولّد مطفي = القراءة من الماكينة', rawTank >= 0 && rawTank <= 27648, rawTank);

// ١٢ مللي أمبير = نص المدى
sim.command({ t: 'analog', cfg: { on: true, mA: 12, noise: 0, fault: 'none' } });
sim.stepOnce();
ok('١٢ mA = ١٣٨٢٤ (نص المدى)', sim.engine.getWord('MW20') === 13824, sim.engine.getWord('MW20'));

// الحدين
sim.command({ t: 'analog', cfg: { on: true, mA: 4, noise: 0, fault: 'none' } });
sim.stepOnce();
ok('٤ mA = ٠', sim.engine.getWord('MW20') === 0, sim.engine.getWord('MW20'));
sim.command({ t: 'analog', cfg: { on: true, mA: 20, noise: 0, fault: 'none' } });
sim.stepOnce();
ok('٢٠ mA = ٢٧٦٤٨', sim.engine.getWord('MW20') === 27648, sim.engine.getWord('MW20'));

// الأعطال
sim.command({ t: 'analog', cfg: { on: true, mA: 12, noise: 0, fault: 'wire' } });
sim.stepOnce();
ok('قطع سلك = ٠ (تحت المدى)', sim.engine.getWord('MW20') === 0, sim.engine.getWord('MW20'));
sim.command({ t: 'analog', cfg: { on: true, mA: 12, noise: 0, fault: 'over' } });
sim.stepOnce();
ok('فوق المدى = ٣١١٠٤ (٢٢ mA)', sim.engine.getWord('MW20') === 31104, sim.engine.getWord('MW20'));

// الإشارة المتجمدة: القيمة بتثبت مهما حصل
sim.command({ t: 'analog', cfg: { on: true, mA: 9, noise: 0, fault: 'none' } });
sim.stepOnce();
const frozen = sim.engine.getWord('MW20');
sim.command({ t: 'analog', cfg: { on: true, mA: 16, noise: 0, fault: 'freeze' } });
sim.stepOnce();
ok('الإشارة المتجمدة بتفضل على آخر قيمة', sim.engine.getWord('MW20') === frozen, { frozen, now: sim.engine.getWord('MW20') });

// التشويش: بيغيّر القراءة، وبيفضل حتمي (نفس الدورة = نفس القيمة)
function noiseRun(seedStart) {
  const s2 = PlcSim.createSim({ stepMs: 20 });
  s2.load(JSON.parse(JSON.stringify(prog)));
  s2.setRunning(false);
  s2.command({ t: 'analog', cfg: { on: true, mA: 12, noise: 2, fault: 'none' } });
  const vals = [];
  for (let i = 0; i < 40; i++) { s2.stepOnce(); vals.push(s2.engine.getWord('MW20')); }
  return vals;
}
const a = noiseRun(), b = noiseRun();
const spread = Math.max.apply(null, a) - Math.min.apply(null, a);
ok('التشويش بيغيّر القراءة', spread > 100, { spread, first: a.slice(0, 4) });
ok('التشويش حتمي: نفس التشغيل = نفس القراءات', JSON.stringify(a) === JSON.stringify(b));
ok('التشويش حوالين ١٢ mA (±٥٪)', Math.abs(a[a.length - 1] - 13824) < 27648 * 0.06, a[a.length - 1]);

// البرنامج بيقرا الإشارة المحقونة: st-analog بيحوّلها لنسبة في MD0
const sim3 = PlcSim.createSim({ stepMs: 20 });
sim3.load(JSON.parse(JSON.stringify(prog)));
sim3.setRunning(false);
sim3.command({ t: 'analog', cfg: { on: true, mA: 12, noise: 0, fault: 'none' } });
for (let i = 0; i < 5; i++) sim3.stepOnce();
const pct = sim3.engine.getReal('MD0');
ok('برنامج st-analog حوّل ١٢ mA لنسبة ~٥٠٪', Math.abs(pct - 50) < 1.5, pct);

console.log('\n' + (fail ? 'فشل: ' + fail : 'نجح: ' + pass));
process.exit(fail ? 1 : 0);
