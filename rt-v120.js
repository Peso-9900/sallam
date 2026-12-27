/* سَلَّم — عميل التشغيل (Runtime client)
 *
 * الواجهة مابتكلّمش المحرك مباشرة. بتكلّم rt، وrt بيبعت الأوامر للـ Worker
 * وبيرجّع آخر صورة من الحالة (snapshot). الواجهة بتقرا من الصورة دي بس.
 *
 * لو المتصفح مامعاهوش Worker (أو الـ Worker فشل قبل ما يجهز)، بنشغّل نفس
 * نواة المحاكاة في الخيط الرئيسي — نفس الكود ونفس السلوك، بس أبطأ في الرسم.
 */
(function (root) {
  'use strict';

  function emptySnap(stepMs) {
    return {
      t: 'snap', seq: 0, running: true, speed: 1, stepMs: stepMs || 20,
      scanCount: 0, clockMs: 0, cycleMs: 0, scanUs: 0, overruns: 0, divZero: 0, errors: [],
      I: [], Q: [], M: [], words: {}, timers: {}, counters: {}, live: {}, rungLive: {},
      plant: {
        rpm: 0, angle: 0, fanAngle: 0, parts: [], motor: 0, conveyor: 0, fan: 0, lamp: 0,
        ins: { start: 0, stop: 0, overload: 0, reset: 0, sensor: 0 },
        overloadTrips: 0, timeMs: 0
      }
    };
  }

  function now() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }

  function create(opts) {
    opts = opts || {};
    var rt = {
      mode: 'starting',
      snap: emptySnap(opts.stepMs),
      stepMs: opts.stepMs || 20,
      subs: [],
      pending: []
    };

    function apply(snap) {
      if (!snap || snap.t !== 'snap') return;
      rt.snap = snap;
      for (var i = 0; i < rt.subs.length; i++) {
        try { rt.subs[i](snap); } catch (e) { /* مش بنوقع الرسم كله عشان مشترك واحد */ }
      }
    }

    function send(m) {
      if (rt._w) { rt._w.postMessage(m); return; }
      if (rt._sim) { rt._sim.command(m); apply(rt._sim.snapshot()); return; }
      rt.pending.push(m);
    }

    /* ------------------------- المسار ١: Worker ------------------------ */

    var workerOk = false;
    if (typeof Worker !== 'undefined' && !opts.forceInline) {
      try {
        var w = new Worker(opts.workerUrl || 'worker-v137.js');
        w.onmessage = function (ev) {
          var d = ev.data || {};
          if (d.t === 'ready') {
            workerOk = true;
            rt.mode = 'worker';
            rt.ready = true;
            var q = rt.pending.splice(0);
            for (var i = 0; i < q.length; i++) w.postMessage(q[i]);
            return;
          }
          if (d.t === 'snap') apply(d);
        };
        w.onerror = function () {
          if (workerOk) return;           // اشتغل وبعدين وقع: نسيب الحالة الأخيرة
          try { w.terminate(); } catch (e) {}
          rt._w = null;
          startInline();
        };
        rt._w = w;
      } catch (e) {
        rt._w = null;
      }
    }
    if (!rt._w) startInline();

    /* --------------------- المسار ٢: الخيط الرئيسي -------------------- */

    function startInline() {
      if (rt._sim || typeof root.PlcSim === 'undefined') return;
      var sim = root.PlcSim.createSim({ stepMs: rt.stepMs });
      rt._sim = sim;
      rt.mode = 'inline';
      rt.ready = true;
      var q = rt.pending.splice(0);
      for (var i = 0; i < q.length; i++) sim.command(q[i]);
      var last = now();
      (function loop() {
        var t = now();
        sim.tick(t - last);
        last = t;
        apply(sim.snapshot());
        setTimeout(loop, 16);
      })();
    }

    /* ---------------------------- الأوامر ----------------------------- */

    rt.onSnap = function (cb) { rt.subs.push(cb); return cb; };
    rt.load = function (program) { send({ t: 'load', program: program }); };
    rt.setAnalog = function (cfg) { send({ t: 'analog', cfg: cfg }); };
    rt.setForce = function (addr, v) { send({ t: 'force', addr: addr, v: v === null ? null : (v ? 1 : 0) }); };
    rt.reset = function () { send({ t: 'reset' }); };
    rt.setRunning = function (v) { send({ t: 'run', v: !!v }); };
    rt.setSpeed = function (v) { send({ t: 'speed', v: v }); };
    rt.press = function (name) { send({ t: 'press', name: name }); };
    rt.release = function (name) { send({ t: 'release', name: name }); };
    rt.toggleOverload = function () {
      var next = !rt.snap.plant.ins.overload;
      send({ t: 'overload' });
      return next;
    };
    rt.setDrive = function (cfg) { send({ t: 'drive', cfg: cfg }); return true; };
    rt.setValveTiming = function (cfg) { send({ t: 'valveTiming', cfg: cfg || {} }); return true; };
    rt.setNoise = function (cfg) { send({ t: 'noise', cfg: cfg || {} }); return true; };
    rt.setFilter = function (cfg) { send({ t: 'filter', cfg: cfg || {} }); return true; };
    rt.setScale = function (cfg) { send({ t: 'scale', cfg: cfg || {} }); return true; };
    rt.setDevAlarm = function (cfg) { send({ t: 'devAlarm', cfg: cfg || {} }); return true; };
    rt.clearEvents = function () { send({ t: 'clearEvents' }); return true; };
    rt.estop = function (on) { send({ t: 'estop', v: !!on }); return !!on; };
    rt.setFault = function (addr, kind) { send({ t: 'fault', addr: addr, kind: kind || '' }); return true; };
    rt.writeBit = function (addr, v) { send({ t: 'bit', addr: addr, v: !!v }); };
    rt.writeWord = function (addr, v) { send({ t: 'word', addr: addr, v: v }); };
    rt.step = function () { send({ t: 'step' }); };
    rt.setValveClosed = function (closed) { send({ t: 'valve', closed: !!closed }); };
    rt.ping = function () { send({ t: 'ping' }); };

    /* --------------------------- القراءة ------------------------------ */

    rt.bit = function (addr) {
      var p = root.Plc.parseAddr(addr);
      if (!p) return false;
      var s = rt.snap;
      if (p.area === 'T') { var t = s.timers[String(addr).toUpperCase()]; return !!(t && t.dn); }
      if (p.area === 'C') { var c = s.counters[String(addr).toUpperCase()]; return !!(c && c.dn); }
      var arr = s[p.area];
      return !!(arr && arr[p.index]);
    };
    rt.word = function (addr) {
      var v = rt.snap.words[String(addr).toUpperCase()];
      return typeof v === 'number' ? v : 0;
    };
    rt.real = function (addr) {
      var v = rt.snap.reals && rt.snap.reals[String(addr).toUpperCase()];
      return typeof v === 'number' ? v : 0;
    };
    rt.timer = function (addr) {
      var t = rt.snap.timers[String(addr).toUpperCase()];
      return t ? { acc: t.acc, preset: t.preset, dn: !!t.dn, en: !!t.en, type: t.type } : null;
    };
    rt.counter = function (addr) {
      var c = rt.snap.counters[String(addr).toUpperCase()];
      return c ? { acc: c.acc, preset: c.preset, dn: !!c.dn } : null;
    };
    // سجل الأحداث جاي من المصنع: خط التعبئة عنده log كامل، ومصنع العملية عنده أعلام إنذار
    rt.events = function () {
      var sn = rt.snap || {};
      if (sn.bottling && sn.bottling.events && sn.bottling.events.length) return sn.bottling.events;
      if (sn.plant && sn.plant.events && sn.plant.events.length) return sn.plant.events;
      var pr = sn.process;
      if (!pr) return [];
      var out = [], tm = pr.timeMs || 0, al = pr.alarms || {};
      if (pr.tripDry) out.push({ t: tm, kind: 'fault', text: 'حماية الجفاف فصلت المضخة' });
      if (pr.tripOverload) out.push({ t: tm, kind: 'fault', text: 'الأوفرلود فصل المضخة' });
      if (al.highPressure) out.push({ t: tm, kind: 'alarm', text: 'الضغط فوق الحد' });
      if (al.highLevel) out.push({ t: tm, kind: 'alarm', text: 'المنسوب فوق الحد' });
      if (al.lowLevel) out.push({ t: tm, kind: 'alarm', text: 'المنسوب تحت الحد' });
      return out;
    };
    rt.live = function (id) { return !!rt.snap.live[id]; };
    rt.rungLive = function (id) { return !!rt.snap.rungLive[id]; };

    // شكل قريب من الماكينة القديمة عشان الواجهة تفضل تقرا زي ما هي
    Object.defineProperty(rt, 'plant', {
      get: function () {
        var p = rt.snap.plant;
        return { state: p, ins: p.ins, press: rt.press, release: rt.release, toggleOverload: rt.toggleOverload, estop: rt.estop, setFault: rt.setFault };
      }
    });

    return rt;
  }

  root.PlcRT = { create: create };
})(typeof self !== 'undefined' ? self : globalThis);
