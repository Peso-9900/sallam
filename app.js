/* سَلَّم — واجهة التطبيق */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var STORE_KEY = 'sallam.v1';
  var SCAN_MS = 20;

  var IO_NAMES = {
    'I0.0': 'تشغيل', 'I0.1': 'إيقاف', 'I0.2': 'أوفرلود', 'I0.3': 'حساس', 'I0.4': 'إعادة ضبط',
    'I0.5': 'مدخل ٥', 'I0.6': 'مدخل ٦', 'I0.7': 'مدخل ٧',
    'Q0.0': 'موتور', 'Q0.1': 'لمبة', 'Q0.2': 'سير', 'Q0.3': 'مروحة',
    'Q0.4': 'مخرج ٤', 'Q0.5': 'مخرج ٥', 'Q0.6': 'مخرج ٦', 'Q0.7': 'مخرج ٧'
  };

  var state = {
    programs: [],
    activeId: null,
    program: null,
    tab: 'plant'
  };

  var engine = new Plc.Engine({ scanMs: SCAN_MS });
  var plant = PlcPlant.createPlant();
  engine.inputSource = plant;

  var liveRefs = [];      // [{el, type, node|out}]
  var valueRefs = [];     // [{el, kind, addr}]
  var bitRefs = [];       // [{el, addr, kind}]
  var partEls = new Map();

  /* ============================== أدوات ============================== */

  function h(tag, props, kids) {
    var el = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        if (k === 'class') el.className = props[k];
        else if (k === 'text') el.textContent = props[k];
        else if (k === 'html') el.innerHTML = props[k];
        else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), props[k]);
        else if (props[k] !== null && props[k] !== undefined) el.setAttribute(k, props[k]);
      });
    }
    (kids || []).forEach(function (c) { if (c) el.appendChild(c); });
    return el;
  }

  function toast(msg, bad) {
    var t = $('#toast');
    t.textContent = msg;
    t.className = 'toast' + (bad ? ' bad' : '');
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, 2600);
  }

  function clean(obj) {
    return JSON.parse(JSON.stringify(obj, function (k, v) {
      if (k.charAt(0) === '_') return undefined;
      return v;
    }));
  }

  function fmtSec(ms) {
    var s = ms / 1000;
    return (s % 1 === 0 ? s.toFixed(0) : s.toFixed(1)) + 's';
  }

  /* ============================ التخزين ============================ */

  function loadStore() {
    var seeds = window.PlcPrograms || [];
    var stored = null;
    try { stored = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { stored = null; }

    if (stored && Array.isArray(stored.programs) && stored.programs.length) {
      state.programs = stored.programs;
      seeds.forEach(function (s) {
        var exists = state.programs.some(function (p) { return p.id === s.id; });
        if (!exists) state.programs.push(clean(s));
      });
      state.activeId = stored.active;
    } else {
      state.programs = seeds.map(clean);
      state.activeId = seeds.length ? seeds[0].id : null;
    }
    if (!state.programs.some(function (p) { return p.id === state.activeId; })) {
      state.activeId = state.programs[0] && state.programs[0].id;
    }
  }

  function saveStore() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        v: 1,
        active: state.activeId,
        programs: state.programs.map(clean)
      }));
      return true;
    } catch (e) { return false; }
  }

  /* ========================= اختيار البرنامج ======================== */

  function selectProgram(id, opts) {
    opts = opts || {};
    var p = state.programs.filter(function (x) { return x.id === id; })[0];
    if (!p) p = state.programs[0];
    if (!p) return;
    state.program = p;
    state.activeId = p.id;
    Plc.indexNodes(p);

    var errs = Plc.validate(p);
    if (errs.length && !opts.quiet) toast(errs[0], true);

    engine.load(p);
    plant.reset();
    partEls.forEach(function (el) { el.remove(); });
    partEls.clear();

    var sel1 = $('#prog-select'), sel2 = $('#prog-select-2');
    if (sel1) sel1.value = p.id;
    if (sel2) sel2.value = p.id;

    $('#ladder-title').textContent = p.name;
    $('#ladder-desc').textContent = p.desc || '';
    $('#ladder-note').textContent = p.note || '';
    var uses = $('#uses-line');
    if (uses) {
      uses.innerHTML = '';
      if (p.uses && p.uses.length) {
        uses.appendChild(document.createTextNode('بيستخدم: '));
        uses.appendChild(h('span', { class: 'uses-addrs', text: p.uses.join(' · ') }));
      }
    }

    renderLadders();
    renderBits();
    if (state.tab === 'editor') renderEditor();
    saveStore();
  }

  /* =========================== رسم السلم =========================== */

  var GEO = {
    contactW: 62, contactH: 44,
    coilW: 64, coilH: 44,
    blockW: 106, blockH: 56,
    resW: 90, resH: 42,
    gap: 14, left: 16, top: 24
  };

  function measure(node) {
    if (!node) return { w: GEO.contactW, h: GEO.contactH };
    if (node.kind === 'contact') return { w: GEO.contactW, h: GEO.contactH };
    var bs = (node.branches || []).map(function (b) { return measureSeries(b); });
    if (!bs.length) return { w: GEO.contactW, h: GEO.contactH };
    var w = Math.max.apply(null, bs.map(function (b) { return b.w; }));
    var hh = bs.reduce(function (a, b) { return a + b.h; }, 0) + GEO.gap * (bs.length - 1);
    return { w: w, h: hh };
  }

  function measureSeries(nodes) {
    var ms = (nodes || []).map(measure);
    if (!ms.length) return { w: 34, h: GEO.contactH };
    return {
      w: ms.reduce(function (a, m) { return a + m.w; }, 0),
      h: Math.max.apply(null, ms.map(function (m) { return m.h; }))
    };
  }

  function measureOut(out) {
    if (!out) return { w: GEO.coilW, h: GEO.coilH };
    if (out.kind === 'TON' || out.kind === 'TOF' || out.kind === 'CTU') return { w: GEO.blockW, h: GEO.blockH };
    if (out.kind === 'RES') return { w: GEO.resW, h: GEO.resH };
    return { w: GEO.coilW, h: GEO.coilH };
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function svgLine(x1, y1, x2, y2, cls) {
    return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" class="' + (cls || 'wire') + '"/>';
  }

  function drawNode(node, x, cy) {
    var m = measure(node);
    if (node.kind === 'contact') {
      var cx = x + m.w / 2;
      var g = '<g class="contact-node" data-nid="' + esc(node.id) + '">';
      g += svgLine(x, cy, cx - 11, cy);
      g += svgLine(cx + 11, cy, x + m.w, cy);
      g += '<line x1="' + (cx - 11) + '" y1="' + (cy - 11) + '" x2="' + (cx - 11) + '" y2="' + (cy + 11) + '" class="contact-bar"/>';
      g += '<line x1="' + (cx + 11) + '" y1="' + (cy - 11) + '" x2="' + (cx + 11) + '" y2="' + (cy + 11) + '" class="contact-bar"/>';
      if (node.type === 'NC') {
        g += '<line x1="' + (cx - 16) + '" y1="' + (cy + 12) + '" x2="' + (cx + 16) + '" y2="' + (cy - 12) + '" class="contact-slash"/>';
      }
      g += '<text x="' + cx + '" y="' + (cy - 17) + '" class="contact-label">' + esc(node.addr) + '</text>';
      g += '</g>';
      liveRefs.push({ type: 'contact', id: node.id, node: node });
      return g;
    }
    if (node.kind === 'group') {
      var bs = node.branches || [];
      var ms = bs.map(function (b) { return measureSeries(b); });
      var total = ms.reduce(function (a, mm) { return a + mm.h; }, 0) + GEO.gap * Math.max(0, ms.length - 1);
      var top = cy - total / 2;
      var centers = [];
      var acc = top;
      ms.forEach(function (mm) {
        centers.push(acc + mm.h / 2);
        acc += mm.h + GEO.gap;
      });
      var inner = '';
      if (centers.length > 1) {
        inner += svgLine(x, centers[0], x, centers[centers.length - 1]);
        inner += svgLine(x + m.w, centers[0], x + m.w, centers[centers.length - 1]);
      }
      bs.forEach(function (branch, i) {
        var r = drawSeries(branch, x, centers[i]);
        inner += r.svg;
        if (x + r.width < x + m.w) inner += svgLine(x + r.width, centers[i], x + m.w, centers[i]);
      });
      liveRefs.push({ type: 'group', id: node.id, node: node });
      return '<g class="group-node" data-nid="' + esc(node.id) + '">' + inner + '</g>';
    }
    return '';
  }

  function drawSeries(nodes, x, cy) {
    var cur = x;
    var out = '';
    (nodes || []).forEach(function (n) {
      out += drawNode(n, cur, cy);
      cur += measure(n).w;
    });
    return { svg: out, width: cur - x };
  }

  function drawOut(out, x, cy) {
    var m = measureOut(out);
    if (out.kind === 'TON' || out.kind === 'TOF' || out.kind === 'CTU') {
      var top = cy - m.h / 2;
      var g = '<g class="block-node" data-oid="' + esc(out.id) + '">';
      g += svgLine(x, cy, x + 8, cy);
      g += '<rect x="' + (x + 8) + '" y="' + top + '" width="' + (m.w - 16) + '" height="' + m.h + '" rx="5" class="block-box"/>';
      g += '<text x="' + (x + m.w / 2) + '" y="' + (top + 17) + '" class="block-title">' + out.kind + '</text>';
      g += '<text x="' + (x + m.w / 2) + '" y="' + (top + 31) + '" class="block-sub">' + esc(out.addr) + '</text>';
      g += '<text x="' + (x + m.w / 2) + '" y="' + (top + 46) + '" class="block-val" data-val="' + esc(out.addr) + '">—</text>';
      g += '</g>';
      liveRefs.push({ type: 'out', id: out.id, out: out });
      return g;
    }
    var g2 = '<g class="coil-node" data-oid="' + esc(out.id) + '">';
    var bx = x + 12, bw = 40;
    g2 += svgLine(x, cy, bx, cy);
    g2 += svgLine(bx + bw, cy, x + m.w, cy);
    g2 += '<rect x="' + bx + '" y="' + (cy - 14) + '" width="' + bw + '" height="28" rx="14" class="coil-box"/>';
    var mark = out.kind === 'set' ? 'S' : out.kind === 'reset' ? 'R' : out.kind === 'RES' ? 'RES' : '';
    if (mark) g2 += '<text x="' + (bx + bw / 2) + '" y="' + (cy + 4) + '" class="coil-mark">' + mark + '</text>';
    g2 += '<text x="' + (bx + bw / 2) + '" y="' + (cy - 19) + '" class="coil-label">' + esc(out.addr) + '</text>';
    g2 += '</g>';
    liveRefs.push({ type: 'out', id: out.id, out: out });
    return g2;
  }

  function renderLadder(container, program) {
    if (!container || !program) return;
    var html = '';
    var startRefs = liveRefs.length;

    program.rungs.forEach(function (rung, idx) {
      var ms = measureSeries(rung.nodes);
      var mo = measureOut(rung.out);
      var maxH = Math.max(ms.h, mo.h);
      var H = maxH + GEO.top + 16;
      var cy = GEO.top + maxH / 2;
      var W = GEO.left + ms.w + mo.w + 14;
      var railX = W - 8;

      var body = drawSeries(rung.nodes, GEO.left, cy);
      body.svg += drawOut(rung.out, GEO.left + body.width, cy);

      var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="الرنق ' + (idx + 1) + '">';
      svg += '<line x1="8" y1="4" x2="8" y2="' + (H - 4) + '" class="rail"/>';
      svg += '<line x1="' + railX + '" y1="4" x2="' + railX + '" y2="' + (H - 4) + '" class="rail"/>';
      svg += svgLine(8, cy, GEO.left, cy);
      var tailX = GEO.left + body.width + mo.w;
      if (tailX < railX) svg += svgLine(tailX, cy, railX, cy);
      svg += body.svg;
      svg += '</svg>';

      html += '<div class="rung">' +
        '<div class="rung-comment"><span class="rung-no">' + (idx + 1) + '</span><span>' + esc(rung.comment || '') + '</span></div>' +
        svg + '</div>';
    });

    container.innerHTML = html;

    liveRefs.slice(startRefs).forEach(function (ref) {
      var selStr = ref.type === 'out' ? '[data-oid="' + ref.id + '"]' : '[data-nid="' + ref.id + '"]';
      ref.el = container.querySelector(selStr);
      if (ref.type === 'out') {
        ref.rung = null;
        for (var i = 0; i < program.rungs.length; i++) {
          if (program.rungs[i].out === ref.out) { ref.rung = program.rungs[i]; break; }
        }
        if (ref.el && (ref.out.kind === 'TON' || ref.out.kind === 'TOF' || ref.out.kind === 'CTU')) {
          var valEl = ref.el.querySelector('[data-val]');
          if (valEl) valueRefs.push({
            el: valEl,
            kind: ref.out.kind === 'CTU' ? 'counter' : 'timer',
            addr: ref.out.addr
          });
        }
      }
    });
  }

  function renderLadders() {
    liveRefs = [];
    valueRefs = [];
    renderLadder($('#ladder-mini'), state.program);
    renderLadder($('#ladder-full'), state.program);
  }

  /* =========================== شبكة البتات ========================== */

  function collectAddrs(program) {
    var seen = {};
    var list = [];
    function add(addr, kind) {
      var key = addr + '|' + kind;
      if (seen[key]) return;
      seen[key] = 1;
      list.push({ addr: addr, kind: kind });
    }
    function walk(nodes) {
      (nodes || []).forEach(function (n) {
        if (n.kind === 'contact') {
          var p = Plc.parseAddr(n.addr);
          if (!p) return;
          add(n.addr, p.area === 'T' ? 'timer' : p.area === 'C' ? 'counter' : 'bit');
        } else if (n.kind === 'group') {
          (n.branches || []).forEach(walk);
        }
      });
    }
    program.rungs.forEach(function (r) {
      walk(r.nodes);
      var p = Plc.parseAddr(r.out.addr);
      if (!p) return;
      if (r.out.kind === 'TON' || r.out.kind === 'TOF') add(r.out.addr, 'timer');
      else if (r.out.kind === 'CTU') add(r.out.addr, 'counter');
      else if (r.out.kind !== 'RES') add(r.out.addr, 'bit');
    });
    // المدخلات الأساسية دايمًا ظاهرة
    ['I0.0', 'I0.1', 'I0.2', 'I0.3', 'I0.4'].forEach(function (a) { add(a, 'bit'); });
    return list;
  }

  function renderBits() {
    var grid = $('#bits-grid');
    if (!grid || !state.program) return;
    bitRefs = [];
    grid.innerHTML = '';
    collectAddrs(state.program).forEach(function (item) {
      var name = IO_NAMES[item.addr] || (item.kind === 'timer' ? 'مؤقت' : item.kind === 'counter' ? 'عداد' : item.addr);
      var led = h('span', { class: 'led' });
      var valEl = h('span', { class: 'bit-val', text: '' });
      var el = h('div', { class: 'bit' }, [
        h('span', { class: 'bit-name', text: name }),
        item.kind === 'bit' ? h('span', { class: 'addr', text: item.addr }) : valEl,
        led
      ]);
      grid.appendChild(el);
      bitRefs.push({ el: el, addr: item.addr, kind: item.kind, valEl: valEl });
    });
  }

  /* ========================== حلقة الواجهة ========================== */

  function tickUI() {
    if (!state.program) return;

    var scanEl = $('#scan-text');
    if (scanEl) {
      scanEl.textContent = '#' + engine.scanCount + ' · ' + (engine.cycleMs || engine.scanMs).toFixed(1) + 'ms';
    }

    // السلم
    liveRefs.forEach(function (ref) {
      if (!ref.el) return;
      if (ref.type === 'contact') {
        ref.el.classList.toggle('flow', !!ref.node._flow);
        ref.el.classList.toggle('closed', !!ref.node._closed);
      } else if (ref.type === 'group') {
        ref.el.classList.toggle('flow', !!ref.node._flow);
      } else if (ref.type === 'out') {
        ref.el.classList.toggle('flow', !!(ref.rung && ref.rung._live && ref.rung._live.__rung));
      }
    });

    // قيم المؤقتات والعدادات
    valueRefs.forEach(function (v) {
      if (!v.el) return;
      if (v.kind === 'timer') {
        var t = engine.timers[String(v.addr).toUpperCase()];
        if (t) v.el.textContent = (t.acc / 1000).toFixed(1) + '/' + (t.preset / 1000).toFixed(1) + 's';
      } else {
        var c = engine.counters[String(v.addr).toUpperCase()];
        if (c) v.el.textContent = c.acc + '/' + c.preset;
      }
    });

    // البتات
    bitRefs.forEach(function (b) {
      if (b.kind === 'bit') {
        b.el.classList.toggle('on', engine.getBit(b.addr));
      } else if (b.kind === 'timer') {
        var tt = engine.timers[String(b.addr).toUpperCase()];
        if (tt) {
          b.el.classList.toggle('on', !!tt.dn);
          if (b.valEl) b.valEl.textContent = (tt.acc / 1000).toFixed(1) + 's';
        }
      } else {
        var cc = engine.counters[String(b.addr).toUpperCase()];
        if (cc) {
          b.el.classList.toggle('on', !!cc.dn);
          if (b.valEl) b.valEl.textContent = cc.acc + '/' + cc.preset;
        }
      }
    });

    // الماكينة
    var s = plant.state;
    var rpmEl = $('#motor-rpm');
    if (rpmEl) {
      rpmEl.textContent = Math.round(s.rpm);
      rpmEl.classList.toggle('on', s.motor);
    }
    var chip = $('#motor-chip');
    if (chip) {
      chip.textContent = s.motor ? 'شغّال' : 'واقف';
      chip.classList.toggle('on', s.motor);
    }
    var tag = $('#motor-tag');
    if (tag) tag.textContent = s.motor ? 'الكونتاكتور شادّ' : 'الكونتاكتور مفتوح';
    $('#dev-lamp').classList.toggle('on', s.lamp);
    $('#dev-fan').classList.toggle('on', s.fan);
    $('#conv-chip').textContent = s.conveyor ? 'شغّال' : 'واقف';
    $('#conv-chip').classList.toggle('on', s.conveyor);
    $('#conveyor').classList.toggle('on', s.conveyor);
    $('#sensor').classList.toggle('active', !!plant.ins.sensor);
    var ov = $('#btn-overload');
    ov.setAttribute('aria-pressed', plant.ins.overload ? 'true' : 'false');
    $('#overload-state').textContent = plant.ins.overload ? 'فاصل' : 'سليم';
  }

  function rafLoop() {
    var s = plant.state;
    var rotor = $('#motor-rotor');
    if (rotor) rotor.style.transform = 'rotate(' + s.angle + 'deg)';
    var fan = $('#fan-blades');
    if (fan) fan.style.transform = 'rotate(' + s.fanAngle + 'deg)';
    if (fan) fan.style.transformOrigin = '30px 30px';

    // القطع على السير
    var layer = $('#parts-layer');
    if (layer) {
      var alive = new Set(plant.state.parts);
      partEls.forEach(function (el, p) {
        if (!alive.has(p)) { el.remove(); partEls.delete(p); }
      });
      plant.state.parts.forEach(function (p) {
        var el = partEls.get(p);
        if (!el) {
          el = h('div', { class: 'part' });
          layer.appendChild(el);
          partEls.set(p, el);
        }
        el.style.left = (p.x * 100) + '%';
      });
    }
    requestAnimationFrame(rafLoop);
  }

  /* =========================== لوحة المشغّل ========================= */

  function wirePress(el, name) {
    if (!el) return;
    var down = function (e) {
      e.preventDefault();
      plant.press(name);
      el.classList.add('pressed');
      try { el.setPointerCapture && e.pointerId != null && el.setPointerCapture(e.pointerId); } catch (err) {}
    };
    var up = function () {
      plant.release(name);
      el.classList.remove('pressed');
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', up);
    el.addEventListener('blur', up);
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  function wireControls() {
    wirePress($('#btn-start'), 'start');
    wirePress($('#btn-stop'), 'stop');
    wirePress($('#btn-reset'), 'reset');

    $('#btn-overload').addEventListener('click', function () {
      var on = plant.toggleOverload();
      toast(on ? 'الأوفرلود فصل — المنطق هو اللي بيوقف الموتور' : 'الأوفرلود رجع سليم');
    });

    $('#prog-restart').addEventListener('click', function () {
      engine.reset();
      plant.reset();
      toast('تصفير');
    });

    $('#goto-ladder').addEventListener('click', function () { setTab('ladder'); });

    document.addEventListener('keydown', function (e) {
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.key === 's' || e.key === 'S') { plant.press('start'); }
      if (e.key === 't' || e.key === 'T') { plant.press('stop'); }
      if (e.key === 'r' || e.key === 'R') { plant.press('reset'); }
    });
    document.addEventListener('keyup', function (e) {
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.key === 's' || e.key === 'S') plant.release('start');
      if (e.key === 't' || e.key === 'T') plant.release('stop');
      if (e.key === 'r' || e.key === 'R') plant.release('reset');
    });
  }

  /* ============================= التبويبات =========================== */

  function setTab(tab) {
    state.tab = tab;
    $$('.tab').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === tab); });
    ['plant', 'ladder', 'editor', 'about'].forEach(function (t) {
      var p = $('#panel-' + t);
      if (p) p.hidden = t !== tab;
    });
    if (tab === 'editor') renderEditor();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  /* ============================== المحرر ============================ */

  var CONTACT_ADDRS = ['I0.0', 'I0.1', 'I0.2', 'I0.3', 'I0.4', 'I0.5', 'I0.6', 'I0.7',
    'Q0.0', 'Q0.1', 'Q0.2', 'Q0.3', 'M0', 'M1', 'M2', 'M3', 'T1', 'T2', 'T3', 'C1', 'C2'];
  var BIT_ADDRS = ['Q0.0', 'Q0.1', 'Q0.2', 'Q0.3', 'Q0.4', 'M0', 'M1', 'M2', 'M3'];
  var TIMER_ADDRS = ['T1', 'T2', 'T3', 'T4'];
  var COUNTER_ADDRS = ['C1', 'C2', 'C3'];
  var RES_ADDRS = ['C1', 'C2', 'C3', 'T1', 'T2', 'T3', 'M0', 'M1', 'M2', 'Q0.0', 'Q0.1', 'Q0.2'];

  function opts(list, value) {
    return list.map(function (a) {
      return '<option value="' + a + '"' + (a === value ? ' selected' : '') + '>' + a + '</option>';
    }).join('');
  }

  function sel(list, value, onchange, extra) {
    var s = h('select', Object.assign({ onchange: onchange }, extra || {}));
    s.innerHTML = opts(list, value);
    return s;
  }

  function changed() {
    Plc.indexNodes(state.program);
    var errs = Plc.validate(state.program);
    $('#editor-status').textContent = errs.length ? errs[0] : 'محفوظ';
    $('#editor-status').style.color = errs.length ? '#ff8b8e' : '';
    renderLadders();
    renderBits();
    $('#ladder-title').textContent = state.program.name;
    $('#ladder-desc').textContent = state.program.desc || '';
    $('#ladder-note').textContent = state.program.note || '';
    engine.load(state.program);
    var sel1 = $('#prog-select'), sel2 = $('#prog-select-2');
    var o = state.program.name + (errs.length ? ' ⚠' : '');
    [sel1, sel2].forEach(function (s) {
      if (!s) return;
      var cur = s.querySelector('option[value="' + state.program.id + '"]');
      if (cur) cur.textContent = o;
    });
    saveStore();
  }

  function contactRow(node, onDelete) {
    var row = h('div', { class: 'contact-row' });
    var s = sel(CONTACT_ADDRS, node.addr, function () {
      node.addr = s.value;
      changed();
    });
    var tg = h('button', {
      class: 'toggle-type',
      'data-type': node.type,
      text: node.type,
      title: 'بدّل بين مفتوح ومقفول',
      onclick: function () {
        node.type = node.type === 'NO' ? 'NC' : 'NO';
        changed();
        renderEditor();
      }
    });
    var del = h('button', { class: 'icon-btn danger', text: '✕', title: 'حذف', onclick: onDelete });
    row.appendChild(s);
    row.appendChild(tg);
    row.appendChild(del);
    return row;
  }

  function makeContact() {
    return { id: Plc.newId('c'), kind: 'contact', addr: 'I0.0', type: 'NO' };
  }
  function makeGroup() {
    return { id: Plc.newId('g'), kind: 'group', branches: [[makeContact()]] };
  }

  function buildSlots(nodes, rung, container) {
    nodes.forEach(function (node, i) {
      var slot = h('div', { class: 'slot' });

      if (node.kind === 'contact') {
        slot.appendChild(contactRow(node, function () {
          nodes.splice(i, 1);
          changed(); renderEditor();
        }));
      } else {
        var gbox = h('div', { class: 'group-ed' });
        gbox.appendChild(h('div', { class: 'group-ed-label', text: 'تفريع متوازي (OR)' }));
        node.branches.forEach(function (branch, bi) {
          var bd = h('div', { class: 'branch' });
          var head = h('div', { class: 'branch-head' }, [
            h('span', { class: 'branch-name', text: 'فرع ' + (bi + 1) })
          ]);
          if (node.branches.length > 1) {
            head.appendChild(h('button', {
              class: 'mini-btn danger-text', text: 'حذف الفرع',
              onclick: function () { node.branches.splice(bi, 1); changed(); renderEditor(); }
            }));
          }
          bd.appendChild(head);
          branch.forEach(function (cn, ci) {
            bd.appendChild(contactRow(cn, function () {
              branch.splice(ci, 1);
              changed(); renderEditor();
            }));
          });
          bd.appendChild(h('button', {
            class: 'mini-btn', text: '+ تلامس في الفرع',
            onclick: function () { branch.push(makeContact()); changed(); renderEditor(); }
          }));
          gbox.appendChild(bd);
        });
        gbox.appendChild(h('button', {
          class: 'mini-btn', text: '+ فرع جديد',
          onclick: function () { node.branches.push([makeContact()]); changed(); renderEditor(); }
        }));
        slot.appendChild(gbox);
      }

      var acts = h('div', { class: 'slot-actions' }, [
        h('button', {
          class: 'mini-btn', text: '+ تلامس بعده',
          onclick: function () { nodes.splice(i + 1, 0, makeContact()); changed(); renderEditor(); }
        }),
        h('button', {
          class: 'mini-btn', text: '+ تفريع بعده',
          onclick: function () { nodes.splice(i + 1, 0, makeGroup()); changed(); renderEditor(); }
        })
      ]);
      slot.appendChild(acts);
      container.appendChild(slot);
    });

    if (!nodes.length) {
      container.appendChild(h('button', {
        class: 'mini-btn', text: '+ أول تلامس في الرنق',
        onclick: function () { nodes.push(makeContact()); changed(); renderEditor(); }
      }));
    }
  }

  function buildOutRow(rung) {
    var row = h('div', { class: 'out-row' });
    var kinds = [['coil', 'ملف ( )'], ['set', 'SET'], ['reset', 'RESET'], ['TON', 'مؤقت TON'], ['TOF', 'مؤقت TOF'], ['CTU', 'عداد CTU'], ['RES', 'تصفير RES']];
    var ksel = h('select', {
      onchange: function () {
        var k = ksel.value;
        rung.out = { id: Plc.newId('o'), kind: k, addr: defaultAddr(k), preset: k === 'TON' || k === 'TOF' ? 3000 : k === 'CTU' ? 5 : undefined };
        changed(); renderEditor();
      }
    });
    ksel.innerHTML = kinds.map(function (k) {
      return '<option value="' + k[0] + '"' + (k[0] === rung.out.kind ? ' selected' : '') + '>' + k[1] + '</option>';
    }).join('');

    var list = rung.out.kind === 'TON' || rung.out.kind === 'TOF' ? TIMER_ADDRS
      : rung.out.kind === 'CTU' ? COUNTER_ADDRS
      : rung.out.kind === 'RES' ? RES_ADDRS : BIT_ADDRS;

    var asel = sel(list, rung.out.addr, function () {
      rung.out.addr = asel.value;
      changed(); renderEditor();
    });

    row.appendChild(h('span', { class: 'lbl', text: 'المخرج' }));
    row.appendChild(ksel);
    row.appendChild(asel);

    if (rung.out.kind === 'TON' || rung.out.kind === 'TOF' || rung.out.kind === 'CTU') {
      var isTimer = rung.out.kind !== 'CTU';
      var pv = h('input', {
        type: 'number', min: isTimer ? '0.1' : '1', step: isTimer ? '0.1' : '1',
        value: isTimer ? (rung.out.preset || 3000) / 1000 : (rung.out.preset || 5),
        onchange: function () {
          var v = parseFloat(pv.value) || 0;
          rung.out.preset = isTimer ? Math.round(v * 1000) : Math.round(v);
          changed();
        }
      });
      row.appendChild(h('span', { class: 'lbl', text: isTimer ? 'الزمن (ث)' : 'العدد' }));
      row.appendChild(pv);
    }
    return row;
  }

  function defaultAddr(kind) {
    if (kind === 'TON' || kind === 'TOF') return 'T1';
    if (kind === 'CTU') return 'C1';
    if (kind === 'RES') return 'C1';
    return 'Q0.0';
  }

  function renderEditor() {
    if (!state.program) return;
    // نفضّي مراجع المعاينة القديمة قبل ما نعيد بناء المحرر
    liveRefs = liveRefs.filter(function (r) { return !r._pv; });
    valueRefs = valueRefs.filter(function (r) { return !r._pv; });
    var refStart = liveRefs.length;
    var valStart = valueRefs.length;

    $('#ed-name').value = state.program.name || '';
    $('#ed-desc').value = state.program.desc || '';
    var host = $('#rungs-editor');
    host.innerHTML = '';

    state.program.rungs.forEach(function (rung, idx) {
      var card = h('div', { class: 'rung-ed' });
      var cmt = h('input', {
        class: 'input', value: rung.comment || '', placeholder: 'تعليق على الرنق',
        oninput: function () { rung.comment = cmt.value; renderLadders(); saveStore(); }
      });
      var head = h('div', { class: 'rung-ed-head' }, [
        h('span', { class: 'rung-ed-num', text: String(idx + 1) }),
        cmt,
        h('button', {
          class: 'icon-btn danger', text: '✕', title: 'حذف الرنق',
          onclick: function () {
            if (state.program.rungs.length <= 1) { toast('البرنامج لازم يكون فيه رنق واحد على الأقل', true); return; }
            state.program.rungs.splice(idx, 1);
            changed(); renderEditor();
          }
        })
      ]);
      card.appendChild(head);
      var preview = h('div', { class: 'rung-preview' });
      card.appendChild(preview);
      renderLadder(preview, { rungs: [rung] });
      buildSlots(rung.nodes, rung, card);
      card.appendChild(buildOutRow(rung));
      host.appendChild(card);
    });

    liveRefs.slice(refStart).forEach(function (r) { r._pv = true; });
    valueRefs.slice(valStart).forEach(function (r) { r._pv = true; });
  }

  function wireEditor() {
    $('#ed-name').addEventListener('input', function () {
      state.program.name = this.value;
      $('#ladder-title').textContent = this.value;
      var cur = $('#prog-select').querySelector('option[value="' + state.program.id + '"]');
      if (cur) cur.textContent = this.value;
      var cur2 = $('#prog-select-2').querySelector('option[value="' + state.program.id + '"]');
      if (cur2) cur2.textContent = this.value;
      saveStore();
    });
    $('#ed-desc').addEventListener('input', function () {
      state.program.desc = this.value;
      $('#ladder-desc').textContent = this.value;
      saveStore();
    });

    $('#btn-add-rung').addEventListener('click', function () {
      state.program.rungs.push({
        id: Plc.newId('r'), comment: '', nodes: [makeContact()],
        out: { id: Plc.newId('o'), kind: 'coil', addr: 'Q0.0' }
      });
      changed(); renderEditor();
      toast('رنق جديد');
    });

    $('#btn-save').addEventListener('click', function () {
      if (saveStore()) toast('اتحفظ على الجهاز');
      else toast('المتصفح رفض التخزين', true);
    });

    $('#btn-export').addEventListener('click', function () {
      var payload = { format: 'sallam-program', version: 1, program: clean(state.program) };
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (state.program.id || 'program') + '.json';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      toast('اتصدّر ملف');
    });

    $('#btn-import').addEventListener('click', function () { $('#file-input').click(); });

    $('#file-input').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(String(reader.result));
          var prog = data.program || data;
          if (!prog || !Array.isArray(prog.rungs)) throw new Error('ملف مش سليم');
          var errs = Plc.validate(prog);
          if (errs.length) throw new Error(errs[0]);
          prog.id = prog.id || Plc.newId('p');
          var i = state.programs.findIndex(function (p) { return p.id === prog.id; });
          if (i >= 0) state.programs[i] = prog; else state.programs.push(prog);
          Plc.indexNodes(prog);
          buildProgSelects();
          selectProgram(prog.id);
          setTab('editor');
          toast('اتحمّل: ' + (prog.name || prog.id));
        } catch (err) {
          toast('الملف مش مقروء: ' + err.message, true);
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    $('#btn-restore').addEventListener('click', function () {
      var seed = (window.PlcPrograms || []).filter(function (s) { return s.id === state.program.id; })[0];
      if (!seed) { toast('مفيش نسخة أصلية للبرنامج ده', true); return; }
      var idx = state.programs.findIndex(function (p) { return p.id === seed.id; });
      state.programs[idx] = clean(seed);
      selectProgram(seed.id);
      renderEditor();
      toast('رجعت للنسخة الأصلية');
    });
  }

  /* ============================== الإقلاع =========================== */

  function buildProgSelects() {
    ['#prog-select', '#prog-select-2'].forEach(function (q) {
      var s = $(q);
      if (!s) return;
      s.innerHTML = '';
      state.programs.forEach(function (p) {
        var o = document.createElement('option');
        o.value = p.id;
        o.textContent = p.name;
        s.appendChild(o);
      });
      s.onchange = function () { selectProgram(s.value); };
    });
  }

  function renderStatic() {
    var ioMap = $('#io-map');
    var rows = [
      ['I0.0', 'زرار تشغيل — لمسة'],
      ['I0.1', 'زرار إيقاف — لمسة'],
      ['I0.2', 'أوفرلود (حرارة زيادة) — مفتاح'],
      ['I0.3', 'حساس القطعة على السير'],
      ['I0.4', 'زرار إعادة الضبط'],
      ['Q0.0', 'الموتور'],
      ['Q0.1', 'اللمبة'],
      ['Q0.2', 'السير'],
      ['Q0.3', 'المروحة']
    ];
    rows.forEach(function (r) {
      ioMap.appendChild(h('div', { class: 'row' }, [
        h('code', { text: r[0] }),
        h('span', { text: r[1] })
      ]));
    });

    var help = $('#addr-help');
    [
      ['I0.0–I0.7', 'مدخلات — للقراءة بس، بتيجي من الماكينة'],
      ['Q0.0–Q0.7', 'مخرجات — ملفات وكونتاكتورات'],
      ['M0–M15', 'بتات ذاكرة داخلية'],
      ['T1–T4', 'مؤقتات (TON / TOF)'],
      ['C1–C3', 'عدادات (CTU)']
    ].forEach(function (r) {
      help.appendChild(h('div', {}, [h('code', { text: r[0] }), h('span', { text: r[1] })]));
    });
  }

  function boot() {
    loadStore();
    renderStatic();
    buildProgSelects();
    wireControls();
    wireEditor();

    $$('.tab').forEach(function (b) {
      b.addEventListener('click', function () { setTab(b.dataset.tab); });
    });

    selectProgram(state.activeId);
    engine.start();
    setInterval(tickUI, 100);
    requestAnimationFrame(rafLoop);
    tickUI();

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function () {});
      });
    }
  }

  // مقبض للتشخيص والاختبار الآلي
  window.__sallam = { engine: engine, plant: plant, state: state, setTab: setTab, selectProgram: selectProgram };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
