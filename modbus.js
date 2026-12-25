/* سَلَّم — محاكي Modbus TCP داخل الصفحة
 *
 * ده **محاكي**، مش socket شبكة: بياخد طلب Modbus (كـ bytes) ويرجّع رد Modbus
 * على نفس الشكل، لكن القراءة والكتابة بتروح لذاكرة الـPLC اللي في الصفحة.
 * الغرض تعليمي: تشوف خريطة السجلات، وتكتب من ناحية الـ"ماستر" وتشوف القيمة
 * بتتغيّر في البرنامج — من غير أي جهاز حقيقي.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.PlcModbus = factory(); }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  /* خرائط العناوين: coils = M و Q، holding registers = MW */
  var COIL_BASE = 1;      // M0.0..M0.7 ثم Q0.0..Q0.7  (٤٠٠٠١+ في تسمية Modbus)
  var COILS = [];
  for (var m = 0; m < 8; m++) COILS.push('M0.' + m);
  for (var q = 0; q < 8; q++) COILS.push('Q0.' + q);

  var HOLDING = [];
  for (var w = 0; w < 16; w++) HOLDING.push('MW' + w);

  var FC = { READ_COILS: 1, READ_DISCRETE: 2, READ_HOLDING: 3, READ_INPUT: 4, WRITE_COIL: 5, WRITE_REG: 6 };

  function coilAddr(index) { return '0' + String(index + 1).padStart(4, '0'); }
  function regAddr(index) { return '4' + String(index + 1).padStart(4, '0'); }

  /* خريطة جاهزة للعرض في الواجهة */
  function map() {
    return {
      coils: COILS.map(function (a, i) { return { modbus: coilAddr(i), plc: a, kind: 'coil' }; }),
      holding: HOLDING.map(function (a, i) { return { modbus: regAddr(i), plc: a, kind: 'register' }; })
    };
  }

  function u16(v) { return ((v % 65536) + 65536) % 65536; }
  function hex(bytes) {
    return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16).toUpperCase()).slice(-2); }).join(' ');
  }

  function exception(fc, code) {
    var bytes = [fc | 0x80, code];
    return { ok: false, fc: fc, exception: code, bytes: bytes, hex: hex(bytes) };
  }

  /* تنفيذ طلب Modbus على ذاكرة PLC
   * io: { getBit(addr), setBit(addr, v), getWord(addr), setWord(addr, v) }
   * req: { fc, addr, count, value }
   */
  function exec(req, io) {
    var fc = req && req.fc;
    if (!fc || !FC_NAMES[fc]) return exception(fc || 0, 1); // illegal function

    if (fc === FC.READ_COILS || fc === FC.READ_DISCRETE) {
      var start = Number(req.addr), count = Number(req.count) || 1;
      if (!(start >= 0) || start + count > COILS.length || count < 1 || count > 2000) return exception(fc, 2);
      var bits = [];
      for (var i = 0; i < count; i++) bits.push(io.getBit(COILS[start + i]) ? 1 : 0);
      var byteCount = Math.ceil(count / 8);
      var data = new Array(byteCount).fill(0);
      bits.forEach(function (b, k) { if (b) data[Math.floor(k / 8)] |= (1 << (k % 8)); });
      var bytes = [fc, byteCount].concat(data);
      return { ok: true, fc: fc, bits: bits, bytes: bytes, hex: hex(bytes) };
    }

    if (fc === FC.READ_HOLDING || fc === FC.READ_INPUT) {
      var s2 = Number(req.addr), c2 = Number(req.count) || 1;
      if (!(s2 >= 0) || s2 + c2 > HOLDING.length || c2 < 1 || c2 > 125) return exception(fc, 2);
      var words = [];
      for (var j = 0; j < c2; j++) words.push(u16(io.getWord(HOLDING[s2 + j])));
      var b2 = [fc, c2 * 2];
      words.forEach(function (v) { b2.push((v >> 8) & 0xff, v & 0xff); });
      return { ok: true, fc: fc, words: words, bytes: b2, hex: hex(b2) };
    }

    if (fc === FC.WRITE_COIL) {
      var a5 = Number(req.addr);
      if (!(a5 >= 0) || a5 >= COILS.length) return exception(fc, 2);
      var on = req.value ? 1 : 0;
      io.setBit(COILS[a5], on);
      var b5 = [fc, (a5 >> 8) & 0xff, a5 & 0xff, on ? 0xff : 0x00, 0x00];
      return { ok: true, fc: fc, wrote: { plc: COILS[a5], value: on }, bytes: b5, hex: hex(b5) };
    }

    if (fc === FC.WRITE_REG) {
      var a6 = Number(req.addr);
      if (!(a6 >= 0) || a6 >= HOLDING.length) return exception(fc, 2);
      var v6 = u16(Number(req.value) || 0);
      io.setWord(HOLDING[a6], v6 > 32767 ? v6 - 65536 : v6);
      var b6 = [fc, (a6 >> 8) & 0xff, a6 & 0xff, (v6 >> 8) & 0xff, v6 & 0xff];
      return { ok: true, fc: fc, wrote: { plc: HOLDING[a6], value: v6 > 32767 ? v6 - 65536 : v6 }, bytes: b6, hex: hex(b6) };
    }

    return exception(fc, 1);
  }

  var FC_NAMES = {
    1: 'قراءة coils (01)',
    2: 'قراءة discrete inputs (02)',
    3: 'قراءة holding registers (03)',
    4: 'قراءة input registers (04)',
    5: 'كتابة coil (05)',
    6: 'كتابة register (06)'
  };

  return { map: map, exec: exec, FC: FC, FC_NAMES: FC_NAMES, COILS: COILS, HOLDING: HOLDING };
});
