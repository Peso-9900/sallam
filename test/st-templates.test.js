/* كل قالب بنديه للطالب في المحرر لازم يترجم فعلًا — قالب بايظ = إحباط للمستخدم. */
'use strict';
const ST = require('../st-v68.js');
let pass = 0, fail = 0;
function ok(n, c, e) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (e !== undefined ? '  → ' + JSON.stringify(e) : '')); } }

const T = ST.TEMPLATES || [];
ok('فيه قوالب في المحرر', T.length >= 12, T.length);
const ids = T.map(t => t.id);
ok('معرّفات القوالب مش مكررة', ids.length === new Set(ids).size, ids);
ok('كل قالب له عنوان وشرح', T.every(t => t.title && t.note && t.code));
const bad = T.filter(t => { const r = ST.compile(t.code); return !r.ok; }).map(t => ({ id: t.id, errors: (ST.compile(t.code).errors || []).slice(0, 2) }));
ok('كل قالب بيترجم من غير أخطاء', bad.length === 0, bad);
ok('فيه قالب ARRAY حقيقي', T.some(t => /ARRAY\[/.test(t.code)));
ok('فيه قالب PID', T.some(t => /: PID/.test(t.code) || /PID\(/.test(t.code)));
ok('فيه قالب STRING', T.some(t => /STRING\[/.test(t.code)));

console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
process.exit(fail ? 1 : 0);
