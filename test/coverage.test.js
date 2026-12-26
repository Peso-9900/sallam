/* تغطية الفحص: كل رنق في الحل المرجعي لازم يكون مؤثّر.
 * لو حذف رنق واحد خلّى الفحص لسه «تمام»، يبقى الفحص مش بيمسك حاجة الطالب ممكن يغلطها.
 * الاختبار ده بيمسح كل رنق لوحده وبيتأكد إن النتيجة بتبقى فشل. */
'use strict';
const P = require('../projects.js');
const PR = require('../programs-v68.js');
const V = require('../verify.js');
let pass = 0, fail = 0;
const holes = [];
function ok(n, c, e) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (e !== undefined ? '  → ' + JSON.stringify(e) : '')); } }
const clone = o => JSON.parse(JSON.stringify(o));

let rungs = 0;
P.forEach(function (proj) {
  if (!proj.refProgram) return;
  const ref = PR.filter(x => x.id === proj.refProgram)[0];
  if (!ref) return;
  const local = [];
  ref.rungs.forEach(function (r, i) {
    rungs++;
    const m = clone(ref);
    m.rungs.splice(i, 1);
    const res = V.run(m, proj, { stepMs: 20 });
    if (res.ok) local.push({ rung: i, id: r.id, comment: String(r.comment || '').slice(0, 40), out: r.out && r.out.addr });
  });
  if (local.length) holes.push({ project: proj.id, rungs: local });
  ok(proj.id + ': كل الرنقات (' + ref.rungs.length + ') مؤثّرة في الفحص', local.length === 0, local);
});
ok('غطّينا رنقات كل المشاريع المرجعية', rungs >= 30, rungs);
console.log('\nنجح: ' + pass + ' · فشل: ' + fail + ' · رنقات متفحّصة: ' + rungs);
if (holes.length) console.log('رنقات ممكن تتحذف والفحص يفضل ناجح: ' + JSON.stringify(holes));
process.exit(fail ? 1 : 0);
