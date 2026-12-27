/* الرسم البياني في الشاشة: تخزين العينات وتحويلها لنقاط لازم يبقوا صح ومحدودين. */
'use strict';
const HMI = require('../hmi.js');
let pass = 0, fail = 0;
function ok(n, c, e) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (e !== undefined ? '  → ' + JSON.stringify(e) : '')); } }

let buf = [];
for (let i = 0; i < 5; i++) HMI.pushSample(buf, i * 10, 120);
ok('العينات بتتخزن بالترتيب', buf.join(',') === '0,10,20,30,40', buf);

buf = [];
for (let i = 0; i < 200; i++) HMI.pushSample(buf, i, 50);
ok('المخزن محدود بالعدد المطلوب', buf.length === 50, buf.length);
ok('بيحتفظ بأحدث العينات', buf[buf.length - 1] === 199, buf[buf.length - 1]);

const pts = HMI.toPoints([0, 50, 100], 300, 100, 0, 100);
ok('٣ نقاط لـ٣ عينات', pts.split(' ').length === 3, pts);
ok('أول نقطة على الشمال', pts.split(' ')[0] === '0.0,100.0', pts.split(' ')[0]);
ok('آخر نقطة على اليمين', pts.split(' ')[2].split(',')[0] === '300.0', pts.split(' ')[2]);
ok('القيمة العالية فوق', pts.split(' ')[2].split(',')[1] === '0.0', pts.split(' ')[2]);

const clamp = HMI.toPoints([-50, 500], 100, 100, 0, 100);
ok('القيم بره المدى بتتقص على الحدود', /,100\.0/.test(clamp) && /,0\.0/.test(clamp), clamp);
ok('مخزن فاضي = مفيش نقاط', HMI.toPoints([], 300, 100, 0, 100) === '');
ok('مدى مقلوب مابيكسرش', typeof HMI.toPoints([5], 300, 100, 100, 100) === 'string');

console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
process.exit(fail ? 1 : 0);
