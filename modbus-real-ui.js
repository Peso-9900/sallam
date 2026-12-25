/* سَلَّم — واجهة الاتصال الحقيقي (Modbus TCP عبر جسر / RTU عبر Web Serial)
 * مافيش حالة "متصل" كدابة: الحالة بتتغيّر بس لما القناة تفتح فعلاً وترد.
 */
(function () {
  'use strict';
  var M = window.PlcModbusReal;
  var el = function (id) { return document.getElementById(id); };
  if (!M) return;

  var state = { tr: null, master: null, mode: 'loop' };
  var FC_NAMES = {
    1: 'قراءة coils (01)', 2: 'قراءة discrete (02)', 3: 'قراءة holding (03)',
    4: 'قراءة input regs (04)', 5: 'كتابة coil (05)', 6: 'كتابة register (06)'
  };

  /* ---- قناة داخلية: إطارات Modbus TCP حقيقية على ذاكرة الصفحة (مش جهاز) ---- */
  function loopTransport() {
    return {
      kind: 'ws',
      open: function () {
        if (!window.PlcModbus || !window.PlcModbusIo) return Promise.reject(new Error('ذاكرة الصفحة مش جاهزة'));
        return Promise.resolve();
      },
      send: function (bytes) {
        return new Promise(function (resolve) {
          var f = bytes;
          var len = (f[4] << 8) | f[5];
          var unit = f[6];
          var p = f.slice(7, 6 + len);
          var fc = p[0];
          var addr = (p[1] << 8) | p[2];
          var third = (p[3] << 8) | p[4];
          var req = { fc: fc, addr: addr };
          if (fc === 1 || fc === 2 || fc === 3 || fc === 4) req.count = third;
          else req.value = third === 0xFF00 ? 1 : third;
          var res = window.PlcModbus.exec(req, window.PlcModbusIo());
          var pdu = res.bytes || [fc | 0x80, 1];
          var out = [(f[0] << 8) | f[1], 0, 0, 0, 0, 0, unit];
          out = [f[0], f[1], 0, 0, 0, pdu.length + 1, unit].concat(pdu);
          setTimeout(function () { resolve(new Uint8Array(out)); }, 30);
        });
      },
      close: function () {},
      info: function () { return 'قناة داخلية (ذاكرة الصفحة)'; }
    };
  }

  function setState(text, cls) {
    var s = el('mbr-state');
    if (!s) return;
    s.textContent = text;
    s.className = 'card-note ' + (cls || '');
  }

  function hint() {
    var mode = el('mbr-mode').value;
    var h = el('mbr-hint');
    var url = el('mbr-url');
    if (!h) return;
    if (mode === 'loop') {
      h.textContent = 'الوضع ده بيمرّر إطارات Modbus TCP حقيقية على ذاكرة الصفحة نفسها — للتدريب على الإطارات، مش اتصال بجهاز.';
      if (url) url.disabled = true;
    } else if (mode === 'ws') {
      h.textContent = 'محتاج جسر شغال على جهازك: node bridge/sallam-modbus-bridge.js --host <IP الجهاز> --port 502 — أو --simulate لمحاكي محلي. المتصفح لوحده مابيفتحش TCP.';
      if (url) url.disabled = false;
    } else {
      h.textContent = 'Web Serial بيشتغل في Chrome/Edge على كمبيوتر، ومحتاج محوّل USB-RS485 متوصّل. الإطارات RTU بCRC محسوب في الصفحة.';
      if (url) url.disabled = true;
    }
  }

  function connect() {
    if (state.tr) { setState('فيه اتصال مفتوح — افصل الأول', 'vsum-bad'); return; }
    var mode = el('mbr-mode').value;
    var unit = Number(el('mbr-unit').value || 1);
    var tr;
    if (mode === 'loop') tr = loopTransport();
    else if (mode === 'ws') tr = M.wsTransport(el('mbr-url').value.trim());
    else tr = M.serialTransport({ baud: 9600 });
    setState('بيحاول يتصل…', '');
    tr.open().then(function () {
      state.tr = tr;
      state.master = M.master(tr, { unit: unit, timeoutMs: 2000 });
      setState('متصل — ' + tr.info(), 'vsum-ok');
    }).catch(function (e) {
      state.tr = null; state.master = null;
      setState('مش متصل: ' + e.message, 'vsum-bad');
    });
  }

  function disconnect() {
    if (state.tr) state.tr.close();
    state.tr = null; state.master = null;
    setState('غير متصل', '');
  }

  function out(text, hex) {
    var o = el('mbr-out');
    if (o) o.textContent = text;
    var h = el('mbr-hex');
    if (h && hex !== undefined) h.textContent = hex;
  }

  function read() {
    if (!state.master) { out('افصل الأول — مفيش قناة مفتوحة'); return; }
    var fc = Number(el('mbr-fc').value);
    var addr = Number(el('mbr-addr').value || 0);
    var qty = Number(el('mbr-val').value || 1);
    var p = fc === 1 || fc === 2 ? state.master.readCoils(addr, qty) : state.master.readHolding(addr, qty);
    p.then(function (r) {
      var f = state.master.lastFrames();
      if (!r.ok) { out('فشل: ' + r.error, 'TX ' + f.tx + '\nRX ' + f.rx); return; }
      out('قيم: ' + JSON.stringify(r.values), 'TX ' + f.tx + '\nRX ' + f.rx);
    }).catch(function (e) { out('فشل: ' + e.message); });
  }

  function write() {
    if (!state.master) { out('افصل الأول — مفيش قناة مفتوحة'); return; }
    var fc = Number(el('mbr-fc').value);
    var addr = Number(el('mbr-addr').value || 0);
    var val = Number(el('mbr-val').value || 0);
    var p = fc === 5 ? state.master.writeCoil(addr, val) : state.master.writeRegister(addr, val);
    p.then(function (r) {
      var f = state.master.lastFrames();
      out(r.ok ? 'اتكتب ✓' : ('فشل: ' + r.error), 'TX ' + f.tx + '\nRX ' + f.rx);
    }).catch(function (e) { out('فشل: ' + e.message); });
  }

  function init() {
    var fc = el('mbr-fc');
    if (fc && !fc.options.length) {
      Object.keys(FC_NAMES).forEach(function (k) {
        var o = document.createElement('option');
        o.value = k; o.textContent = FC_NAMES[k];
        fc.appendChild(o);
      });
    }
    if (el('mbr-connect')) el('mbr-connect').addEventListener('click', connect);
    if (el('mbr-close')) el('mbr-close').addEventListener('click', disconnect);
    if (el('mbr-read')) el('mbr-read').addEventListener('click', read);
    if (el('mbr-write')) el('mbr-write').addEventListener('click', write);
    if (el('mbr-mode')) el('mbr-mode').addEventListener('change', function () { disconnect(); hint(); });
    hint();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
