/* FBD: البلوكات بتتحول لرنقات، والمحرك بينفّذها فعلاً */
'use strict';
const FBD = require('../fbd.js');
const PlcSim = require('../sim.js');
let pass = 0, fail = 0;
function ok(n, c, x) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x) : '')); } }

/* ١) التحويل */
const andBlock = { id: 'b', type: 'AND', in: ['I0.0', 'I0.1'], out: 'Q0.0' };
const r = FBD.blockToRung(andBlock, 0);
ok('AND بيتحول لرنق بتلامسين على التوالي', r.rung && r.rung.nodes.length === 2, r.rung && r.rung.nodes.length);
ok('مخرج AND = ملف', r.rung.out.kind === 'coil' && r.rung.out.addr === 'Q0.0', r.rung.out);

const orR = FBD.blockToRung({ type: 'OR', in: ['I0.0', 'I0.1'], out: 'Q0.1' }, 0);
ok('OR بيتحول لتفرّع', orR.rung.nodes[0].kind === 'group' && orR.rung.nodes[0].branches.length === 2, orR.rung.nodes[0].kind);

const notR = FBD.blockToRung({ type: 'NOT', in: ['I0.2'], out: 'Q0.2' }, 0);
ok('NOT بيتحول لتلامس مقفول', notR.rung.nodes[0].type === 'NC', notR.rung.nodes[0]);

const tonR = FBD.blockToRung({ type: 'TON', in: ['I0.0'], out: 'T1', preset: 500 }, 0);
ok('TON بيتحول لمؤقت بنفس الزمن', tonR.rung.out.kind === 'TON' && tonR.rung.out.preset === 500, tonR.rung.out);

const bad = FBD.toLadder({ blocks: [{ type: 'WAT', in: ['I0.0'], out: 'Q0.0' }] });
ok('بلوك مش معروف بيرجع خطأ', bad.errors.length === 1, bad.errors);
const noOut = FBD.toLadder({ blocks: [{ type: 'AND', in: ['I0.0', 'I0.1'] }] });
ok('بلوك من غير مخرج بيرجع خطأ', noOut.errors.length === 1, noOut.errors);
const fewIn = FBD.toLadder({ blocks: [{ type: 'AND', in: ['I0.0'], out: 'Q0.0' }] });
ok('AND بمدخل واحد بيرفض', fewIn.errors.length === 1, fewIn.errors);

/* ٢) التنفيذ على المحرك */
function simFrom(fbd) {
  const ladder = FBD.toLadder(fbd);
  const prog = { id: 't', name: 't', rungs: ladder.rungs, uses: [], tags: {} };
  const sim = PlcSim.createSim({ stepMs: 20 });
  sim.load(prog);
  sim.setRunning(false);
  return { sim, errors: ladder.errors };
}

/* AND: لازم الاتنين */
let t = simFrom({ blocks: [{ type: 'AND', in: ['I0.0', 'I0.1'], out: 'Q0.0' }] });
ok('مفيش أخطاء تحقق في FBD', t.errors.length === 0 && t.sim.errors.length === 0, t.sim.errors);
t.sim.stepOnce();
ok('AND: ٠ و ٠ = ٠', t.sim.engine.getBit('Q0.0') === false);
t.sim.command({ t: 'force', addr: 'I0.0', v: 1 }); t.sim.stepOnce();
ok('AND: ١ و ٠ = ٠', t.sim.engine.getBit('Q0.0') === false);
t.sim.command({ t: 'force', addr: 'I0.1', v: 1 }); t.sim.stepOnce();
ok('AND: ١ و ١ = ١', t.sim.engine.getBit('Q0.0') === true);

/* OR */
t = simFrom({ blocks: [{ type: 'OR', in: ['I0.0', 'I0.1'], out: 'Q0.1' }] });
t.sim.command({ t: 'force', addr: 'I0.1', v: 1 }); t.sim.stepOnce();
ok('OR: واحد منهم يكفي', t.sim.engine.getBit('Q0.1') === true);

/* NOT */
t = simFrom({ blocks: [{ type: 'NOT', in: ['I0.2'], out: 'Q0.2' }] });
t.sim.stepOnce();
ok('NOT: مدخل صفر = مخرج واحد', t.sim.engine.getBit('Q0.2') === true);
t.sim.command({ t: 'force', addr: 'I0.2', v: 1 }); t.sim.stepOnce();
ok('NOT: مدخل واحد = مخرج صفر', t.sim.engine.getBit('Q0.2') === false);

/* TON */
t = simFrom({ blocks: [{ type: 'TON', in: ['I0.0'], out: 'T1', preset: 100 }] });
t.sim.command({ t: 'force', addr: 'I0.0', v: 1 });
for (let i = 0; i < 3; i++) t.sim.stepOnce();
ok('TON: لسه ماخلصش بعد ٦٠ مللي', t.sim.engine.getBit('T1.DN') === false);
for (let i = 0; i < 4; i++) t.sim.stepOnce();
ok('TON: خلص بعد ١٠٠ مللي', t.sim.engine.getBit('T1.DN') === true);

/* ٣) المثال الجاهز: تشغيل/إيقاف بقفل ذاتي من بلوكات */
t = simFrom(FBD.exampleStartStop());
ok('مثال FBD بيترجم من غير أخطاء', t.errors.length === 0, t.errors);
t.sim.command({ t: 'force', addr: 'I0.0', v: 1 }); t.sim.stepOnce();
t.sim.command({ t: 'force', addr: 'I0.0', v: 0 }); t.sim.stepOnce();
ok('FBD: دوسة تشغيل بتشغّل القفل', t.sim.engine.getBit('M0.0') === true, t.sim.engine.getBit('M0.0'));
ok('FBD: القفل بيشغّل مضخة التغذية Q0.3', t.sim.engine.getBit('Q0.3') === true);
ok('FBD: القفل بيفتح صمام التعبئة Q0.1', t.sim.engine.getBit('Q0.1') === true);
ok('FBD: القفل بيشغّل سير النقل Q0.0', t.sim.engine.getBit('Q0.0') === true);
t.sim.command({ t: 'force', addr: 'I0.1', v: 1 }); t.sim.stepOnce();
ok('FBD: الإيقاف بيفصل المضخة', t.sim.engine.getBit('Q0.3') === false);
ok('FBD: الإيقاف بيقفل الصمام', t.sim.engine.getBit('Q0.1') === false);

console.log('\n' + (fail ? 'فشل: ' + fail : 'نجح: ' + pass));
process.exit(fail ? 1 : 0);
