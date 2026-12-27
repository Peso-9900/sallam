/* أرشفة عينات الرسم: بتتقص على العدد، وبتستحمل بيانات بايظة، وبتلف وترجع زي ما هي. */
'use strict';
const HMI = require('../hmi.js');
let pass = 0, fail = 0;
function ok(n, c, e) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (e !== undefined ? '  → ' + JSON.stringify(e) : '')); } }

// trimHist
ok('بياخد آخر N عينة', JSON.stringify(HMI.trimHist([1,2,3,4,5], 3)) === '[3,4,5]', HMI.trimHist([1,2,3,4,5], 3));
ok('أقل من الحد = زي ما هي', JSON.stringify(HMI.trimHist([1,2], 10)) === '[1,2]');
ok('بيشيل القيم اللي مش أرقام', JSON.stringify(HMI.trimHist([1, 'x', null, 4], 10)) === '[1,0,4]', HMI.trimHist([1,'x',null,4], 10));
ok('مش مصفوفة = فاضية', HMI.trimHist('bad', 5).length === 0 && HMI.trimHist(null, 5).length === 0);

// fake localStorage
const mem = {};
global.localStorage = {
  getItem: k => (k in mem ? mem[k] : null),
  setItem: (k, v) => { mem[k] = String(v); },
  removeItem: k => { delete mem[k]; }
};
ok('حفظ ثم تحميل بيرجع نفس العينات', (() => { HMI.saveHist('p1:s1', 'c9', [1,2,3]); return JSON.stringify(HMI.loadHist('p1:s1', 'c9', 10)) === '[1,2,3]'; })());
ok('التحميل بيقص على العدد المطلوب', JSON.stringify(HMI.loadHist('p1:s1', 'c9', 2)) === '[2,3]', HMI.loadHist('p1:s1', 'c9', 2));
ok('عنصر مش محفوظ = مصفوفة فاضية', HMI.loadHist('p1:s1', 'nope', 10).length === 0);
ok('مفتاح فاضي = مفيش حفظ', HMI.saveHist('', 'c9', [1]) === false);
mem['sallam.hmi.hist.p1:s1.c9'] = '{كلام مكسور';
ok('JSON بايظ = مصفوفة فاضية مش كراش', HMI.loadHist('p1:s1', 'c9', 10).length === 0);
global.localStorage.setItem = () => { throw new Error('quota'); };
ok('لو التخزين رفض، بيرجع false مش كراش', HMI.saveHist('p1:s1', 'c10', [1,2]) === false);
delete global.localStorage;

console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
process.exit(fail ? 1 : 0);
