/* سَلَّم — محطة الضخ (محاكاة عملية)
 *
 * دي مش رسوم متحركة: دي عملية بتتكامل على الساعة الافتراضية.
 *
 *   خزان T-101  →  مضخة P-101  →  صمام الطرد V-102  →  خط الضغط
 *        ↑
 *   صمام التغذية V-101
 *
 * اللي بيتحسب كل دورة:
 *   - الحجم في الخزان = اللي دخل من التغذية ناقص اللي المضخة سحبته.
 *   - سحب المضخة بيعتمد على منسوب السائل (لو قرب يخلص، السحب بيقل) وعلى وضع صمام الطرد.
 *   - ضغط الخط بيتبع سحب المضخة بتأخير زمني (نظام من الدرجة الأولى) — مش رقم متعمول.
 *   - حرارة الموتور بتطلع مع الحمل وبتنزل بالتبريد، ولو المضخة شغالة على الفاضي الحرارة بتطلع بسرعة.
 *   - الحمايات شغالة لوحدها زي أي معدة حقيقية: فصل حراري، فصل أوفرلود عند التشغيل على صمام مقفول،
 *     صمام عوامة بيقفل التغذية عند الامتلاء، وصمام أمان بيفتح عند ٧ بار.
 *
 * approximation (بصراحة): الخصائص خطية/تقريبية — مفيش منحنيات مضخة حقيقية ولا حساب هيدروليكي
 * للشبكة. الرقم بيتحرك في اتجاه صح وبمعدل معقول، وده اللي محتاجه التدريب مش التصميم التفصيلي.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.PlcProcess = factory(); }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  // الماكينة بتقرا المخارج الفيزيائية (المحرك اللي اتكتب في آخر الدورة)،
  // ومحرك الاختبارات البسيط (stub) ماعندوش outputBit — بنرجع لـ getBit.
  function outQ(engine, addr) {
    return engine.outputBit ? engine.outputBit(addr) : engine.getBit(addr);
  }

  var TANK_AREA = 0.36;       // م² — مساحة مقطع الخزان (خزان وسيط صغير، قطر ~٠.٦٨ م)
  var TANK_H = 2.4;           // م — أقصى منسوب
  var TANK_L = TANK_AREA * TANK_H * 1000;   // لتر

  var Q_IN = 44;              // لتر/ثانية من التغذية (١٥٨ م³/س)
  var Q_PUMP = 44;            // لتر/ثانية أقصى سحب للمضخة

  var DRY_LEVEL = 0.12;       // م — تحت كده سحب جاف
  var DRY_TRIP_MS = 2000;     // فصل الحماية بعد ثانيتين سحب جاف
  var DEAD_TRIP_MS = 6000;    // فصل الأوفرلود بعد ٦ ثواني على صمام مقفول
  var TEMP_TRIP = 85;         // °م
  var RELIEF_BAR = 7.0;       // صمام الأمان
  var LEVEL_HIGH = 1.92;      // م — عوامة عالية (٨٠٪)
  var LEVEL_LOW = 0.72;       // م — عوامة واطية (٣٠٪) — تفتح التغذية
  var PRESS_HIGH = 5.5;       // بار — مفتاح ضغط عالي
  var FLOW_SWITCH = 1.5;      // لتر/ث — مفتاح سريان
  var START_LEVEL = 0.70;     // م — منسوب البداية (~٢٩٪، تحت العوامة الواطية فالتغذية مفتوحة)
  var MIN_PULSE = 70;

  function createProcessPlant() {
    var plant = {
      kind: 'process',
      ins: { start: 0, stop: 0, reset: 0 },
      state: {
        level: START_LEVEL,  // م — بنبدأ والخزان ٢٩٪ (تحت العوامة الواطية، فالتغذية مفتوحة)
        volume: 0,
        qIn: 0,
        qOut: 0,
        pressure: 0,
        temp: 28,
        pumpOn: false,
        inletOpen: false,
        outletOpen: false,
        beacon: false,
        tripDry: false,
        tripOverload: false,
        reliefOpen: false,
        dryTimer: 0,
        deadTimer: 0,
        trips: 0,
        litresPumped: 0,
        alarms: { highLevel: false, lowLevel: false, highPressure: false }
      },
      timeMs: 0,
      override: { outletClosed: false }
    };

    var holds = Object.create(null);
    plant.state.volume = plant.state.level * TANK_AREA * 1000;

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

    plant.tripCount = function () { return (plant.state.tripDry ? 1 : 0) + (plant.state.tripOverload ? 1 : 0); };

    /* ------------------------- قراءة المدخلات ------------------------- */

    plant.readInputs = function (engine) {
      var s = plant.state;
      engine.forceInput('I0.0', plant.ins.start);
      engine.forceInput('I0.1', plant.ins.stop);
      engine.forceInput('I0.2', plant.ins.reset);
      engine.forceInput('I0.3', s.level < LEVEL_LOW ? 1 : 0);       // عوامة واطية
      engine.forceInput('I0.4', s.level > LEVEL_HIGH ? 1 : 0);      // عوامة عالية
      engine.forceInput('I0.5', s.pressure > PRESS_HIGH ? 1 : 0);   // مفتاح ضغط عالي
      engine.forceInput('I0.6', s.qOut > FLOW_SWITCH ? 1 : 0);      // مفتاح سريان
    };

    /* -------------------------- ديناميكا العملية ---------------------- */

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

      // الأوامر من البرنامج
      var pumpCmd = outQ(engine, 'Q0.0');
      var inletCmd = outQ(engine, 'Q0.1');
      var outletCmd = outQ(engine, 'Q0.2');
      s.beacon = outQ(engine, 'Q0.3');

      // زرار إعادة الضبط بيصفّر الحمايات لو الظروف بقت سليمة
      if (plant.ins.reset) {
        if (s.temp < TEMP_TRIP - 10) { s.tripDry = false; }
        if (s.temp < TEMP_TRIP - 10 && s.level > DRY_LEVEL) { s.tripOverload = false; }
        s.dryTimer = 0;
        s.deadTimer = 0;
      }

      // صمام عوامة ميكانيكي: بيقفل التغذية عند الامتلاء
      var inletAllowed = s.level < TANK_H - 0.05;
      s.inletOpen = !!inletCmd && inletAllowed;
      s.outletOpen = !!outletCmd && !plant.override.outletClosed;

      // المضخة بتشتغل لو الأمر واصل ومفيش فصل
      var tripped = s.tripDry || s.tripOverload;
      s.pumpOn = !!pumpCmd && !tripped;

      // السحب: بيتأثر بالمنسوب (سحب جاف) وبوضع صمام الطرد
      var suction = Math.max(0, Math.min(1, s.level / 0.6));
      var qOut = s.pumpOn && s.outletOpen ? Q_PUMP * suction : 0;

      // التغذية
      var qIn = s.inletOpen ? Q_IN : 0;

      // تكامل الحجم
      s.volume = Math.max(0, Math.min(TANK_L, s.volume + (qIn - qOut) * dt));
      s.level = s.volume / (TANK_AREA * 1000);
      s.levelPct = s.level / TANK_H * 100;
      s.qIn = qIn;
      s.qOut = qOut;
      s.litresPumped += qOut * dt;

      // الضغط: منحنى مضخة مبسّط — أعلى ضغط عند صمام مقفول (shutoff)، وأقل ضغط عند أقصى سحب.
      var suctionFactor = s.pumpOn ? suction : 0;
      var target = 0.2 + suctionFactor * (7.6 - 3.2 * (qOut / Q_PUMP));
      s.pressure += (target - s.pressure) * (1 - Math.exp(-dt / 0.8));
      if (s.pressure < 0) s.pressure = 0;
      if (s.pressure > RELIEF_BAR) { s.pressure = RELIEF_BAR; s.reliefOpen = true; }
      else if (s.pressure < RELIEF_BAR - 0.4) s.reliefOpen = false;

      // حرارة الموتور
      var load = qOut / Q_PUMP;
      var dry = s.pumpOn && s.level < DRY_LEVEL;
      s.temp += dt * (1.4 * load + (dry ? 2.4 : 0) + (s.pumpOn && !s.outletOpen ? 1.2 : 0) - 0.055 * (s.temp - 28));
      if (s.temp < 25) s.temp = 25;
      if (s.temp > TEMP_TRIP) s.temp = TEMP_TRIP;

      // حماية السحب الجاف
      if (dry) s.dryTimer += dtMs; else s.dryTimer = 0;
      if (s.dryTimer >= DRY_TRIP_MS && !s.tripDry) { s.tripDry = true; s.trips++; }

      // حماية التشغيل على صمام مقفول (أوفرلود)
      var deadhead = s.pumpOn && !s.outletOpen;
      if (deadhead) s.deadTimer += dtMs; else s.deadTimer = 0;
      if (s.deadTimer >= DEAD_TRIP_MS && !s.tripOverload) { s.tripOverload = true; s.trips++; }

      // فصل حراري
      if (s.temp >= TEMP_TRIP - 0.01 && !s.tripOverload) { s.tripOverload = true; s.trips++; }

      // الإنذارات
      s.alarms.highLevel = s.level > LEVEL_HIGH;
      s.alarms.lowLevel = s.level < LEVEL_LOW;
      s.alarms.highPressure = s.pressure > PRESS_HIGH;
    };

    plant.reset = function () {
      var s = plant.state;
      plant.ins.start = plant.ins.stop = plant.ins.reset = 0;
      for (var k in holds) delete holds[k];
      s.level = START_LEVEL;
      s.volume = s.level * TANK_AREA * 1000;
      s.levelPct = s.level / TANK_H * 100;
      s.qIn = s.qOut = 0;
      s.pressure = 0;
      s.temp = 28;
      s.pumpOn = s.inletOpen = s.outletOpen = s.beacon = false;
      s.tripDry = s.tripOverload = s.reliefOpen = false;
      plant.override.outletClosed = false;
      s.dryTimer = s.deadTimer = 0;
      s.trips = 0;
      s.litresPumped = 0;
      s.alarms = { highLevel: false, lowLevel: false, highPressure: false };
      plant.timeMs = 0;
    };

    return plant;
  }

  return {
    createProcessPlant: createProcessPlant,
    CONST: {
      TANK_AREA: TANK_AREA, TANK_H: TANK_H, TANK_L: TANK_L,
      Q_IN: Q_IN, Q_PUMP: Q_PUMP, DRY_LEVEL: DRY_LEVEL,
      DRY_TRIP_MS: DRY_TRIP_MS, DEAD_TRIP_MS: DEAD_TRIP_MS,
      TEMP_TRIP: TEMP_TRIP, RELIEF_BAR: RELIEF_BAR,
      LEVEL_HIGH: LEVEL_HIGH, LEVEL_LOW: LEVEL_LOW,
      PRESS_HIGH: PRESS_HIGH, FLOW_SWITCH: FLOW_SWITCH
    }
  };
});
