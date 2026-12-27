/* Instruction List: التحويل لرنقات سلم لازم يطلع نفس منطق الـIL، والأخطاء تتقال بوضوح. */
'use strict';
const IL = require('../il.js');
const Plc = require('../engine.js');
let pass = 0, fail = 0;
function ok(n, c, e) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (e !== undefined ? '  → ' + JSON.stringify(e) : '')); } }

const ex = IL.toLadder(IL.EXAMPLE);
ok('المثال بيتحوّل لرنق واحد', ex.rungs.length === 1 && ex.errors.length === 0, ex.errors);
const nodes = ex.rungs[0].nodes;
ok('LD + OR = مجموعة تفريع', nodes[0] && nodes[0].kind === 'group' && nodes[0].branches.length === 2, nodes[0]);
ok('AND على التوالي بعد التفريع', nodes[1] && nodes[1].type === 'NC' && nodes[2] && nodes[2].type === 'NC', nodes.slice(1));
ok('OUT بيقفل الرنق على Q0.0', ex.rungs[0].out.addr === 'Q0.0' && ex.rungs[0].out.kind === 'coil');

const or3 = IL.toLadder('LD I0.0\nOR I0.1\nORI I0.2\nOUT Q0.0');
ok('٣ تفريعات في مجموعة واحدة', or3.rungs[0].nodes[0].branches.length === 3, or3.rungs[0].nodes[0]);
ok('ORI بيبقى تلامس مقفول', or3.rungs[0].nodes[0].branches[2][0].type === 'NC');

const setrst = IL.toLadder('LD I0.0\nSET Q0.1\nLD I0.1\nRST Q0.1');
ok('SET وRST رنقين منفصلين', setrst.rungs.length === 2 && setrst.rungs[0].out.kind === 'set' && setrst.rungs[1].out.kind === 'reset');

const bad = IL.toLadder('FOO I0.0\nLD I0.1');
ok('تعليمة مش معروفة بتطلع خطأ', bad.errors.some(e => /مش معروفة/.test(e)), bad.errors);
const open = IL.toLadder('LD I0.0\nAND I0.1');
ok('رنق من غير OUT بيتقال', open.errors.some(e => /من غير OUT/.test(e)), open.errors);
const noLd = IL.toLadder('OUT Q0.0');
ok('OUT من غير LD بيتقال', noLd.errors.length > 0, noLd.errors);

// التنفيذ الحقيقي: نفس الماكينة
const PlcSim = require('../sim.js');
function run(ilText) {
  const conv = IL.toLadder(ilText);
  const sim = PlcSim.createSim({ stepMs: 20 });
  sim.load({ plant: 'plant', rungs: conv.rungs });
  sim.setRunning(false);
  return sim;
}
const sim = run('LD I0.0\nOR Q0.0\nANI I0.1\nOUT Q0.0');
sim.press('start');
sim.stepOnce(); sim.stepOnce();
ok('تشغيل: المخرج اشتغل', sim.engine.getBit('Q0.0') === true);
sim.release('start');
sim.stepOnce();
ok('القفل الذاتي شادّ بعد ما سبت الزرار', sim.engine.getBit('Q0.0') === true);
sim.press('stop');
sim.stepOnce(); sim.stepOnce();
ok('الإيقاف بيفصل', sim.engine.getBit('Q0.0') === false);

console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
process.exit(fail ? 1 : 0);
