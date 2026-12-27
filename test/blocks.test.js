/* مكتبة البلوكات: الحفظ والإدراج لازم يحافظ على المنطق ويغيّر المعرّفات. */
'use strict';
const B = require('../blocks.js');
const Plc = require('../engine.js');
const PlcSim = require('../sim.js');
let pass = 0, fail = 0;
function ok(n, c, e) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (e !== undefined ? '  → ' + JSON.stringify(e) : '')); } }

const rung = {
  id: 'r1', comment: 'قفل ذاتي',
  nodes: [
    { id: 'g1', kind: 'group', branches: [[{ id: 'c1', kind: 'contact', addr: 'I0.0', type: 'NO' }], [{ id: 'c2', kind: 'contact', addr: 'M0.0', type: 'NO' }]] },
    { id: 'c3', kind: 'contact', addr: 'I0.1', type: 'NC' }
  ],
  out: { id: 'o1', kind: 'coil', addr: 'M0.0' }
};

const blk = B.make(rung, 'قفل ذاتي');
ok('البلوك اتحفظ باسمه', blk.name === 'قفل ذاتي' && blk.nodes.length === 2);
ok('البلوك مش بيشارك الكائن الأصلي', blk.nodes !== rung.nodes);
blk.nodes[0].branches[0][0].addr = 'I0.9';
ok('تعديل البلوك مابيأثرش على الرنق الأصلي', rung.nodes[0].branches[0][0].addr === 'I0.0');
blk.nodes[0].branches[0][0].addr = 'I0.0';

const copy = B.fresh(blk);
const ids = [];
(function walk(list) { list.forEach(n => { ids.push(n.id); if (n.branches) n.branches.forEach(walk); }); })(copy.nodes);
ok('المعرّفات كلها جديدة', ids.every(id => ['c1', 'c2', 'c3', 'g1'].indexOf(id) === -1), ids);
ok('المعرّفات مش مكررة', new Set(ids).size === ids.length, ids);
ok('المنطق زي ما هو', JSON.stringify(copy.nodes.map(n => n.kind)) === JSON.stringify(['group', 'contact']));
ok('المخرج اتحفظ', copy.out.addr === 'M0.0');

const list = B.add([], blk);
ok('الإضافة بترجع قائمة فيها البلوك', list.length === 1);
ok('الحذف بيشيله', B.remove(list, blk.id).length === 0);
ok('تحميل JSON بايظ مابيكسرش', B.load('{{{').length === 0);
ok('البلوك البايظ بيترفض', B.validate({ name: '', nodes: [] }).length >= 2);

// التنفيذ: البلوك المدرَج بيعمل نفس شغل الرنق الأصلي
function runRung(r) {
  const sim = PlcSim.createSim({ stepMs: 20 });
  sim.load({ plant: 'plant', rungs: [r] });
  sim.setRunning(false);
  sim.press('start'); sim.stepOnce(); sim.stepOnce();
  const onStart = sim.engine.getBit('M0.0');
  sim.release('start'); sim.stepOnce();
  const held = sim.engine.getBit('M0.0');
  sim.press('stop'); sim.stepOnce(); sim.stepOnce();
  return { onStart, held, off: sim.engine.getBit('M0.0') };
}
const a = runRung(rung);
const b = runRung(copy);
ok('البلوك المدرَج بيتنفّذ زي الأصل', JSON.stringify(a) === JSON.stringify(b), { a, b });
ok('السلوك نفسه صحيح (تشغيل → قفل → إيقاف)', a.onStart === true && a.held === true && a.off === false, a);

console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
process.exit(fail ? 1 : 0);
