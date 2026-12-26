/* اختبارات الوضع اليدوي للـPID والانتقال بدون قفزة (bumpless transfer) */
'use strict';
const PlcSim = require('../sim.js');
const PROGRAMS = require('../programs-v68.js');
let pass = 0, fail = 0;
function ok(n, c, e) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (e !== undefined ? '  → ' + JSON.stringify(e) : '')); } }
function section(t) { console.log('\n' + t); }
const prog = () => JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === 'pid-level')[0]));

function boot() {
  const sim = PlcSim.createSim({ stepMs: 20 });
  sim.load(prog()); sim.setRunning(false);
  sim.press('start'); for (let i = 0; i < 3; i++) sim.stepOnce(); sim.release('start');
  for (let i = 0; i < 100; i++) sim.stepOnce();   // ٢ ث للاستقرار
  return sim;
}
const outVal = sim => sim.engine.getWord('MW12');

section('١) تلقائي: المخرج بيتحرك مع الحلقة');
{
  const sim = boot();
  ok('المخرج في المدى', outVal(sim) >= 0 && outVal(sim) <= 100, outVal(sim));
}

section('٢) يدوي: المخرج بيتبع الكلمة اليدوية');
{
  const sim = boot();
  sim.writeBit('M0.4', true); sim.writeWord('MW16', 40);
  for (let i = 0; i < 10; i++) sim.stepOnce();
  ok('المخرج بقى ٤٠', Math.abs(outVal(sim) - 40) <= 1, outVal(sim));
  sim.writeWord('MW16', 65);
  for (let i = 0; i < 10; i++) sim.stepOnce();
  ok('وبيتابع التغيير (٦٥)', Math.abs(outVal(sim) - 65) <= 1, outVal(sim));
}

section('٣) الرجوع لتلقائي بدون قفزة (bumpless)');
{
  const sim = boot();
  sim.writeBit('M0.4', true); sim.writeWord('MW16', 55);
  for (let i = 0; i < 40; i++) sim.stepOnce();
  const before = outVal(sim);
  sim.writeBit('M0.4', false);
  sim.stepOnce();
  const after = outVal(sim);
  ok('قبل التحويل ٥٥', Math.abs(before - 55) <= 1, before);
  ok('أول دورة بعد التحويل قريبة (فرق ≤ ٥)', Math.abs(after - before) <= 5, { before, after });
}

section('٤) الحدود بتتحترم في اليدوي');
{
  const sim = boot();
  sim.writeBit('M0.4', true); sim.writeWord('MW16', 500);
  for (let i = 0; i < 5; i++) sim.stepOnce();
  ok('مابيعديش أكبر مخرج (١٠٠)', outVal(sim) <= 100, outVal(sim));
}

console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
process.exit(fail ? 1 : 0);
