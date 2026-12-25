/* سَلَّم — ضبط تلقائي لحلقة PID بطريقة Relay Feedback (Åström–Hägglund)
 *
 * بنشغّل برنامج المستخدم على المعدة الحقيقية (نفس الـsim)، وبدل بلوك PID بنحط
 * مخرج ريلاي (bang-bang) حوالين نقطة الضبط. الاهتزاز الناتج بيدينا:
 *   Ku = 4·d / (π·a)   حيث d = نصف مدى الريلاي، a = نصف سعة الاهتزاز
 *   Tu = دورة الاهتزاز
 * وبعدين قواعد Ziegler–Nichols:
 *   Kp = 0.6·Ku، Ti = Tu/2، Td = Tu/8، Ki = Kp/Ti، Kd = Kp·Td
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.PlcAutotune = factory(); }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  function findPid(program) {
    return (program.rungs || []).filter(function (r) { return r.out && r.out.kind === 'PID'; })[0] || null;
  }

  function wordOf(engine, operand, fallback) {
    if (operand == null) return fallback;
    if (typeof operand === 'number') return operand;
    var s = String(operand).toUpperCase();
    if (/^MW\d+$/.test(s)) return engine.getWord(s);
    var n = Number(operand);
    return isFinite(n) ? n : fallback;
  }

  // simFactory: دالة بترجّع sim جديد (PlcSim.createSim)
  function relay(program, simFactory, opts) {
    opts = opts || {};
    var stepMs = opts.stepMs || 20;
    var pid = findPid(program);
    if (!pid) return { ok: false, error: 'مفيش بلوك PID في البرنامج' };
    var sim = simFactory({ stepMs: stepMs });
    sim.load(JSON.parse(JSON.stringify(program)));
    sim.setRunning(false);
    var engine = sim.engine;
    var outAddr = pid.out.addr;
    var lo = pid.out.min == null ? 0 : Number(pid.out.min);
    var hi = pid.out.max == null ? 100 : Number(pid.out.max);
    var d = (hi - lo) / 2;
    var hyst = opts.hysteresis == null ? Math.max(0.5, (hi - lo) * 0.02) : opts.hysteresis;
    var totalMs = opts.totalMs || 40000;
    var settleMs = opts.settleMs || 8000;
    var samples = [];
    var relayState = hi;
    var lastSwitch = 0;
    var minHalf = opts.minHalfPeriodMs || 400;

    for (var t = 0; t <= totalMs; t += stepMs) {
      if (t === 200) sim.press('start');
      if (t === 420) sim.release('start');
      if (t === 900 && opts.spTarget == null) {
        var sp0 = wordOf(engine, pid.out.sp, 50);
        opts.spTarget = Math.max(5, Math.min(95, Math.round(sp0 + 15)));
      }
      if (t >= 1000 && opts.spTarget != null && /^MW\d+$/.test(String(pid.out.sp || '').toUpperCase())) {
        engine.setWord(String(pid.out.sp), Math.round(opts.spTarget));
      }
      if (t >= 800) {
        var pv = wordOf(engine, pid.out.pv, 0);
        var sp = wordOf(engine, pid.out.sp, 0);
        var want = relayState;
        if (pv < sp - hyst) want = hi;
        else if (pv > sp + hyst) want = lo;
        // أقل مدة بين تبديلتين: من غيرها الريلاي بيترعش كل دورة وبيقرا ضوضاء مش ديناميكا
        if (want !== relayState && (t - lastSwitch) >= minHalf) { relayState = want; lastSwitch = t; }
        engine.setWord(outAddr, Math.round(relayState));
      }
      sim.stepOnce();
      if (t >= settleMs) samples.push({ t: t, pv: wordOf(engine, pid.out.pv, 0), out: relayState });
    }
    if (samples.length < 50) return { ok: false, error: 'مفيش عيّنات كفاية' };

    // نلاقي القمم (max/min) في الـ PV ونحسب السعة والدورة
    var peaks = [], troughs = [];
    for (var i = 2; i < samples.length - 2; i++) {
      var a = samples[i - 1].pv, b = samples[i].pv, c = samples[i + 1].pv;
      if (b > a && b >= c) peaks.push(samples[i]);
      if (b < a && b <= c) troughs.push(samples[i]);
    }
    if (peaks.length < 2 || troughs.length < 2) {
      return { ok: false, error: 'الحلقة ماحصلتش اهتزاز واضح — جرّب مدى أكبر للريلاي أو وقت أطول' };
    }
    var lastPeaks = peaks.slice(-3), lastTroughs = troughs.slice(-3);
    var amp = 0, cnt = 0;
    var n = Math.min(lastPeaks.length, lastTroughs.length);
    for (var k = 0; k < n; k++) { amp += Math.abs(lastPeaks[k].pv - lastTroughs[k].pv) / 2; cnt++; }
    amp = amp / Math.max(1, cnt);
    var periods = [];
    for (var p = 1; p < lastPeaks.length; p++) periods.push(lastPeaks[p].t - lastPeaks[p - 1].t);
    var tu = periods.length ? periods.reduce(function (x, y) { return x + y; }, 0) / periods.length / 1000 : 0;
    if (!(amp > 0.05) || !(tu > 0.2)) {
      return { ok: false, error: 'الاهتزاز ضعيف أو مش منتظم (a=' + amp.toFixed(2) + '، Tu=' + tu.toFixed(2) + 'ث)' };
    }
    var ku = (4 * d) / (Math.PI * amp);
    var kp = 0.6 * ku;
    var ti = tu / 2;
    var td = tu / 8;
    var ki = kp / ti;
    var kd = kp * td;
    return {
      ok: true, method: 'relay (Ziegler–Nichols)',
      ku: ku, tu: tu, amp: amp, relayStep: d, spTarget: opts.spTarget,
      kp: round(kp), ki: round(ki), kd: round(kd),
      cycles: lastPeaks.length, samples: samples.length
    };
  }

  function round(v) { return Math.round(v * 1000) / 1000; }

  // بعد ما نحط الأرباح: نشغّل الحلقة ونتأكد إنها بتستقر على نقطة الضبط
  function verifyLoop(program, simFactory, opts) {
    opts = opts || {};
    var stepMs = opts.stepMs || 20;
    var totalMs = opts.totalMs || 60000;
    var pid = findPid(program);
    if (!pid) return { ok: false, error: 'مفيش بلوك PID' };
    var sim = simFactory({ stepMs: stepMs });
    sim.load(JSON.parse(JSON.stringify(program)));
    sim.setRunning(false);
    var engine = sim.engine;
    var trace = [];
    for (var t = 0; t <= totalMs; t += stepMs) {
      if (t === 200) sim.press('start');
      if (t === 420) sim.release('start');
      if (t >= 1000 && opts.spTarget != null && /^MW\d+$/.test(String(pid.out.sp || '').toUpperCase())) {
        engine.setWord(String(pid.out.sp), Math.round(opts.spTarget));
      }
      sim.stepOnce();
      if (t % 500 === 0 && t > 4000) trace.push({ t: t, pv: wordOf(engine, pid.out.pv, 0), out: engine.getWord(pid.out.addr) });
    }
    var sp = wordOf(engine, pid.out.sp, 0);
    var tail = trace.slice(-6);
    var avg = tail.length ? tail.reduce(function (a, b) { return a + b.pv; }, 0) / tail.length : 0;
    var band = tail.length ? Math.max.apply(null, tail.map(function (x) { return Math.abs(x.pv - sp); })) : 999;
    return { ok: band <= (opts.band || 5), sp: sp, pvFinal: Math.round(avg * 10) / 10, maxDev: Math.round(band * 10) / 10, trace: trace };
  }

  // بيكتب النتايج جوه بلوك PID نفسه
  function apply(program, gains) {
    var pid = findPid(program);
    if (!pid) return false;
    pid.out.kp = gains.kp;
    pid.out.ki = gains.ki;
    pid.out.kd = gains.kd;
    return true;
  }

  return { relay: relay, apply: apply, findPid: findPid, verifyLoop: verifyLoop };
});
