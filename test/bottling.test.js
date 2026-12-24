/* اختبار خط التعبئة من أوله لآخره: برنامج سلم حقيقي + ماكينة افتراضية */
'use strict';

const Plc = require('../engine.js');
const PlcSim = require('../sim.js');
const PROGRAMS = require('../programs.js');

let pass = 0, fail = 0;
const fails = [];
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; fails.push(name); console.log('  ✗ ' + name + (extra ? '  → ' + JSON.stringify(extra) : '')); }
}
function eq(name, a, b) { const s = JSON.stringify(a) === JSON.stringify(b); ok(name, s, s ? null : { actual: a, expected: b }); }
function section(t) { console.log('\n' + t); }

const prog = JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === 'bottling-line')[0]));

function makeSim() {
  const sim = PlcSim.createSim({ stepMs: 20 });
  sim.load(prog);
  sim.setRunning(false);
  return sim;
}
function step(sim, n) { for (let i = 0; i < n; i++) sim.stepOnce(); }
function snap(sim) { return sim.snapshot(); }
function q(sim, addr) { return sim.engine.getBit(addr); }

section('١) الخط واقف قبل التشغيل');
{
  const sim = makeSim();
  step(sim, 5);
  const s = snap(sim);
  eq('السير واقف', q(sim, 'Q0.0'), false);
  eq('الصمام مقفول', q(sim, 'Q0.1'), false);
  eq('المضخة واقفة', q(sim, 'Q0.3'), false);
  ok('فيه أزازة على السير من الأول', s.bottling.bottles.length >= 1, s.bottling.bottles.length);
  eq('منسوب الخزان بيتكتب في MW10', sim.engine.getWord('MW10') > 50, true);
}

section('٢) دوس تشغيل: السير يمشي والأزازة توصل المحطة');
{
  const sim = makeSim();
  sim.press('start');
  step(sim, 6);
  sim.release('start');
  step(sim, 10);
  eq('الخط شغال (M0.0)', q(sim, 'M0.0'), true);
  eq('السير مشي (Q0.0)', q(sim, 'Q0.0'), true);
  eq('اللمبة نوّرت (Q0.4)', q(sim, 'Q0.4'), true);

  let guard = 0;
  while (!q(sim, 'I0.3') && guard++ < 400) step(sim, 1);
  ok('الأزازة وصلت حساس الوجود I0.3', q(sim, 'I0.3'), guard);
  step(sim, 2);
  eq('السير وقف عند الحساس', q(sim, 'Q0.0'), false);
  eq('صمام التعبئة فتح', q(sim, 'Q0.1'), true);
}

section('٣) التعبئة: الفوهة تنزل والمستوى يطلع لحد حساس الامتلاء');
{
  const sim = makeSim();
  sim.press('start'); step(sim, 6); sim.release('start');
  let guard = 0;
  while (!q(sim, 'I0.3') && guard++ < 500) step(sim, 1);
  step(sim, 30);                            // الفوهة تنزل
  const mid = snap(sim);
  ok('الفوهة نزلت', mid.bottling.nozzle > 0.8, mid.bottling.nozzle);
  step(sim, 40);                            // نص التعبئة
  const half = snap(sim).bottling;
  ok('المستوى بيطلع في الأزازة', half.fillPct > 10 && half.fillPct < 100, half.fillPct);
  ok('نسبة الامتلاء بتتكتب في MW11', sim.engine.getWord('MW11') > 10, sim.engine.getWord('MW11'));
  guard = 0;
  while (!q(sim, 'I0.4') && guard++ < 400) step(sim, 1);
  eq('حساس الامتلاء I0.4 اشتغل', q(sim, 'I0.4'), true);
  eq('الأزازة وصلت ١٠٠٪', snap(sim).bottling.fillPct, 100);
  step(sim, 3);
  eq('الصمام قفل بعد الامتلاء', q(sim, 'Q0.1'), false);
  eq('ذاكرة «اتملت» M0.2 اتثبتت', q(sim, 'M0.2'), true);
  eq('رأس التغطية نزل', q(sim, 'Q0.2'), true);
}

