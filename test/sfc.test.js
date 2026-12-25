/* SFC: التسلسل بيتحول لرنقات والمحرك بينفّذه خطوة خطوة */
'use strict';
const SFC = require('../sfc.js');
const PlcSim = require('../sim.js');
let pass = 0, fail = 0;
function ok(n, c, x) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x) : '')); } }

const seq = SFC.exampleFill();
const ladder = SFC.toLadder(seq);
ok('التسلسل بيتحول من غير أخطاء', ladder.errors.length === 0, ladder.errors);
ok('٧ رنقات: ٣ خطوات + ٤ أفعال', ladder.rungs.length === 7, ladder.rungs.length);

const prog = { id: 't', name: 't', rungs: ladder.rungs, uses: [], tags: {} };
const sim = PlcSim.createSim({ stepMs: 20 });
sim.load(prog);
sim.setRunning(false);
const bit = a => sim.engine.getBit(a);

sim.stepOnce();
ok('قبل التشغيل: مفيش خطوة شغالة', bit('M1.0') === false && bit('M1.1') === false);

sim.command({ t: 'force', addr: 'I0.0', v: 1 }); sim.stepOnce(); sim.stepOnce();
ok('زرار التشغيل بيفعّل الخطوة ١', bit('M1.0') === true);
ok('الخطوة ١ بتشغّل سير النقل Q0.0', bit('Q0.0') === true);
sim.command({ t: 'force', addr: 'I0.0', v: 0 }); sim.stepOnce();
ok('الخطوة ١ بتفضل شغالة بعد ما تسيب الزرار', bit('M1.0') === true);

sim.command({ t: 'force', addr: 'I0.3', v: 1 }); sim.stepOnce(); sim.stepOnce();
ok('الانتقال ١ بينقل للخطوة ٢', bit('M1.1') === true && bit('M1.0') === false);
ok('السير بيقف في الخطوة ٢', bit('Q0.0') === false);
ok('فعل الخطوة ٢ بيفتح صمام التعبئة Q0.1', bit('Q0.1') === true);

sim.command({ t: 'force', addr: 'I0.4', v: 1 }); sim.stepOnce(); sim.stepOnce();
ok('الانتقال ٢ بينقل للخطوة ٣', bit('M1.2') === true && bit('M1.1') === false);
ok('صمام التعبئة بيتقفل في الخطوة ٣', bit('Q0.1') === false);
ok('سير النقل بيشتغل في الخطوة ٣', bit('Q0.0') === true);

ok('تسلسل من غير خطوات بيرجع خطأ', SFC.toLadder({ steps: [] }).errors.length > 0);
ok('خطوتين ابتدائيين بيرجع خطأ', SFC.toLadder({ start: 'I0.0', steps: [{ bit: 'M1.0', initial: true }, { bit: 'M1.1', initial: true }], transitions: [{ cond: 'I0.3' }] }).errors.length > 0);

console.log('\n' + (fail ? 'فشل: ' + fail : 'نجح: ' + pass));
process.exit(fail ? 1 : 0);
