/* فلتر الإنذارات: «الأعطال بس» بيسيب الأعطال والـE-stop والأوفرلود. */
'use strict';
const HMI = require('../hmi.js');
let pass = 0, fail = 0;
function ok(n, c, e) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (e !== undefined ? '  → ' + JSON.stringify(e) : '')); } }
const list = [
  { kind: 'analog', text: 'مدخل' },
  { kind: 'fault', text: 'عطل' },
  { kind: 'estop', text: 'E-stop' },
  { kind: 'level', text: 'منسوب' },
  { kind: 'overload', text: 'أوفرلود' }
];
ok('«الكل» بيرجّع كل حاجة', HMI.filterEvents(list, 'all').length === 5);
ok('«الأعطال بس» بيسيب ٣', HMI.filterEvents(list, 'bad').map(e => e.kind).join(',') === 'fault,estop,overload', HMI.filterEvents(list, 'bad').map(e => e.kind));
ok('مابيغيّرش الأصل', list.length === 5);
ok('مش بيبني نفس المصفوفة في «الكل»', HMI.filterEvents(list, 'all') !== list);
ok('مدخلات بايظة مابتكسرش', HMI.filterEvents(null, 'bad').length === 0 && HMI.filterEvents([null, {}], 'bad').length === 0);
console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
process.exit(fail ? 1 : 0);