section('٤) التغطية والخروج والعدّ');
{
  const sim = makeSim();
  sim.press('start'); step(sim, 6); sim.release('start');
  let guard = 0;
  while (!q(sim, 'I0.5') && guard++ < 900) step(sim, 1);   // استنى لحد ما الغطا يتقفل
  eq('حد التغطية السفلي I0.5 اشتغل', q(sim, 'I0.5'), true);
  eq('ذاكرة «اتغطّت» M0.3 اتثبتت', q(sim, 'M0.3'), true);
  eq('العدّاد عدّ أزازة', sim.engine.counters.C1.acc, 1);
  step(sim, 6);
  eq('رأس التغطية طلع', q(sim, 'Q0.2'), false);
  eq('السير مشي تاني بعد التغطية', q(sim, 'Q0.0'), true);

  // الأزازة تخرج من المحطة والذاكرة تتنضف
  guard = 0;
  while (q(sim, 'I0.3') && guard++ < 400) step(sim, 1);
  step(sim, 3);
  eq('الأزازة سابت المحطة', q(sim, 'I0.3'), false);
  eq('ذاكرتين التنضيف رجعوا صفر', [q(sim, 'M0.2'), q(sim, 'M0.3')], [false, false]);

  // دورة تانية كاملة
  guard = 0;
  while (!q(sim, 'I0.5') && guard++ < 1400) step(sim, 1);
  eq('أزازة تانية اتغطّت والعدّاد بقى ٢', sim.engine.counters.C1.acc, 2);
  ok('الأزاز اللي على السير بتزيد', snap(sim).bottling.bottles.length >= 2, snap(sim).bottling.bottles.length);
}

section('٥) الإيقاف والأوفرلود');
{
  const sim = makeSim();
  sim.press('start'); step(sim, 6); sim.release('start');
  let guard = 0;
  while (!q(sim, 'I0.3') && guard++ < 500) step(sim, 1);
  step(sim, 10);
  sim.press('stop'); step(sim, 6); sim.release('stop');
  step(sim, 2);
  eq('الإيقاف فصل الخط (M0.0)', q(sim, 'M0.0'), false);
  eq('السير وقف', q(sim, 'Q0.0'), false);
  eq('الصمام قفل', q(sim, 'Q0.1'), false);
  eq('اللمبة طفت', q(sim, 'Q0.4'), false);
  const frozen = snap(sim).bottling.fillPct;
  step(sim, 50);
  eq('الأزازة مابتملتش وهي واقفة', snap(sim).bottling.fillPct, frozen);

  // أوفرلود أثناء التشغيل
  const sim2 = makeSim();
  sim2.press('start'); step(sim2, 6); sim2.release('start');
  step(sim2, 20);
  sim2.toggleOverload();
  step(sim2, 3);
  eq('الأوفرلود فصل الخط', q(sim2, 'M0.0'), false);
  eq('شموس الإنذار نوّرت', q(sim2, 'Q0.5'), true);
  eq('السير وقف', q(sim2, 'Q0.0'), false);
}

section('٦) المضخة بتغذّي الخزان بالتحكم التناظري');
{
  const sim = makeSim();
  sim.press('start'); step(sim, 6); sim.release('start');
  // نستنزف الخزان بالتعبئة المتكررة لحد ما يوصل تحت ٣٠٪
  let guard = 0;
  let sawPump = false;
  let lowSeen = 999;
  while (guard++ < 6000) {
    sim.stepOnce();
    const s = snap(sim).bottling;
    if (s.pump) sawPump = true;
    if (s.tankPct < lowSeen) lowSeen = s.tankPct;
    if (sawPump && s.tankPct > 65) break;
  }
  ok('الخزان نزل تحت ٣٠٪ فالمضخة اشتغلت', sawPump, { lowSeen, guard });
  ok('والمضخة رجّعت المنسوب فوق ٦٥٪', snap(sim).bottling.tankPct > 65, snap(sim).bottling.tankPct);
  eq('حساس الخزان الواطي I0.6 اتفك بعد التغذية', q(sim, 'I0.6'), false);
}

console.log('\n' + '─'.repeat(50));
console.log('نجح: ' + pass + '   فشل: ' + fail);
if (fail) { console.log('اللي فشل: ' + fails.join(' | ')); process.exit(1); }
