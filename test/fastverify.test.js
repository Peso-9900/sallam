/* الفحص السريع لازم يطلع نفس نتائج الفحص العادي بالظبط.
 * لو أي فحص اختلف، يبقى الفحص معتمد على عدد الدورات مش على زمن المحاكاة — وده فحص هش. */
'use strict';
const P = require('../projects.js');
const PR = require('../programs-v68.js');
const V = require('../verify.js');
let pass = 0, fail = 0;
function ok(n, c, e) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (e !== undefined ? '  → ' + JSON.stringify(e) : '')); } }
const prog = id => JSON.parse(JSON.stringify(PR.filter(p => p.id === id)[0]));

const checked = [];
P.forEach(function (proj) {
  if (!proj.refProgram) return;
  const ref = prog(proj.refProgram);
  if (!ref) return;
  const normal = V.run(ref, proj, { stepMs: 20 });
  const fast = V.run(ref, proj, { stepMs: 10 });
  const sameIds = normal.total === fast.total && normal.checks.every((c, i) => c.id === fast.checks[i].id);
  const diffs = normal.checks.filter((c, i) => fast.checks[i] && c.ok !== fast.checks[i].ok).map(c => c.id);
  checked.push(proj.id);
  ok(proj.id + ': نفس عدد الفحوص (' + normal.total + ')', sameIds, { normal: normal.total, fast: fast.total });
  ok(proj.id + ': نفس النتائج', diffs.length === 0, diffs);
  ok(proj.id + ': المرجع بينجح في الاتنين', normal.ok && fast.ok, { normal: normal.passed + '/' + normal.total, fast: fast.passed + '/' + fast.total });
});
ok('غطّينا كل المشاريع اللي ليها برنامج مرجعي', checked.length >= 6, checked);

console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
process.exit(fail ? 1 : 0);
