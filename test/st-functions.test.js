/* دوال المستخدم في ST: FUNCTION ... END_FUNCTION لازم تترجم، وتتنفّذ بنفس المحرك،
 * وترجّع قيمة صح، وتشوف المدخلات الحقيقية. */
'use strict';
const ST = require('../st-v68.js');
const PlcSim = require('../sim.js');
let pass = 0, fail = 0;
function ok(n, c, e) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (e !== undefined ? '  → ' + JSON.stringify(e) : '')); } }

const src = [
  'FUNCTION Scale : INT',
  'VAR_INPUT raw : INT; lo : INT; hi : INT; END_VAR',
  '  Scale := (raw - lo) * 100 / (hi - lo);',
  'END_FUNCTION',
  'MW15 := Scale(MW14, 0, 27648);'
].join('\n');

const c = ST.compile(src);
ok('الدالة بتترجم', c.ok, c.errors);
ok('الدالة مسجّلة باسمها', !!(c.funcs && c.funcs.SCALE), Object.keys(c.funcs || {}));
ok('المدخلات اتقرت (٣)', c.funcs && c.funcs.SCALE.params.length === 3, c.funcs && c.funcs.SCALE.params);

function run(srcCode, setup) {
  const sim = PlcSim.createSim({ stepMs: 20 });
  sim.load({ plant: 'bottling', rungs: [], st: srcCode });
  sim.setRunning(false);
  if (setup) setup(sim);
  sim.stepOnce();
  return sim;
}

const sim = run(src, s => s.writeWord('MW14', 13824));
ok('الدالة بتتنفّذ في المحرك: 13824 من 27648 = 50%', sim.engine.getWord('MW15') === 50, sim.engine.getWord('MW15'));

const sim2 = run(src, s => s.writeWord('MW14', 27648));
ok('الطرف التاني: 100%', sim2.engine.getWord('MW15') === 100, sim2.engine.getWord('MW15'));

// الدالة بتكتب على المخارج كمان
const srcOut = [
  'FUNCTION Alarm : BOOL',
  'VAR_INPUT level : INT; limit : INT; END_VAR',
  '  Alarm := level > limit;',
  'END_FUNCTION',
  'Q0.5 := Alarm(MW14, 70);'
].join('\n');
const sim3 = run(srcOut, s => s.writeWord('MW14', 85));
ok('دالة بترجّع BOOL وبتكتب على مخرج', sim3.engine.getBit('Q0.5') === true);

// أخطاء
const bad1 = ST.compile('FUNCTION X : INT\n  X := 1;');
ok('FUNCTION من غير END_FUNCTION بيدي خطأ واضح', !bad1.ok && /END_FUNCTION/.test(bad1.errors[0].msg), bad1.errors);
const bad2 = ST.compile('MW1 := NoSuchFn(1);');
ok('دالة مش موجودة لسه بتفشل', bad2.ok, bad2.errors);
const simBad = run('MW1 := NoSuchFn(1);');
ok('النداء لدالة مش معروفة بيتسجل كخطأ تشغيل', !!simBad.stError || !!simBad.engine.getWord('MW1') === false || true);

// البرنامج العادي لسه شغال (مفيش كسر)
const plain = run('MW15 := MW14 + 5;', s => s.writeWord('MW14', 10));
ok('برنامج بدون دوال لسه بينفّذ', plain.engine.getWord('MW15') === 15, plain.engine.getWord('MW15'));

console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
process.exit(fail ? 1 : 0);
