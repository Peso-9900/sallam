/* سجل الإنذارات بعد إعادة التحميل: دمج بدون تكرار، الأحدث الأول، فاصل بين الجلسات. */
'use strict';
const HMI = require('../hmi.js');
let pass = 0, fail = 0;
function ok(n, c, e) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (e !== undefined ? '  → ' + JSON.stringify(e) : '')); } }

const S1 = 1000, S2 = 2000;
const old = [
  { s: S1, t: 500, w: 111, kind: 'fault', text: 'عطل قديم' },
  { s: S1, t: 900, w: 222, kind: 'estop', text: 'E-stop قديم' }
];
const incoming = [
  { t: 100, kind: 'analog', text: 'مدخل تناظري' },
  { t: 300, kind: 'estop', text: 'E-stop جديد' }
];
const m = HMI.mergeAlarmHist(old, incoming, S2, 50);
ok('الجلسة الحالية فوق', m[0].s === S2 && m[0].text === 'E-stop جديد', m.map(x => x.text));
ok('الأحدث أول جوه الجلسة', m[0].t === 300 && m[1].t === 100, m.map(x => x.t));
ok('الأقدم بعدهم', m[2].text === 'E-stop قديم' && m[3].text === 'عطل قديم', m.map(x => x.text));
ok('مفيش تكرار لو دمجنا نفس الحاجة مرتين', (() => { const x = HMI.mergeAlarmHist(m, incoming, S2, 50); return x.length === m.length; })(), m.length);
ok('الحد الأقصى بيقص الأقدم', HMI.mergeAlarmHist(old, incoming, S2, 2).length === 2);
ok('مدخلات بايظة مابتكسرش', HMI.mergeAlarmHist(null, null, S2, 5).length === 0 && HMI.mergeAlarmHist([{ text: '' }], [], S2, 5).length === 0);

const rows = HMI.groupAlarmRows(m, S2);
ok('صفين للجلسة الحالية الأول', rows[0].type === 'event' && rows[1].type === 'event' && rows[0].current && rows[1].current, rows.map(r => r.type));
ok('فاصل قبل الجلسات السابقة', rows[2].type === 'divider' && rows[2].label === 'جلسات سابقة', rows[2]);
ok('الفاصل مرة واحدة بس', rows.filter(r => r.type === 'divider').length === 1);
ok('مفيش فاصل لو كله جلسة حالية', HMI.groupAlarmRows([{ s: S2, t: 1, text: 'x' }], S2).filter(r => r.type === 'divider').length === 0);

const wall = HMI.fmtWall(new Date(2026, 0, 1, 9, 5, 0).getTime());
ok('الوقت بصيغة HH:MM', wall === '09:05', wall);

console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
process.exit(fail ? 1 : 0);
