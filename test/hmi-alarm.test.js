/* قائمة الإنذارات في الشاشة: الأحدث فوق، ومحدودة بالعدد، وبتستحمل سجل فاضي. */
'use strict';
const HMI = require('../hmi.js');
let pass = 0, fail = 0;
function ok(n, c, e) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (e !== undefined ? '  → ' + JSON.stringify(e) : '')); } }

const evs = [
  { t: 1000, kind: 'start', text: 'الخط اشتغل' },
  { t: 2500, kind: 'fault', text: 'عطل: Q0.1 مقطوع' },
  { t: 4000, kind: 'estop', text: 'E-stop اتضغط' }
];
const last2 = HMI.lastEvents(evs, 2);
ok('بيرجع العدد المطلوب', last2.length === 2, last2.length);
ok('الأحدث الأول', last2[0].t === 4000 && last2[1].t === 2500, last2.map(x => x.t));
ok('مابيغيّرش السجل الأصلي', evs[0].t === 1000 && evs.length === 3);
ok('سجل فاضي = مصفوفة فاضية', HMI.lastEvents([], 5).length === 0);
ok('سجل مش موجود مابيكسرش', HMI.lastEvents(null, 5).length === 0);
ok('الوقت بيتعرض بالثواني', HMI.fmtEventTime(4000) === '4.0ث', HMI.fmtEventTime(4000));
ok('صفر = 0.0ث', HMI.fmtEventTime(0) === '0.0ث');

console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
process.exit(fail ? 1 : 0);
