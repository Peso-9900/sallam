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

  // كلمة MW مش مستخدمة في البرنامج (نستخدمها لمخرج الـPID وقت اختبار الخطوة)
  function freeWord(program) {
    var txt = JSON.stringify(program) || '';
    var max = 0, m;
    var re = /MW(\d+)/g;
    while ((m = re.exec(txt)) !== null) { var n = parseInt(m[1], 10); if (n > max) max = n; }
    return 'MW' + (max + 10);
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
    var switchTimes = [];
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
        if (want !== relayState && (t - lastSwitch) >= minHalf) { relayState = want; lastSwitch = t; switchTimes.push(t); }
        engine.setWord(outAddr, Math.round(relayState));
      }
      sim.stepOnce();
      if (t >= settleMs) samples.push({ t: t, pv: wordOf(engine, pid.out.pv, 0), out: relayState });
    }
    if (samples.length < 50) return { ok: false, error: 'مفيش عيّنات كفاية' };

    // تحليل بالاعتماد على لحظات تبديل الريلاي نفسها (أدق من قمم الضوضاء):
    // الدورة = ضعف متوسط الزمن بين تبديلتين، والسعة = نصف مدى الـPV في آخر دورتين
    var switches = switchTimes.slice(-5);
    if (switches.length < 2) return { ok: false, error: 'الريلاي مابدّلش كفاية — جرّب وقت أطول أو مدى أكبر' };
    var halfs = [];
    for (var q = 1; q < switches.length; q++) halfs.push(switches[q] - switches[q - 1]);
    var halfAvg = halfs.reduce(function (x, y) { return x + y; }, 0) / halfs.length;
    var tu = (2 * halfAvg) / 1000;
    var winStart = switches[0];
    var tail = samples.filter(function (smp) { return smp.t >= winStart; });
    if (tail.length < 10) return { ok: false, error: 'مفيش عيّنات كفاية بعد التبديلات' };
    var maxPv = Math.max.apply(null, tail.map(function (x) { return x.pv; }));
    var minPv = Math.min.apply(null, tail.map(function (x) { return x.pv; }));
    var amp = (maxPv - minPv) / 2;
    if (!(amp > 0.2) || !(tu > 0.2)) {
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
      cycles: switches.length, samples: samples.length
    };
  }

  /* بديل لما الريلاي مايقيسش: اختبار خطوة في الحلقة المفتوحة (Open-loop step) + قواعد IMC
   * بنثبّت المخرج على قيمة قاعدة، وبعد ٥ ثواني بنعمل خطوة +ΔCO، وبنقيس:
   *   K = ΔPV/ΔCO (كسب العملية)، θ = زمن الميت (أول تغيّر ملحوظ)، τ = الزمن لحد ٦٣.٢٪ من التغيّر
   * وقواعد IMC: Kc = τ / (K·(λ+θ)) مع λ = max(θ, 0.1τ)، Ti = τ، Td = 0
   */
  function step(program, simFactory, opts) {
    opts = opts || {};
    var stepMs = opts.stepMs || 20;
    var pid = findPid(program);
    if (!pid) return { ok: false, error: 'مفيش بلوك PID في البرنامج' };
    // الحلقة المفتوحة فعلاً: البلوك بيفضل شغال ويكتب في كلمة حرة، والكلمة اللي المعدة
    // بتقراها بتفضل بإيدنا — من غير كده الـPID بيكتب فوق الخطوة كل دورة والقياس يطلع غلط.
    var openProgram = JSON.parse(JSON.stringify(program));
    var openPid = findPid(openProgram);
    var driveAddr = String(pid.out.addr).toUpperCase();
    var scratch = freeWord(program);
    if (openPid && openPid.out) openPid.out.addr = scratch;
    var sim = simFactory({ stepMs: stepMs });
    sim.load(openProgram);
    sim.setRunning(false);
    var engine = sim.engine;
    var lo = pid.out.min == null ? 0 : Number(pid.out.min);
    var hi = pid.out.max == null ? 100 : Number(pid.out.max);
    var base = lo + (hi - lo) * 0.2;
    var delta = (hi - lo) * 0.25;
    var tStep = 5000, totalMs = opts.totalMs || 45000;
    var pv0 = null, pvEnd = null, t63 = null, tDead = null;
    var samples = [];
    for (var t = 0; t <= totalMs; t += stepMs) {
      if (t === 200) sim.press('start');
      if (t === 420) sim.release('start');
      if (t === 1000 && opts.spTarget != null && /^MW\d+$/.test(String(pid.out.sp || '').toUpperCase())) {
        engine.setWord(String(pid.out.sp), Math.round(opts.spTarget));
      }
      var outv = t < tStep ? base : base + delta;
      if (t >= 800) engine.setWord(driveAddr, Math.round(outv));
      sim.stepOnce();
      var pv = wordOf(engine, pid.out.pv, 0);
      samples.push({ t: t, pv: pv });
      if (t === tStep - stepMs) pv0 = pv;
      if (t === totalMs) pvEnd = pv;
    }
    if (pv0 == null || pvEnd == null) return { ok: false, error: 'مفيش عيّنات كفاية' };
    var dPV = pvEnd - pv0;
    if (Math.abs(dPV) < 0.5) {
      return { ok: false, error: 'مفيش استجابة للخطوة (ΔPV=' + dPV.toFixed(2) + ') — الحلقة مش حساسة للمخرج في النطاق ده' };
    }
    var target = pv0 + 0.632 * dPV;
    var sign = dPV > 0 ? 1 : -1;
    for (var i = 0; i < samples.length; i++) {
      var smp = samples[i];
      if (smp.t < tStep) continue;
      var dev = (smp.pv - pv0) * sign;
      if (tDead == null && dev > Math.abs(dPV) * 0.02) tDead = smp.t - tStep;
      if (t63 == null && (smp.pv - pv0) * sign >= Math.abs(target - pv0)) { t63 = smp.t - tStep; break; }
    }
    if (t63 == null) t63 = totalMs - tStep;
    var theta = (tDead == null ? stepMs : tDead) / 1000;
    var tau = Math.max(0.05, t63 / 1000 - theta);
    var K = dPV / delta;
    if (!isFinite(K) || Math.abs(K) < 1e-6) return { ok: false, error: 'كسب العملية غير صالح' };
    var lambda = Math.max(theta, 0.1 * tau);
    var kc = tau / (K * (lambda + theta));
    var ti = tau;
    var kp = Math.abs(kc), ki = Math.abs(kc / ti), kd = 0;
    // تقدير مش معقول (زمن صغير جدًا أو كسب ضعيف جدًا) = مفيش قياس موثوق
    if (!(tau >= 0.3) || Math.abs(K) < 0.01 || kp > 100) {
      return { ok: false, error: 'تقدير الخطوة مش موثوق (K=' + round(K) + '، τ=' + round(tau) + 'ث، Kp=' + round(kp) + ')' };
    }
    return {
      ok: true, method: 'step (IMC)',
      k: round(K), tau: round(tau), theta: round(theta),
      kp: round(kp), ki: round(ki), kd: round(kd),
      spTarget: opts.spTarget, samples: samples.length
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

  // المحاولة الكاملة: ريلاي الأول، ولو ما قاسش بنجرّب خطوة (IMC)
  function tune(program, simFactory, opts) {
    var r = relay(program, simFactory, opts || {});
    if (r.ok) return r;
    var s2 = step(program, simFactory, opts || {});
    if (s2.ok) { s2.fallbackFrom = r.error; return s2; }
    return { ok: false, error: r.error + ' — وكمان اختبار الخطوة: ' + s2.error };
  }

  return { relay: relay, step: step, tune: tune, apply: apply, findPid: findPid, verifyLoop: verifyLoop };
});
