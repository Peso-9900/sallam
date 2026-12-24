/* PID حقيقي على خط التعبئة: الحلقة تثبّت المنسوب والمضخة تتحكم بالسرعة */
'use strict';
const PlcSim = require('../sim.js');
const PROGRAMS = require('../programs.js');
let pass = 0, fail = 0;
function ok(n, c, x) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x) : '')); } }

const prog = JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === 'st-pid')[0]));
const sim = PlcSim.createSim({ stepMs: 20 });
const errs = sim.load(prog);
sim.setRunning(false);
ok('البرنامج بيترجم', sim.stErrors.length === 0, sim.stErrors);
ok('مفيش أخطاء تحقق', errs.length === 0, errs);

sim.press('start'); for (let i = 0; i < 3; i++) sim.stepOnce(); sim.release('start');
for (let i = 0; i < 30; i++) sim.stepOnce();
ok('الخط شغال', sim.engine.getBit('M0.0'));
ok('نقطة الضبط الافتراضية ٥٥', sim.engine.getWord('MW13') === 55, sim.engine.getWord('MW13'));

// سيب الحلقة تعمل دقيقة افتراضية
const hist = [];
for (let i = 0; i < 3000; i++) { sim.stepOnce(); if (i % 500 === 0) hist.push(sim.engine.getWord('MW10')); }
const lvl = sim.engine.getWord('MW10');
const sp = sim.engine.getWord('MW13');
ok('المنسوب قرب من نقطة الضبط (±5٪)', Math.abs(lvl - sp) <= 5, { level: lvl, sp, hist });
ok('الحلقة بتكتب سرعة مضخة بين ٠ و١٠٠', sim.engine.getWord('MW12') >= 0 && sim.engine.getWord('MW12') <= 100, sim.engine.getWord('MW12'));
ok('المضخة بتشتغل لما الحلقة تطلب', sim.engine.getWord('MW12') > 2 ? sim.engine.getBit('Q0.3') : true);

// تغيير نقطة الضبط: الحلقة لازم تتحرك ناحيتها
sim.engine.setWord('MW13', 80);
for (let i = 0; i < 3000; i++) sim.stepOnce();
const lvl2 = sim.engine.getWord('MW10');
ok('بعد ما رفعنا الـSP لـ٨٠ المنسوب اتحرك ناحيته', Math.abs(lvl2 - 80) <= 8, { level: lvl2, sp: 80 });

// anti-windup: مع SP مستحيل، المخرج يفضل في الحدود
sim.engine.setWord('MW13', 100);
for (let i = 0; i < 2000; i++) sim.stepOnce();
ok('المخرج عمره ما تعدى ١٠٠ (anti-windup)', sim.engine.getWord('MW12') <= 100, sim.engine.getWord('MW12'));

console.log('\n' + (fail ? 'فشل: ' + fail : 'نجح: ' + pass));
if (fail) process.exit(1);
