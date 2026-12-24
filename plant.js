/* الماكينة الافتراضية — موتور، سير بقطع، لمبة، مروحة، وحساس
 * بتقرا المخرجات (Q) من المحرك بعد كل دورة، وبتكتب المدخلات (I) قبل الدورة الجاية.
 * مفيش أي ربط مباشر بين الأزرار والموتور: كل حاجة بتعدّي على المنطق.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.PlcPlant = factory(); }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  // الماكينة بتقرا المخارج الفيزيائية (المحرك اللي اتكتب في آخر الدورة)،
  // ومحرك الاختبارات البسيط (stub) ماعندوش outputBit — بنرجع لـ getBit.
  function outQ(engine, addr) {
    return engine.outputBit ? engine.outputBit(addr) : engine.getBit(addr);
  }

  var SENSOR_AT = 0.62;      // مكان الحساس على السير (نسبة من الطول)
  var BELT_SPEED = 0.42;     // سرعة السير (نسبة من الطول في الثانية)
  var PART_EVERY = 900;      // كل قد إيه قطعة جديدة تدخل السير (مللي)
  var SENSOR_HOLD = 140;     // قد إيه الحساس بيفضل شايف القطعة (مللي)

  function createPlant() {
    var plant = {
      ins: { start: 0, stop: 0, overload: 0, reset: 0, sensor: 0 },
      state: {
        rpm: 0, angle: 0, fanAngle: 0,
        parts: [], spawnAcc: 0, sensorUntil: -1,
        motor: false, conveyor: false, fan: false, lamp: false,
        overloadTrips: 0
      },
      timeMs: 0
    };

    // اللمسة البشرية أقصر من دورة المسح بكتير، فبنمسك المدخل شوية
    // عشان الدورة تشوفه — زي فلتر المدخلات في أي PLC حقيقي.
    var MIN_PULSE = 70;
    var holds = Object.create(null);
    var partSeq = 0;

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
      if (plant.ins.overload) plant.state.overloadTrips++;
      return !!plant.ins.overload;
    };
    plant.clearOverload = function () { plant.ins.overload = 0; };

    // بتتنادى في أول كل دورة مسح
    plant.readInputs = function (engine) {
      engine.forceInput('I0.0', plant.ins.start);
      engine.forceInput('I0.1', plant.ins.stop);
      engine.forceInput('I0.2', plant.ins.overload);
      engine.forceInput('I0.3', plant.ins.sensor);
      engine.forceInput('I0.4', plant.ins.reset);
    };

    // بتتنادى بعد ما المخرجات تتكتب
    plant.update = function (engine, dt) {
      var s = plant.state;
      plant.timeMs += dt;

      // تفريغ اللمسات اللي خلص وقتها
      for (var nm in holds) {
        if (holds[nm].released && plant.timeMs >= holds[nm].until) {
          plant.ins[nm] = 0;
          delete holds[nm];
        }
      }

      s.motor = outQ(engine, 'Q0.0');
      s.conveyor = outQ(engine, 'Q0.2');
      s.fan = outQ(engine, 'Q0.3');
      s.lamp = outQ(engine, 'Q0.1');

      // الموتور: عجلة تسارع بسيطة عشان يبان حقيقي مش مفتاح
      var target = s.motor ? 1450 : 0;
      var tau = s.motor ? 320 : 420;
      s.rpm += (target - s.rpm) * (1 - Math.exp(-dt / tau));
      if (s.rpm < 2) s.rpm = 0;
      s.angle = (s.angle + (s.rpm / 60) * 360 * (dt / 1000)) % 360;
      s.fanAngle = (s.fanAngle + (s.fan ? 900 : 0) * (dt / 1000)) % 360;

      // السير والقطع
      var step = (s.conveyor ? BELT_SPEED : 0) * (dt / 1000);
      if (s.conveyor) {
        s.spawnAcc += dt;
        if (s.spawnAcc >= PART_EVERY) {
          s.spawnAcc -= PART_EVERY;
          s.parts.push({ id: ++partSeq, x: -0.06, seen: false });
        }
      } else {
        s.spawnAcc = 0;
      }

      var sensorHit = false;
      for (var i = s.parts.length - 1; i >= 0; i--) {
        var p = s.parts[i];
        var prev = p.x;
        p.x += step;
        if (!p.seen && prev < SENSOR_AT && p.x >= SENSOR_AT) {
          p.seen = true;
          sensorHit = true;
          s.sensorUntil = plant.timeMs + SENSOR_HOLD;
        }
        if (p.x > 1.12) s.parts.splice(i, 1);
      }

      // الحساس بيفضل شايف القطعة فترة قصيرة (زي الحساس الحقيقي)
      plant.ins.sensor = plant.timeMs < s.sensorUntil ? 1 : 0;
      if (sensorHit && plant.ins.sensor === 0) plant.ins.sensor = 1;
    };

    plant.reset = function () {
      plant.ins.start = plant.ins.stop = plant.ins.reset = plant.ins.sensor = 0;
      for (var k in holds) delete holds[k];
      plant.ins.overload = 0;
      var s = plant.state;
      s.rpm = 0; s.angle = 0; s.fanAngle = 0; s.parts = []; s.spawnAcc = 0;
      partSeq = 0;
      s.sensorUntil = -1; s.motor = s.conveyor = s.fan = s.lamp = false;
      plant.timeMs = 0;
    };

    return plant;
  }

  return { createPlant: createPlant };
});
