/* اختبارات الضبط التلقائي: ريلاي حقيقي على حلقة المنسوب + تطبيق الأرباح + استقرار الحلقة */
'use strict';
const AT = require('../autotune.js');
const PlcSim = require('../sim.js');
const PROGRAMS = require('../programs-v68.js');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}
function section(t) { console.log('\n' + t); }
const prog = () => JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === 'pid-level')[0]));

section('١) الريلاي بيقيس Ku وTu من المعدة');
const r = AT.relay(prog(), PlcSim.createSim, { totalMs: 60000 });
ok('الضبط رجع نتيجة', r.ok, r);
ok('Ku رقم موجب', r.ok && r.ku > 0, r.ku);
ok('Tu بالثواني في نطاق معقول', r.ok && r.tu > 0.2 && r.tu < 30, r.tu);
ok('الأرباح اتحسبت', r.ok && r.kp > 0 && r.ki > 0 && r.kd >= 0, { kp: r.kp, ki: r.ki, kd: r.kd });

section('٢) تطبيق الأرباح على بلوك PID');
{
  const p = prog();
  ok('اتكتبت في البلوك', AT.apply(p, r), null);
  const pid = AT.findPid(p);
  ok('Kp الجديد في البلوك', pid.out.kp === r.kp, pid.out.kp);
}

section('٣) الحلقة بعد الضبط بتحافظ على نقطة الضبط');
{
  const p = prog();
  AT.apply(p, r);
  const v = AT.verifyLoop(p, PlcSim.createSim, { totalMs: 90000, spTarget: r.spTarget });
  ok('الحلقة استقرت جوه ±5 من SP', v.ok, { pv: v.pvFinal, sp: v.sp, dev: v.maxDev });
  ok('نقطة الضبط اتحدت للاختبار', r.spTarget > 0, r.spTarget);
  ok('مخرج التحكم بيتحرك (شغّل ووقف)', v.trace.some(x => x.out > 0) && v.trace.some(x => x.out === 0), v.trace.slice(0, 3));
}

section('٤) برنامج من غير PID بيترفض بوضوح');
{
  const bad = AT.relay({ rungs: [{ id: 'r', nodes: [], out: { id: 'o', kind: 'coil', addr: 'Q0.0' } }] }, PlcSim.createSim, {});
  ok('رسالة واضحة', !bad.ok && /PID/.test(bad.error), bad);
}


section('٥) بديل اختبار الخطوة (IMC) + رسالة واضحة لو الاتنين فشلوا');
{
  const p = prog();
  const st = AT.step(p, PlcSim.createSim, { totalMs: 45000 });
  ok('اختبار الخطوة رجّع نتيجة', st.ok, st);
  ok('فيه τ وθ وK', st.ok && st.tau > 0 && st.theta >= 0 && isFinite(st.k), { k: st.k, tau: st.tau, theta: st.theta });
  const t = AT.tune(p, PlcSim.createSim, {});
  ok('tune بيرجّع طريقة معروفة', t.ok && /relay|step/.test(t.method), t.method);
  const noPid = AT.tune({ rungs: [{ id: 'r', nodes: [], out: { id: 'o', kind: 'coil', addr: 'Q0.0' } }] }, PlcSim.createSim, {});
  ok('من غير PID الرسالة واضحة', !noPid.ok && /PID/.test(noPid.error), noPid.error);
}

console.log('\n' + (fail ? 'فشل ' + fail : 'نجح: ' + pass));
process.exit(fail ? 1 : 0);
