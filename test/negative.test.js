/* دليل سلبي: برنامج مكسور لازم يفشل.
 * لو المحقق بيمرّي برنامج ناقص أو متغيّر، يبقى الفحص سطحي ومش دليل على إن المحرك شغال.
 * وبنقيس كمان أقصى زمن محاكاة وصله الفحص، عشان نثبت إن الفحص بيمشي الزمن فعلًا مش بيقفز. */
'use strict';
const P = require('../projects.js');
const PR = require('../programs-v68.js');
const V = require('../verify.js');
let pass = 0, fail = 0;
function ok(n, c, e) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (e !== undefined ? '  → ' + JSON.stringify(e) : '')); } }
const prog = id => JSON.parse(JSON.stringify(PR.filter(p => p.id === id)[0]));
const clone = o => JSON.parse(JSON.stringify(o));

function mutEmpty(p) { p.rungs = []; return p; }
function mutDropLast(p) { p.rungs = p.rungs.slice(0, -1); return p; }
function mutFlipContact(p) {
  for (const r of p.rungs) {
    const walk = list => {
      for (const n of list) {
        if (n.kind === 'contact') { n.type = n.type === 'NO' ? 'NC' : 'NO'; return true; }
        if (n.kind === 'group') for (const b of n.branches) if (walk(b)) return true;
        if (n.nodes) if (walk(n.nodes)) return true;
      }
      return false;
    };
    if (walk(r.nodes)) return p;
  }
  return p;
}
function mutDeadOutput(p) {
  for (const r of p.rungs) if (r.out && r.out.addr) r.out.addr = 'M90.0';
  return p;
}

const MUTS = [['برنامج فاضي', mutEmpty], ['آخر رنق محذوف', mutDropLast], ['كل المخارج على عنوان ميت', mutDeadOutput]];
let covered = 0;
P.forEach(function (proj) {
  if (!proj.refProgram) return;
  const ref = prog(proj.refProgram);
  if (!ref) return;
  covered++;
  const t0 = Date.now();
  const base = V.run(clone(ref), proj, { stepMs: 20 });
  const ms = Date.now() - t0;
  const maxAt = Math.max.apply(null, base.checks.map(c => c.at || 0).concat([0]));
  ok(proj.id + ': المرجع بينجح (' + base.passed + '/' + base.total + ')', base.ok);
  ok(proj.id + ': الفحص بيمشي زمن محاكاة حقيقي (أقصى ' + (maxAt / 1000).toFixed(1) + 'ث)', maxAt >= 1000, { maxAt });
  MUTS.forEach(function (m) {
    const r = V.run(m[1](clone(ref)), proj, { stepMs: 20 });
    ok(proj.id + ': ' + m[0] + ' → فشل', !r.ok, { passed: r.passed + '/' + r.total, ms });
  });
});
ok('غطّينا كل المشاريع اللي ليها مرجع', covered >= 6, covered);
console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
process.exit(fail ? 1 : 0);
