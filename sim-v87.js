/* سَلَّم — نواة المحاكاة (ساعة افتراضية + محرك + ماكينة)
 *
 * الفكرة: الزمن اللي المحرك بيمشي بيه مش زمن الساعة الحقيقية، ده زمن افتراضي
 * بيتقدّم بخطوات ثابتة (٢٠ مللي افتراضي لكل دورة مسح). عشان كده:
 *
 *   - المؤقتات والعدادات بتدّي نفس النتيجة بالظبط في كل مرة (تكرارية).
 *   - تقدر تسرّع المحاكاة ٥× أو تبطّأها من غير ما المنطق يتغيّر.
 *   - تقدر توقف الساعة وتعمل دورة واحدة (single scan) وتشوف أثرها.
 *
 * النواة دي شغالة في الـ Worker وفي الـ main thread بنفس الكود، فالسلوك واحد.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./engine.js'), require('./plant.js'), require('./process.js'), require('./line.js'), require('./bottling.js'), require('./st.js'));
  } else {
    root.PlcSim = factory(root.Plc, root.PlcPlant, root.PlcProcess, root.PlcLine, root.PlcBottling, root.PlcST);
  }
})(typeof self !== 'undefined' ? self : globalThis, function (Plc, PlcPlant, PlcProcess, PlcLine, PlcBottling, PlcST) {
  'use strict';

  var SPEEDS = [0.25, 0.5, 1, 2, 5];
  var MAX_STEPS_PER_TICK = 400;   // حماية: لو التاب كان في الخلفية منقفزش مية ألف دورة
  var MAX_REAL_DT = 250;

  // ربط مدخلات الماكينة بأسماء الزراير
  var INPUT_TO_PLANT = {
    'I0.0': 'start',
    'I0.1': 'stop',
    'I0.2': 'overload',
    'I0.3': 'sensor',
    'I0.4': 'reset'
  };

  function createSim(opts) {
    opts = opts || {};
    var stepMs = opts.stepMs || 20;

    function makePlant(kind) {
      if (kind === 'bottling' && PlcBottling) return PlcBottling.createBottlingPlant();
      if (kind === 'line' && PlcLine) return PlcLine.createLinePlant();
      if (kind === 'process' && PlcProcess) return PlcProcess.createProcessPlant();
      return PlcPlant.createPlant();
    }

    var sim = {
      stepMs: stepMs,
      speed: 1,
      running: true,
      budget: 0,
      program: null,
      engine: new Plc.Engine({ scanMs: stepMs }),
      analog: { on: false, mA: 12, noise: 0, fault: 'none' },
      forces: Object.create(null),
      plantKind: opts.plantKind || 'conveyor',
      plant: null,
      errors: [],
      seq: 0
    };
    sim.plant = makePlant(sim.plantKind);
    sim.engine.inputSource = sim.plant;

    /* --------------------------- التحكم --------------------------- */

    sim.load = function (program) {
      sim.program = program || null;
      // المشروع بيحدد المعدة: سير ولا محطة ضخ
      var kind = (program && program.plant) || opts.plantKind || 'conveyor';
      if (kind !== sim.plantKind) {
        sim.plantKind = kind;
        sim.plant = makePlant(kind);
        sim.engine.inputSource = sim.plant;
      }
      sim.errors = program ? Plc.validate(program) : [];
      if (program) Plc.indexNodes(program);
      sim.engine.load(program || { rungs: [] });
      // كتلة Structured Text (لو البرنامج فيها): بتتترجم مرة واحدة وتشتغل كل دورة
      sim.stErrors = [];
      sim.engine.st = null;
      if (program && program.st && PlcST) {
        var prep = PlcST.prepare(program.st);
        sim.stErrors = prep.errors || [];
        sim.engine.st = prep.ok ? prep : null;
      }
      sim.plant.reset();
      sim.budget = 0;
      return sim.errors;
    };

    sim.reset = function () {
      sim.engine.reset();
      sim.plant.reset();
      sim.budget = 0;
    };

    sim.setSpeed = function (v) {
      v = Number(v);
      if (!isFinite(v) || v <= 0) v = 1;
      if (v > 20) v = 20;
      sim.speed = v;
    };

    sim.setRunning = function (v) {
      sim.running = !!v;
      if (!sim.running) sim.budget = 0;
    };

    sim.press = function (name) { sim.plant.press(name); };
    sim.release = function (name) { sim.plant.release(name); };
    sim.toggleOverload = function () { return sim.plant.toggleOverload(); };

    /* ------------------- كتابة من الشاشة (HMI) -------------------- */

    // زر على الشاشة مربوط بمدخل I = زرار فيزيائي على اللوحة
    // مربوط ببت M أو Q = كتابة في ذاكرة الـ PLC زي أي HMI حقيقي
    sim.writeBit = function (addr, v) {
      var a = String(addr || '').toUpperCase().trim();
      var map = (sim.plant && sim.plant.inputMap) || INPUT_TO_PLANT;
      var name = map[a];
      if (name) {
        if (v) sim.plant.press(name); else sim.plant.release(name);
        return true;
      }
      var p = Plc.parseAddr(a);
      if (!p) return false;
      if (p.area === 'I') { sim.engine.forceInput(a, v); return true; }
      if (p.area === 'T' || p.area === 'C') return false;
      sim.engine.setBit(a, v);
      return true;
    };

    sim.writeWord = function (addr, v) {
      if (!Plc.parseWord(addr)) return false;
      sim.engine.setWord(addr, Number(v) || 0);
      return true;
    };

    /* --------------------------- الأوامر --------------------------- */

    // كل أمر جاي من الواجهة بيمرّ من هنا — نفس المسار في الـ Worker وفي الـ main thread
    sim.command = function (m) {
      if (!m || !m.t) return false;
      switch (m.t) {
        case 'load': sim.load(m.program); return true;
        case 'reset': sim.reset(); return true;
        case 'run': sim.setRunning(m.v !== false); return true;
        case 'speed': sim.setSpeed(m.v); return true;
        case 'press': sim.press(m.name); return true;
        case 'release': sim.release(m.name); return true;
        case 'overload': sim.toggleOverload(); return true;
        case 'clearEvents':
          if (sim.plant && sim.plant.clearEvents) { sim.plant.clearEvents(); return true; }
          return false;
        case 'devAlarm':
          if (sim.setDevAlarm) { sim.setDevAlarm(m.cfg || {}); return true; }
          return false;
        case 'scale':
          if (sim.plant && sim.plant.setScale) { sim.plant.setScale(m.cfg || {}); return true; }
          return false;
        case 'filter':
          if (sim.plant && sim.plant.setFilter) { sim.plant.setFilter(m.cfg || {}); return true; }
          return false;
        case 'noise':
          if (sim.plant && sim.plant.setNoise) { sim.plant.setNoise(m.cfg || {}); return true; }
          return false;
        case 'valveTiming':
          if (sim.plant && sim.plant.setValveTiming) { sim.plant.setValveTiming(m.cfg || {}); return true; }
          return false;
        case 'drive':
          if (sim.plant && sim.plant.setDrive) { sim.plant.setDrive(m.cfg || {}); return true; }
          return false;
        case 'estop':
          if (sim.plant && sim.plant.estop) { sim.plant.estop(!!m.v); return true; }
          return false;
        case 'fault':
          if (sim.plant && sim.plant.setFault) { sim.plant.setFault(m.addr, m.kind || ''); return true; }
          return false;
        case 'bit': sim.writeBit(m.addr, !!m.v); return true;
        case 'word': sim.writeWord(m.addr, m.v); return true;
        case 'force': {
          var fAddr = String(m.addr || '').toUpperCase();
          if (!/^[IQM]\d+\.[0-7]$/.test(fAddr)) return false;
          if (m.v === null || m.v === undefined) delete sim.forces[fAddr];
          else sim.forces[fAddr] = m.v ? 1 : 0;
          return true;
        }
        case 'analog':
          sim.analog = {
            on: !!(m.cfg && m.cfg.on),
            mA: Number(m.cfg && m.cfg.mA) || 4,
            noise: Number(m.cfg && m.cfg.noise) || 0,
            fault: (m.cfg && m.cfg.fault) || 'none'
          };
          return true;
        case 'step': sim.stepOnce(); return true;
        case 'valve':
          if (sim.plant.override) {
            sim.plant.override.outletClosed = !!m.closed;
            if ('v102Closed' in sim.plant.override) sim.plant.override.v102Closed = !!m.closed;
          }
          return true;
        default: return false;
      }
    };

    /* ------------------------ الساعة الافتراضية -------------------- */

    // بتتنادى من الـ host كل ما يمر وقت حقيقي
    sim.tick = function (realDtMs) {
      if (!sim.running) { sim.budget = 0; return 0; }
      var dt = Number(realDtMs);
      if (!isFinite(dt) || dt < 0) dt = 0;
      if (dt > MAX_REAL_DT) dt = MAX_REAL_DT;
      sim.budget += dt * sim.speed;
      var steps = 0;
      while (sim.budget >= stepMs && steps < MAX_STEPS_PER_TICK) {
        sim.stepOnce();
        sim.budget -= stepMs;
        steps++;
      }
      if (steps >= MAX_STEPS_PER_TICK) sim.budget = 0;
      return steps;
    };

    // دورة مسح واحدة بالترتيب الحقيقي: قراءة المدخلات ← الحل ← كتابة المخرجات ← تحديث الماكينة
    sim.stepOnce = function () {
      sim.engine.analog = sim.analog;
      sim.plant.readInputs(sim.engine);
      for (var fa in sim.forces) sim.engine.forceInput(fa, sim.forces[fa]);
      sim.engine.scan(stepMs);
      sim.plant.update(sim.engine, stepMs);
      sim.checkDeviation(stepMs);
      sim.seq++;
    };

    /* إنذار انحراف الحلقة: لو القياس بعيد عن نقطة الضبط مدة كافية، يتسجل حدث
     * (زي deviation alarm في HMI) — ومابيتكررش غير لما الحلقة ترجع جوه النطاق. */
    sim.devAlarm = { band: 10, delayMs: 5000, active: false, since: 0 };
    sim.setDevAlarm = function (cfg) {
      cfg = cfg || {};
      if (cfg.band != null && isFinite(Number(cfg.band))) sim.devAlarm.band = Math.max(0.5, Number(cfg.band));
      if (cfg.delayMs != null && isFinite(Number(cfg.delayMs))) sim.devAlarm.delayMs = Math.max(0, Number(cfg.delayMs));
      return sim.devAlarm;
    };
    sim.checkDeviation = function (dt) {
      var prog = sim.program;
      if (!prog || !prog.rungs || !sim.plant || !sim.plant.logEvent) return;
      var pid = null;
      for (var i = 0; i < prog.rungs.length && !pid; i++) {
        var r = prog.rungs[i];
        if (r && r.out && r.out.kind === 'PID') pid = r.out;
      }
      if (!pid || !/^MW\d+$/i.test(String(pid.pv || '')) || !/^MW\d+$/i.test(String(pid.sp || ''))) return;
      var pv = sim.engine.getWord(String(pid.pv).toUpperCase());
      var sp = sim.engine.getWord(String(pid.sp).toUpperCase());
      var dev = Math.abs(pv - sp);
      var da = sim.devAlarm;
      if (dev > da.band) {
        if (!da.since) da.since = sim.seq * dt;
        var held = sim.seq * dt - da.since;
        if (!da.active && held >= da.delayMs) {
          da.active = true;
          sim.plant.logEvent('deviation', 'انحراف الحلقة: PV=' + Math.round(pv) + ' بعيد عن SP=' + Math.round(sp) + ' بـ' + Math.round(dev));
          sim.plant.state.devAlarmCount = (sim.plant.state.devAlarmCount || 0) + 1;
        }
      } else {
        if (da.active) sim.plant.logEvent('deviation', 'الحلقة رجعت جوه النطاق (PV=' + Math.round(pv) + '، SP=' + Math.round(sp) + ')');
        da.active = false; da.since = 0;
      }
    };

    /* --------------------------- الحالة --------------------------- */

    sim.snapshot = function () {
      var e = sim.engine, pl = sim.plant, s = pl.state;
      var reals = Object.create(null);
      if (sim.program && sim.program.st && e.reals) {
        var mdRe = /\bMD(\d+)\b/gi, mdM;
        while ((mdM = mdRe.exec(sim.program.st))) {
          var mdI = parseInt(mdM[1], 10);
          if (typeof e.reals[mdI] === 'number') reals['MD' + mdI] = e.reals[mdI];
        }
      }
      var live = Object.create(null);
      var rungLive = Object.create(null);
      var wordsUsed = Object.create(null);
      if (sim.program && sim.program.rungs) {
        for (var i = 0; i < sim.program.rungs.length; i++) {
          var rung = sim.program.rungs[i];
          var l = rung._live;
          if (l) {
            for (var k in l) {
              if (k === '__rung' || k === '__out') continue;
              live[k] = l[k] ? 1 : 0;
            }
          }
          rungLive[rung.id] = l && l.__rung ? 1 : 0;
          collectWords(rung.nodes);
          if (rung.out && Plc.MATH_KINDS.indexOf(rung.out.kind) !== -1) {
            wordsUsed[String(rung.out.addr).toUpperCase()] = 1;
            if (Plc.parseWord(rung.out.a)) wordsUsed[String(rung.out.a).toUpperCase()] = 1;
            if (Plc.parseWord(rung.out.b)) wordsUsed[String(rung.out.b).toUpperCase()] = 1;
          }
        }
      }
      function collectWords(nodes) {
        (nodes || []).forEach(function (n) {
          if (n.kind === 'compare') {
            if (Plc.parseWord(n.a)) wordsUsed[String(n.a).toUpperCase()] = 1;
            if (Plc.parseWord(n.b)) wordsUsed[String(n.b).toUpperCase()] = 1;
          } else if (n.kind === 'group') {
            (n.branches || []).forEach(collectWords);
          }
        });
      }

      var words = {};
      // كلمات برنامج ST و"uses" لازم تبان في اللوحة زي كلمات السلم
      if (sim.program) {
        var addWord = function (addr) {
          var up = String(addr).toUpperCase();
          var pw = Plc.parseWord(up);
          if (pw && !(up in wordsUsed)) wordsUsed[up] = 1;
        };
        (sim.program.uses || []).forEach(addWord);
        // خريطة Modbus بتعرض MW0..MW15، فلازم يكونوا في اللقطة
        for (var mw = 0; mw < 16; mw++) addWord('MW' + mw);
        if (sim.program.st) {
          var mwRe = /\bMW(\d+)\b/gi, mwM;
          while ((mwM = mwRe.exec(sim.program.st))) addWord('MW' + mwM[1]);
        }
      }
      for (var w in wordsUsed) {
        var wp = Plc.parseWord(w);
        if (wp) words[w] = e.words[wp.index];
      }

      var timers = {}, counters = {};
      for (var tk in e.timers) {
        var t = e.timers[tk];
        timers[tk] = { acc: t.acc, preset: t.preset, dn: t.dn ? 1 : 0, en: t.en ? 1 : 0, type: t.type };
      }
      for (var ck in e.counters) {
        var c = e.counters[ck];
        counters[ck] = { acc: c.acc, preset: c.preset, dn: c.dn ? 1 : 0 };
      }

      return {
        t: 'snap',
        seq: sim.seq,
        running: sim.running,
        speed: sim.speed,
        stepMs: sim.stepMs,
        scanCount: e.scanCount,
        clockMs: e.clockMs,
        cycleMs: e.cycleMs,
        scanUs: e.scanUs,
        overruns: e.overruns,
        divZero: e.divZero,
        errors: sim.errors,
        I: Array.prototype.slice.call(e.bits.I),
        Q: Array.prototype.slice.call(e.bits.Q),
        M: Array.prototype.slice.call(e.bits.M),
        reals: reals,
        words: words,
        timers: timers,
        counters: counters,
        live: live,
        rungLive: rungLive,
        analog: sim.analog,
        forces: sim.forces,
        rawAnalog: e.getWord ? e.getWord('MW20') : 0,
        plantKind: sim.plantKind,
        bottling: (sim.plantKind === 'bottling' && sim.plant.snapshot) ? sim.plant.snapshot() : null,
        line: (sim.plantKind === 'line' && sim.plant.lineSnapshot) ? sim.plant.lineSnapshot() : null,
        process: sim.plantKind === 'process' ? {
          level: s.level, levelPct: s.levelPct, volume: s.volume,
          qIn: s.qIn, qOut: s.qOut, pressure: s.pressure, temp: s.temp,
          pumpOn: s.pumpOn ? 1 : 0, inletOpen: s.inletOpen ? 1 : 0, outletOpen: s.outletOpen ? 1 : 0,
          beacon: s.beacon ? 1 : 0, tripDry: s.tripDry ? 1 : 0, tripOverload: s.tripOverload ? 1 : 0,
          reliefOpen: s.reliefOpen ? 1 : 0, trips: s.trips, litresPumped: s.litresPumped,
          alarms: s.alarms, timeMs: pl.timeMs
        } : null,
        plant: {
          rpm: s.rpm || 0, angle: s.angle || 0, fanAngle: s.fanAngle || 0,
          parts: (sim.plantKind === 'bottling' && s.bottles)
            ? s.bottles.map(function (b) {
                var span = (PlcBottling && PlcBottling.DIM) ? (PlcBottling.DIM.BELT_END - PlcBottling.DIM.BELT_START) : 6.9;
                var st = (PlcBottling && PlcBottling.DIM) ? PlcBottling.DIM.BELT_START : -0.45;
                return { id: b.id, x: (b.x - st) / span, fill: b.fill, cap: b.cap ? 1 : 0 };
              })
            : (s.parts || []).map(function (p) { return { id: p.id, x: p.x }; }),
          motor: s.motor ? 1 : 0, conveyor: s.conveyor ? 1 : 0,
          fan: s.fan ? 1 : 0, lamp: s.lamp ? 1 : 0,
          ins: { start: pl.ins.start ? 1 : 0, stop: pl.ins.stop ? 1 : 0, overload: pl.ins.overload ? 1 : 0, reset: pl.ins.reset ? 1 : 0, sensor: pl.ins.sensor ? 1 : 0 },
          overloadTrips: s.overloadTrips,
          estop: !!s.estop,
          outOpen: (s.outOpen || []).slice(),
          outShort: (s.outShort || []).slice(),
          faultEvents: s.faultEvents || 0,
          timeMs: pl.timeMs
        }
      };
    };

    return sim;
  }

  return { createSim: createSim, SPEEDS: SPEEDS, INPUT_TO_PLANT: INPUT_TO_PLANT };
});
