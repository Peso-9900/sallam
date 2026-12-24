/* سَلَّم — خط الإنتاج (محاكاة عملية متعددة المراحل)
 *
 *   شبكة التغذية
 *        ↓  صمام التغذية V-101
 *   خزان التغذية T-101 ──→ مضخة التغذية P-101 ──→ مبادل حراري HX-101
 *                                                       ↓
 *   سير التعبئة ←─ صمام التعبئة V-104 ←─ مضخة النقل P-102 ←─ خزان المنتج T-102
 *
 * المهم: المراحل مش كل واحدة لوحدها — اللي بيطلع من مرحلة هو اللي بيدخل اللي بعدها.
 *   - الحجم بيتنقل: اللي سحبته P-101 من T-101 هو بالظبط اللي دخل T-102.
 *   - الحرارة بتتنقل: خروج المبادل بيدخل T-102، ودرجة حرارة المنتج بتتغيّر بالخلط.
 *   - الضغط والسريان بيمشوا في نفس السلسلة.
 *
 * approximation (بصراحة): مفيش حساب هيدروليكي للشبكة ولا منحنيات مضخة من كتالوج.
 * الحرارة سعة حرارية ثابتة للماء ومفيش فقد حراري في المواسير. المبادل بيعطي قدرة
 * ثابتة (٢.٨ ميجاوات بخار) فـ ΔT = القدرة ÷ (السريان × السعة) — تقريب هندسي معقول.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.PlcLine = factory(); }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  // الماكينة بتقرا المخارج الفيزيائية (المحرك اللي اتكتب في آخر الدورة)،
  // ومحرك الاختبارات البسيط (stub) ماعندوش outputBit — بنرجع لـ getBit.
  function outQ(engine, addr) {
    return engine.outputBit ? engine.outputBit(addr) : engine.getBit(addr);
  }

  /* ------------------------------ ثوابت ------------------------------ */
  var T_AREA = 0.36;          // م² — مساحة مقطع كل خزان (قطر ~٠.٦٨ م)
  var T_H = 2.4;              // م — أقصى منسوب
  var T_L = T_AREA * T_H * 1000;   // لتر — ٨٦٤ لتر

  var Q_FEED = 44;            // لتر/ث من شبكة التغذية
  var Q1_MAX = 44;            // لتر/ث — أقصى سحب P-101
  var Q2_MAX = 34;            // لتر/ث — أقصى سحب P-102

  var START_L1 = 0.70;        // م — منسوب بداية T-101 (~٢٩٪، التغذية مفتوحة)
  var START_L2 = 0.10;        // م — T-102 فاضي تقريبًا في البداية

  var LOW_LEVEL = 0.72;       // م — عوامة واطية (٣٠٪)
  var HIGH_LEVEL = 1.92;      // م — عوامة عالية (٨٠٪)
  var MID_LEVEL = 1.08;       // م — عوامة وسط T-102 (٤٥٪) — بتعيد تشغيل مضخة التغذية
  var DRY_LEVEL = 0.12;       // م — تحت كده سحب جاف
  var DRY_TRIP_MS = 2000;     // فصل السحب الجاف
  var DEAD_TRIP_MS = 6000;    // فصل التشغيل على صمام مقفول

  var PRESS_RELIEF = 7.0;     // بار — صمام أمان P-101
  var PRESS_HIGH = 5.5;       // بار — مفتاح ضغط عالي
  var MOTOR_TEMP_TRIP = 85;   // °م — حرارة موتور المضخة

  var HX_KW = 2800;           // كيلوواط — قدرة المبادل (بخار)
  var CP = 4.18;              // kJ/kg·K — حرارة نوعية للماء
  var HX_TRIP = 110;          // °م — فصل المبادل لو الحرارة عدّت كده
  var HX_SENSOR = 90;         // °م — مفتاح حرارة عالية على خط المبادل

  var BOTTLE_L = 5;           // لتر — حجم العبوة
  var NOZZLE_MAX = 8;         // لتر/ث — أقصى سريان من فوهة التعبئة
  var BOTTLE_SLOTS = 10;      // عدد أماكن العبوات على السير
  var INDEX_MS = 800;         // مللي — السير بيقدّم مكان كل ٠.٨ ث

  var AMBIENT = 25;           // °م
  var MIN_PULSE = 70;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function createLinePlant() {
    var plant = {
      kind: 'line',
      ins: { start: 0, stop: 0, reset: 0 },
      state: null,
      timeMs: 0,
      override: { outletClosed: false, v102Closed: false }
    };

    function freshState() {
      var bottles = [];
      for (var i = 0; i < BOTTLE_SLOTS; i++) bottles.push({ fill: 0, full: false, present: i < 3 });
      return {
        // المرحلة ١ — خزان التغذية
        t1Level: START_L1, t1Vol: START_L1 * T_AREA * 1000, t1Temp: AMBIENT,
        // المرحلة ٢ — مضخة التغذية
        pump1: false, v101: false, v102: false,
        qFeed: 0, q1: 0, p1: 0, temp1: AMBIENT,
        dryTimer1: 0, deadTimer1: 0,
        // المرحلة ٣ — المبادل الحراري
        heater: false, hxIn: AMBIENT, hxOut: AMBIENT, hxBody: AMBIENT,
        // المرحلة ٤ — خزان المنتج
        t2Level: START_L2, t2Vol: START_L2 * T_AREA * 1000, t2Temp: AMBIENT,
        // المرحلة ٥ — مضخة النقل والتعبئة
        pump2: false, fillOpen: false, q2: 0, qFill: 0, p2: 0, dryTimer2: 0,
        // السير
        convOn: false, convTimer: 0, bottles: bottles,
        filled: 0, packed: 0, spilled: 0, litresFilled: 0,
        // الحمايات والإنذارات
        tripDry1: false, tripDead1: false, tripDry2: false, tripHx: false, tripOver: false,
        trips: 0,
        alarms: {
          lowT1: false, highT1: false, lowT2: false, highT2: false,
          hxTemp: false, highPress: false, spill: false
        }
      };
    }

    plant.state = freshState();

    /* ------------------------- الزراير الفيزيائية ---------------------- */
    var holds = Object.create(null);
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
    plant.toggleOverload = function () { return false; };
    plant.tripCount = function () {
      var s = plant.state;
      return (s.tripDry1 ? 1 : 0) + (s.tripDead1 ? 1 : 0) + (s.tripDry2 ? 1 : 0) + (s.tripHx ? 1 : 0) + (s.tripOver ? 1 : 0);
    };

    /* ---------------------------- المدخلات ---------------------------- */
    plant.readInputs = function (engine) {
      var s = plant.state;
      engine.forceInput('I0.0', plant.ins.start);
      engine.forceInput('I0.1', plant.ins.stop);
      engine.forceInput('I0.2', plant.ins.reset);
      engine.forceInput('I0.3', s.t1Level < LOW_LEVEL ? 1 : 0);      // عوامة واطية T-101
      engine.forceInput('I0.4', s.t1Level > HIGH_LEVEL ? 1 : 0);     // عوامة عالية T-101
      engine.forceInput('I0.5', s.t2Level < LOW_LEVEL ? 1 : 0);      // عوامة واطية T-102
      engine.forceInput('I0.6', s.t2Level > HIGH_LEVEL ? 1 : 0);     // عوامة عالية T-102
      engine.forceInput('I0.7', s.hxOut > HX_SENSOR ? 1 : 0);        // حرارة عالية على المبادل
      engine.forceInput('I1.0', (s.bottles[0] && s.bottles[0].present) ? 1 : 0);  // زجاجة تحت الصمام
      engine.forceInput('I1.1', s.p1 > PRESS_HIGH ? 1 : 0);          // ضغط عالي
      engine.forceInput('I1.2', s.t2Level < MID_LEVEL ? 1 : 0);      // عوامة وسط T-102
    };

    /* ---------------------------- الديناميكا --------------------------- */
    plant.update = function (engine, dtMs) {
      var s = plant.state;
      var dt = dtMs / 1000;
      plant.timeMs += dtMs;

      for (var nm in holds) {
        if (holds[nm].released && plant.timeMs >= holds[nm].until) {
          plant.ins[nm] = 0;
          delete holds[nm];
        }
      }

      /* -------- أوامر البرنامج -------- */
      var c1 = outQ(engine, 'Q0.0');     // P-101
      var cV101 = outQ(engine, 'Q0.1');  // تغذية T-101
      var cV102 = outQ(engine, 'Q0.2');  // طرد P-101
      var c2 = outQ(engine, 'Q0.3');     // P-102
      var cFill = outQ(engine, 'Q0.4');  // صمام التعبئة
      var cConv = outQ(engine, 'Q0.5');  // سير التعبئة
      var cHeat = outQ(engine, 'Q0.6');  // سخان المبادل
      s.alarmLamp = !!outQ(engine, 'Q0.7');

      /* -------- إعادة الضبط -------- */
      if (plant.ins.reset) {
        if (s.temp1 < MOTOR_TEMP_TRIP - 10) s.tripDry1 = s.tripDead1 = false;
        if (s.t1Level > DRY_LEVEL) s.tripDry1 = false;
        if (s.t2Level > DRY_LEVEL) s.tripDry2 = false;
        if (s.hxBody < HX_TRIP - 15) s.tripHx = false;
        if (s.t2Level < T_H - 0.05) s.tripOver = false;
        s.dryTimer1 = s.deadTimer1 = s.dryTimer2 = 0;
      }

      /* -------- صمامات -------- */
      s.v101 = !!cV101 && s.t1Level < T_H - 0.05;             // عوامة ميكانيكية
      s.v102 = !!cV102 && !plant.override.v102Closed;          // صمام طرد P-101
      s.fillOpen = !!cFill;
      s.convOn = !!cConv;
      s.heater = !!cHeat;

      /* -------- المرحلة ١ و٢: خزان التغذية ومضخة التغذية -------- */
      var suction1 = clamp(s.t1Level / 0.6, 0, 1);
      var trip1 = s.tripDry1 || s.tripDead1;
      s.pump1 = !!c1 && !trip1;
      var q1 = (s.pump1 && s.v102) ? Q1_MAX * suction1 : 0;

      // ضغط الطرد: منحنى مبسّط (أعلى ضغط عند صمام مقفول)
      var target1 = 0.2 + (s.pump1 ? suction1 : 0) * (7.6 - 3.2 * (q1 / Q1_MAX));
      s.p1 += (target1 - s.p1) * (1 - Math.exp(-dt / 0.8));
      if (s.p1 < 0) s.p1 = 0;
      if (s.p1 > PRESS_RELIEF) { s.p1 = PRESS_RELIEF; s.relief1 = true; }
      else if (s.p1 < PRESS_RELIEF - 0.4) s.relief1 = false;

      // حرارة الموتور: بترتفع مع الحمل، وبترتفع بسرعة لو شغالة على صمام مقفول
      var load1 = s.pump1 ? (0.6 + 0.4 * (q1 / Q1_MAX)) : 0;
      var stall = (s.pump1 && !s.v102) ? 1 : 0;
      var heat1 = load1 * 0.55 + stall * 1.4;
      s.temp1 += (heat1 - (s.temp1 - AMBIENT) * 0.035) * dt;

      s.qFeed = s.v101 ? Q_FEED : 0;
      s.q1 = q1;

      /* -------- المرحلة ٣: المبادل الحراري -------- */
      s.hxIn = s.q1 > 0.5 ? s.t1Temp : s.hxIn;
      if (s.q1 > 0.5) s.hxIn = s.t1Temp;
      if (s.heater) {
        if (s.q1 > 0.5) {
          // ΔT = القدرة ÷ (السريان × السعة الحرارية)
          var dT = HX_KW / (s.q1 * CP);
          var outTarget = s.hxIn + dT;
          s.hxOut += (outTarget - s.hxOut) * (1 - Math.exp(-dt / 1.5));
          s.hxBody += (s.hxOut - s.hxBody) * (1 - Math.exp(-dt / 3));
        } else {
          // مفيش سريان والسخان شغال: جسم المبادل بيسخن بسرعة (خطر)
          s.hxBody += 9 * dt;
          s.hxOut += (s.hxBody - s.hxOut) * (1 - Math.exp(-dt / 1.2));
        }
      } else {
        var cool = AMBIENT + (s.hxOut - AMBIENT) * Math.exp(-dt / 12);
        s.hxOut += (cool - s.hxOut);
        s.hxBody += ((s.hxOut - 2) - s.hxBody) * (1 - Math.exp(-dt / 8));
      }
      if (s.hxBody >= HX_TRIP) { s.tripHx = true; s.trips++; }

      /* -------- المرحلة ٤: خزان المنتج -------- */
      var inflow = s.tripOver ? 0 : s.q1;
      if (s.tripHx) inflow = s.q1;      // الحماية بتفصل السخان مش السريان

      /* -------- المرحلة ٥: مضخة النقل والتعبئة -------- */
      var suction2 = clamp(s.t2Level / 0.5, 0, 1);
      s.pump2 = !!c2 && !s.tripDry2;
      var q2 = s.pump2 ? Q2_MAX * suction2 : 0;
      // الفوهة بتحدد السريان اللي بيطلع من الخط؛ الباقي بيرجع لـ T-102 في خط إعادة تدوير
      var b0 = s.bottles[0];
      var nozzleOpen = s.fillOpen && !(b0 && b0.present && b0.full);
      var qFill = nozzleOpen ? Math.min(NOZZLE_MAX, q2) : 0;
      var target2 = 0.2 + (s.pump2 ? suction2 : 0) * (4.5 - 1.8 * (q2 / Q2_MAX));
      s.p2 += (target2 - s.p2) * (1 - Math.exp(-dt / 0.7));
      s.q2 = q2;
      s.qFill = qFill;

      /* -------- تكامل الحجم (الكتلة بتتنقل بين المراحل) -------- */
      var litres1 = (s.qFeed - s.q1) * dt;
      s.t1Vol = clamp(s.t1Vol + litres1, 0, T_L);
      s.t1Level = s.t1Vol / (T_AREA * 1000);
      if (s.t1Vol >= T_L - 0.5) { s.t1Vol = T_L; }

      var litres2 = (inflow - s.qFill) * dt;
      s.t2Vol = clamp(s.t2Vol + litres2, 0, T_L);
      s.t2Level = s.t2Vol / (T_AREA * 1000);
      if (s.t2Vol >= T_L - 0.5) { s.tripOver = true; s.trips++; }

      /* -------- الحرارة في T-102: خلط اللي داخل -------- */
      var mix = s.q1 * (s.hxOut - s.t2Temp);
      var loss = 0.006 * (s.t2Temp - AMBIENT) * Math.max(1, s.t2Vol) / 100;
      s.t2Temp += (mix - loss) * dt / Math.max(1, s.t2Vol);
      s.t2Temp = clamp(s.t2Temp, AMBIENT - 5, 120);

      /* -------- السير والتعبئة -------- */
      if (s.convOn) {
        s.convTimer += dtMs;
        while (s.convTimer >= INDEX_MS) {
          s.convTimer -= INDEX_MS;
          var out = s.bottles.pop();                 // العبوة اللي بتخرج من آخر السير
          if (out && out.present && out.full) s.packed++;
          s.bottles.unshift({ fill: 0, full: false, present: true });   // عبوة فاضية جديدة تدخل تحت الصمام
        }
      }
      if (s.fillOpen && qFill > 0.05) {
        if (b0 && b0.present && !b0.full) {
          b0.fill += (qFill * dt) / BOTTLE_L;
          s.litresFilled += qFill * dt;
          if (b0.fill >= 1) { b0.fill = 1; b0.full = true; s.filled++; }
        } else {
          s.spilled += qFill * dt;    // تعبئة من غير عبوة = سكب على الأرض
        }
      }

      /* -------- الحمايات -------- */
      if (s.pump1 && suction1 < 0.2) s.dryTimer1 += dtMs; else s.dryTimer1 = 0;
      if (s.dryTimer1 >= DRY_TRIP_MS && !s.tripDry1) { s.tripDry1 = true; s.trips++; }

      if (s.pump1 && !s.v102) s.deadTimer1 += dtMs; else s.deadTimer1 = 0;
      if (s.deadTimer1 >= DEAD_TRIP_MS && !s.tripDead1) { s.tripDead1 = true; s.trips++; }

      if (s.pump2 && suction2 < 0.2) s.dryTimer2 += dtMs; else s.dryTimer2 = 0;
      if (s.dryTimer2 >= DRY_TRIP_MS && !s.tripDry2) { s.tripDry2 = true; s.trips++; }

      /* -------- الإنذارات -------- */
      s.alarms.lowT1 = s.t1Level < LOW_LEVEL;
      s.alarms.highT1 = s.t1Level > HIGH_LEVEL;
      s.alarms.lowT2 = s.t2Level < LOW_LEVEL;
      s.alarms.highT2 = s.t2Level > HIGH_LEVEL;
      s.alarms.hxTemp = s.hxOut > HX_SENSOR;
      s.alarms.highPress = s.p1 > PRESS_HIGH;
      s.alarms.spill = s.spilled > 0.05;
    };

    /* ------------------------------ الريست ---------------------------- */
    plant.reset = function () {
      plant.state = freshState();
      plant.timeMs = 0;
      plant.override.outletClosed = false;
      plant.override.v102Closed = false;
      holds = Object.create(null);
      plant.ins.start = plant.ins.stop = plant.ins.reset = 0;
    };

    /* --------------------- صورة الخط للمشهد والشاشة -------------------- */
    plant.lineSnapshot = function () {
      var s = plant.state;
      return {
        t1: { level: s.t1Level, pct: s.t1Level / T_H * 100, temp: s.t1Temp, vol: s.t1Vol },
        feed: { valve: s.v101, q: s.qFeed },
        p1: { on: s.pump1, q: s.q1, pressure: s.p1, temp: s.temp1 },
        hx: { heater: s.heater, tIn: s.hxIn, tOut: s.hxOut, body: s.hxBody },
        t2: { level: s.t2Level, pct: s.t2Level / T_H * 100, temp: s.t2Temp, vol: s.t2Vol },
        p2: { on: s.pump2, q: s.q2, fillQ: s.qFill, pressure: s.p2 },
        filler: {
          valve: s.fillOpen, conveyor: s.convOn, bottle: s.bottles[0],
          bottles: s.bottles, filled: s.filled, packed: s.packed, spilled: s.spilled
        },
        trips: {
          dry1: s.tripDry1, dead1: s.tripDead1, dry2: s.tripDry2,
          hx: s.tripHx, over: s.tripOver, any: plant.tripCount() > 0
        },
        alarms: s.alarms,
        flow: s.q1, pressure: s.p1, temp: s.hxOut,
        timeMs: plant.timeMs
      };
    };

    return plant;
  }

  return {
    createLinePlant: createLinePlant,
    CONST: {
      T_AREA: T_AREA, T_H: T_H, T_L: T_L,
      Q_FEED: Q_FEED, Q1_MAX: Q1_MAX, Q2_MAX: Q2_MAX,
      START_L1: START_L1, START_L2: START_L2,
      LOW_LEVEL: LOW_LEVEL, HIGH_LEVEL: HIGH_LEVEL, MID_LEVEL: MID_LEVEL, DRY_LEVEL: DRY_LEVEL,
      DRY_TRIP_MS: DRY_TRIP_MS, DEAD_TRIP_MS: DEAD_TRIP_MS,
      PRESS_RELIEF: PRESS_RELIEF, PRESS_HIGH: PRESS_HIGH,
      MOTOR_TEMP_TRIP: MOTOR_TEMP_TRIP, HX_KW: HX_KW, HX_TRIP: HX_TRIP, HX_SENSOR: HX_SENSOR,
      BOTTLE_L: BOTTLE_L, NOZZLE_MAX: NOZZLE_MAX, BOTTLE_SLOTS: BOTTLE_SLOTS, INDEX_MS: INDEX_MS, AMBIENT: AMBIENT
    }
  };
});
