/* سَلَّم — Modbus حقيقي من المتصفح
 *
 * ده مش محاكي: بيبني إطارات Modbus TCP (MBAP + PDU) أو Modbus RTU (+CRC) فعليًا،
 * وبيبعتهم على قناة حقيقية:
 *   - WebSocket لجسر محلي (bridge/sallam-modbus-bridge.js) بيوصّل TCP لجهاز على الشبكة،
 *   - أو Web Serial على USB-RS485 (RTU مباشرة من المتصفح، من غير أي جسر).
 * المتصفح مابيفتحش TCP خام، فمسار WebSocket لازمه الجسر شغال على جهاز المستخدم.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.PlcModbusReal = factory(); }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  var FC = {
    READ_COILS: 1, READ_DISCRETE: 2, READ_HOLDING: 3, READ_INPUT: 4,
    WRITE_COIL: 5, WRITE_REG: 6, WRITE_COILS: 15, WRITE_REGS: 16
  };

  /* ---------------- CRC16 (Modbus) ---------------- */
  function crc16(bytes) {
    var crc = 0xFFFF;
    for (var i = 0; i < bytes.length; i++) {
      crc ^= bytes[i] & 0xff;
      for (var b = 0; b < 8; b++) {
        if (crc & 1) crc = (crc >> 1) ^ 0xA001;
        else crc >>= 1;
      }
    }
    return crc & 0xFFFF;
  }

  function hex(bytes) {
    return Array.prototype.map.call(bytes, function (b) {
      return ('0' + (b & 0xff).toString(16).toUpperCase()).slice(-2);
    }).join(' ');
  }

  /* ---------------- بناء PDU ---------------- */
  function pdu(fc, start, qty, values) {
    var b = [fc & 0xff, (start >> 8) & 0xff, start & 0xff];
    if (fc === FC.READ_COILS || fc === FC.READ_DISCRETE || fc === FC.READ_HOLDING || fc === FC.READ_INPUT) {
      b.push((qty >> 8) & 0xff, qty & 0xff);
    } else if (fc === FC.WRITE_COIL) {
      b.push(values && values[0] ? 0xFF : 0x00, 0x00);
    } else if (fc === FC.WRITE_REG) {
      var v = (values && values[0]) || 0;
      b.push((v >> 8) & 0xff, v & 0xff);
    } else if (fc === FC.WRITE_COILS) {
      var n = values.length, bytes = [], i;
      b.push((n >> 8) & 0xff, n & 0xff, Math.ceil(n / 8));
      for (i = 0; i < Math.ceil(n / 8); i++) bytes.push(0);
      for (i = 0; i < n; i++) if (values[i]) bytes[i >> 3] |= (1 << (i % 8));
      return b.concat(bytes);
    } else if (fc === FC.WRITE_REGS) {
      var m = values.length;
      b.push((m >> 8) & 0xff, m & 0xff, m * 2);
      values.forEach(function (w) { b.push((w >> 8) & 0xff, w & 0xff); });
    } else {
      throw new Error('function code مش مدعوم: ' + fc);
    }
    return b;
  }

  /* إطار Modbus TCP كامل: MBAP (transaction, protocol 0, length, unit) + PDU */
  function tcpFrame(tid, unit, pduBytes) {
    var len = pduBytes.length + 1;
    return [(tid >> 8) & 0xff, tid & 0xff, 0, 0, (len >> 8) & 0xff, len & 0xff, unit & 0xff].concat(pduBytes);
  }

  /* إطار Modbus RTU: unit + PDU + CRC (little-endian) */
  function rtuFrame(unit, pduBytes) {
    var body = [unit & 0xff].concat(pduBytes);
    var c = crc16(body);
    return body.concat([c & 0xff, (c >> 8) & 0xff]);
  }

  /* ---------------- تحليل الرد ---------------- */
  function parsePdu(bytes, fc, qty) {
    if (!bytes || !bytes.length) return { ok: false, error: 'رد فاضي' };
    if (bytes[0] & 0x80) {
      var code = bytes[1];
      var names = { 1: 'function code غير مدعوم', 2: 'عنوان غير موجود', 3: 'قيمة غير مسموحة', 4: 'فشل في الجهاز' };
      return { ok: false, exception: code, error: 'استثناء Modbus ' + code + ' — ' + (names[code] || 'خطأ') };
    }
    if (bytes[0] !== fc) return { ok: false, error: 'function code في الرد مش متطابق (' + bytes[0] + ')' };
    if (fc === FC.READ_COILS || fc === FC.READ_DISCRETE) {
      var count = bytes[1], bits = [];
      for (var i = 0; i < count * 8; i++) bits.push(((bytes[2 + (i >> 3)] >> (i % 8)) & 1) === 1);
      return { ok: true, values: bits.slice(0, qty || bits.length) };
    }
    if (fc === FC.READ_HOLDING || fc === FC.READ_INPUT) {
      var n = bytes[1] / 2, words = [];
      for (var k = 0; k < n; k++) words.push((bytes[2 + k * 2] << 8) | bytes[3 + k * 2]);
      return { ok: true, values: words };
    }
    if (fc === FC.WRITE_COIL || fc === FC.WRITE_REG) {
      return { ok: true, values: [(bytes[2] << 8) | bytes[3]] };
    }
    if (fc === FC.WRITE_COILS || fc === FC.WRITE_REGS) {
      return { ok: true, values: [(bytes[2] << 8) | bytes[3]] };
    }
    return { ok: true, values: [] };
  }

  /* ---------------- القناة: WebSocket لجسر محلي ---------------- */
  function wsTransport(url) {
    var ws = null, waiting = null;
    return {
      kind: 'ws',
      open: function () {
        return new Promise(function (resolve, reject) {
          var timer = setTimeout(function () { reject(new Error('الجسر ما ردّش (مهلة الاتصال)')); }, 6000);
          try { ws = new WebSocket(url); } catch (e) { clearTimeout(timer); reject(e); return; }
          ws.binaryType = 'arraybuffer';
          ws.onopen = function () { clearTimeout(timer); resolve(); };
          ws.onerror = function () { clearTimeout(timer); reject(new Error('مفيش اتصال بالجسر على ' + url)); };
          ws.onclose = function () { if (waiting) { waiting.reject(new Error('الجسر قفل الاتصال')); waiting = null; } };
          ws.onmessage = function (ev) {
            if (!waiting) return;
            var buf = new Uint8Array(ev.data);
            waiting.resolve(buf);
            waiting = null;
          };
        });
      },
      send: function (bytes, timeoutMs) {
        return new Promise(function (resolve, reject) {
          if (!ws || ws.readyState !== 1) { reject(new Error('الجسر مش متصل')); return; }
          waiting = { resolve: resolve, reject: reject };
          var t = setTimeout(function () {
            if (waiting) { waiting = null; reject(new Error('الجهاز ما ردّش في ' + (timeoutMs || 1500) + ' مللي')); }
          }, timeoutMs || 1500);
          var done = waiting;
          done.resolve = function (v) { clearTimeout(t); resolve(v); };
          done.reject = function (e) { clearTimeout(t); reject(e); };
          ws.send(new Uint8Array(bytes));
        });
      },
      close: function () { try { if (ws) ws.close(); } catch (e) {} ws = null; },
      info: function () { return 'WebSocket ' + url; }
    };
  }

  /* ---------------- القناة: Web Serial (RTU) ---------------- */
  function serialTransport(opts) {
    var port = null, reader = null, writer = null, buffer = [];
    opts = opts || {};
    return {
      kind: 'serial',
      open: function () {
        if (!navigator.serial) return Promise.reject(new Error('المتصفح ده مابيدعمش Web Serial (لازم Chrome أو Edge على كمبيوتر)'));
        return navigator.serial.requestPort().then(function (p) {
          port = p;
          return port.open({ baudRate: opts.baud || 9600, dataBits: 8, stopBits: 1, parity: 'none' });
        }).then(function () {
          writer = port.writable.getWriter();
        });
      },
      send: function (bytes, timeoutMs) {
        if (!port || !writer) return Promise.reject(new Error('منفذ السيريال مش مفتوح'));
        buffer = [];
        var readAll = (function () {
          reader = port.readable.getReader();
          var collect = function (deadline) {
            return reader.read().then(function (r) {
              if (r.done) return;
              for (var i = 0; i < r.value.length; i++) buffer.push(r.value[i]);
              if (Date.now() > deadline) return;
              return collect(deadline);
            });
          };
          return collect(Date.now() + (timeoutMs || 800)).then(function () {
            try { reader.releaseLock(); } catch (e) {}
            reader = null;
            return new Uint8Array(buffer);
          });
        })();
        return writer.write(new Uint8Array(bytes)).then(function () { return readAll; });
      },
      close: function () {
        try { if (reader) reader.releaseLock(); } catch (e) {}
        try { if (writer) writer.releaseLock(); } catch (e) {}
        try { if (port) port.close(); } catch (e) {}
        port = null;
      },
      info: function () { return 'سيريال ' + (opts.baud || 9600) + ' 8N1'; }
    };
  }

  /* ---------------- الماستر ---------------- */
  function master(transport, opts) {
    opts = opts || {};
    var tid = 0, unit = opts.unit == null ? 1 : opts.unit;
    var lastTx = null, lastRx = null;

    function transact(pduBytes) {
      var frame;
      if (transport.kind === 'serial') {
        frame = rtuFrame(unit, pduBytes);
      } else {
        tid = (tid + 1) & 0xffff;
        frame = tcpFrame(tid, unit, pduBytes);
      }
      lastTx = frame;
      return transport.send(frame, opts.timeoutMs).then(function (rx) {
        lastRx = Array.prototype.slice.call(rx);
        if (transport.kind === 'serial') {
          if (rx.length < 5) return { ok: false, error: 'رد قصير (' + rx.length + ' بايت)' };
          var body = Array.prototype.slice.call(rx, 0, rx.length - 2);
          var crcGot = rx[rx.length - 2] | (rx[rx.length - 1] << 8);
          if (crc16(body) !== crcGot) return { ok: false, error: 'CRC غلط في الرد' };
          if (body[0] !== unit) return { ok: false, error: 'unit id غلط في الرد' };
          return parsePdu(body.slice(1), pduBytes[0], opts.qty);
        }
        if (rx.length < 9) return { ok: false, error: 'رد قصير (' + rx.length + ' بايت)' };
        var len = (rx[4] << 8) | rx[5];
        var payload = Array.prototype.slice.call(rx, 7, 6 + len);
        return parsePdu(payload, pduBytes[0], opts.qty);
      });
    }

    function read(fc, start, qty) {
      return transact(pdu(fc, start, qty));
    }
    function write(fc, start, values) {
      return transact(pdu(fc, start, values.length, values));
    }

    return {
      readCoils: function (s, q) { return read(FC.READ_COILS, s, q); },
      readHolding: function (s, q) { return read(FC.READ_HOLDING, s, q); },
      writeCoil: function (s, v) { return write(FC.WRITE_COIL, s, [v ? 1 : 0]); },
      writeRegister: function (s, v) { return write(FC.WRITE_REG, s, [v]); },
      lastFrames: function () { return { tx: lastTx ? hex(lastTx) : null, rx: lastRx ? hex(lastRx) : null }; },
      setUnit: function (u) { unit = u; }
    };
  }

  return {
    FC: FC, crc16: crc16, hex: hex, pdu: pdu, tcpFrame: tcpFrame, rtuFrame: rtuFrame,
    parsePdu: parsePdu, master: master, wsTransport: wsTransport, serialTransport: serialTransport
  };
});
