/* اختبارات POUs: التوافق مع الملفات القديمة، توسيع البلوكات، والسلوك على الماكينة */
'use strict';
const P = require('../pou.js');
const PlcSim = require('../sim.js');

let pass = 0, fail = 0;
const fails = [];
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; fails.push(name); console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}
function eq(name, a, b) { const s = JSON.stringify(a) === JSON.stringify(b); ok(name, s, s ? null : { actual: a, expected: b }); }
function section(t) { console.log('\n' + t); }

section('١) توافق الملفات القديمة');
{
  const v1 = { id: 'old1', rungs: [{ id: 'r1', nodes: [], out: { id: 'o1', kind: 'coil', addr: 'Q0.0' } }] };
  const m1 = P.normalize(JSON.parse(JSON.stringify(v1)));
  eq('v1 بياخد schemaVersion 3', m1.schemaVersion, 3);
  eq('v1 بياخد pous فاضية', m1.pous, []);
  eq('v1 رنقاته زي ما هي', m1.rungs.length, 1);

  const v2 = { id: 'old2', rungs: [], st: 'Q0.0 := I0.0;', hmi: { id: 'x', elements: [] }, tags: { 'Q0.0': 'موتور' } };
  const m2 = P.normalize(JSON.parse(JSON.stringify(v2)));
  eq('v2 الكود محفوظ', m2.st, 'Q0.0 := I0.0;');
  eq('v2 الشاشة محفوظة', m2.hmi.id, 'x');
  eq('v2 العناوين محفوظة', m2.tags['Q0.0'], 'موتور');

  const store = P.migrate({ v: 2, active: 'a', programs: [JSON.parse(JSON.stringify(v1)), JSON.parse(JSON.stringify(v2))] });
  eq('المتجر القديم اترقّى', store.v, 3);
  eq('كل برنامج في المتجر بقى v3', store.programs.map(p => p.schemaVersion), [3, 3]);
  ok('البرامج القديمة مافيهاش بلوكات مكسورة', store.programs.every(p => Array.isArray(p.instances) && p.instances.length === 0));
}

section('٢) توسيع البلوكات');
{
  const prog = P.normalize({
    rungs: [],
    instances: [
      { typeId: 'fb-seal-in', name: 'P1', map: { start: 'I0.0', stop: 'I0.1', overload: 'I0.2', out: 'Q0.0' } },
      { typeId: 'fb-ton-lamp', name: 'L1', map: { enable: 'Q0.0', lamp: 'Q0.1', T: 'T1' } }
    ]
  });
  const rungs = P.expandAll(prog);
  eq('عدد الرنقات الموسّعة', rungs.length, 3);
  eq('عنوان المخرج اتحوّل', rungs[0].out.addr, 'Q0.0');
  eq('التماس الأول اتحوّل', rungs[0].nodes[0].branches[0][0].addr, 'I0.0');
  eq('المؤقت اتحوّل', rungs[1].out.addr, 'T1');
  eq('الزمن الثابت اتاخد من تعريف البلوك', String(rungs[1].out.preset), '3000');
  ok('كل رنق ليه id جديد', rungs.every((r, i) => r.id && r.id !== rungs[(i + 1) % rungs.length].id));
  eq('ناقص عنوان', P.missingParams(prog, { typeId: 'fb-seal-in', map: { start: 'I0.0' } }), ['زرار إيقاف', 'أوفرلود', 'المخرج']);
}

section('٣) UDT');
{
  const prog = P.normalize({ rungs: [], udts: [{ name: 'Motor', fields: [{ name: 'speed', addr: 'MW5' }, { name: 'run', addr: 'M0.1' }] }] });
  eq('عنوان حقل في الهيكل', P.udtAddr(prog, 'Motor.speed'), 'MW5');
  eq('استبدال في كود ST', P.resolveUdtRefs('MW0 := Motor.speed; X := Motor.run;', prog), 'MW0 := MW5; X := M0.1;');
  eq('هيكل مش موجود', P.udtAddr(prog, 'Pump.speed'), null);
}

section('٤) البلوك الموسّع بيتنفّذ فعلاً على الماكينة');
{
  const prog = P.normalize({
    rungs: [],
    instances: [{ typeId: 'fb-seal-in', name: 'M1', map: { start: 'I0.0', stop: 'I0.1', overload: 'I0.2', out: 'Q0.0' } }]
  });
  const sim = PlcSim.createSim({ stepMs: 20 });
  sim.load({ id: 'pou-run', rungs: P.expandAll(prog), plant: 'bottling' });
  sim.setRunning(false);
  const step = (n) => { for (let i = 0; i < n; i++) sim.stepOnce(); };
  step(3);
  eq('المخرج واقف قبل التشغيل', sim.engine.getBit('Q0.0'), false);
  sim.press('start'); step(3); sim.release('start'); step(3);
  eq('القفل الذاتي شغّل المخرج', sim.engine.getBit('Q0.0'), true);
  sim.press('stop'); step(3); sim.release('stop'); step(3);
  eq('الإيقاف فصل المخرج', sim.engine.getBit('Q0.0'), false);
}

console.log('\n' + (fail ? 'فشل ' + fail : 'نجح: ' + pass));
process.exit(fail ? 1 : 0);
