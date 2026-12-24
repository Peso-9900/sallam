/* المصفوفات والنصوص في Structured Text: تخزين، فهرسة، حدود، دوال نص */
'use strict';
const PlcSim = require('../sim.js');
const PlcST = require('../st.js');
let pass = 0, fail = 0;
function ok(n, c, x) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x) : '')); } }

const SRC = [
  'VAR',
  '  hist : ARRAY[0..3] OF INT;',
  '  temp : ARRAY[1..2] OF REAL;',
  '  i : INT;',
  '  msg : STRING[16];',
  'END_VAR',
  'hist[0] := 10;',
  'hist[1] := 20;',
  'temp[1] := 1.5;',
  'temp[2] := 2.5;',
  "msg := 'SALLAM';",
  'MW0 := hist[0] + hist[1];',
  'MW1 := LEN(msg);',
  'FOR i := 0 TO 3 DO',
  '  hist[i] := i * 2;',
  'END_FOR;',
  'MW2 := hist[3];',
  'MD0 := temp[1] + temp[2];',
  'MW3 := LEN(CONCAT(msg, \'!\'));'
].join('\n');

const prep = PlcST.prepare(SRC);
ok('الكود بيترجم من غير أخطاء', prep.errors.length === 0, prep.errors);

const sim = PlcSim.createSim({ stepMs: 20 });
const errs = sim.load({ id: 't', name: 't', rungs: [], st: SRC, uses: [], tags: {} });
ok('مفيش أخطاء تحقق', errs.length === 0, errs);
sim.setRunning(false);
sim.stepOnce();
ok('hist[0]+hist[1] = ٣٠', sim.engine.getWord('MW0') === 30, sim.engine.getWord('MW0'));
ok('LEN("SALLAM") = ٦', sim.engine.getWord('MW1') === 6, sim.engine.getWord('MW1'));
ok('حلقة FOR بتكتب في المصفوفة: hist[3] = ٦', sim.engine.getWord('MW2') === 6, sim.engine.getWord('MW2'));
ok('مصفوفة REAL: 1.5+2.5 = 4.0', Math.abs(sim.engine.getReal('MD0') - 4) < 0.001, sim.engine.getReal('MD0'));
ok('CONCAT + LEN = ٧', sim.engine.getWord('MW3') === 7, sim.engine.getWord('MW3'));

// الحدود: فهرس بره المدى يطلع خطأ مفهوم وميوقفش المحرك
const bad = ['VAR', '  a : ARRAY[0..2] OF INT;', 'END_VAR', 'a[5] := 1;'].join('\n');
const sim2 = PlcSim.createSim({ stepMs: 20 });
sim2.load({ id: 'b', name: 'b', rungs: [], st: bad, uses: [], tags: {} });
sim2.setRunning(false);
sim2.stepOnce();
const e2 = sim2.engine.st && sim2.engine.st.rt ? sim2.engine.st.rt.lastError : null;
ok('فهرس بره الحدود بيترفض برسالة', !!e2 && String(e2.msg).indexOf('بره حدود') >= 0, e2);

// كتابة المصفوفة كاملة من غير فهرس = خطأ واضح
const bad2 = ['VAR', '  a : ARRAY[0..2] OF INT;', 'END_VAR', 'a := 1;'].join('\n');
const sim3 = PlcSim.createSim({ stepMs: 20 });
sim3.load({ id: 'c', name: 'c', rungs: [], st: bad2, uses: [], tags: {} });
sim3.setRunning(false);
sim3.stepOnce();
const e3 = sim3.engine.st && sim3.engine.st.rt ? sim3.engine.st.rt.lastError : null;
ok('إسناد مصفوفة من غير فهرس بيترفض', !!e3 && String(e3.msg).indexOf('محتاجة فهرس') >= 0, e3);

const PROGRAMS = require('../programs.js');
const ex = PROGRAMS.filter(x => x.id === 'st-array')[0];
ok('برنامج سجل الإزاحة موجود', !!ex);
const simEx = PlcSim.createSim({ stepMs: 20 });
simEx.load(JSON.parse(JSON.stringify(ex)));
ok('بيترجم من غير أخطاء', (simEx.stErrors || []).length === 0, simEx.stErrors);
simEx.setRunning(false);
simEx.press('start'); simEx.stepOnce(); simEx.release('start');
for (let i = 0; i < 4000; i++) simEx.stepOnce();
const first = simEx.engine.getWord('MW30');
ok('المصفوفة اتغذّت من الماكينة (MW30 فيه منسوب حقيقي)', first > 0 && first <= 100, first);
ok('متوسط آخر ٨ محسوب', simEx.engine.getWord('MW21') > 0 && simEx.engine.getWord('MW21') <= 100, simEx.engine.getWord('MW21'));
ok('النص STRING اتكتب وطوله ١٤', simEx.engine.getWord('MW23') === 14, simEx.engine.getWord('MW23'));

console.log('\n' + (fail ? 'فشل: ' + fail : 'نجح: ' + pass));
process.exit(fail ? 1 : 0);
