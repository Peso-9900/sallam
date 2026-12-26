/* الفحص غير المتزامن (سيناريو كل دورة) لازم يطلع نفس نتيجة الفحص المتزامن بالظبط */
'use strict';
const P = require('../projects.js');
const PR = require('../programs-v68.js');
const V = require('../verify.js');
let pass = 0, fail = 0;
function ok(n, c, e) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (e !== undefined ? '  → ' + JSON.stringify(e) : '')); } }
const prog = id => JSON.parse(JSON.stringify(PR.filter(p => p.id === id)[0]));

(async function () {
  const targets = [['proj-line', 'bottling-line'], ['proj-pid', 'pid-level'], ['proj-counter', 'ctu-batch']];
  for (const [pid, rid] of targets) {
    const proj = P.filter(p => p.id === pid)[0];
    const ref = prog(rid);
    if (!proj || !ref) { ok(pid + ': موجود', false); continue; }
    const sync = V.run(ref, proj, { stepMs: 20 });
    let ticks = 0;
    const asyncRes = await V.runAsync(ref, proj, { stepMs: 20 }, () => { ticks++; });
    const same = sync.total === asyncRes.total && sync.checks.every((c, i) => c.id === asyncRes.checks[i].id && c.ok === asyncRes.checks[i].ok);
    ok(pid + ': نفس النتيجة غير المتزامنة', same, { sync: sync.passed + '/' + sync.total, async: asyncRes.passed + '/' + asyncRes.total });
    ok(pid + ': تقدّم لكل سيناريو (' + ticks + ')', ticks === (proj.scenarios || []).length, { ticks, scenarios: (proj.scenarios || []).length });
  }
  // إلغاء في النص: لازم يقف ويرجع جزئي، وميتعاملش كنجاح كامل
  {
    const proj = P.filter(p => p.id === 'proj-line')[0];
    const ref = prog('bottling-line');
    const tok = { cancelled: false };
    const res = await V.runAsync(ref, proj, { stepMs: 20, cancel: tok }, (i) => { if (i === 3) tok.cancelled = true; });
    ok('الإلغاء بيرجع cancelled', res.cancelled === true, res.cancelled);
    ok('والنتيجة جزئية', res.checks.length > 0 && res.checks.length < (V.run(ref, proj, { stepMs: 20 }).total), res.checks.length);
  }

  console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
  process.exit(fail ? 1 : 0);
})();
