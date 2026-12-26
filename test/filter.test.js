/* اختبارات فلتر المدخل التناظري: ثابت زمني بيقلل ضوضاء القراءة من غير ما يغيّر المتوسط */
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

function run(noisePct, tauMs, ms, idle) {
  const sim = PlcSim.createSim({ stepMs: 20 });
  sim.load(lineProg()); sim.setRunning(false);
  sim.command({ t: 'noise', cfg: { levelPct: noisePct } });
  sim.command({ t: 'filter', cfg: { tauMs: tauMs } });
  if (!idle) { sim.press('start'); for (let i = 0; i < 3; i++) sim.stepOnce(); sim.release('start'); }
  const rows = [];
  for (let t = 0; t <= ms; t += 20) {
    sim.stepOnce();
    if (t > 3000) rows.push({ raw: sim.plant.state.noiseDev, filt: sim.plant.state.noiseFiltDev, lvl: sim.plant.state.levelFilt, true: sim.plant.state.tankPct });
  }
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  return { raw: avg(rows.map(r => r.raw)), filt: avg(rows.map(r => r.filt)), rows };
}

section('١) من غير فلتر: القراءة المفلترة = القراءة الخام');
{
  const r = run(5, 0, 5000, true);
  ok('نفس الانحراف تقريبًا', Math.abs(r.filt - r.raw) < 0.6, { raw: r.raw, filt: r.filt });
}

section('٢) فلتر ١ ثانية: الضوضاء بتقل');
{
  const r = run(5, 1000, 12000, true);
  ok('انحراف الفلتر أقل من نص الخام', r.filt < r.raw * 0.6, { raw: r.raw, filt: r.filt });
  ok('والفلتر لسه بيتحرك (مش متجمّد)', r.filt > 0.05, r.filt);
}

section('٣) فلتر أطول (٣ ث) بيقلل أكتر');
{
  const a = run(5, 1000, 12000, true), b = run(5, 3000, 12000, true);
  ok('٣ ث أهدى من ١ ث', b.filt < a.filt, { one: a.filt, three: b.filt });
}

section('٤) الفلتر مش بيغيّر المتوسط');
{
  const r = run(5, 2000, 14000, true);
  const avgF = r.rows.map(x => x.lvl - x.true).reduce((s, v) => s + v, 0) / r.rows.length;
  ok('متوسط الفلتر قريب من القيمة الحقيقية', Math.abs(avgF) < 1.5, avgF);
}

console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
process.exit(fail ? 1 : 0);
