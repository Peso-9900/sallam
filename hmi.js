/* سَلَّم — شاشة المشغّل (HMI)
 *
 * الشاشة بتوصف كعناصر في بيانات (JSON) — نفس الوصف ده هو اللي هيستخدمه
 * محرر الشاشات بعدين. هنا فيه المشغّل بس: بيرسم الشاشة ويحدّثها من صورة
 * الحالة، والأزرار بتكتب في ذاكرة الـ PLC.
 *
 * أنواع العناصر:
 *   text     نص ثابت
 *   panel    إطار بعنوان (تجميع بصري)
 *   button   زرار — مربوط بمدخل I (زرار فيزيائي) أو ببت M/Q (كتابة في الذاكرة)
 *   lamp     لمبة — بتقرا بت
 *   numeric  عرض رقمي — بيقرا MW أو عدّاد أو مؤقت
 *   bar      شريط نسبة — بيقرا MW بين حدين
 */
(function (root) {
  'use strict';

  var COLORS = { green: '#37d67a', red: '#ff5c5c', amber: '#f0a92b', white: '#e8eef6', blue: '#4aa3ff' };

  function valueOf(rt, bind) {
    if (!bind) return 0;
    var a = String(bind).toUpperCase().trim();
    if (a.indexOf('MW') === 0) return rt.word(a);
    var p = root.Plc.parseAddr(a);
    if (p && p.area === 'T') { var t = rt.timer(a); return t ? t.acc : 0; }
    if (p && p.area === 'C') { var c = rt.counter(a); return c ? c.acc : 0; }
    return rt.bit(a) ? 1 : 0;
  }

  function fmt(v, el) {
    if (el.format === 'ms') return (v / 1000).toFixed(1);
    if (typeof el.digits === 'number') {
      var s = String(Math.round(v));
      while (s.length < el.digits) s = '0' + s;
      return s;
    }
    return String(Math.round(v));
  }

  /* ------------------------------------------------------------------ */
  /* شاشة تلقائية لأي برنامج                                             */
  /* ------------------------------------------------------------------ */

  function defaultScreen(program) {
    var els = [];
    var qs = [], ts = [], cs = [], mws = [];
    var seen = {};
    function add(list, v) { if (v && !seen[v]) { seen[v] = 1; list.push(v); } }

    (program && program.rungs ? program.rungs : []).forEach(function (r) {
      var out = r.out || {};
      if (out.addr && out.addr.indexOf('Q') === 0) add(qs, out.addr);
      if (out.kind === 'TON' || out.kind === 'TOF') add(ts, out.addr);
      if (out.kind === 'CTU') add(cs, out.addr);
      if (out.addr && out.addr.indexOf('MW') === 0) add(mws, out.addr);
    });
    if (!qs.length) qs = ['Q0.0', 'Q0.1'];

    var W = 920;
    var x = 22, y = 96;
    els.push({ id: 'h_title', type: 'text', x: 22, y: 26, w: 600, h: 46, text: (program && program.name) || 'لوحة المشغّل', size: 26, weight: 700, color: '#e8eef6' });
    els.push({ id: 'h_sub', type: 'text', x: 22, y: 68, w: 600, h: 26, text: 'شاشة المشغّل — قراءة مباشرة من دورة المسح', size: 15, color: '#7d8b9c' });

    els.push({ id: 'p_lamp', type: 'panel', x: 22, y: 104, w: 420, h: 214, label: 'حالة المعدة' });
    qs.slice(0, 4).forEach(function (a, i) {
      els.push({
        id: 'l' + i, type: 'lamp', x: 42 + (i % 2) * 200, y: 146 + Math.floor(i / 2) * 96,
        w: 180, h: 80, label: 'مخرج ' + a, bind: a, color: i === 0 ? 'green' : 'amber'
      });
    });

    els.push({ id: 'p_num', type: 'panel', x: 466, y: 104, w: 432, h: 214, label: 'القياسات' });
    var nums = [];
    cs.forEach(function (a) { nums.push({ bind: a, label: 'العدّاد ' + a }); });
    ts.forEach(function (a) { nums.push({ bind: a, label: 'المؤقت ' + a, format: 'ms' }); });
    mws.slice(0, 2).forEach(function (a) { nums.push({ bind: a, label: a }); });
    if (!nums.length) nums.push({ bind: 'Q0.0', label: 'الموتور' });
    nums.slice(0, 3).forEach(function (n, i) {
      els.push({
        id: 'n' + i, type: 'numeric', x: 486, y: 146 + i * 58, w: 392, h: 50,
        label: n.label, bind: n.bind, format: n.format, digits: 3, unit: n.format === 'ms' ? 'ث' : ''
      });
    });

    els.push({ id: 'p_btn', type: 'panel', x: 22, y: 338, w: 876, h: 180, label: 'أزرار المشغّل' });
    [
      { label: 'تشغيل', bind: 'I0.0', color: 'green' },
      { label: 'إيقاف', bind: 'I0.1', color: 'red' },
      { label: 'إعادة ضبط', bind: 'I0.4', color: 'amber' },
      { label: 'أوفرلود', bind: 'I0.2', color: 'white' }
    ].forEach(function (b, i) {
      els.push({
        id: 'b' + i, type: 'button', x: 44 + i * 214, y: 386, w: 194, h: 110,
        label: b.label, bind: b.bind, mode: 'momentary', color: b.color
      });
    });

    return { id: 'auto', name: 'لوحة المشغّل', w: W, h: 540, elements: els };
  }

  /* ------------------------------------------------------------------ */
  /* الرسم والتحديث                                                      */
  /* ------------------------------------------------------------------ */

  /* ---- رسم بياني (trend): مخزن عينات لكل عنصر + تحويله لنقاط SVG ---- */
  var trends = {};

  function pushSample(buf, v, max) {
    buf.push(Number(v) || 0);
    var lim = max || 120;
    while (buf.length > lim) buf.shift();
    return buf;
  }

  /* ---- أرشفة عينات الرسم على الجهاز: تفضل موجودة بعد إعادة تحميل الصفحة ---- */
  var HIST_PREFIX = 'sallam.hmi.hist.';

  function trimHist(arr, cap) {
    var out = [];
    var list = Array.isArray(arr) ? arr : [];
    for (var i = 0; i < list.length; i++) {
      var v = Number(list[i]);
      if (isFinite(v)) out.push(v);
    }
    var lim = cap || 120;
    if (out.length > lim) out = out.slice(out.length - lim);
    return out;
  }

  function histStorage() {
    try {
      if (typeof localStorage === 'undefined' || !localStorage) return null;
      return localStorage;
    } catch (e) { return null; }
  }

  function loadHist(key, elId, cap) {
    var st = histStorage();
    if (!st || !key || !elId) return [];
    try {
      var raw = st.getItem(HIST_PREFIX + key + '.' + elId);
      if (!raw) return [];
      return trimHist(JSON.parse(raw), cap);
    } catch (e) { return []; }
  }

  function saveHist(key, elId, buf) {
    var st = histStorage();
    if (!st || !key || !elId) return false;
    try {
      st.setItem(HIST_PREFIX + key + '.' + elId, JSON.stringify(trimHist(buf, buf.length || 1)));
      return true;
    } catch (e) { return false; }
  }

  function toPoints(buf, w, h, min, max) {
    if (!buf.length) return '';
    var lo = typeof min === 'number' ? min : 0;
    var hi = typeof max === 'number' ? max : 100;
    var span = (hi - lo) || 1;
    var step = buf.length > 1 ? w / (buf.length - 1) : w;
    return buf.map(function (v, i) {
      var x = i * step;
      var y = h - ((Math.max(lo, Math.min(hi, v)) - lo) / span) * h;
      return x.toFixed(1) + ',' + y.toFixed(1);
    }).join(' ');
  }

  // آخر N حدث من سجل الأعطال (الأحدث فوق)
  function lastEvents(list, n) {
    var arr = (list || []).slice();
    arr.reverse();
    return arr.slice(0, n || 6);
  }

  function fmtEventTime(ms) {
    var s = (Number(ms) || 0) / 1000;
    return s.toFixed(1) + 'ث';
  }

  /* ---- سجل إنذارات بيفضل بعد إعادة التحميل: جلسة حالية + جلسات سابقة ---- */
  var ALARM_PREFIX = 'sallam.hmi.alarms.';
  var SESSION = Date.now();

  function loadJSON(key, fallback) {
    var st = histStorage();
    if (!st || !key) return fallback;
    try {
      var raw = st.getItem(key);
      if (!raw) return fallback;
      var v = JSON.parse(raw);
      return v === null || v === undefined ? fallback : v;
    } catch (e) { return fallback; }
  }

  function saveJSON(key, val) {
    var st = histStorage();
    if (!st || !key) return false;
    try { st.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; }
  }

  // دمج الجديد مع المحفوظ: الأحدث الأول، بدون تكرار، ومحدود بعدد
  function mergeAlarmHist(old, incoming, session, cap) {
    var lim = cap || 200;
    var seen = {};
    var out = [];
    function push(e) {
      if (!e || typeof e.text !== 'string' || !e.text) return;
      var k = e.s + '|' + e.t + '|' + e.text;
      if (seen[k]) return;
      seen[k] = 1;
      out.push({ s: e.s, t: Number(e.t) || 0, w: Number(e.w) || 0, kind: e.kind || '', text: e.text });
    }
    (Array.isArray(old) ? old : []).forEach(push);
    (Array.isArray(incoming) ? incoming : []).slice().reverse().forEach(function (e) {
      push({ s: session, t: e.t, w: e.w, kind: e.kind, text: e.text });
    });
    out.sort(function (a, b) { return (b.s - a.s) || (b.t - a.t); });
    return out.slice(0, lim);
  }

  // فلترة العرض: 'all' كل حاجة، 'bad' الأعطال والـE-stop والأوفرلود بس
  function filterEvents(list, mode) {
    var arr = Array.isArray(list) ? list : [];
    if (mode !== 'bad') return arr.slice();
    return arr.filter(function (e) {
      return e && (e.kind === 'fault' || e.kind === 'estop' || e.kind === 'overload');
    });
  }

  function fmtWall(ms) {
    var d = new Date(Number(ms) || 0);
    var hh = d.getHours(), mm = d.getMinutes();
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }

  // تحويل السجل لصفوف عرض: أحداث الجلسة الحالية، وبعدين فاصل، وبعدين الأقدم
  function groupAlarmRows(list, session) {
    var rows = [];
    var older = 0;
    (list || []).forEach(function (e) {
      var cur = e.s === session;
      if (!cur && !older) {
        rows.push({ type: 'divider', label: 'جلسات سابقة' });
        older = 1;
      }
      rows.push({ type: 'event', t: e.t, w: e.w, kind: e.kind, text: e.text, current: cur });
    });
    return rows;
  }

  function el(tag, cls, parent) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  }

  function place(node, e, s) {
    e.style.left = (node.x / s.w * 100) + '%';
    e.style.top = (node.y / s.h * 100) + '%';
    e.style.width = (node.w / s.w * 100) + '%';
    e.style.height = (node.h / s.h * 100) + '%';
  }

  function fillAlarm(r, rt) {
    var evs = (rt && rt.events) ? rt.events() : [];
    var key = evs.map(function (x) { return x.t + ':' + x.text; }).join('|');
    if (key === r.lastKey) return;
    r.lastKey = key;
    var storeKey = ALARM_PREFIX + (r.histKey || '') + '.' + (r.node.id || 'alarm');
    var incoming = evs.map(function (e) { return { t: e.t, kind: e.kind, text: e.text, w: Date.now() }; });
    var hist = mergeAlarmHist(loadJSON(storeKey, []), incoming, SESSION, 200);
    var nowMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    if (!r.lastSave || nowMs - r.lastSave > 2000) { r.lastSave = nowMs; saveJSON(storeKey, hist); }
    var mode = r.node.filter || 'all';
    var rows = groupAlarmRows(filterEvents(hist, mode), SESSION).slice(0, (r.node.rows || 6));
    r.listEl.innerHTML = '';
    if (!rows.length) {
      var empty = document.createElement('div');
      empty.className = 'hmi-alarm-row';
      empty.textContent = mode === 'bad' ? 'مفيش أعطال' : 'مفيش أحداث';
      r.listEl.appendChild(empty);
      return;
    }
    rows.forEach(function (row) {
      if (row.type === 'divider') {
        var dv = document.createElement('div');
        dv.className = 'hmi-alarm-sep';
        dv.textContent = row.label;
        r.listEl.appendChild(dv);
        return;
      }
      var el2 = document.createElement('div');
      el2.className = 'hmi-alarm-row' + (row.kind === 'fault' || row.kind === 'estop' ? ' bad' : '') + (row.current ? '' : ' old');
      var t2 = document.createElement('span');
      t2.className = 'hmi-alarm-t';
      t2.textContent = row.current ? fmtEventTime(row.t) : fmtWall(row.w);
      var x2 = document.createElement('span');
      x2.className = 'hmi-alarm-x';
      x2.textContent = row.text || '';
      el2.appendChild(t2);
      el2.appendChild(x2);
      r.listEl.appendChild(el2);
    });
  }

  function render(host, screen, rt, opts) {
    opts = opts || {};
    var histKey = opts.histKey || '';
    host.innerHTML = '';
    var frame = el('div', 'hmi-frame', host);
    var scr = el('div', 'hmi-screen', frame);
    scr.style.setProperty('--hs', '1');
    var refs = [];

    function fit() {
      var scale = host.clientWidth / screen.w;
      if (!isFinite(scale) || scale <= 0) scale = 1;
      scr.style.setProperty('--hs', String(Math.min(scale, 1.35)));
      frame.style.height = (host.clientWidth * screen.h / screen.w) + 'px';
    }

    screen.elements.forEach(function (node) {
      var e;
      switch (node.type) {
        case 'panel': {
          e = el('div', 'hmi-panel', scr);
          place(node, e, screen);
          if (node.label) el('span', 'hmi-panel-label', e).textContent = node.label;
          break;
        }
        case 'text': {
          e = el('div', 'hmi-text', scr);
          place(node, e, screen);
          e.textContent = node.text || '';
          e.style.fontSize = 'calc(' + (node.size || 16) + 'px * var(--hs))';
          if (node.weight) e.style.fontWeight = node.weight;
          e.style.color = node.color || '#e8eef6';
          break;
        }
        case 'lamp': {
          e = el('div', 'hmi-lamp', scr);
          place(node, e, screen);
          var bulb = el('span', 'hmi-lamp-bulb', e);
          bulb.style.setProperty('--c', COLORS[node.color] || COLORS.green);
          if (node.label) el('span', 'hmi-lamp-label', e).textContent = node.label;
          refs.push({ el: e, node: node, kind: 'lamp' });
          break;
        }
        case 'numeric': {
          e = el('div', 'hmi-num', scr);
          place(node, e, screen);
          if (node.label) el('span', 'hmi-num-label', e).textContent = node.label;
          var val = el('span', 'hmi-num-val', e);
          val.textContent = '0';
          if (node.unit) el('span', 'hmi-num-unit', e).textContent = node.unit;
          refs.push({ el: e, node: node, kind: 'numeric', valEl: val });
          break;
        }
        case 'bar': {
          e = el('div', 'hmi-bar', scr);
          place(node, e, screen);
          if (node.label) el('span', 'hmi-bar-label', e).textContent = node.label;
          var track = el('span', 'hmi-bar-track', e);
          var fill = el('span', 'hmi-bar-fill', track);
          var read = el('span', 'hmi-bar-val', e);
          refs.push({ el: e, node: node, kind: 'bar', fillEl: fill, valEl: read });
          break;
        }
        case 'trend': {
          e = el('div', 'hmi-trend', scr);
          place(node, e, screen);
          if (node.label) el('span', 'hmi-trend-label', e).textContent = node.label;
          var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          svg.setAttribute('class', 'hmi-trend-svg');
          svg.setAttribute('viewBox', '0 0 300 100');
          svg.setAttribute('preserveAspectRatio', 'none');
          var poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
          poly.setAttribute('class', 'hmi-trend-line');
          poly.setAttribute('points', '');
          poly.setAttribute('fill', 'none');
          poly.setAttribute('stroke', COLORS[node.color] || COLORS.blue);
          poly.setAttribute('stroke-width', '1.6');
          svg.appendChild(poly);
          e.appendChild(svg);
          var readT = el('span', 'hmi-trend-val', e);
          var tkey = node.id || 'trend';
          var tbuf = trends[tkey] || (trends[tkey] = loadHist(histKey, tkey, node.samples || 120));
          var tmin0 = typeof node.min === 'number' ? node.min : 0;
          var tmax0 = typeof node.max === 'number' ? node.max : 100;
          if (tbuf.length) poly.setAttribute('points', toPoints(tbuf, 300, 100, tmin0, tmax0));
          refs.push({ el: e, node: node, kind: 'trend', polyEl: poly, valEl: readT, histKey: histKey, lastSave: 0 });
          break;
        }
        case 'alarm': {
          e = el('div', 'hmi-alarm', scr);
          place(node, e, screen);
          if (node.label) el('span', 'hmi-alarm-label', e).textContent = node.label;
          var alist = el('div', 'hmi-alarm-list', e);
          var aref = { el: e, node: node, kind: 'alarm', listEl: alist, lastKey: null, histKey: histKey, lastSave: 0 };
          refs.push(aref);
          fillAlarm(aref, rt);
          break;
        }
        case 'button': {
          e = el('button', 'hmi-btn', scr);
          e.type = 'button';
          place(node, e, screen);
          e.style.setProperty('--c', COLORS[node.color] || COLORS.amber);
          e.textContent = node.label || node.bind;
          e.setAttribute('data-bind', node.bind || '');
          refs.push({ el: e, node: node, kind: 'button' });
          wireButton(e, node, rt);
          break;
        }
        default:
          return;
      }
      e.setAttribute('data-hmi', node.type);
    });

    function wireButton(e, node, rt2) {
      var down = function (ev) {
        ev.preventDefault();
        e.classList.add('down');
        if (node.mode === 'toggle') {
          var cur = valueOf(rt2, node.bind);
          rt2.writeBit(node.bind, !cur);
          if (String(node.bind).toUpperCase().indexOf('I') === 0) {
            // المدخلات بتتقرا من الماكينة، فالضغطة لازم تبقى نبضة
            rt2.writeBit(node.bind, true);
            setTimeout(function () { rt2.writeBit(node.bind, false); }, 90);
          }
        } else {
          rt2.writeBit(node.bind, true);
        }
      };
      var up = function () {
        e.classList.remove('down');
        if (node.mode !== 'toggle') rt2.writeBit(node.bind, false);
      };
      e.addEventListener('pointerdown', down);
      e.addEventListener('pointerup', up);
      e.addEventListener('pointercancel', up);
      e.addEventListener('pointerleave', up);
      e.addEventListener('blur', up);
      e.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
    }

    function update() {
      for (var i = 0; i < refs.length; i++) {
        var r = refs[i];
        var v = valueOf(rt, r.node.bind);
        if (r.kind === 'lamp') {
          r.el.classList.toggle('on', !!v);
        } else if (r.kind === 'numeric') {
          r.valEl.textContent = fmt(v, r.node);
        } else if (r.kind === 'alarm') {
          fillAlarm(r, rt);
        } else if (r.kind === 'trend') {
          var key = r.node.id || 'trend';
          var buf = trends[key] || (trends[key] = []);
          pushSample(buf, v, r.node.samples || 120);
          var tmin = typeof r.node.min === 'number' ? r.node.min : 0;
          var tmax = typeof r.node.max === 'number' ? r.node.max : 100;
          r.polyEl.setAttribute('points', toPoints(buf, 300, 100, tmin, tmax));
          r.valEl.textContent = fmt(v, r.node);
          var nowMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
          if (!r.lastSave || nowMs - r.lastSave > 2000) {
            r.lastSave = nowMs;
            saveHist(r.histKey, key, buf);
          }
        } else if (r.kind === 'bar') {
          var min = typeof r.node.min === 'number' ? r.node.min : 0;
          var max = typeof r.node.max === 'number' ? r.node.max : 100;
          var pct = max > min ? (v - min) / (max - min) : 0;
          pct = Math.max(0, Math.min(1, pct));
          r.fillEl.style.width = (pct * 100).toFixed(1) + '%';
          r.valEl.textContent = fmt(v, r.node);
        }
      }
    }

    fit();
    update();
    var flush = function () {
      for (var j = 0; j < refs.length; j++) {
        var rr = refs[j];
        if (rr.kind !== 'trend') continue;
        var kk = rr.node.id || 'trend';
        if (trends[kk]) saveHist(rr.histKey, kk, trends[kk]);
      }
    };
    if (root.addEventListener) root.addEventListener('pagehide', flush);
    var onResize = function () { fit(); };
    if (typeof ResizeObserver !== 'undefined') {
      var ro = new ResizeObserver(onResize);
      ro.observe(host);
    } else {
      root.addEventListener('resize', onResize);
    }

    return { update: update, fit: fit, screen: screen };
  }

  root.PlcHMI = {
    render: render, defaultScreen: defaultScreen, COLORS: COLORS,
    pushSample: pushSample, toPoints: toPoints, trends: trends,
    trimHist: trimHist, loadHist: loadHist, saveHist: saveHist,
    mergeAlarmHist: mergeAlarmHist, groupAlarmRows: groupAlarmRows, fmtWall: fmtWall, filterEvents: filterEvents,
    session: function () { return SESSION; },
    lastEvents: lastEvents, fmtEventTime: fmtEventTime
  };
  // في Node (الاختبارات) بنصدّر نفس الواجهة
  if (typeof module === 'object' && module.exports) module.exports = root.PlcHMI;
})(typeof self !== 'undefined' ? self : globalThis);
