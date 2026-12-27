/* تلوين كود ST: التمييز لازم يكون صح، والمحتوى لازم يتعمله escape قبل ما يتحط في الصفحة. */
'use strict';
const ST = require('../st-v68.js');
let pass = 0, fail = 0;
function ok(n, c, e) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (e !== undefined ? '  → ' + JSON.stringify(e) : '')); } }

const h = ST.highlight('Q0.0 := (I0.3 OR Q0.0) AND NOT I0.1;\nTON(T1, 500);\nIF MW10 > 70 THEN x := 1; END_IF\n(* تعليق عربي *)');
ok('العنوان بيتلوّن كعنوان', /<span class="tk-addr">Q0\.0<\/span>/.test(h), h.slice(0, 120));
ok('الكلمة المحجوزة بتتلوّن', /<span class="tk-kw">AND<\/span>/.test(h));
ok('بلوك وظيفي بيتلوّن لوحده', /<span class="tk-fb">TON<\/span>/.test(h));
ok('الرقم بيتلوّن', /<span class="tk-num">500<\/span>/.test(h));
ok('كلمة MW بتتلوّن كعنوان', /<span class="tk-addr">MW10<\/span>/.test(h));
ok('المؤقت T1 بيتلوّن كعنوان', /<span class="tk-addr">T1<\/span>/.test(h));
ok('التعليق بيتلوّن كتعليق', /<span class="tk-cmt">/.test(h));
ok('التعليق العربي محاط بعوازل اتجاه', h.indexOf('\u2066') >= 0 && h.indexOf('\u2069') >= 0);

const esc = ST.highlight('x := a < b;');
ok('علامة < متعمّلة escape', esc.indexOf('&lt;') >= 0 && esc.indexOf('<span class="tk-op"><') < 0, esc);
ok('مفيش وسم HTML خام جوه الكود', !/<script/i.test(ST.highlight("s := '<script>';")));

const lines = ST.highlight('a\nb\nc\nd');
const n = (lines.match(/data-line="/g) || []).length;
ok('عدد الأسطر محفوظ (٤)', n === 4, n);
ok('ترقيم الأسطر يبدأ من ١', /data-line="1"/.test(lines) && /data-line="4"/.test(lines));
ok('كود فاضي = سطر واحد', (ST.highlight('').match(/data-line="/g) || []).length === 1);

const arabic = ST.highlight('Q0.0 := TRUE; (* تشغيل الخط *)');
ok('الكود اللاتيني جنب العربي لسه مفهوم', /tk-addr">Q0\.0</.test(arabic) && /tk-kw">TRUE</.test(arabic));

console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
process.exit(fail ? 1 : 0);
