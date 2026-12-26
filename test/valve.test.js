/* اختبارات زمن استجابة الصمام: الفوهة بتاخد وقت تفتح، والتعبئة مش بتبدأ قبلها */
'use strict';
const PlcSim = require('../sim.js');
const PROGRAMS = require('../programs-v68.js');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}
function section(t) { console.log('\n' + t); }
const lineProg = () => JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === 'bottling-line')[0]));

function run(cfg, ms, marks) {
  const sim = PlcSim.createSim({ stepMs: 20 });
  sim.load(lineProg()); sim.setRunning(false);
  if (cfg) sim.command({ t: 'valveTiming', cfg: cfg });
  sim.press('start'); for (let i = 0; i < 3; i++) sim.stepOnce(); sim.release('start');
  const s = {};
  for (let t = 0; t <= ms; t += 20) {
    sim.stepOnce();
    if (marks.indexOf(t) !== -1) s[t] = {
      nozzle: +(sim.plant.state.nozzle || 0).toFixed(2),
      fill: sim.plant.state.fillPct,
      valve: sim.plant.state.valve ? 1 : 0,
      openMs: sim.plant.snapshot().valveOpenMs
    };
  }
  return s;
}

const marks = [400, 800, 1200, 2000, 3000, 4000, 6000, 8000];

section('١) الصمام الافتراضي (٣٤٠ مللي) بيفتح بسرعة');
{
  const s = run(null, 4000, marks);
  ok('الزمن الافتراضي ٣٤٠ مللي', s[400].openMs === 340, s[400]);
  ok('وبيفتح ويعبّي عند ٤ث', s[4000].fill > 0 && s[4000].nozzle > 0.95, s[4000]);
}

section('٢) صمام بطيء (٢ ث): التعبئة بتتأخر');
{
  const s = run({ openMs: 2000, closeMs: 400 }, 8000, marks);
  ok('الصمام اتفتح في البرنامج عند ٤ث', s[4000].valve === 1, s[4000]);
  ok('بس الفوهة لسه بتنزل (أقل من ٠.٦)', s[4000].nozzle < 0.6, s[4000]);
  ok('ولا نقطة تعبئة عند ٤ث', s[4000].fill === 0, s[4000]);
  ok('وبعد ما فتحت: تعبئة فعلية عند ٦ث', s[6000].fill > 10, s[6000]);
  ok('وزمن الفتح البطيء وصل للمعدة', s[4000].openMs === 2000, s[4000]);
}

section('٣) صمام سريع (٥٠ مللي)');
{
  const s = run({ openMs: 50, closeMs: 50 }, 4000, marks);
  ok('صمام سريع: تعبئة بدأت عند ٤ث', s[4000].fill > 0, s[4000]);
  ok('صمام سريع: فوهة مفتوحة كاملة عند ٤ث', s[4000].nozzle > 0.95, s[4000]);
}

console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
process.exit(fail ? 1 : 0);
