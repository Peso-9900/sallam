/* منطقة REAL + قناة تناظرية خام */
'use strict';
const Plc = require('../engine.js');
const ST = require('../st.js');
const Sim = require('../sim.js');
const PROGRAMS = require('../programs.js');
let pass = 0, fail = 0;
function ok(n, c, x) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x) : '')); } }

function eng(src) {
  const e = new Plc.Engine({ scanMs: 20 });
  e.load({ rungs: [] });
  const p = ST.prepare(src);
  ok('بيترجم: ' + src.slice(0, 28), p.ok, p.errors);
  e.st = p;
  return e;
}

console.log('\n١) ذاكرة REAL');
let e = eng('MD0 := 3.5; MD1 := MD0 * 2.0;');
e.scan();
ok('MD0 = 3.5', e.getReal('MD0') === 3.5, e.getReal('MD0'));
ok('MD1 = 7', e.getReal('MD1') === 7, e.getReal('MD1'));
ok('MW و MD مناطق مختلفة', e.getWord('MW0') === 0, e.getWord('MW0'));

console.log('\n٢) قسمة صحيحة مقابل قسمة عشرية');
e = eng('MW0 := 7 / 2; MD0 := 7.0 / 2.0;');
e.scan();
ok('7 / 2 = 3 (صحيحة)', e.getWord('MW0') === 3, e.getWord('MW0'));
ok('7.0 / 2.0 = 3.5 (REAL)', Math.abs(e.getReal('MD0') - 3.5) < 1e-9, e.getReal('MD0'));

console.log('\n٣) تحويل النوع');
e = eng('MD0 := 65.7; MW0 := INT(MD0); MD1 := REAL(MW0);');
e.scan();
ok('INT(65.7) = 66', e.getWord('MW0') === 66, e.getWord('MW0'));
ok('REAL(66) = 66', e.getReal('MD1') === 66, e.getReal('MD1'));

console.log('\n٤) برنامج المدخل التناظري على الماكينة');
const prog = JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === 'st-analog')[0]));
const sim = Sim.createSim({ stepMs: 20 });
sim.load(prog);
sim.setRunning(false);
for (let i = 0; i < 6; i++) sim.stepOnce();
const raw = sim.engine.getWord('MW20');
const pct = sim.engine.getReal('MD0');
const litres = sim.engine.getReal('MD1');
ok('إشارة خام في MW20', raw > 0 && raw <= 27648, raw);
ok('النسبة العشرية = raw / 27648 * 100', Math.abs(pct - raw / 27648 * 100) < 0.6, { pct, raw });
ok('اللترات = النسبة من ٨٠ لتر', Math.abs(litres - pct / 100 * 80) < 0.6, litres);

console.log('\n' + (fail ? 'فشل: ' + fail : 'نجح: ' + pass));
if (fail) process.exit(1);
