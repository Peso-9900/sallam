/* اختبارات سجل الأحداث: كل عطل/E-stop/أوفرلود/منسوب بيتسجل بوقت ووصف */
'use strict';
const PlcSim = require('../sim.js');
const PROGRAMS = require('../programs-v68.js');
let pass = 0, fail = 0;
function ok(n, c, e) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (e !== undefined ? '  → ' + JSON.stringify(e) : '')); } }
function section(t) { console.log('\n' + t); }
const lineProg = () => JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === 'bottling-line')[0]));
function fresh() { const s = PlcSim.createSim({ stepMs: 20 }); s.load(lineProg()); s.setRunning(false); for (let i = 0; i < 3; i++) s.stepOnce(); return s; }

section('١) E-stop بيتسجل');
{
  const s = fresh();
  s.plant.estop(true); s.stepOnce();
  const ev = s.plant.state.events || [];
  ok('فيه حدث E-stop', ev.some(e => e.kind === 'estop' && /اتقطعت/.test(e.text)), ev);
  ok('الوصف الأخير اتحدث', /E-stop/.test(s.plant.state.lastEvent), s.plant.state.lastEvent);
  s.plant.estop(false); s.stepOnce();
  ok('والفك اتسجل كمان', (s.plant.state.events || []).some(e => /اتفك/.test(e.text)), s.plant.state.events);
}

section('٢) عطل مخرج بيتسجل ويتشال');
{
  const s = fresh();
  s.plant.setFault('Q0.1', 'open'); s.stepOnce();
  ok('قطع Q0.1 متسجل', (s.plant.state.events || []).some(e => /Q0\.1 مقطوع/.test(e.text)), s.plant.state.events);
  s.plant.setFault('Q0.1', ''); s.stepOnce();
  ok('ورجوعه متسجل', (s.plant.state.events || []).some(e => /رجع سليم: Q0\.1/.test(e.text)), s.plant.state.events);
}

section('٣) الأوفرلود بيتسجل');
{
  const s = fresh();
  s.plant.toggleOverload(); s.stepOnce();
  ok('فصل الأوفرلود متسجل', (s.plant.state.events || []).some(e => /الأوفرلود فصل/.test(e.text)), s.plant.state.events);
}

section('٤) المنسوب المنخفض بيتسجل مرة عند العبور');
{
  const s = fresh();
  s.plant.state.tankL = 1; s.plant.state.tankPct = 2;
  for (let i = 0; i < 5; i++) s.stepOnce();
  const ev = (s.plant.state.events || []).filter(e => e.kind === 'level');
  ok('حدث منسوب واحد', ev.length === 1, ev);
  ok('ونصه مفهوم', /تحت الحد/.test(ev[0].text), ev);
}

section('٥) السجل محدود بـ٥٠ حدث');
{
  const s = fresh();
  for (let i = 0; i < 60; i++) s.plant.logEvent('test', 'حدث ' + i);
  ok('مابيزيدش عن ٥٠', (s.plant.state.events || []).length === 50, (s.plant.state.events || []).length);
  ok('والأحدث موجود', /حدث 59/.test(s.plant.state.lastEvent), s.plant.state.lastEvent);
}

section('٦) مسح السجل');
{
  const s = fresh();
  s.plant.logEvent('test', 'قبل المسح');
  ok('فيه حدث', (s.plant.state.events || []).length > 0);
  s.plant.clearEvents(); s.stepOnce();
  ok('السجل اتفضّى', (s.plant.state.events || []).length === 0, s.plant.state.events);
  ok('والوصف الأخير اتفضّى', s.plant.state.lastEvent === '', s.plant.state.lastEvent);
  s.plant.logEvent('test', 'بعد المسح'); s.stepOnce();
  ok('وبيسجل تاني بعده', (s.plant.state.events || []).some(e => /بعد المسح/.test(e.text)), s.plant.state.events);
}

console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
process.exit(fail ? 1 : 0);
