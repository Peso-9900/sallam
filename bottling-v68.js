/* سَلَّم — ماكينة التعبئة (خط تعبئة أزاز)
 *
 * الماكينة الافتراضية اللي بتتحرك من مخرجات الـ PLC، وبترجّع مدخلات للبرنامج.
 * مفيش أي حركة متعمولة: البلت مابيمشيش غير لما Q0.0 يشتغل، والصمام مابيفتحش غير
 * لما Q0.1 يشتغل، والسدادة مابتقفلش غير لما Q0.2 يشتغل.
 *
 * خريطة الإدخال/الإخراج:
 *   I0.0  زرار تشغيل            Q0.0  موتور السير
 *   I0.1  زرار إيقاف            Q0.1  صمام التعبئة (الفوهة تنزل وتعبّي)
 *   I0.2  أوفرلود / إيقاف طوارئ  Q0.2  رأس التغطية
 *   I0.3  حساس وجود أزازة       Q0.3  مضخة التغذية (بتملأ خزان التغذية)
 *   I0.4  حساس الأزازة اتملت    Q0.4  لمبة الخط
 *   I0.5  حد رأس التغطية تحت    Q0.5  شموس الإنذار
 *   I0.6  خزان التغذية واطي
 *   I0.7  زرار إعادة الضبط
 *
 *   MW10 = منسوب خزان التغذية %   MW11 = نسبة امتلاء الأزازة اللي تحت الفوهة %
 *   MW12 = سرعة المضخة %   MW20 = إشارة المنسوب الخام ٠..٢٧٦٤٨ (مدخل تناظري)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.PlcBottling = factory(); }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  // أبعاد حقيقية بالمتر
  var BELT_START = -0.45;    // بداية السير
  var BELT_END = 6.45;       // نهاية السير
  var STATION = 3.55;        // مكان الفوهة (نفس مكان حساس I0.3)
  var BELT_SPEED = 0.34;     // م/ث
  var SPACING = 0.62;        // المسافة بين الأزاز
  var FILL_TIME = 2.3;       // ثانية تعبئة كاملة بمعدل كامل
  var NOZZLE_TRAVEL = 0.34;  // ثانية نزول/طلوع الفوهة
  var VALVE_OPEN_MS = 340, VALVE_CLOSE_MS = 340;  // زمن استجابة الصمام (فتح/قفل)
  // ضوضاء الحساس: انحراف عشوائي ثابت البذرة على قراءة المنسوب — نفس البرنامج = نفس الأرقام
  // الضوضاء دالة في زمن المحاكاة نفسه (مش في عدد الدورات): نفس اللحظة = نفس القيمة
  // مهما كانت خطوة المسح، فالفحص مايبقاش هش لو غيّرنا stepMs.
  function noiseUnit(ms) {
    var x = Math.sin((ms || 0) * 12.9898) * 43758.5453;
    return (x - Math.floor(x)) * 2 - 1;
  }
  var CAP_TRAVEL = 0.42;     // ثانية نزول/طلوع رأس التغطية
  var TANK_L = 80;           // لتر — خزان تغذية صغير لخط واحد
  var PUMP_LPS = 6.0;        // لتر/ثانية المضخة
  var DRAW_LPS = 2.6;        // لتر/ثانية وقت التعبئة
  var LOW_SWITCH = 18;       // % — حساس الخزان الواطي
  var MAX_BOTTLES = 9;

  function createBottlingPlant() {
    var plant = {
      ins: { start: 0, stop: 0, overload: 0, bottle: 0, full: 0, capDown: 0, low: 0, reset: 0 },
      state: {
        bottles: [],
        beltPhase: 0,
        motorRpm: 0,
        nozzle: 0,          // 0 = فوق، 1 = تحت
        capHead: 0,
        pumpAngle: 0,
        tankL: TANK_L * 0.65,
        tankPct: 65,
        fillPct: 0,
        conveyor: false, valve: false, capper: false, pump: false, lamp: false, beacon: false,
        produced: 0,
        overloadTrips: 0,
        // دائرة الأمان والأعطال: E-stop بيقطع المخارج على المعدة، والأعطال بتغيّر سلوك المخرج نفسه
        // المشغّل: DOL (مباشر) / Soft starter (تيار محدود) / VFD (منحدر سرعة)
        drive: { mode: 'dol', rampMs: 300, currentLimit: 6.5 },
        valveTiming: { openMs: VALVE_OPEN_MS, closeMs: VALVE_CLOSE_MS },
        noisePct: 0,
        scale: { lo: 0, hi: 100 },  // تحويل الإشارة الخام لوحدات هندسية (٤..٢٠ مللي)
        eu: 0,               // القيمة الهندسية بعد التحويل
        aqMa: 4,             // المخرج التناظري بالملي أمبير (٤..٢٠)
        aqPct: 0,            // نسبة المخرج
        aqStatus: 'ok',      // ok / open (سلك مقطوع)
        euStatus: 'ok',      // ok / under / over / wire
        noiseNow: 0,
        filterTauMs: 0,      // ثابت زمني لفلتر المدخل التناظري (٠ = بدون فلتر)
        levelFilt: 65,       // القراءة بعد الفلتر
        noiseFiltDev: 0,     // انحراف الفلتر عن القيمة الحقيقية
        motorA: 0,
        accelRpmS: 0,
        estop: false,
        outOpen: [],        // مخارج مقطوعة (الكويل بيشتغل والحمولة مابتشتغلش)
        outShort: [],       // مخارج ملزوقة (الحمولة شغالة حتى لو الكويل فصل)
        faultEvents: 0,
        timeMs: 0
      },
      timeMs: 0
    };

    // أسماء المدخلات على زراير اللوحة (نفس فكرة فلتر المدخلات في plant.js)
    plant.inputMap = {
      'I0.0': 'start', 'I0.1': 'stop', 'I0.2': 'overload',
      'I0.3': 'bottle', 'I0.4': 'full', 'I0.5': 'capDown',
      'I0.6': 'low', 'I0.7': 'reset'
    };

    // ===== دائرة الأمان =====
    // ===== المشغّل: DOL / Soft starter / VFD =====
    plant.setDrive = function (cfg) {
      var d = plant.state.drive || { mode: 'dol', rampMs: 300, currentLimit: 6.5 };
      if (cfg && cfg.mode) d.mode = String(cfg.mode);
      if (cfg && cfg.rampMs != null) d.rampMs = Math.max(50, Number(cfg.rampMs) || 300);
      d.currentLimit = d.mode === 'vfd' ? 1.5 : d.mode === 'soft' ? 3 : 6.5;
      plant.state.drive = d;
      return d;
    };
    plant.drive = plant.setDrive;

    // ضوضاء الحساس: سعة بالنسبة المئوية (٠ = حساس نضيف)
    // فلتر المدخل التناظري: ثابت زمني بالثانية (زي AI filter في PLC حقيقي)
    // تحويل المدخل التناظري: ٤ مللي = lo و٢٠ مللي = hi (زي بلوك SCALE في PLC)
    plant.setScale = function (cfg) {
      var sc = plant.state.scale || { lo: 0, hi: 100 };
      if (cfg && cfg.lo != null && isFinite(Number(cfg.lo))) sc.lo = Number(cfg.lo);
      if (cfg && cfg.hi != null && isFinite(Number(cfg.hi))) sc.hi = Number(cfg.hi);
      plant.state.scale = sc;
      return sc;
    };

    plant.setFilter = function (cfg) {
      var v = cfg && cfg.tauMs != null ? Number(cfg.tauMs) : 0;
      plant.state.filterTauMs = Math.max(0, Math.min(10000, isFinite(v) ? v : 0));
      return plant.state.filterTauMs;
    };

    plant.setNoise = function (cfg) {
      var v = cfg && cfg.levelPct != null ? Number(cfg.levelPct) : (cfg && cfg.pct != null ? Number(cfg.pct) : 0);
      plant.state.noisePct = Math.max(0, Math.min(20, isFinite(v) ? v : 0));
      return plant.state.noisePct;
    };

    // زمن استجابة الصمام: الفوهة بتاخد وقت تفتح وتقفل، والتعبئة مش بتبدأ غير لما تفتح
    plant.setValveTiming = function (cfg) {
      var v = plant.state.valveTiming || { openMs: VALVE_OPEN_MS, closeMs: VALVE_CLOSE_MS };
      if (cfg && cfg.openMs != null) v.openMs = Math.max(20, Number(cfg.openMs) || VALVE_OPEN_MS);
      if (cfg && cfg.closeMs != null) v.closeMs = Math.max(20, Number(cfg.closeMs) || VALVE_CLOSE_MS);
      plant.state.valveTiming = v;
      return v;
    };

    // سجل أحداث زي alarm/event log في HMI حقيقي: وقت + نوع + وصف
    plant.clearEvents = function () {
      plant.state.events = [];
      plant.state.eventCount = 0;
      plant.state.lastEvent = '';
      return true;
    };

    plant.logEvent = function (kind, text) {
      var ev = plant.state.events || (plant.state.events = []);
      ev.push({ t: Math.round(plant.timeMs || 0), kind: kind, text: text });
      if (ev.length > 50) ev.shift();
      plant.state.eventCount = (plant.state.eventCount || 0) + 1;
      plant.state.lastEvent = text;
      return ev[ev.length - 1];
    };

    plant.tripEstop = function () { plant.state.estop = true; plant.state.faultEvents++; plant.logEvent('estop', 'E-stop اتضغط — المخارج اتقطعت'); return plant.state.estop; };
    plant.resetEstop = function () { plant.state.estop = false; plant.logEvent('estop', 'E-stop اتفك — الحمولة رجعت'); return plant.state.estop; };
    plant.estop = function (on) { return on ? plant.tripEstop() : plant.resetEstop(); };

    // ===== أعطال المخارج =====
    // kind: 'open' (قطع) أو 'short' (قصر/ملزوق) — '' أو null بيشيل العطل
    plant.setFault = function (addr, kind) {
      var a = String(addr || '').toUpperCase().trim();
      if (!/^Q0\.[0-7]$/.test(a)) return false;
      plant.state.outOpen = (plant.state.outOpen || []).filter(function (x) { return x !== a; });
      plant.state.outShort = (plant.state.outShort || []).filter(function (x) { return x !== a; });
      if (kind === 'open') plant.state.outOpen.push(a);
      else if (kind === 'short') plant.state.outShort.push(a);
      if (kind === 'open') plant.logEvent('fault', 'عطل: ' + a + ' مقطوع');
      else if (kind === 'short') plant.logEvent('fault', 'عطل: ' + a + ' ملزوق (قصر)');
      else plant.logEvent('fault', 'رجع سليم: ' + a);
      plant.state.faultEvents++;
      return true;
    };
    plant.faultOf = function (addr) {
      var a = String(addr || '').toUpperCase().trim();
      if ((plant.state.outOpen || []).indexOf(a) !== -1) return 'open';
      if ((plant.state.outShort || []).indexOf(a) !== -1) return 'short';
      return '';
    };

    var MIN_PULSE = 70;
    var holds = Object.create(null);
    var seq = 0;

    plant.press = function (name) {
      if (!(name in plant.ins)) return;
      plant.ins[name] = 1;
      holds[name] = { until: plant.timeMs + MIN_PULSE, released: false };
    };
    plant.release = function (name) {
      if (!(name in plant.ins)) return;
      var hd = holds[name];
      if (hd) {
        hd.released = true;
        if (plant.timeMs >= hd.until) { plant.ins[name] = 0; delete holds[name]; }
      } else {
        plant.ins[name] = 0;
      }
    };
    plant.heldDown = function (name) { return !!plant.ins[name] && (!holds[name] || !holds[name].released); };
    plant.toggleOverload = function () {
      plant.ins.overload = plant.ins.overload ? 0 : 1;
      if (plant.ins.overload) { plant.state.overloadTrips++; plant.logEvent('overload', 'الأوفرلود فصل — المنطق هو اللي بيوقف الموتور'); }
      else plant.logEvent('overload', 'الأوفرلود رجع سليم');
      return !!plant.ins.overload;
    };
    plant.clearOverload = function () { plant.ins.overload = 0; };

    // بتتنادى في أول كل دورة: المدخلات من الماكينة + القيم التناظرية
    plant.readInputs = function (engine) {
      engine.forceInput('I0.0', plant.ins.start);
      engine.forceInput('I0.1', plant.ins.stop);
      engine.forceInput('I0.2', plant.ins.overload);
      engine.forceInput('I0.3', plant.ins.bottle);
      engine.forceInput('I0.4', plant.ins.full);
      engine.forceInput('I0.5', plant.ins.capDown);
      engine.forceInput('I0.6', plant.ins.low);
      engine.forceInput('I0.7', plant.ins.reset);
      // قيم تناظرية زي وحدة AI في PLC حقيقي
      var nAmp = plant.state.noisePct || 0;
      var nz = nAmp > 0 ? noiseUnit(plant.timeMs) * nAmp : 0;
      plant.state.noiseNow = nz;
      plant.state.noiseDev = Math.abs(nz);
      var reading = plant.state.tankPct + nz;
      var ftau = (plant.state.filterTauMs || 0) / 1000;
      if (ftau > 0.001) {
        var k = 1 - Math.exp(-((plant.state._dtMs || 20) / 1000) / ftau);
        plant.state.levelFilt = plant.state.levelFilt + (reading - plant.state.levelFilt) * k;
      } else {
        plant.state.levelFilt = reading;
      }
      plant.state.noiseFiltDev = Math.abs(plant.state.levelFilt - plant.state.tankPct);
      // التحويل الهندسي من الإشارة الخام (٠..٢٧٦٤٨ = ٠..٢٠ مللي، و٤ مللي = ٥٥٣٠)
      var raw = (plant.state.mw20 == null ? 0 : plant.state.mw20);
      var sc2 = plant.state.scale || { lo: 0, hi: 100 };
      plant.state.eu = sc2.lo + (raw / 27648) * (sc2.hi - sc2.lo);
      plant.state.euStatus = raw < 100 ? 'wire' : raw < 5530 ? 'under' : raw > 22118 ? 'over' : 'ok';
      if (plant.state._euPrev && plant.state._euPrev !== plant.state.euStatus) {
        var msgs = { wire: 'المدخل التناظري: سلك مقطوع', under: 'المدخل التناظري: تحت المدى', over: 'المدخل التناظري: فوق المدى', ok: 'المدخل التناظري رجع داخل المدى' };
        plant.logEvent('analog', msgs[plant.state.euStatus] || 'تغيّر حالة المدخل');
      }
      plant.state._euPrev = plant.state.euStatus;
      // مخرج تناظري: سرعة المضخة (MW12) بتتحول لـ٤..٢٠ مللي زي وحدة AQ في PLC
      var aqPct = Math.max(0, Math.min(100, Number(plant.state.pumpSpeedPct || 0)));
      plant.state.aqPct = aqPct;
      plant.state.aqMa = 4 + (aqPct / 100) * 16;
      plant.state.aqStatus = (plant.state.outOpen || []).indexOf('Q0.3') !== -1 ? 'open' : 'ok';
      plant.state.aqOpen = plant.state.aqStatus === 'open' ? 1 : 0;
      engine.setWord('MW10', Math.round(plant.state.tankPct + nz));
      plant.state.mw10 = Math.round(plant.state.tankPct + nz);
      engine.setWord('MW11', Math.round(plant.state.fillPct));
      // إشارة تناظرية خام زي مدخل AI حقيقي: ٠..٢٧٦٤٨ (٤..٢٠ مللي أمبير بعد التحويل)
      // لو مولّد الإشارة شغال، هو اللي بيحدد القراءة (زي ما بتعمل بـ calibrator على المدخل)
      var gen = engine.analog;
      if (gen && gen.on) {
        var mA = Number(gen.mA);
        if (!isFinite(mA)) mA = 4;
        if (gen.fault === 'wire') mA = 0;                 // قطع سلك: تحت المدى
        else if (gen.fault === 'over') mA = 22;           // فوق المدى
        var raw = (mA - 4) / 16 * 27648;
        if (gen.fault === 'freeze' && typeof plant._frozenRaw === 'number') {
          raw = plant._frozenRaw;
        } else {
          // تشويش ثابت لكل دورة (بذرة من رقم الدورة) — نفس المدخلات = نفس النتيجة
          var noise = Number(gen.noise) || 0;
          if (noise > 0) {
            var seed = (engine.scanCount * 2654435761) % 1000;
            raw += (seed / 1000 - 0.5) * 2 * (noise / 100) * 27648;
          }
          plant._frozenRaw = raw;
        }
        plant.state.mw20 = Math.max(0, Math.round(raw));
        engine.setWord('MW20', Math.max(0, Math.round(raw)));
        return;
      }
      plant.state.mw20 = Math.round((plant.state.tankPct + (plant.state.noiseNow || 0)) / 100 * 27648);
      engine.setWord('MW20', Math.round((plant.state.tankPct + (plant.state.noiseNow || 0)) / 100 * 27648));
    };

    function bottleAtStation(s) {
      for (var i = 0; i < s.bottles.length; i++) {
        var b = s.bottles[i];
        if (Math.abs(b.x - STATION) < 0.03) return b;
      }
      return null;
    }

    // بتتنادى بعد الدورة: الماكينة بتقرا المخارج الفيزيائية
    plant.update = function (engine, dt) {
      var s = plant.state;
      var dts = dt / 1000;
      plant.timeMs += dt;
      plant.state._dtMs = dt;   // آخر زمن دورة — الفلتر بيستخدمه

      for (var nm in holds) {
        if (holds[nm].released && plant.timeMs >= holds[nm].until) {
          plant.ins[nm] = 0;
          delete holds[nm];
        }
      }

      var conv = engine.outputBit ? engine.outputBit('Q0.0') : engine.getBit('Q0.0');
      var valve = engine.outputBit ? engine.outputBit('Q0.1') : engine.getBit('Q0.1');
      var capper = engine.outputBit ? engine.outputBit('Q0.2') : engine.getBit('Q0.2');
      var pump = engine.outputBit ? engine.outputBit('Q0.3') : engine.getBit('Q0.3');
      var lamp = engine.outputBit ? engine.outputBit('Q0.4') : engine.getBit('Q0.4');
      var beacon = engine.outputBit ? engine.outputBit('Q0.5') : engine.getBit('Q0.5');

      // الأعطال بتتطبّق على الحمولة مش على البرنامج: الكويل شغال، والمعدة هي اللي مش مستجيبة
      function effective(addr, cmd) {
        if (s.estop) return false;                       // دائرة الأمان قاطعة كل حاجة
        var f = plant.faultOf(addr);
        if (f === 'open') return false;
        if (f === 'short') return true;
        return !!cmd;
      }
      conv = effective('Q0.0', conv);
      valve = effective('Q0.1', valve);
      capper = effective('Q0.2', capper);
      pump = effective('Q0.3', pump);
      lamp = effective('Q0.4', lamp);
      beacon = effective('Q0.5', beacon);

      s.conveyor = !!conv; s.valve = !!valve; s.capper = !!capper;
      s.pump = !!pump; s.lamp = !!lamp; s.beacon = !!beacon;

      // الموتور والسير
      // الموتور والسير: منحدر إقلاع حسب المشغّل (DOL / Soft / VFD)
      var drive = s.drive || { mode: 'dol', rampMs: 300, currentLimit: 6.5 };
      var rated = 1420, fla = 4.2;
      var rampMs = drive.mode === 'vfd' ? (drive.rampMs || 3000) : drive.mode === 'soft' ? (drive.rampMs || 2000) : Math.min(400, drive.rampMs || 300);
      var prevRpm = s.motorRpm;
      var targetRpm = conv ? rated : 0;
      var upRate = rated / Math.max(50, rampMs);
      var downRate = rated / Math.max(120, rampMs / 2);
      if (targetRpm > s.motorRpm) s.motorRpm = Math.min(targetRpm, s.motorRpm + upRate * dt);
      else s.motorRpm = Math.max(targetRpm, s.motorRpm - downRate * dt);
      if (s.motorRpm < 2) s.motorRpm = 0;
      s.accelRpmS = ((s.motorRpm - prevRpm) / Math.max(1, dt)) * 1000;
      var loadA = fla * (0.55 + 0.35 * (s.motorRpm / rated));
      var accelA = fla * 0.9 * Math.max(0, s.accelRpmS) / 900;
      s.motorA = Math.min(fla * drive.currentLimit, Math.max(0.1, loadA + accelA));
      var step = (conv ? BELT_SPEED * (s.motorRpm / rated) : 0) * dts;
      s.beltPhase = (s.beltPhase + step / 0.25) % 1;

      // الأزاز على السير
      var i, b;
      for (i = s.bottles.length - 1; i >= 0; i--) {
        b = s.bottles[i];
        if (step <= 0) break;
        var nx = b.x + step;
        // بوابة عند المحطة: الأزازة اللي لسه ماتغطتش مابتعديش
        if (!b.done && b.x < STATION && nx > STATION) {
          nx = STATION;
        }
        // مفيش تصادم بين الأزاز
        if (i > 0) {
          var ahead = s.bottles[i - 1];
          if (nx > ahead.x - SPACING * 0.92) nx = Math.max(b.x, ahead.x - SPACING * 0.92);
        }
        b.x = nx;
      }

      // حساس الوجود
      var at = bottleAtStation(s);
      plant.ins.bottle = at ? 1 : 0;

      // الفوهة
      var nTarget = valve && at ? 1 : 0;
      var vt = s.valveTiming || { openMs: VALVE_OPEN_MS, closeMs: VALVE_CLOSE_MS };
      var travel = (s.nozzle < nTarget ? (vt.openMs || VALVE_OPEN_MS) : (vt.closeMs || VALVE_CLOSE_MS)) / 1000;
      var nStep = dts / Math.max(0.02, travel);
      if (s.nozzle < nTarget) s.nozzle = Math.min(nTarget, s.nozzle + nStep);
      else if (s.nozzle > nTarget) s.nozzle = Math.max(nTarget, s.nozzle - nStep);

      // التعبئة
      if (at && valve && s.nozzle > 0.85) {
        at.fill = Math.min(1, at.fill + dts / FILL_TIME);
        s.tankL -= DRAW_LPS * dts;
      }
      s.fillPct = at ? Math.round(at.fill * 100) : 0;
      plant.ins.full = (at && at.fill >= 1) ? 1 : 0;

      // رأس التغطية
      var cTarget = capper ? 1 : 0;
      var cStep = dts / CAP_TRAVEL;
      if (s.capHead < cTarget) s.capHead = Math.min(cTarget, s.capHead + cStep);
      else if (s.capHead > cTarget) s.capHead = Math.max(cTarget, s.capHead - cStep);
      plant.ins.capDown = s.capHead >= 0.97 ? 1 : 0;
      if (at && at.fill >= 1 && s.capHead >= 0.97 && !at.cap) {
        at.cap = true;
        at.done = true;
        s.produced++;
      }

      // خزان التغذية والمضخة
      // سرعة المضخة التناظرية: MW12 = ٠..١٠٠٪ (برامج الـPID بتكتبها،
      // والبرامج اللي مابتلمسهاش بتفضل ١٠٠٪ زي الأول)
      if (!plant._mwInit) { engine.setWord('MW12', 100); plant._mwInit = true; }
      var speedPct = engine.getWord('MW12');
      if (typeof speedPct !== 'number' || isNaN(speedPct)) speedPct = 100;
      speedPct = Math.max(0, Math.min(100, speedPct));
      s.pumpSpeedPct = speedPct;
      if (pump) s.tankL += PUMP_LPS * (speedPct / 100) * dts;
      if (s.tankL < 0) s.tankL = 0;
      if (s.tankL > TANK_L) s.tankL = TANK_L;
      s.tankPct = (s.tankL / TANK_L) * 100;
      var lowNow = s.tankPct < LOW_SWITCH;
      if (lowNow !== !!s._lowPrev) {
        s._lowPrev = lowNow;
        plant.logEvent('level', lowNow ? 'المنسوب تحت الحد — مفتاح Low اشتغل' : 'المنسوب رجع فوق الحد');
      }
      plant.ins.low = lowNow ? 1 : 0;
      if (pump) s.pumpAngle = (s.pumpAngle + 1450 / 60 * 360 * dts) % 360;

      // أسماء مشتركة مع لوحة المشغّل (موتور/سير/مروحة) عشان نفس الشاشة تخدم الخط
      s.rpm = Math.round(s.motorRpm);
      s.motor = s.conveyor;
      s.fan = s.pump;
      s.fanAngle = s.pumpAngle;

      // أزاز جديد يدخل من أول السير لما يكون فيه مكان
      if (conv && s.bottles.length < MAX_BOTTLES) {
        var last = s.bottles[s.bottles.length - 1];
        if (!last || last.x > BELT_START + SPACING) {
          s.bottles.push({ id: ++seq, x: BELT_START, fill: 0, cap: false, done: false });
        }
      }
      // اللي خرج من آخر السير بيتشال
      for (i = s.bottles.length - 1; i >= 0; i--) {
        if (s.bottles[i].x > BELT_END) s.bottles.splice(i, 1);
      }
    };

    plant.reset = function () {
      var s = plant.state;
      for (var k in plant.ins) plant.ins[k] = 0;
      for (var h in holds) delete holds[h];
      // أزازة جاهزة قريبة من المحطة عشان الخط يبان شغال بسرعة
      s.bottles = [{ id: ++seq, x: STATION - 1.1, fill: 0, cap: false, done: false }];
      s.beltPhase = 0; s.motorRpm = 0; s.nozzle = 0; s.capHead = 0; s.pumpAngle = 0;
      s.tankL = TANK_L * 0.65; s.tankPct = 65; s.fillPct = 0;
      s.conveyor = s.valve = s.capper = s.pump = s.lamp = s.beacon = false;
      s.produced = 0;
      s.timeMs = 0;
      plant.timeMs = 0;
    };

    plant.snapshot = function () {
      var s = plant.state;
      return {
        bottles: s.bottles.map(function (b) {
          return { id: b.id, x: +b.x.toFixed(3), fill: +b.fill.toFixed(3), cap: b.cap ? 1 : 0, done: b.done ? 1 : 0 };
        }),
        beltPhase: s.beltPhase,
        motorRpm: Math.round(s.motorRpm),
        motorA: Math.round((s.motorA || 0) * 10) / 10,
        driveMode: (s.drive && s.drive.mode) || 'dol',
        rampMs: (s.drive && s.drive.rampMs) || 0,
        nozzle: s.nozzle,
        valveOpenMs: (s.valveTiming && s.valveTiming.openMs) || VALVE_OPEN_MS,
        noisePct: s.noisePct || 0,
        events: (s.events || []).slice(-20),
        eventCount: s.eventCount || 0,
        lastEvent: s.lastEvent || '',
        aqMa: +((s.aqMa || 4).toFixed(2)),
        aqPct: +((s.aqPct || 0).toFixed(1)),
        aqStatus: s.aqStatus || 'ok',
        eu: +((s.eu || 0).toFixed(2)),
        euStatus: s.euStatus || 'ok',
        mw10: s.mw10 || 0,
        mw20: s.mw20 || 0,
        filterTauMs: s.filterTauMs || 0,
        levelFilt: +((s.levelFilt || 0).toFixed(2)),
        valveCloseMs: (s.valveTiming && s.valveTiming.closeMs) || VALVE_CLOSE_MS,
        capHead: s.capHead,
        pumpAngle: s.pumpAngle,
        tankPct: +s.tankPct.toFixed(1),
        fillPct: s.fillPct,
        conveyor: s.conveyor ? 1 : 0,
        valve: s.valve ? 1 : 0,
        capper: s.capper ? 1 : 0,
        pump: s.pump ? 1 : 0,
        pumpSpeed: Math.round(s.pumpSpeedPct || 0),
        lamp: s.lamp ? 1 : 0,
        beacon: s.beacon ? 1 : 0,
        produced: s.produced,
        low: plant.ins.low ? 1 : 0
      };
    };

    return plant;
  }

  return {
    createBottlingPlant: createBottlingPlant,
    DIM: {
      BELT_START: BELT_START, BELT_END: BELT_END, STATION: STATION,
      BELT_SPEED: BELT_SPEED, SPACING: SPACING, TANK_L: TANK_L
    }
  };
});
