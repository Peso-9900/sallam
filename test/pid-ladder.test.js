/* PID جوه السلم: نفس الحلقة اللي في ST، بلوك في قائمة تعليمات السلم */
'use strict';
const PlcSim = require('../sim.js');
const PROGRAMS = require('../programs.js');
const Plc = require('../engine.js');
let pass = 0, fail = 0;
function ok(n, c, x) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x) : '')); } }

/* ١) التحقق */
const bad1 = { rungs: [{ id: 'r1', nodes: [], out: { id: 'o1', kind: 'PID', addr: 'Q0.0', pv: 'MW10', sp: 'MW13' } }] };
ok('PID على مخرج بت بيترفض', Plc.validate(bad1).length > 0, Plc.validate(bad1));
const bad2 = { rungs: [{ id: 'r1', nodes: [], out: { id: 'o1', kind: 'PID', addr: 'MW12', pv: '', sp: 'MW13' } }] };
ok('PID من غير PV بيترفض', Plc.validate(bad2).length > 0, Plc.validate(bad2));

/* ٢) الحساب في المحرك */
const eng = new Plc.Engine();
eng.setWord('MW10', 20);
eng.setWord('MW13', 55);
const rung = { id: 'r1', nodes: [], out: { id: 'o1', kind: 'PID', addr: 'MW12', pv: 'MW10', sp: 'MW13', kp: 1, ki: 0, kd: 0, min: 0, max: 100 } };
eng._applyOutput(rung.out, true, 20);
ok('P فقط: 55-20 = 35٪', eng.getWord('MW12') === 35, eng.getWord('MW12'));
eng.setWord('MW13', 40);
eng.setWord('MW10', 60);
eng._applyOutput(rung.out, true, 20);
ok('خطأ سالب: المخرج صفر (حد أدنى)', eng.getWord('MW12') === 0, eng.getWord('MW12'));
eng.setWord('MW10', 20);
const rungClamp = { id: 'r2', nodes: [], out: { id: 'o2', kind: 'PID', addr: 'MW14', pv: 'MW10', sp: 'MW13', kp: 10, ki: 0, kd: 0, min: 0, max: 100 } };
eng.setWord('MW13', 100);
eng.setWord('MW10', 0);
eng._applyOutput(rungClamp.out, true, 20);
ok('المخرج بيتحدد بالـMAX', eng.getWord('MW14') === 100, eng.getWord('MW14'));

/* anti-windup: تكامل مش بيتشبّع */
const rungI = { id: 'r3', nodes: [], out: { id: 'o3', kind: 'PID', addr: 'MW15', pv: 'MW10', sp: 'MW13', kp: 0.1, ki: 2, kd: 0, min: 0, max: 100 } };
eng.setWord('MW10', 0); eng.setWord('MW13', 100);
for (let i = 0; i < 500; i++) eng._applyOutput(rungI.out, true, 20);
ok('المخرج مثبّت عند ١٠٠ مش بينفجر', eng.getWord('MW15') === 100, eng.getWord('MW15'));
eng.setWord('MW13', 0); eng.setWord('MW10', 100);
let scans = 0;
while (eng.getWord('MW15') > 0 && scans < 400) { eng._applyOutput(rungI.out, true, 20); scans++; }
ok('لما الخطأ ينعكس المخرج بيرجع صفر بسرعة (anti-windup شغال)', eng.getWord('MW15') === 0 && scans < 200, { out: eng.getWord('MW15'), scans });

/* ٣) البرنامج الجاهز على الماكينة */
const prog = JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === 'pid-level')[0]));
ok('البرنامج موجود', !!prog);
const sim = PlcSim.createSim({ stepMs: 20 });
const errs = sim.load(prog);
ok('مفيش أخطاء تحقق في برنامج PID بالسلم', errs.length === 0, errs);
sim.setRunning(false);
sim.press('start'); for (let i = 0; i < 3; i++) sim.stepOnce(); sim.release('start');
for (let i = 0; i < 30; i++) sim.stepOnce();
ok('الخط شغال', sim.engine.getBit('M0.0'));
ok('نقطة الضبط اتحطت ٥٥', sim.engine.getWord('MW13') === 55, sim.engine.getWord('MW13'));
for (let i = 0; i < 3000; i++) sim.stepOnce();
const lvl = sim.engine.getWord('MW10');
ok('المنسوب قرب من ٥٥٪ (±6)', Math.abs(lvl - 55) <= 6, lvl);
ok('سرعة المضخة بين ٠ و١٠٠', sim.engine.getWord('MW12') >= 0 && sim.engine.getWord('MW12') <= 100, sim.engine.getWord('MW12'));
ok('المضخة بتلف لما الحلقة تطلب', sim.engine.getWord('MW12') > 2 ? sim.engine.getBit('Q0.3') : true);

console.log('\n' + (fail ? 'فشل: ' + fail : 'نجح: ' + pass));
process.exit(fail ? 1 : 0);
