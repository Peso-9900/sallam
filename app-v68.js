/* سَلَّم — واجهة التطبيق */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var STORE_KEY = 'sallam.v2';
  var STORE_KEY_V1 = 'sallam.v1';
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

  // المحرك والماكينة عايشين في الـ Worker — الواجهة بتقرا صور الحالة بس
  var rt = PlcRT.create({ stepMs: SCAN_MS });
  var hmiView = null;
  var valveClosed = false;
  var hall3d = null;
  var lastUI = 0;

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
    if (!stored) {
      try {
        var old = JSON.parse(localStorage.getItem(STORE_KEY_V1) || 'null');
        if (old && Array.isArray(old.programs)) { old.v = 2; stored = old; }
      } catch (e2) { stored = null; }
    }

    if (stored && window.PlcPou) stored = window.PlcPou.migrate(stored);
    if (stored && Array.isArray(stored.programs) && stored.programs.length) {
      state.programs = stored.programs;
      seeds.forEach(function (s) {
        var mine = state.programs.filter(function (p) { return p.id === s.id; })[0];
        if (!mine) { state.programs.push(clean(s)); return; }
        if (s.tags) {
          mine.tags = mine.tags || {};
          Object.keys(s.tags).forEach(function (k) {
            if (!mine.tags[k]) mine.tags[k] = s.tags[k];
          });
        }
        if (!mine.desc && s.desc) mine.desc = s.desc;
        if (!mine.note && s.note) mine.note = s.note;
        if ((!mine.uses || !mine.uses.length) && s.uses) mine.uses = s.uses.slice();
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
    if (pouBody && state.program === pouBody.tmp) pouBody.pou.body = state.program.rungs;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        v: (window.PlcPou ? window.PlcPou.SCHEMA : 2),
        active: state.activeId,
        programs: state.programs.map(clean)
      }));
      return true;
    } catch (e) { return false; }
  }

  /* ========================= اختيار البرنامج ======================== */

  function selectProgram(id, opts) {
    opts = opts || {};
    if (pouBody) pouExit();
    var p = state.programs.filter(function (x) { return x.id === id; })[0];
    if (!p) p = state.programs[0];
    if (!p) return;
    state.program = p;
    state.activeId = p.id;
    state.editorMode = p.st ? 'st' : 'ladder';
    Plc.indexNodes(p);

    var errs = Plc.validate(p);
    if (errs.length && !opts.quiet) toast(errs[0], true);

    rt.load(compileProgram(p));
    hist = []; histIdx = -1; selRungIdx = -1;
    pushHist();
    partEls.forEach(function (el) { el.remove(); });
    partEls.clear();

    ['#prog-select', '#prog-select-2', '#prog-select-3', '#prog-select-4'].forEach(function (q) {
      var el = $(q);
      if (el) el.value = p.id;
    });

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
    renderIoTable();
    applyPlantLabels(p);
    if (state.tab === 'editor') renderEditor();
    if (state.tab === 'hmi') renderHMI();
    if (state.tab === 'plant3d') renderPlant3D();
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
    if (node.kind === 'compare') return { w: 150, h: 52 };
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
    if (out.kind === 'TON' || out.kind === 'TOF' || out.kind === 'RTO' || out.kind === 'CTU' || out.kind === 'CTD' || out.kind === 'PID') return { w: GEO.blockW, h: GEO.blockH };
    if (out.kind === 'RES' || out.kind === 'RTR') return { w: GEO.resW, h: GEO.resH };
    if (Plc.MATH_KINDS.indexOf(out.kind) !== -1) return { w: 156, h: 62 };
    return { w: GEO.coilW, h: GEO.coilH };
  }

  function tagOf(program, addr) {
    if (!program || !program.tags) return '';
    return program.tags[String(addr).toUpperCase()] || '';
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
      var tg = tagOf(state.program, node.addr);
      if (tg) g += '<text x="' + cx + '" y="' + (cy + 27) + '" class="tag-label">' + esc(tg) + '</text>';
      g += '</g>';
      liveRefs.push({ type: 'contact', id: node.id, node: node });
      return g;
    }
    if (node.kind === 'edge') {
      var cx3 = x + m.w / 2;
      var ge = '<g class="contact-node edge-node" data-nid="' + esc(node.id) + '">';
      ge += svgLine(x, cy, cx3 - 11, cy);
      ge += svgLine(cx3 + 11, cy, x + m.w, cy);
      ge += '<line x1="' + (cx3 - 11) + '" y1="' + (cy - 11) + '" x2="' + (cx3 - 11) + '" y2="' + (cy + 11) + '" class="contact-bar"/>';
      ge += '<line x1="' + (cx3 + 11) + '" y1="' + (cy - 11) + '" x2="' + (cx3 + 11) + '" y2="' + (cy + 11) + '" class="contact-bar"/>';
      ge += '<text x="' + cx3 + '" y="' + (cy + 5) + '" class="edge-mark">' + (node.type === 'N' ? 'N' : 'P') + '</text>';
      ge += '<text x="' + cx3 + '" y="' + (cy - 17) + '" class="contact-label">' + esc(node.addr) + '</text>';
      var tge = tagOf(state.program, node.addr);
      if (tge) ge += '<text x="' + cx3 + '" y="' + (cy + 27) + '" class="tag-label">' + esc(tge) + '</text>';
      ge += '</g>';
      liveRefs.push({ type: 'edge', id: node.id, node: node });
      return ge;
    }
    if (node.kind === 'compare') {
      var cw = m.w, cy2 = cy;
      var g2 = '<g class="contact-node cmp-node" data-nid="' + esc(node.id) + '">';
      g2 += svgLine(x, cy2, x + 6, cy2);
      g2 += '<rect x="' + (x + 6) + '" y="' + (cy2 - 16) + '" width="' + (cw - 12) + '" height="32" rx="4" class="cmp-box"/>';
      g2 += '<text x="' + (x + cw / 2) + '" y="' + (cy2 - 20) + '" class="cmp-tag">مقارنة</text>';
      g2 += '<text x="' + (x + cw / 2) + '" y="' + (cy2 + 6) + '" class="cmp-label" dir="ltr">' +
        esc(String(node.a)) + ' ' + esc(opSym(node.op)) + ' ' + esc(String(node.b)) + '</text>';
      g2 += svgLine(x + cw - 6, cy2, x + cw, cy2);
      g2 += '</g>';
      liveRefs.push({ type: 'compare', id: node.id, node: node });
      return g2;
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

  function opSym(op) {
    return { '<=': '\u2264', '>=': '\u2265', '<>': '\u2260', '==': '=' }[op] || op;
  }

  function drawOut(out, x, cy) {
    var m = measureOut(out);
    if (Plc.MATH_KINDS.indexOf(out.kind) !== -1) {
      var mtop = cy - m.h / 2;
      var mg = '<g class="block-node math-node" data-oid="' + esc(out.id) + '">';
      mg += svgLine(x, cy, x + 8, cy);
      mg += '<rect x="' + (x + 8) + '" y="' + mtop + '" width="' + (m.w - 16) + '" height="' + m.h + '" rx="5" class="block-box"/>';
      mg += '<text x="' + (x + m.w / 2) + '" y="' + (mtop + 17) + '" class="block-title">' + esc(out.kind) + ' \u2190 ' + esc(out.addr) + '</text>';
      mg += '<text x="' + (x + m.w / 2) + '" y="' + (mtop + 33) + '" class="block-sub" dir="ltr">' +
        esc(String(out.a)) + (out.kind === 'MOV' ? '' : ' , ' + esc(String(out.b))) + '</text>';
      mg += '<text x="' + (x + m.w / 2) + '" y="' + (mtop + 52) + '" class="block-val" data-val="' + esc(out.addr) + '">0</text>';
      mg += '</g>';
      liveRefs.push({ type: 'out', id: out.id, out: out });
      return mg;
    }
    if (out.kind === 'TON' || out.kind === 'TOF' || out.kind === 'RTO' || out.kind === 'CTU' || out.kind === 'CTD' || out.kind === 'PID') {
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
    var mark = out.kind === 'set' ? 'S' : out.kind === 'reset' ? 'R' : out.kind === 'RES' ? 'RES'
      : out.kind === 'RTR' ? 'RTR' : out.kind === 'ONS' ? 'ONS' : '';
    if (mark) g2 += '<text x="' + (bx + bw / 2) + '" y="' + (cy + 4) + '" class="coil-mark">' + mark + '</text>';
    g2 += '<text x="' + (bx + bw / 2) + '" y="' + (cy - 19) + '" class="coil-label">' + esc(out.addr) + '</text>';
    g2 += '</g>';
    liveRefs.push({ type: 'out', id: out.id, out: out });
    return g2;
  }

  function rungAddrs(rung) {
    var out = [];
    (function walk(nodes) {
      (nodes || []).forEach(function (n) {
        if (!n) return;
        if (n.addr) out.push(String(n.addr).toUpperCase());
        if (n.branches) n.branches.forEach(walk);
      });
    })(rung.nodes);
    if (rung.out && rung.out.addr) out.push(String(rung.out.addr).toUpperCase());
    return out;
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

      var descLine = '';
      try {
        var seenD = {};
        rungAddrs(rung).forEach(function (a) {
          var d = (program.tagDesc || {})[a];
          if (d && !seenD[a]) { seenD[a] = 1; descLine += (descLine ? ' · ' : '') + a + ' — ' + d; }
        });
      } catch (e) {}
      html += '<div class="rung">' +
        '<div class="rung-comment"><span class="rung-no">' + (idx + 1) + '</span><span>' + esc(rung.comment || '') + '</span></div>' +
        (descLine ? '<div class="rung-desc">' + esc(descLine) + '</div>' : '') +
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
        if (ref.el && ref.out.kind === 'PID') {
          var pvEl = ref.el.querySelector('[data-val]');
          if (pvEl) valueRefs.push({ el: pvEl, kind: 'word', addr: ref.out.addr });
        } else if (ref.el && (ref.out.kind === 'TON' || ref.out.kind === 'TOF' || ref.out.kind === 'RTO' || ref.out.kind === 'CTU')) {
          var valEl = ref.el.querySelector('[data-val]');
          if (valEl) valueRefs.push({
            el: valEl,
            kind: ref.out.kind === 'CTU' ? 'counter' : 'timer',
            addr: ref.out.addr
          });
        } else if (ref.el && Plc.MATH_KINDS.indexOf(ref.out.kind) !== -1) {
          var wv = ref.el.querySelector('[data-val]');
          if (wv) valueRefs.push({ el: wv, kind: 'word', addr: ref.out.addr });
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
      if (!addr) return;
      var key = addr + '|' + kind;
      if (seen[key]) return;
      seen[key] = 1;
      list.push({ addr: addr, kind: kind });
    }
    function addOperand(op) {
      if (typeof op !== 'string') return;
      var a = op.trim().toUpperCase();
      if (!a || /^-?\d+$/.test(a)) return;
      if (Plc.parseWord(a)) { add(a, 'word'); return; }
      var p = Plc.parseAddr(a);
      if (!p) return;
      add(a, p.area === 'T' ? 'timer' : p.area === 'C' ? 'counter' : 'bit');
    }
    function walk(nodes) {
      (nodes || []).forEach(function (n) {
        if (n.kind === 'contact' || n.kind === 'edge') {
          var p = Plc.parseAddr(n.addr);
          if (!p) return;
          add(n.addr, p.area === 'T' ? 'timer' : p.area === 'C' ? 'counter' : 'bit');
        } else if (n.kind === 'compare') {
          addOperand(n.a);
          addOperand(n.b);
        } else if (n.kind === 'group') {
          (n.branches || []).forEach(walk);
        }
      });
    }
    program.rungs.forEach(function (r) {
      walk(r.nodes);
      var out = r.out || {};
      if (Plc.MATH_KINDS.indexOf(out.kind) !== -1) {
        add(out.addr, 'word');
        addOperand(out.a);
        if (out.kind !== 'MOV') addOperand(out.b);
        return;
      }
      var p = Plc.parseAddr(out.addr);
      if (!p) return;
      if (out.kind === 'TON' || out.kind === 'TOF') add(out.addr, 'timer');
      else if (out.kind === 'CTU') add(out.addr, 'counter');
      else if (out.kind !== 'RES') add(out.addr, 'bit');
    });
    ['I0.0', 'I0.1', 'I0.2', 'I0.3', 'I0.4'].forEach(function (a) { add(a, 'bit'); });
    // عناوين الأرقام العائمة (MD) اللي كود ST بيستخدمها
    if (program.st) {
      var mdRe = /\bMD(\d+)\b/gi, mdM;
      while ((mdM = mdRe.exec(program.st))) add('MD' + parseInt(mdM[1], 10), 'real');
    }
    // كلمات البرنامج المعلنة في uses بتتعرض في اللوحة (MW21، MW30… إلخ)
    (program.uses || []).forEach(function (u) {
      var up = String(u).toUpperCase();
      if (/^MW\d+$/.test(up)) add(up, 'word');
      else if (/^MD\d+$/.test(up)) add(up, 'real');
    });
    return list;
  }

  // أسماء المعدات على لوحة المشغّل من جدول أسماء البرنامج نفسه
  function applyPlantLabels(p) {
    if (!p) return;
    var t = function (addr, fallback) { return tagOf(p, addr) || fallback; };
    var mt = $('#motor-title'); if (mt) mt.textContent = t('Q0.0', 'الموتور');
    var ln = $('#dev-lamp-name'); if (ln) ln.textContent = t('Q0.1', 'اللمبة');
    var fn = $('#dev-fan-name'); if (fn) fn.textContent = t('Q0.3', 'المروحة');
  }

  function renderBits() {
    var grid = $('#bits-grid');
    if (!grid || !state.program) return;
    bitRefs = [];
    grid.innerHTML = '';
    collectAddrs(state.program).forEach(function (item) {
      var name = tagOf(state.program, item.addr) || IO_NAMES[item.addr] ||
        (item.kind === 'timer' ? 'مؤقت' : item.kind === 'counter' ? 'عداد' : item.addr);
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

  /* ===== مولّد الإشارة التناظرية ===== */
  var anCfg = { on: false, mA: 12, noise: 0, fault: 'none' };

  function anPush() {
    var onEl = $('#an-on'), maEl = $('#an-ma'), noEl = $('#an-noise'), faEl = $('#an-fault');
    anCfg.on = !!(onEl && onEl.checked);
    anCfg.mA = maEl ? parseFloat(maEl.value) : 12;
    anCfg.noise = noEl ? parseFloat(noEl.value) : 0;
    anCfg.fault = faEl ? faEl.value : 'none';
    var maVal = $('#an-ma-val'), noVal = $('#an-noise-val');
    if (maVal) maVal.textContent = anCfg.mA.toFixed(1) + ' mA';
    if (noVal) noVal.textContent = anCfg.noise.toFixed(1) + ' %';
    if (rt.setAnalog) rt.setAnalog(anCfg);
  }

  function initAnalog() {
    ['#an-on', '#an-ma', '#an-noise', '#an-fault'].forEach(function (sel) {
      var el = $(sel);
      if (!el) return;
      el.addEventListener('input', anPush);
      el.addEventListener('change', anPush);
    });
    anPush();
  }

  function tickAnalog(snap) {
    var rawEl = $('#an-raw');
    if (!rawEl || !snap) return;
    var raw = typeof snap.rawAnalog === 'number' ? snap.rawAnalog : 0;
    var mA = 4 + raw / 27648 * 16;
    rawEl.textContent = 'MW20 = ' + raw + '  (' + mA.toFixed(1) + ' mA)';
  }

  /* ===== جدول العناوين: tags + forcing + watch ===== */
  var WATCH_KEY = 'sallam.watch';
  var xrefOpen = null;
  var tagRows = [];

  function watchList() {
    try { return JSON.parse(localStorage.getItem(WATCH_KEY) || '[]'); } catch (e) { return []; }
  }
  function watchToggle(addr) {
    var list = watchList();
    var i = list.indexOf(addr);
    if (i === -1) list.push(addr); else list.splice(i, 1);
    try { localStorage.setItem(WATCH_KEY, JSON.stringify(list)); } catch (e) {}
    renderTags();
  }

  function tagValueText(addr, kind) {
    if (kind === 'real') return rt.real(addr).toFixed(2);
    if (kind === 'word') return String(rt.word(addr));
    if (kind === 'timer') { var t = rt.timer(addr); return t ? (t.acc / 1000).toFixed(1) + 's' : '—'; }
    if (kind === 'counter') { var c = rt.counter(addr); return c ? String(c.acc) : '—'; }
    return rt.bit(addr) ? '١' : '٠';
  }

  function kindOfAddr(addr) {
    if (/^MD\d+$/.test(addr)) return 'real';
    if (/^MW\d+$/.test(addr)) return 'word';
    if (/^T\d+$/.test(addr)) return 'timer';
    if (/^C\d+$/.test(addr)) return 'counter';
    return 'bit';
  }

  function renderIoTable() {
    var box = $('#io-tags');
    if (!box || !state.program) return;
    var prog = state.program;
    var watch = watchList();
    var seen = Object.create(null);
    var rows = [];
    function push(addr) {
      if (!addr) return;
      var up = String(addr).toUpperCase();
      if (seen[up]) return;
      seen[up] = 1;
      rows.push(up);
    }
    collectAddrs(prog).forEach(function (it) { push(it.addr); });
    Object.keys(prog.tags || {}).forEach(push);
    (prog.uses || []).forEach(push);
    rows.sort(function (a, b) {
      var wa = watch.indexOf(a) >= 0 ? 0 : 1, wb = watch.indexOf(b) >= 0 ? 0 : 1;
      if (wa !== wb) return wa - wb;
      return a < b ? -1 : a > b ? 1 : 0;
    });
    box.innerHTML = '';
    tagRows = [];
    rows.forEach(function (addr) {
      var kind = kindOfAddr(addr);
      var name = (prog.tags && prog.tags[addr]) || '';
      var pinned = watch.indexOf(addr) >= 0;
      var row = h('div', { class: 'io-row' + (pinned ? ' pinned' : '') });
      row.appendChild(h('button', {
        class: 'io-star' + (pinned ? ' on' : ''), text: pinned ? '★' : '☆', title: 'ثبّت في المراقبة',
        onclick: function () { watchToggle(addr); }
      }));
      row.appendChild(h('span', { class: 'io-name', text: name || '—' }));
      row.appendChild(h('span', { class: 'io-addr', text: addr }));
      var val = h('span', { class: 'io-val', text: tagValueText(addr, kind) });
      row.appendChild(val);
      var xr = (window.PlcXref && window.PlcXref.crossRef) ? window.PlcXref.crossRef(prog, addr) : null;
      if (xr && xr.total) {
        row.appendChild(h('button', {
          class: 'io-xref' + (xrefOpen === addr ? ' on' : ''), text: '×' + xr.total,
          title: 'فين العنوان مستخدم',
          onclick: function () { xrefOpen = (xrefOpen === addr) ? null : addr; renderIoTable(); }
        }));
      }
      if (/^I\d+\.[0-7]$/.test(addr)) {
        var fWrap = h('span', { class: 'io-force' });
        [['١', 1], ['٠', 0], ['تلقائي', null]].forEach(function (p) {
          fWrap.appendChild(h('button', {
            class: 'io-fbtn', text: p[0], title: 'فرض ' + addr,
            onclick: function () { if (rt.setForce) rt.setForce(addr, p[1]); }
          }));
        });
        row.appendChild(fWrap);
      }
      box.appendChild(row);
      tagRows.push({ el: row, addr: addr, kind: kind, valEl: val, forceWrap: row.querySelector('.io-force') });
      if (xr && xrefOpen === addr) {
        var det = h('div', { class: 'io-xref-list' });
        xr.rungs.forEach(function (r) {
          det.appendChild(h('div', { class: 'io-xref-item', text: 'الرنق ' + r.rung + (r.comment ? ' — ' + r.comment : '') }));
        });
        xr.st.forEach(function (l) {
          det.appendChild(h('div', { class: 'io-xref-item', text: 'ST سطر ' + l.line + ' — ' + l.text }));
        });
        box.appendChild(det);
      }
    });
    if (!rows.length) box.appendChild(h('div', { class: 'io-empty', text: 'البرنامج مش بيستخدم عناوين.' }));
  }

  function tickIoTable(snap) {
    if (!tagRows.length || !snap) return;
    var forces = snap.forces || {};
    tagRows.forEach(function (r) {
      if (r.valEl) r.valEl.textContent = tagValueText(r.addr, r.kind);
      if (r.forceWrap) {
        var f = forces[r.addr];
        var btns = r.forceWrap.querySelectorAll('.io-fbtn');
        if (btns.length === 3) {
          btns[0].classList.toggle('on', f === 1);
          btns[1].classList.toggle('on', f === 0);
          btns[2].classList.toggle('on', f === undefined || f === null);
        }
        r.el.classList.toggle('forced', f === 0 || f === 1);
      }
    });
  }

  /* ===== محاكي Modbus ===== */
  var mbMapRows = [];

  // الواجهة بتاعة الاتصال الحقيقي بتستخدم نفس ربط الذاكرة (قناة الاختبار الداخلية)
  window.PlcModbusIo = function () { return mbIo(); };

  function mbIo() {
    return {
      getBit: function (a) { return rt.bit(a) ? 1 : 0; },
      setBit: function (a, v) { if (rt.writeBit) rt.writeBit(a, !!v); },
      getWord: function (a) { return rt.word(a); },
      setWord: function (a, v) { if (rt.writeWord) rt.writeWord(a, v); }
    };
  }

  function mbRenderMap() {
    var box = $('#mb-map');
    if (!box || !window.PlcModbus) return;
    var m = window.PlcModbus.map();
    box.innerHTML = '';
    mbMapRows = [];
    function section(title, rows, kind) {
      box.appendChild(h('div', { class: 'mb-sec', text: title }));
      rows.forEach(function (r) {
        var row = h('div', { class: 'mb-row' });
        row.appendChild(h('span', { class: 'mb-addr', text: r.modbus }));
        row.appendChild(h('span', { class: 'mb-plc', text: r.plc }));
        var val = h('span', { class: 'mb-val', text: '0' });
        row.appendChild(val);
        box.appendChild(row);
        mbMapRows.push({ el: row, addr: r.plc, kind: kind, valEl: val });
      });
    }
    section('Coils (01) — M و Q', m.coils, 'bit');
    section('Holding registers (03) — MW', m.holding, 'word');
  }

  function mbTick() {
    mbMapRows.forEach(function (r) {
      if (!r.valEl) return;
      r.valEl.textContent = r.kind === 'bit' ? (rt.bit(r.addr) ? '١' : '٠') : String(rt.word(r.addr));
    });
  }

  function mbSend() {
    var fcEl = $('#mb-fc'), addrEl = $('#mb-addr'), valEl = $('#mb-val'), out = $('#mb-resp');
    if (!fcEl || !out || !window.PlcModbus) return;
    var fc = parseInt(fcEl.value, 10);
    var req = { fc: fc, addr: parseInt(addrEl.value, 10) || 0, value: parseInt(valEl.value, 10) || 0 };
    if (fc === 1 || fc === 2 || fc === 3 || fc === 4) req.count = parseInt(valEl.value, 10) || 1;
    var res = window.PlcModbus.exec(req, mbIo());
    var head = res.ok ? 'رد سليم' : 'استثناء ' + res.exception;
    var detail = '';
    if (res.words) detail = 'السجلات: ' + res.words.join(', ');
    else if (res.bits) detail = 'البتات: ' + res.bits.join(', ');
    else if (res.wrote) detail = 'اتكتب: ' + res.wrote.plc + ' = ' + res.wrote.value;
    out.textContent = head + ' · ' + res.hex + (detail ? ' · ' + detail : '');
    out.classList.toggle('bad', !res.ok);
    mbTick();
  }

  function mbInit() {
    var sel = $('#mb-fc');
    if (sel && window.PlcModbus) {
      sel.innerHTML = Object.keys(window.PlcModbus.FC_NAMES).map(function (k) {
        return '<option value="' + k + '">' + window.PlcModbus.FC_NAMES[k] + '</option>';
      }).join('');
    }
    var btn = $('#mb-send');
    if (btn) btn.addEventListener('click', mbSend);
    mbRenderMap();
  }

  function tickUI() {
    if (!state.program) return;
    var s = rt.snap;

    var scanEl = $('#scan-text');
    if (scanEl) scanEl.textContent = '#' + s.scanCount + ' · ' + (s.cycleMs || s.stepMs).toFixed(1) + 'ms';
    var clockEl = $('#clock-text');
    if (clockEl) clockEl.textContent = (s.clockMs / 1000).toFixed(1) + 'ث';

    // السلم — الكهربا في آخر دورة
    liveRefs.forEach(function (ref) {
      if (!ref.el) return;
      if (ref.type === 'contact') {
        var closed = ref.node.type === 'NC' ? !rt.bit(ref.node.addr) : rt.bit(ref.node.addr);
        ref.el.classList.toggle('closed', closed);
        ref.el.classList.toggle('flow', rt.live(ref.id));
      } else if (ref.type === 'edge') {
        ref.el.classList.toggle('closed', rt.bit(ref.node.addr));
        ref.el.classList.toggle('flow', rt.live(ref.id));
      } else if (ref.type === 'group') {
        ref.el.classList.toggle('flow', rt.live(ref.id));
      } else if (ref.type === 'compare') {
        ref.el.classList.toggle('flow', rt.live(ref.id));
      } else if (ref.type === 'out') {
        ref.el.classList.toggle('flow', ref.rung ? rt.rungLive(ref.rung.id) : false);
      }
    });

    // قيم المؤقتات والعدادات والكلمات
    valueRefs.forEach(function (v) {
      if (!v.el) return;
      if (v.kind === 'timer') {
        var t = rt.timer(v.addr);
        if (t) v.el.textContent = (t.acc / 1000).toFixed(1) + '/' + (t.preset / 1000).toFixed(1) + 's';
      } else if (v.kind === 'counter') {
        var c = rt.counter(v.addr);
        if (c) v.el.textContent = c.acc + '/' + c.preset;
      } else if (v.kind === 'word') {
        v.el.textContent = String(rt.word(v.addr));
      }
    });

    // البتات
    bitRefs.forEach(function (b) {
      if (b.kind === 'bit') {
        b.el.classList.toggle('on', rt.bit(b.addr));
      } else if (b.kind === 'timer') {
        var tt = rt.timer(b.addr);
        if (tt) {
          b.el.classList.toggle('on', !!tt.dn);
          if (b.valEl) b.valEl.textContent = (tt.acc / 1000).toFixed(1) + 's';
        }
      } else if (b.kind === 'counter') {
        var cc = rt.counter(b.addr);
        if (cc) {
          b.el.classList.toggle('on', !!cc.dn);
          if (b.valEl) b.valEl.textContent = cc.acc + '/' + cc.preset;
        }
      } else if (b.kind === 'word') {
        if (b.valEl) b.valEl.textContent = String(rt.word(b.addr));
      } else if (b.kind === 'real') {
        if (b.valEl) b.valEl.textContent = rt.real(b.addr).toFixed(2);
      }
    });

    // قراءة المدخل التناظري: نفس الكلمتين اللي البرنامج بيقراهم (MW10 و MW20)
    var a10 = $('#ana-mw10'), a20 = $('#ana-mw20'), aline = $('#ana-line');
    if (a10) {
      var bs = (rt.snap && rt.snap.bottling) || null;
      var w10 = bs && bs.mw10 != null ? bs.mw10 : rt.word('MW10');
      var w20 = bs && bs.mw20 != null ? bs.mw20 : rt.word('MW20');
      a10.textContent = String(w10);
      if (a20) a20.textContent = String(w20);
      anaHist.push(w10);
      var af = $('#ana-filt'), fline = $('#ana-line-f');
      var lf = (bs && typeof bs.levelFilt === 'number') ? bs.levelFilt : w10;
      if (af) af.textContent = lf.toFixed(1);
      var hdrAlarm = $('#hdr-alarm');
      if (hdrAlarm && bs) {
        var lastEv = (bs.events && bs.events.length) ? bs.events[bs.events.length - 1] : null;
        if (!lastEv) { hdrAlarm.textContent = 'لا إنذارات'; hdrAlarm.style.color = '#6b7684'; }
        else {
          hdrAlarm.textContent = lastEv.text;
          hdrAlarm.style.color = (lastEv.kind === 'fault' || lastEv.kind === 'estop') ? '#e5534b' : lastEv.kind === 'overload' ? '#f0a92b' : '#5fb3f0';
        }
      }
      var elog = $('#event-log');
      if (elog && bs && bs.events && elog._n !== bs.eventCount) {
        elog._n = bs.eventCount;
        elog.innerHTML = '';
        var evs = bs.events.slice().reverse();
        if (!evs.length) {
          var ph = document.createElement('div');
          ph.style.cssText = 'font-size:11px;color:#6b7684';
          ph.textContent = 'مفيش أحداث لسه';
          elog.appendChild(ph);
        }
        evs.forEach(function (ev) {
          var row = document.createElement('div');
          row.style.cssText = 'display:flex;gap:8px;font-size:11px;padding:2px 0;border-bottom:1px solid #1b2027';
          var secs = Math.floor((ev.t || 0) / 1000);
          var mm = String(Math.floor(secs / 60)).padStart(2, '0');
          var ss = String(secs % 60).padStart(2, '0');
          var tm = document.createElement('span');
          tm.style.cssText = 'color:#6b7684;direction:ltr;min-width:38px';
          tm.textContent = mm + ':' + ss;
          var kd = document.createElement('span');
          kd.style.cssText = 'min-width:56px;color:' + (ev.kind === 'fault' || ev.kind === 'estop' ? '#e5534b' : ev.kind === 'overload' ? '#f0a92b' : ev.kind === 'deviation' ? '#c78bf0' : '#5fb3f0');
          kd.textContent = ev.kind === 'estop' ? 'أمان' : ev.kind === 'fault' ? 'عطل' : ev.kind === 'overload' ? 'أوفرلود' : ev.kind === 'level' ? 'منسوب' : ev.kind === 'analog' ? 'تناظري' : ev.kind === 'deviation' ? 'انحراف' : ev.kind;
          var tx = document.createElement('span');
          tx.style.cssText = 'color:#c9d4e0;flex:1';
          tx.textContent = ev.text;
          row.appendChild(tm); row.appendChild(kd); row.appendChild(tx);
          elog.appendChild(row);
        });
      }
      var aq = $('#ana-aq'), aqs = $('#ana-aq-state');
      if (aq && bs && typeof bs.aqMa === 'number') {
        aq.textContent = bs.aqMa.toFixed(1);
        if (aqs) {
          var aok = (bs.aqStatus || 'ok') === 'ok';
          aqs.textContent = aok ? 'سلك سليم' : 'سلك المخرج مقطوع';
          aqs.className = 'card-note ' + (aok ? 'vsum-ok' : 'vsum-bad');
        }
      }
      var ae = $('#ana-eu'), ast = $('#ana-eu-state');
      if (ae && bs && typeof bs.eu === 'number') {
        ae.textContent = bs.eu.toFixed(1);
        if (ast) {
          var stt = bs.euStatus || 'ok';
          ast.textContent = stt === 'ok' ? 'مدى سليم' : stt === 'under' ? 'تحت المدى (أقل من ٤ مللي)' : stt === 'over' ? 'فوق المدى' : 'سلك مقطوع';
          ast.className = 'card-note ' + (stt === 'ok' ? 'vsum-ok' : 'vsum-bad');
        }
      }
      anaFiltHist.push(lf);
      if (anaFiltHist.length > 60) anaFiltHist.shift();
      if (fline && anaFiltHist.length > 1) {
        var fmn = Math.min.apply(null, anaHist), fmx = Math.max.apply(null, anaHist);
        var fspan = Math.max(2, fmx - fmn);
        var fpts = [];
        for (var fi = 0; fi < anaFiltHist.length; fi++) {
          fpts.push(((fi / 59) * 200).toFixed(1) + ',' + (38 - ((anaFiltHist[fi] - fmn) / fspan) * 34).toFixed(1));
        }
        fline.setAttribute('points', fpts.join(' '));
      }
      if (anaHist.length > 60) anaHist.shift();
      if (aline && anaHist.length > 1) {
        var mn = Math.min.apply(null, anaHist), mx = Math.max.apply(null, anaHist);
        var span = Math.max(2, mx - mn);
        var pts = [];
        for (var ai = 0; ai < anaHist.length; ai++) {
          var px = (ai / 59) * 200;
          var py = 38 - ((anaHist[ai] - mn) / span) * 34;
          pts.push(px.toFixed(1) + ',' + py.toFixed(1));
        }
        aline.setAttribute('points', pts.join(' '));
      }
    }

    // الماكينة
    var ps = rt.plant.state;
    var rpmEl = $('#motor-rpm');
    if (rpmEl) { rpmEl.textContent = Math.round(ps.rpm); rpmEl.classList.toggle('on', !!ps.motor); }
    var chip = $('#motor-chip');
    if (chip) { chip.textContent = ps.motor ? 'شغّال' : 'واقف'; chip.classList.toggle('on', !!ps.motor); }
    var tag = $('#motor-tag');
    if (tag) tag.textContent = ps.motor ? 'الكونتاكتور شادّ' : 'الكونتاكتور مفتوح';
    // اللمبتين بتقرا البت اللي مكتوب جنبها فعلاً (Q0.1 وQ0.3) — مش بتفترض إنهم لمبة ومروحة
    var dl = $('#dev-lamp'); if (dl) dl.classList.toggle('on', !!rt.bit('Q0.1'));
    var df = $('#dev-fan'); if (df) df.classList.toggle('on', !!rt.bit('Q0.3'));
    var cv = $('#conv-chip');
    if (cv) { cv.textContent = ps.conveyor ? 'شغّال' : 'واقف'; cv.classList.toggle('on', !!ps.conveyor); }
    var cvd = $('#conveyor'); if (cvd) cvd.classList.toggle('on', !!ps.conveyor);
    var sn = $('#sensor'); if (sn) sn.classList.toggle('active', !!ps.ins.sensor);
    var ov = $('#btn-overload'); if (ov) ov.setAttribute('aria-pressed', ps.ins.overload ? 'true' : 'false');
    var ols = $('#overload-state'); if (ols) ols.textContent = ps.ins.overload ? 'فاصل' : 'سليم';

    // العملية (محطة الضخ)
    updateProcessCard(s);

    // الساعة
    var pauseBtn = $('#btn-pause');
    if (pauseBtn) {
      pauseBtn.textContent = s.running ? 'إيقاف مؤقت' : 'تشغيل';
      pauseBtn.classList.toggle('paused', !s.running);
    }
    var speedSel = $('#speed-select');
    if (speedSel && String(s.speed) !== speedSel.value) speedSel.value = String(s.speed);

    if (hmiView) hmiView.update();
    if (hall3d && state.tab === 'plant3d') hall3d.update(rt.snap);
    updatePlant3DOverlay(rt.snap);
    updateLineCard(rt.snap);
  }

  function rafLoop() {
    var ps = rt.plant.state;
    var rotor = $('#motor-rotor');
    if (rotor) rotor.style.transform = 'rotate(' + ps.angle + 'deg)';
    var fan = $('#fan-blades');
    if (fan) {
      fan.style.transform = 'rotate(' + ps.fanAngle + 'deg)';
      fan.style.transformOrigin = '30px 30px';
    }

    // القطع على السير
    var layer = $('#parts-layer');
    if (layer) {
      var alive = new Set(ps.parts.map(function (p) { return p.id; }));
      partEls.forEach(function (el, id) {
        if (!alive.has(id)) { el.remove(); partEls.delete(id); }
      });
      ps.parts.forEach(function (p) {
        var el = partEls.get(p.id);
        if (!el) {
          el = h('div', { class: 'part' });
          layer.appendChild(el);
          partEls.set(p.id, el);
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
      rt.press(name);
      el.classList.add('pressed');
      try { el.setPointerCapture && e.pointerId != null && el.setPointerCapture(e.pointerId); } catch (err) {}
    };
    var up = function () {
      rt.release(name);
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
    wireProjectSelect();
    wirePress($('#btn-start'), 'start');
    wirePress($('#btn-stop'), 'stop');
    wirePress($('#btn-reset'), 'reset');

    renderSafety();

    $('#btn-overload').addEventListener('click', function () {
      if (state.program && state.program.plant === 'process') {
        valveClosed = !valveClosed;
        rt.setValveClosed(valveClosed);
        toast(valveClosed ? 'صمام الطرد مقفول بإيد المشغّل — المضخة هتسخن وتفصل' : 'صمام الطرد رجع مفتوح');
        return;
      }
      var on = rt.toggleOverload();
      toast(on ? 'الأوفرلود فصل — المنطق هو اللي بيوقف الموتور' : 'الأوفرلود رجع سليم');
    });

    $('#prog-restart').addEventListener('click', function () {
      rt.reset();
      toast('تصفير');
    });

    $('#goto-ladder').addEventListener('click', function () { setTab('ladder'); });

    document.addEventListener('keydown', function (e) {
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.key === 's' || e.key === 'S') { rt.press('start'); }
      if (e.key === 't' || e.key === 'T') { rt.press('stop'); }
      if (e.key === 'r' || e.key === 'R') { rt.press('reset'); }
    });
    document.addEventListener('keyup', function (e) {
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.key === 's' || e.key === 'S') rt.release('start');
      if (e.key === 't' || e.key === 'T') rt.release('stop');
      if (e.key === 'r' || e.key === 'R') rt.release('reset');
    });
  }

  /* ============================= التبويبات =========================== */

  function setTab(tab) {
    state.tab = tab;
    $$('.tab').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === tab); });
    ['plant', 'plant3d', 'ladder', 'hmi', 'verify', 'editor', 'about'].forEach(function (t) {
      var p = $('#panel-' + t);
      if (p) p.hidden = t !== tab;
    });
    if (tab === 'plant' || tab === 'ladder') renderLadders();
    if (tab === 'editor') renderEditor();
    if (tab === 'hmi') renderHMI();
    if (tab === 'plant3d') renderPlant3D();
    if (tab === 'verify') renderVerify();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  /* ============================== المحرر ============================ */

  var CONTACT_ADDRS = ['I0.0', 'I0.1', 'I0.2', 'I0.3', 'I0.4', 'I0.5', 'I0.6', 'I0.7',
    'Q0.0', 'Q0.1', 'Q0.2', 'Q0.3', 'M0', 'M1', 'M2', 'M3', 'T1', 'T2', 'T3', 'C1', 'C2',
    'T1.DN', 'T1.EN', 'T1.TT', 'T2.DN', 'C1.DN'];
  var BIT_ADDRS = ['Q0.0', 'Q0.1', 'Q0.2', 'Q0.3', 'Q0.4', 'M0', 'M1', 'M2', 'M3'];
  var TIMER_ADDRS = ['T1', 'T2', 'T3', 'T4'];
  var COUNTER_ADDRS = ['C1', 'C2', 'C3'];
  var RES_ADDRS = ['C1', 'C2', 'C3', 'T1', 'T2', 'T3', 'M0', 'M1', 'M2', 'Q0.0', 'Q0.1', 'Q0.2'];
  var WORD_ADDRS = ['MW0', 'MW1', 'MW2', 'MW3', 'MW4', 'MW5', 'MW6', 'MW7', 'MW8', 'MW9',
    'MW10', 'MW11', 'MW12', 'MW13', 'MW14', 'MW15'];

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

  /* ===== تاريخ التعديل: تراجع/إعادة ===== */
  var hist = [], histIdx = -1, rungClip = null, nodeClip = null, selRungIdx = -1, suppressHist = false;

  function updateHistBtns() {
    var u = $('#btn-undo'), r = $('#btn-redo');
    if (u) u.disabled = histIdx <= 0;
    if (r) r.disabled = histIdx >= hist.length - 1;
  }

  function pushHist() {
    if (suppressHist || !state.program) return;
    var snap;
    try { snap = JSON.stringify(state.program); } catch (e) { return; }
    if (histIdx >= 0 && hist[histIdx] === snap) return;
    hist = hist.slice(0, histIdx + 1);
    hist.push(snap);
    if (hist.length > 120) hist.shift();
    histIdx = hist.length - 1;
    updateHistBtns();
  }

  function applySnap(snap) {
    var p;
    try { p = JSON.parse(snap); } catch (e) { return; }
    suppressHist = true;
    try { applySnapInner(p); } finally { suppressHist = false; updateHistBtns(); }
  }

  function applySnapInner(p) {
    var cur = state.program;
    ['name', 'desc', 'rungs', 'tags', 'lang', 'st', 'fbd', 'sfc', 'plant', 'note'].forEach(function (k) {
      if (k in p) cur[k] = p[k]; else delete cur[k];
    });
    Plc.indexNodes(cur);
    if (pouBody && cur === pouBody.tmp) pouBody.pou.body = cur.rungs;
    else rt.load(compileProgram(cur));
    saveStore();
    renderEditor();
    renderLadders();
  }

  function deleteSelection() {
    if (!selSet.length) return false;
    var groups = [];
    selSet.forEach(function (x) {
      if (!x.nodes) return;
      var g = groups.filter(function (gg) { return gg.nodes === x.nodes; })[0];
      if (!g) { g = { nodes: x.nodes, idx: [] }; groups.push(g); }
      g.idx.push(x.index);
    });
    groups.forEach(function (g) {
      g.idx.sort(function (a, b) { return b - a; }).forEach(function (i) { g.nodes.splice(i, 1); });
    });
    clearSel();
    changed(); renderEditor();
    return true;
  }

  function undoEdit() {
    if (histIdx <= 0) { toast('مفيش حاجة أتراجع عنها', true); return; }
    histIdx--;
    applySnap(hist[histIdx]);
    updateHistBtns();
    toast('تراجع');
  }

  function redoEdit() {
    if (histIdx >= hist.length - 1) { toast('مفيش حاجة تتكرر', true); return; }
    histIdx++;
    applySnap(hist[histIdx]);
    updateHistBtns();
    toast('إعادة');
  }

  function changed() {
    Plc.indexNodes(state.program);
    var target = pouBodyActive() ? pouPreviewProgram() : state.program;
    var errs = Plc.validate(target);
    $('#editor-status').textContent = pouBodyActive()
      ? ('جسم البلوك: ' + state.program.rungs.length + ' رنق' + (errs.length ? ' · ' + errs[0] : ' · سليم'))
      : (errs.length ? errs[0] : 'محفوظ');
    $('#editor-status').style.color = errs.length ? '#ff8b8e' : '';
    renderLadders();
    renderBits();
    renderIoTable();
    $('#ladder-title').textContent = state.program.name;
    $('#ladder-desc').textContent = state.program.desc || '';
    $('#ladder-note').textContent = state.program.note || '';
    // في وضع جسم البلوك مابنحمّلش الرموز للمحرك — البرنامج الرئيسي بيفضل شغال زي ما هو
    if (!pouBodyActive()) rt.load(compileProgram(state.program));
    pushHist();
    var sel1 = $('#prog-select'), sel2 = $('#prog-select-2');
    var o = state.program.name + (errs.length ? ' ⚠' : '');
    [sel1, sel2].forEach(function (s) {
      if (!s) return;
      var cur = s.querySelector('option[value="' + state.program.id + '"]');
      if (cur) cur.textContent = o;
    });
    saveStore();
  }

  function addrOk(v, isOut) {
    var a = String(v || '').trim().toUpperCase();
    if (!a) return false;
    if (/^(I|Q|M)[0-3]\.[0-7]$/.test(a)) return isOut ? !/^I/.test(a) : true;
    if (/^(T|C)[1-4](\.[A-Z]{2})?$/.test(a)) return true;
    if (/^MW(1[0-5]|[0-9])$/.test(a)) return true;
    return false;
  }

  function refreshAddrList() {
    var dl = $('#addr-list');
    if (!dl) return;
    var set = {};
    try {
      collectAddrs(state.program).forEach(function (x) { set[String(x.addr).toUpperCase()] = 1; });
    } catch (e) {}
    ['I0.0', 'I0.1', 'I0.2', 'I0.3', 'I0.4', 'Q0.0', 'Q0.1', 'Q0.2', 'Q0.3', 'M0.0', 'M0.1', 'M1.0', 'T1', 'C1', 'MW10', 'MW13'].forEach(function (a) { set[a] = 1; });
    dl.innerHTML = Object.keys(set).sort().map(function (a) { return '<option value="' + a + '"></option>'; }).join('');
  }

  function addrInput(value, isOut, onCommit) {
    var inp = h('input', { class: 'input addr-in', dir: 'ltr', list: 'addr-list', value: value || '', placeholder: isOut ? 'Q0.1' : 'I0.0' });
    var err = h('span', { class: 'addr-err', text: '' });
    function check() {
      var ok = addrOk(inp.value, isOut);
      inp.classList.toggle('bad', !ok);
      err.textContent = ok ? '' : 'عنوان مش معروف';
      return ok;
    }
    inp.addEventListener('input', check);
    inp.addEventListener('change', function () {
      check();
      onCommit(inp.value.trim().toUpperCase());
    });
    check();
    return h('span', { class: 'addr-wrap' }, [inp, err]);
  }

  function contactRow(node, onDelete) {
    var row = h('div', { class: 'contact-row' });
    var s = addrInput(node.addr, false, function (v) {
      node.addr = v;
      changed();
    });
    var tg = h('button', {
      class: 'toggle-type',
      'data-type': node.type,
      text: node.type,
      title: 'بدّل النوع: مفتوح ← مقفول ← حافة صاعدة P ← حافة هابطة N',
      onclick: function () {
        var cur = node.type;
        var next = cur === 'NO' ? 'NC' : cur === 'NC' ? 'P' : cur === 'P' ? 'N' : 'NO';
        if (next === 'P' || next === 'N') { node.kind = 'edge'; node.type = next; }
        else { node.kind = 'contact'; node.type = next; }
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

  /* ===== تحديد عنصر وإدراج في مكانه (أساس التحرير) ===== */
  var selEl = null, selSet = [];

  function clearSel() {
    selSet.forEach(function (x) { if (x.el) x.el.classList.remove('sel'); });
    selSet = [];
    if (selEl && selEl.el) selEl.el.classList.remove('sel');
    selEl = null;
  }

  function selectEl(info, add) {
    if (add) {
      var at = selSet.map(function (x) { return x.el; }).indexOf(info.el);
      if (at >= 0) {
        selSet.splice(at, 1);
        if (info.el) info.el.classList.remove('sel');
        selEl = selSet.length ? selSet[selSet.length - 1] : null;
        return;
      }
      selSet.push(info);
      if (info.el) info.el.classList.add('sel');
      selEl = info;
      return;
    }
    if (selEl && selEl.el === info.el && selSet.length <= 1) return;
    clearSel();
    selSet = [info];
    selEl = info;
    if (info.el) info.el.classList.add('sel');
  }

  var pendingEl = 'NO';

  function nodeForType(t) {
    if (t === 'NC') return { id: Plc.newId('c'), kind: 'contact', addr: 'I0.0', type: 'NC' };
    if (t === 'P' || t === 'N') return { id: Plc.newId('c'), kind: 'edge', addr: 'I0.0', type: t };
    if (t === 'OR') return makeGroup();
    if (t === 'CMP') return makeCompare();
    return makeContact();
  }

  function setPendingEl(t) {
    pendingEl = t;
    var st = $('#pal-state');
    if (st) {
      st.hidden = false;
      st.textContent = 'وضع الإدراج: ' + ({ NO: 'تلامس مفتوح', NC: 'تلامس مقفول', P: 'حافة صاعدة', N: 'حافة هابطة', OR: 'تفريع OR', CMP: 'مقارنة' }[t] || t) + ' — اضغط على أي + في الرنق';
    }
    $$('.pal-btn').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-el') === t); });
    $$('.ins-slot').forEach(function (b) { b.classList.add('armed'); });
  }

  var dragCtx = null;
  var EL_LABEL = { NO: 'تلامس مفتوح', NC: 'تلامس مقفول', P: 'حافة صاعدة', N: 'حافة هابطة', OR: 'تفريع OR', CMP: 'مقارنة' };

  function arraysIn(node, out) {
    out = out || [];
    if (!node) return out;
    if (node.kind === 'group' && node.branches) {
      node.branches.forEach(function (br) { out.push(br); br.forEach(function (n) { arraysIn(n, out); }); });
    }
    return out;
  }

  function applyDrop(nodes, i) {
    if (!dragCtx) return false;
    if (dragCtx.type === 'move' && dragCtx.nodes && dragCtx.nodes[dragCtx.index]) {
      var dragged = dragCtx.nodes[dragCtx.index];
      if (nodes === dragCtx.nodes) {
        var same = (i === dragCtx.index || i === dragCtx.index + 1);
        if (same) { dragCtx = null; return false; }
      } else if (arraysIn(dragged).indexOf(nodes) !== -1) {
        toast('مينفعش تحط العنصر جوه نفسه', true);
        dragCtx = null;
        return false;
      }
    }
    if (dragCtx.type === 'el') {
      nodes.splice(i, 0, nodeForType(dragCtx.elType));
    } else if (dragCtx.type === 'move' && dragCtx.nodes && dragCtx.nodes[dragCtx.index]) {
      var node = dragCtx.nodes[dragCtx.index];
      dragCtx.nodes.splice(dragCtx.index, 1);
      var to = (dragCtx.nodes === nodes && dragCtx.index < i) ? i - 1 : i;
      nodes.splice(to, 0, node);
    } else { return false; }
    dragCtx = null;
    changed(); renderEditor();
    return true;
  }

  /* سحب بالمؤشر — بيشتغل بالماوس واللمس، مش محتاج HTML5 drag */
  function startPtrDrag(ctx, ev) {
    var sx = ev.clientX, sy = ev.clientY, started = false, ghost = null;
    function place(x, y) { if (ghost) { ghost.style.left = (x + 12) + 'px'; ghost.style.top = (y + 8) + 'px'; } }
    function onMove(e2) {
      if (!started) {
        if (Math.abs(e2.clientX - sx) < 5 && Math.abs(e2.clientY - sy) < 5) return;
        started = true;
        dragCtx = ctx;
        ghost = h('div', { class: 'drag-ghost', text: EL_LABEL[ctx.elType] || (ctx.type === 'move' ? 'نقل عنصر' : 'عنصر') });
        document.body.appendChild(ghost);
        document.body.classList.add('dragging');
      }
      place(e2.clientX, e2.clientY);
      var el = document.elementFromPoint(e2.clientX, e2.clientY);
      var overBar = el && el.closest ? el.closest('.ins-slot') : null;
      var overSlot = el && el.closest ? el.closest('.slot') : null;
      $$('.ins-slot').forEach(function (b) { b.classList.toggle('drop-hover', b === overBar); });
      $$('.slot').forEach(function (sl) { sl.classList.toggle('drop-on', sl === overSlot); });
    }
    function onUp(e2) {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.body.classList.remove('dragging');
      $$('.ins-slot').forEach(function (b) { b.classList.remove('drop-hover'); });
      $$('.slot').forEach(function (sl) { sl.classList.remove('drop-on'); });
      if (ghost) ghost.remove();
      if (!started) { dragCtx = null; return; }
      var el = document.elementFromPoint(e2.clientX, e2.clientY);
      var bar = el && el.closest ? el.closest('.ins-slot') : null;
      var slot = el && el.closest ? el.closest('.slot') : null;
      if (bar && bar._doDrop) bar._doDrop();
      else if (slot && slot._dropAt) slot._dropAt(e2.clientY);
      else dragCtx = null;
    }
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
  }

  function insertBar(nodes, i) {
    var bar = h('button', {
      class: 'ins-slot armed', type: 'button', text: '+', title: 'إدراج هنا — أو اسحب عنصر وارميه هنا',
      onclick: function (e) {
        e.stopPropagation();
        nodes.splice(i, 0, nodeForType(pendingEl));
        changed(); renderEditor();
      }
    });
    bar._doDrop = function () { return applyDrop(nodes, i); };
    bar.addEventListener('dragover', function (e) { if (dragCtx) { e.preventDefault(); bar.classList.add('drop-hover'); } });
    bar.addEventListener('dragleave', function () { bar.classList.remove('drop-hover'); });
    bar.addEventListener('drop', function (e) { e.preventDefault(); bar.classList.remove('drop-hover'); bar._doDrop(); });
    return bar;
  }

  /* ==================== مكتبة البلوكات (بين كل البرامج) ==================== */
  var blockLib = [];

  function blocksPersist() {
    try { localStorage.setItem(window.PlcBlocks.KEY, JSON.stringify(blockLib)); } catch (e) {}
  }

  function blocksLoad() {
    try { blockLib = window.PlcBlocks.load(localStorage.getItem(window.PlcBlocks.KEY)); } catch (e) { blockLib = []; }
  }

  function blocksRender() {
    if (!blockLib._loaded) { blocksLoad(); blockLib._loaded = true; }
    var host = $('#block-lib-list');
    if (!host) return;
    host.innerHTML = '';
    if (!blockLib.length) {
      host.appendChild(h('div', { class: 'blk-meta', text: 'المكتبة فاضية — حدد رنق واكتب اسمه واضغط «احفظ الرنق المحدد».' }));
      return;
    }
    blockLib.forEach(function (b) {
      host.appendChild(h('div', { class: 'blk-row' }, [
        h('div', { class: 'blk-txt' }, [
          h('div', { class: 'blk-name', text: b.name }),
          h('div', { class: 'blk-meta', text: (b.nodes ? b.nodes.length : 0) + ' عنصر · مخرج ' + ((b.out && b.out.addr) || '—') })
        ]),
        h('div', { class: 'blk-acts' }, [
          h('button', { type: 'button', text: 'أدرج', onclick: function () { blocksInsert(b.id); } }),
          h('button', { type: 'button', class: 'danger', text: 'احذف', onclick: function () { blocksDelete(b.id); } })
        ])
      ]));
    });
  }

  function blocksSaveCurrent() {
    if (typeof window.PlcBlocks === 'undefined') { toast('مكتبة البلوكات مش محمّلة', true); return; }
    var idx = selRungIdx;
    if (idx < 0 || !state.program.rungs[idx]) idx = state.program.rungs.length - 1;
    var rung = state.program.rungs[idx];
    if (!rung) { toast('مفيش رنق يتحفظ', true); return; }
    var nameEl = $('#block-name');
    var name = nameEl ? nameEl.value.trim() : '';
    if (!name) { toast('اكتب اسم للبلوك الأول', true); if (nameEl) nameEl.focus(); return; }
    try {
      var blk = window.PlcBlocks.make(rung, name);
      blockLib = window.PlcBlocks.add(blockLib, blk);
      blocksPersist();
      blocksRender();
      if (nameEl) nameEl.value = '';
      toast('اتحفظ في المكتبة: ' + blk.name);
    } catch (e) { toast(e.message || 'مقدرتش أحفظ البلوك', true); }
  }

  function blocksInsert(id) {
    var blk = null;
    blockLib.forEach(function (b) { if (b.id === id) blk = b; });
    if (!blk) return;
    var rung = window.PlcBlocks.fresh(blk, function (p) { return Plc.newId(p); });
    var at = selRungIdx >= 0 ? selRungIdx + 1 : state.program.rungs.length;
    state.program.rungs.splice(at, 0, rung);
    selRungIdx = at;
    changed();
    renderEditor();
    toast('اتدرج: ' + blk.name);
  }

  function blocksDelete(id) {
    blockLib = window.PlcBlocks.remove(blockLib, id);
    blocksPersist();
    blocksRender();
    toast('البلوك اتشال من المكتبة');
  }

  function cloneNode(n) {
    var c = JSON.parse(JSON.stringify(n));
    (function reid(x) {
      x.id = Plc.newId(x.kind === 'group' ? 'g' : 'c');
      if (x.branches) x.branches.forEach(function (br) { br.forEach(reid); });
    })(c);
    return c;
  }

  function cloneRung(rung) {
    var copy = JSON.parse(JSON.stringify(rung));
    copy.id = Plc.newId('r');
    (function reid(ns) {
      (ns || []).forEach(function (n) {
        n.id = Plc.newId(n.kind === 'group' ? 'g' : 'c');
        if (n.branches) n.branches.forEach(reid);
      });
    })(copy.nodes);
    if (copy.out) copy.out.id = Plc.newId('o');
    return copy;
  }

  function buildSlots(nodes, rung, container) {
    nodes.forEach(function (node, i) {
      container.appendChild(insertBar(nodes, i));
      var slot = h('div', { class: 'slot' });
      var grip = h('span', { class: 'drag-grip', text: '\u2807', title: 'اسحب العنصر لنقله' });
      grip.setAttribute('draggable', 'true');
      grip.addEventListener('pointerdown', function (e) {
        startPtrDrag({ type: 'move', nodes: nodes, index: i }, e);
      });
      slot.appendChild(grip);
      slot.addEventListener('click', function (e) {
        if (e.target && /INPUT|SELECT|BUTTON|TEXTAREA/.test(e.target.tagName)) return;
        selectEl({ nodes: nodes, index: i, el: slot }, e.shiftKey);
      });
      slot.addEventListener('pointerdown', function (e) {
        if (e.target && /INPUT|SELECT|BUTTON|TEXTAREA/.test(e.target.tagName)) return;
        startPtrDrag({ type: 'move', nodes: nodes, index: i }, e);
      });
      slot._dropAt = function (clientY) {
        var r = slot.getBoundingClientRect();
        var after = clientY > (r.y + r.height / 2);
        applyDrop(nodes, after ? i + 1 : i);
      };

      if (node.kind === 'contact' || node.kind === 'edge') {
        slot.appendChild(contactRow(node, function () {
          nodes.splice(i, 1);
          changed(); renderEditor();
        }));
      } else if (node.kind === 'compare') {
        slot.appendChild(compareRow(node, function () {
          nodes.splice(i, 1);
          changed(); renderEditor();
        }));
      } else if (node.kind === 'group' && node.branches) {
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
          buildSlots(branch, rung, bd);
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
      } else {
        slot.appendChild(h('div', { class: 'hint', text: 'عنصر مش معروف في الرنق ده — اتحذف من العرض' }));
      }

      var acts = h('div', { class: 'slot-actions' }, [
        h('button', {
          class: 'mini-btn', text: '+ تلامس بعده',
          onclick: function () { nodes.splice(i + 1, 0, makeContact()); changed(); renderEditor(); }
        }),
        h('button', {
          class: 'mini-btn', text: '+ تفريع بعده',
          onclick: function () { nodes.splice(i + 1, 0, makeGroup()); changed(); renderEditor(); }
        }),
        h('button', {
          class: 'mini-btn', text: '+ مقارنة',
          onclick: function () { nodes.splice(i + 1, 0, makeCompare()); changed(); renderEditor(); }
        })
      ]);
      slot.appendChild(acts);
      container.appendChild(slot);
    });

    container.appendChild(insertBar(nodes, nodes.length));

    if (!nodes.length) {
      container.appendChild(h('button', {
        class: 'mini-btn', text: '+ أول تلامس في الرنق',
        onclick: function () { nodes.push(makeContact()); changed(); renderEditor(); }
      }));
    }
  }

  /* ===== نافذة معاملات البلوك ===== */
  var dlgState = null;

  function operandFields(out) {
    var k = out.kind;
    if (k === 'TON' || k === 'TOF' || k === 'RTO') return [
      { key: 'addr', label: 'عنوان المؤقت', type: 'text', value: out.addr, options: ['T1', 'T2', 'T3', 'T4'], hint: 'T1 إلى T4' },
      { key: 'preset', label: 'الزمن المطلوب', unit: 'ث', type: 'number', min: 0.1, max: 3600, value: (out.preset || 3000) / 1000, hint: 'من ٠.١ إلى ٣٦٠٠ ثانية' }
    ];
    if (k === 'CTU' || k === 'CTD') return [
      { key: 'addr', label: 'عنوان العداد', type: 'text', value: out.addr, options: ['C1', 'C2', 'C3'], hint: 'C1 إلى C3' },
      { key: 'preset', label: 'العدد المطلوب', unit: 'عدّة', type: 'number', min: 1, max: 9999, value: out.preset || 5, hint: 'من ١ إلى ٩٩٩٩' }
    ];
    if (k === 'PID') return [
      { key: 'addr', label: 'مخرج التحكم', type: 'text', value: out.addr, hint: 'MW0 إلى MW15' },
      { key: 'pv', label: 'القياس PV', type: 'text', value: out.pv || 'MW10', hint: 'MW أو رقم' },
      { key: 'sp', label: 'نقطة الضبط SP', type: 'text', value: out.sp || 'MW13', hint: 'MW أو رقم' },
      { key: 'kp', label: 'الكسب KP', type: 'number', min: 0, max: 100, step: 0.01, value: out.kp == null ? 0.9 : out.kp },
      { key: 'ki', label: 'التكامل KI', type: 'number', min: 0, max: 100, step: 0.01, value: out.ki == null ? 0.4 : out.ki },
      { key: 'kd', label: 'التفاضل KD', type: 'number', min: 0, max: 100, step: 0.01, value: out.kd || 0 },
      { key: 'min', label: 'أقل مخرج', type: 'number', min: -100000, max: 100000, value: out.min == null ? 0 : out.min },
      { key: 'max', label: 'أكبر مخرج', type: 'number', min: -100000, max: 100000, value: out.max == null ? 100 : out.max },
      { key: 'man', label: 'بت الوضع اليدوي', type: 'text', value: out.man || '', hint: 'M أو I — فاضي = تلقائي دايمًا' },
      { key: 'manVal', label: 'كلمة المخرج اليدوي', type: 'text', value: out.manVal || '', hint: 'MW — المخرج في الوضع اليدوي' }
    ];
    if (k === 'CTUD') return [
      { key: 'addr', label: 'عنوان العداد', type: 'text', value: out.addr, options: ['C1', 'C2', 'C3'], hint: 'C1 إلى C3' },
      { key: 'preset', label: 'الحد', unit: 'عدّة', type: 'number', min: 1, max: 9999, value: out.preset || 5 },
      { key: 'b', label: 'مدخل العدّ النازل', type: 'text', value: out.b || 'I0.1', hint: 'بت (M أو I أو Q) — العدّ الطالع هو شرط الرنق' }
    ];
    if (k === 'BSL' || k === 'BSR') return [
      { key: 'addr', label: 'كلمة السجل', type: 'text', value: out.addr, hint: 'MW0 إلى MW15' },
      { key: 'a', label: 'عدد البتات', type: 'number', min: 1, max: 15, value: out.a == null ? 1 : Number(out.a) },
      { key: 'c', label: 'بت الدخول (اختياري)', type: 'text', value: out.c || '', hint: 'بت بيتحط في أول السجل' }
    ];
    if ((Plc.REAL_KINDS || []).indexOf(k) !== -1) {
      var rf = [{ key: 'addr', label: 'مكان الناتج (MD)', type: 'text', value: out.addr, hint: 'MD0 إلى MD63' },
                { key: 'a', label: 'المعامل الأول', type: 'text', value: out.a == null ? 'MD0' : String(out.a), hint: 'MD أو MW أو رقم عشري' }];
      if (k !== 'RMOV') rf.push({ key: 'b', label: 'المعامل الثاني', type: 'text', value: out.b == null ? '1.0' : String(out.b) });
      return rf;
    }
    if (Plc.MATH_KINDS.indexOf(k) !== -1) {
      var f = [{ key: 'addr', label: 'مكان الناتج', type: 'text', value: out.addr, hint: 'MW0 إلى MW15' }];
      f.push({ key: 'a', label: 'المعامل الأول', type: 'text', value: out.a == null ? 'MW10' : String(out.a) });
      if (k !== 'MOV') f.push({ key: 'b', label: 'المعامل الثاني', type: 'text', value: out.b == null ? '1' : String(out.b) });
      return f;
    }
    return [{ key: 'addr', label: 'العنوان', type: 'text', value: out.addr, hint: 'Q0.0 أو M0.0' }];
  }

  function openOperandDialog(rung, afterApply) {
    if (!rung || !rung.out) return;
    var out = rung.out;
    var fields = operandFields(out);
    var body = $('#opdlg-body');
    var title = $('#opdlg-title');
    if (!body) return;
    title.textContent = 'معاملات ' + out.kind + ' — ' + (rung.comment || 'بلوك');
    body.innerHTML = '';
    var inputs = {};
    var errs = {};
    fields.forEach(function (f) {
      var wrap = h('div', { class: 'dlg-row' });
      var lab = h('label', { class: 'dlg-lab', text: f.label + (f.unit ? ' (' + f.unit + ')' : '') });
      var inp;
      if (f.options) {
        inp = h('input', { class: 'input', dir: 'ltr', list: 'addr-list', value: String(f.value) });
      } else {
        inp = h('input', { class: 'input', dir: 'ltr', type: f.type || 'text', value: String(f.value) });
        if (f.min != null) inp.setAttribute('min', String(f.min));
        if (f.max != null) inp.setAttribute('max', String(f.max));
        if (f.step != null) inp.setAttribute('step', String(f.step));
      }
      var err = h('span', { class: 'dlg-err', text: '' });
      wrap.appendChild(lab);
      wrap.appendChild(inp);
      if (f.hint) wrap.appendChild(h('span', { class: 'dlg-hint', text: f.hint }));
      wrap.appendChild(err);
      body.appendChild(wrap);
      inputs[f.key] = inp;
      errs[f.key] = err;
    });
    if (out.kind === 'PID' && window.PlcAutotune && window.PlcSim) {
      var atRow = h('div', { class: 'dlg-at' });
      var atBtn = h('button', { class: 'btn btn-sm', type: 'button', text: 'ضبط تلقائي (Relay + ZN)' });
      var atOut = h('span', { class: 'dlg-hint', text: 'بيشغّل الحلقة بريلاي على المعدة الحقيقية ويقيس Ku وTu، وبعدين يحسب Kp/Ki/Kd.' });
      atBtn.addEventListener('click', function () {
        atBtn.disabled = true;
        atOut.textContent = 'بيشتغل…';
        setTimeout(function () {
          try {
            var prog = compileProgram(state.program);
            var r = window.PlcAutotune.tune(prog, window.PlcSim.createSim, { totalMs: 150000 });
            if (!r.ok) {
              // مفيش قياس = مفيش تغيير: بنقولها صريح ومابنلمسش الأرقام
              atOut.textContent = 'مقدرتش أقيس الحلقة — ماغيّرتش أي أرقام. السبب: ' + r.error;
              atBtn.disabled = false;
              return;
            }
            out.kp = r.kp; out.ki = r.ki; out.kd = r.kd;
            if (inputs.kp) inputs.kp.value = String(r.kp);
            if (inputs.ki) inputs.ki.value = String(r.ki);
            if (inputs.kd) inputs.kd.value = String(r.kd);
            var tuned = JSON.parse(JSON.stringify(state.program));
            window.PlcAutotune.apply(tuned, r);
            var v = window.PlcAutotune.verifyLoop(tuned, window.PlcSim.createSim, { totalMs: 90000, spTarget: r.spTarget });
            var head = r.method === 'relay (Ziegler–Nichols)'
              ? ('Ku=' + r.ku.toFixed(1) + ' · Tu=' + r.tu.toFixed(2) + 'ث')
              : ('خطوة: K=' + r.k + ' · τ=' + r.tau + 'ث · θ=' + r.theta + 'ث');
            atOut.textContent = head + ' · Kp=' + r.kp + ' · Ki=' + r.ki + ' · Kd=' + r.kd +
              ' — بعد التطبيق: PV=' + v.pvFinal + ' عند SP=' + v.sp +
              (v.ok ? ' (ثابت جوه ±' + Math.round(v.maxDev) + ')' : ' (لسه مش مستقر)') +
              (r.fallbackFrom ? ' — الريلاي ماقاسش، استخدمت اختبار الخطوة (IMC)' : '');
            changed();
          } catch (e) { atOut.textContent = 'خطأ: ' + e.message; }
          atBtn.disabled = false;
        }, 30);
      });
      atRow.appendChild(atOut);
      atRow.appendChild(atBtn);
      body.appendChild(atRow);
    }

    var tdesc = (state.program.tagDesc || {})[String(out.addr || '').toUpperCase()] || '';
    body.appendChild(h('div', { class: 'dlg-hint', text: 'وصف الوسم: ' + (tdesc || '—') }));
    body.appendChild(h('div', { class: 'dlg-hint', text: 'التعليق: ' + (rung.comment || '—') }));

    function collect() {
      var vals = {}, bad = false;
      fields.forEach(function (f) {
        var raw = inputs[f.key].value.trim();
        var e = errs[f.key];
        e.textContent = '';
        inputs[f.key].classList.remove('bad');
        if (f.type === 'number') {
          var n = parseFloat(raw);
          if (isNaN(n)) { e.textContent = 'لازم رقم'; inputs[f.key].classList.add('bad'); bad = true; return; }
          if (f.min != null && n < f.min) { e.textContent = 'أقل من ' + f.min; inputs[f.key].classList.add('bad'); bad = true; return; }
          if (f.max != null && n > f.max) { e.textContent = 'أكبر من ' + f.max; inputs[f.key].classList.add('bad'); bad = true; return; }
          vals[f.key] = n;
        } else {
          var up = raw.toUpperCase();
          if (!up) { e.textContent = 'فاضي'; inputs[f.key].classList.add('bad'); bad = true; return; }
          vals[f.key] = up;
        }
      });
      return { vals: vals, bad: bad };
    }

    dlgState = { rung: rung, afterApply: afterApply };
    var back = $('#opdlg');
    back.hidden = false;
    var okBtn = $('#opdlg-ok'), cancelBtn = $('#opdlg-cancel'), xBtn = $('#opdlg-x');
    function close() { back.hidden = true; dlgState = null; }
    okBtn.onclick = function () {
      var r = collect();
      if (r.bad) return;
      var v = r.vals;
      if (v.addr) {
        var want = null, msg = '';
        if (out.kind === 'TON' || out.kind === 'TOF' || out.kind === 'RTO' || out.kind === 'RTR') { want = /^T[1-4]$/; msg = 'المؤقت لازم يكون T1 إلى T4'; }
        else if (out.kind === 'CTU' || out.kind === 'CTD') { want = /^C[1-3]$/; msg = 'العداد لازم يكون C1 إلى C3'; }
        else if (out.kind === 'RES') { want = /^(C[1-3]|T[1-4]|M[0-3]|Q[0-3]\.[0-7])$/; msg = 'التصفير بيتكتب على C أو T أو M أو Q'; }
        else if (out.kind === 'PID' || Plc.MATH_KINDS.indexOf(out.kind) !== -1) { want = /^MW(1[0-5]|[0-9])$/; msg = 'ناتج الحساب أو PID لازم يكون MW0 إلى MW15'; }
        else { want = /^(Q|M)[0-3]\.[0-7]$/; msg = 'الملف بيتكتب على Q أو M (مثال Q0.1)'; }
        if (want && !want.test(v.addr)) {
          if (inputs.addr) inputs.addr.classList.add('bad');
          if (errs.addr) errs.addr.textContent = msg;
          return;
        }
      }
      Object.keys(v).forEach(function (k) {
        if (k === 'preset') {
          out.preset = (out.kind === 'CTU' || out.kind === 'CTD') ? Math.round(v[k]) : Math.round(v[k] * 1000);
        } else if (k === 'a' || k === 'b') {
          out[k] = /^-?[0-9]+$/.test(v[k]) ? parseInt(v[k], 10) : v[k];
        } else {
          out[k] = v[k];
        }
      });
      close();
      changed();
      renderEditor();
      if (afterApply) afterApply();
      toast('اتطبق على ' + out.kind);
    };
    cancelBtn.onclick = function () { close(); if (afterApply) afterApply(); toast('اتلغى', true); };
    xBtn.onclick = cancelBtn.onclick;
  }

  function buildOutRow(rung) {
    var row = h('div', { class: 'out-row' });
    row.addEventListener('click', function (e) {
      if (e.target && /INPUT|SELECT|BUTTON|TEXTAREA/.test(e.target.tagName)) return;
      selectEl({ out: true, rung: rung, el: row });
    });
    row.addEventListener('dblclick', function (e) {
      if (e.target && /INPUT|SELECT|BUTTON|TEXTAREA/.test(e.target.tagName)) return;
      openOperandDialog(rung);
    });
    var kinds = [['coil', 'ملف ( )'], ['set', 'SET'], ['reset', 'RESET'], ['TON', 'مؤقت TON'], ['TOF', 'مؤقت TOF'], ['RTO', 'مؤقت حافظ RTO'], ['RTR', 'تصفير RTO'], ['CTU', 'عداد CTU'], ['CTD', 'عداد تنازلي CTD'], ['CTUD', 'عداد طالع/نازل CTUD'], ['RES', 'تصفير RES'], ['ONS', 'نبضة صاعدة R_TRIG (ONS)'], ['OSF', 'نبضة هبوط F_TRIG (OSF)'],
      ['BSL', 'إزاحة سجل شمال BSL'], ['BSR', 'إزاحة سجل يمين BSR'],
      ['RMOV', 'نقل عائم RMOV'], ['RADD', 'جمع عائم RADD'], ['RSUB', 'طرح عائم RSUB'], ['RMUL', 'ضرب عائم RMUL'], ['RDIV', 'قسمة عائمة RDIV'],
      ['MOV', 'إسناد MOV'], ['ADD', 'جمع ADD'], ['SUB', 'طرح SUB'], ['MUL', 'ضرب MUL'], ['DIV', 'قسمة DIV'],
      ['MOD', 'باقي MOD'], ['NEG', 'سالب NEG'], ['ABS', 'مطلق ABS'], ['SQRT', 'جذر SQRT'],
      ['SHL', 'إزاحة شمال SHL'], ['SHR', 'إزاحة يمين SHR'], ['ROL', 'دوران شمال ROL'], ['ROR', 'دوران يمين ROR'],
      ['WAND', 'و منطقي AND'], ['WOR', 'أو منطقي OR'], ['WXOR', 'XOR منطقي'], ['MASK', 'قناع MASK'],
      ['SCALE', 'تحويل إشارة SCALE'], ['PID', 'PID — حلقة تحكم']];
    var ksel = h('select', {
      onchange: function () {
        var k = ksel.value;
        rung.out = { id: Plc.newId('o'), kind: k, addr: defaultAddr(k), preset: k === 'TON' || k === 'TOF' ? 3000 : k === 'CTU' ? 5 : undefined };
        if (k === 'PID') { rung.out.pv = 'MW10'; rung.out.sp = 'MW13'; rung.out.kp = 0.9; rung.out.ki = 0.4; rung.out.kd = 0; rung.out.min = 0; rung.out.max = 100; }
        var blocky = ['TON', 'TOF', 'RTO', 'CTU', 'CTD', 'CTUD', 'PID', 'BSL', 'BSR'].indexOf(k) !== -1 || Plc.MATH_KINDS.indexOf(k) !== -1 || (Plc.REAL_KINDS || []).indexOf(k) !== -1;
        changed(); renderEditor();
        if (blocky) openOperandDialog(rung);
      }
    });
    ksel.innerHTML = kinds.map(function (k) {
      return '<option value="' + k[0] + '"' + (k[0] === rung.out.kind ? ' selected' : '') + '>' + k[1] + '</option>';
    }).join('');

    var list = rung.out.kind === 'TON' || rung.out.kind === 'TOF' || rung.out.kind === 'RTO' || rung.out.kind === 'RTR' ? TIMER_ADDRS
      : (rung.out.kind === 'CTU' || rung.out.kind === 'CTD' || rung.out.kind === 'CTUD') ? COUNTER_ADDRS
      : (rung.out.kind === 'RES' || rung.out.kind === 'RTR') ? RES_ADDRS
      : (Plc.MATH_KINDS.indexOf(rung.out.kind) !== -1 || rung.out.kind === 'PID') ? WORD_ADDRS : BIT_ADDRS;

    var asel = addrInput(rung.out.addr, true, function (v) {
      rung.out.addr = v;
      changed(); renderEditor();
    });

    row.appendChild(h('span', { class: 'lbl', text: 'المخرج' }));
    row.appendChild(ksel);
    row.appendChild(asel);

    var isBlockKind = ['TON', 'TOF', 'RTO', 'RTR', 'CTU', 'CTD', 'CTUD', 'PID', 'BSL', 'BSR'].indexOf(rung.out.kind) !== -1 || Plc.MATH_KINDS.indexOf(rung.out.kind) !== -1 || (Plc.REAL_KINDS || []).indexOf(rung.out.kind) !== -1;
    if (isBlockKind) {
      row.appendChild(h('button', {
        class: 'mini-btn dlg-open', type: 'button', text: 'المعاملات',
        onclick: function () { openOperandDialog(rung); }
      }));
    }
    if (!isBlockKind && (rung.out.kind === 'TON' || rung.out.kind === 'TOF' || rung.out.kind === 'RTO' || rung.out.kind === 'CTU' || rung.out.kind === 'CTD')) {
      var isTimer = rung.out.kind !== 'CTU' && rung.out.kind !== 'CTD';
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

    if (!isBlockKind && Plc.MATH_KINDS.indexOf(rung.out.kind) !== -1) {
      row.appendChild(h('span', { class: 'lbl', text: rung.out.kind === 'MOV' ? 'من' : 'أ' }));
      row.appendChild(operandInput(rung.out, 'a'));
      if (rung.out.kind !== 'MOV') {
        row.appendChild(h('span', { class: 'lbl', text: 'ب' }));
        row.appendChild(operandInput(rung.out, 'b'));
      }
    }

    if (!isBlockKind && rung.out.kind === 'PID') {
      [['PV', 'pv', 'MW10'], ['SP', 'sp', 'MW13']].forEach(function (f) {
        row.appendChild(h('span', { class: 'lbl', text: f[0] }));
        var oi = h('input', {
          class: 'input op-in', list: 'operand-list', dir: 'ltr', placeholder: f[2],
          value: rung.out[f[1]] == null ? f[2] : String(rung.out[f[1]]),
          onchange: function () {
            var v = oi.value.trim();
            rung.out[f[1]] = /^-?\d+$/.test(v) ? parseInt(v, 10) : v.toUpperCase();
            changed();
          }
        });
        row.appendChild(oi);
      });
      [['KP', 'kp', 0.9], ['KI', 'ki', 0.4], ['KD', 'kd', 0], ['MIN', 'min', 0], ['MAX', 'max', 100]].forEach(function (f) {
        row.appendChild(h('span', { class: 'lbl', text: f[0] }));
        var ni = h('input', {
          type: 'number', step: '0.01', class: 'input num-in',
          value: rung.out[f[1]] == null ? String(f[2]) : String(rung.out[f[1]]),
          onchange: function () {
            var v = parseFloat(ni.value);
            rung.out[f[1]] = isNaN(v) ? f[2] : v;
            changed();
          }
        });
        row.appendChild(ni);
      });
    }
    return row;
  }

  function operandInput(node, key) {
    var inp = h('input', {
      class: 'input op-in',
      value: node[key] == null ? '' : String(node[key]),
      list: 'operand-list',
      placeholder: 'MW0',
      dir: 'ltr',
      onchange: function () {
        var v = inp.value.trim();
        node[key] = /^-?\d+$/.test(v) ? parseInt(v, 10) : v.toUpperCase();
        changed();
      }
    });
    return inp;
  }

  function makeCompare() {
    return { id: Plc.newId('k'), kind: 'compare', a: 'MW0', op: '>=', b: 0 };
  }

  function compareRow(node, onDelete) {
    var row = h('div', { class: 'contact-row cmp-row' });
    var summary = h('span', { class: 'cmp-sum', dir: 'ltr', text: String(node.a) + ' ' + node.op + ' ' + String(node.b) });
    row.appendChild(h('span', { class: 'lbl', text: 'لو' }));
    row.appendChild(summary);
    row.appendChild(h('button', {
      class: 'mini-btn dlg-open', type: 'button', text: 'المعاملات',
      onclick: function () { openCompareDialog(node); }
    }));
    row.appendChild(h('button', { class: 'icon-btn danger', text: '✕', title: 'حذف', onclick: onDelete }));
    row.addEventListener('dblclick', function (e) {
      if (e.target && /INPUT|SELECT|BUTTON|TEXTAREA/.test(e.target.tagName)) return;
      openCompareDialog(node);
    });
    return row;
  }

  function openCompareDialog(node) {
    var body = $('#opdlg-body');
    var title = $('#opdlg-title');
    if (!body) return;
    title.textContent = 'معاملات المقارنة';
    body.innerHTML = '';
    var wrapA = h('div', { class: 'dlg-row' });
    wrapA.appendChild(h('label', { class: 'dlg-lab', text: 'المعامل الأول' }));
    var aIn = h('input', { class: 'input', dir: 'ltr', value: String(node.a == null ? 'MW0' : node.a) });
    wrapA.appendChild(aIn);
    wrapA.appendChild(h('span', { class: 'dlg-hint', text: 'MW0 إلى MW15 أو رقم' }));
    var eA = h('span', { class: 'dlg-err', text: '' });
    wrapA.appendChild(eA);
    body.appendChild(wrapA);
    var wrapOp = h('div', { class: 'dlg-row' });
    wrapOp.appendChild(h('label', { class: 'dlg-lab', text: 'المقارنة' }));
    var opSel = h('select', { class: 'input' });
    opSel.innerHTML = ['==', '<>', '>', '>=', '<', '<='].map(function (o) {
      return '<option value="' + o + '"' + (o === node.op ? ' selected' : '') + '>' + o + '</option>';
    }).join('');
    wrapOp.appendChild(opSel);
    body.appendChild(wrapOp);
    var wrapB = h('div', { class: 'dlg-row' });
    wrapB.appendChild(h('label', { class: 'dlg-lab', text: 'المعامل الثاني' }));
    var bIn = h('input', { class: 'input', dir: 'ltr', value: String(node.b == null ? 0 : node.b) });
    wrapB.appendChild(bIn);
    wrapB.appendChild(h('span', { class: 'dlg-hint', text: 'MW0 إلى MW15 أو رقم' }));
    var eB = h('span', { class: 'dlg-err', text: '' });
    wrapB.appendChild(eB);
    body.appendChild(wrapB);
    var back = $('#opdlg');
    back.hidden = false;
    function close() { back.hidden = true; }
    $('#opdlg-ok').onclick = function () {
      var a = aIn.value.trim().toUpperCase(), b = bIn.value.trim().toUpperCase();
      var okOperand = /^(MW(1[0-5]|[0-9])|-?[0-9]+)$/;
      var bad = false;
      eA.textContent = ''; eB.textContent = '';
      if (!a) { eA.textContent = 'فاضي'; bad = true; }
      else if (!okOperand.test(a)) { eA.textContent = 'لازم MW0..MW15 أو رقم'; bad = true; }
      if (!b) { eB.textContent = 'فاضي'; bad = true; }
      else if (!okOperand.test(b)) { eB.textContent = 'لازم MW0..MW15 أو رقم'; bad = true; }
      if (bad) return;
      node.a = /^-?[0-9]+$/.test(a) ? parseInt(a, 10) : a;
      node.b = /^-?[0-9]+$/.test(b) ? parseInt(b, 10) : b;
      node.op = opSel.value;
      close();
      changed(); renderEditor();
      toast('المقارنة اتطبتقت');
    };
    $('#opdlg-cancel').onclick = close;
    $('#opdlg-x').onclick = close;
  }

  function defaultAddr(kind) {
    if (kind === 'PID') return 'MW12';
    if (Plc.MATH_KINDS.indexOf(kind) !== -1) return 'MW10';
    if (kind === 'TON' || kind === 'TOF' || kind === 'RTO' || kind === 'RTR') return 'T1';
    if (kind === 'ONS' || kind === 'OSF') return 'M0';
    if (kind === 'CTU' || kind === 'CTD' || kind === 'CTUD') return 'C1';
    if (Plc.REAL_KINDS && Plc.REAL_KINDS.indexOf(kind) !== -1) return 'MD0';
    if (kind === 'BSL' || kind === 'BSR') return 'MW0';
    if (kind === 'RES') return 'C1';
    return 'Q0.0';
  }

  // وضع المحرر: سلم ولا Structured Text

  // عرض الكود مع معالجة الاتجاه: كل سطر أساسه LTR، وأي مقطع عربي بيتحاط في
  // عوازل اتجاهية (LRI…PDI) عشان يترسم صح جوه محرر لاتيني.
  var AR_RUN = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]+(?:[\s،؛؟!.,:()\-]*[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]+)*/g;

  var stErrLines = [];

  function stSyncScroll() {
    var ta = $('#ed-st-code'), view = $('#ed-st-view'), gut = $('#ed-st-gutter');
    if (!ta) return;
    if (view) { view.scrollTop = ta.scrollTop; view.scrollLeft = ta.scrollLeft; }
    if (gut) gut.scrollTop = ta.scrollTop;
  }

  function markStErrors() {
    var view = $('#ed-st-view');
    if (!view) return;
    var set = {};
    stErrLines.forEach(function (n) { set[n] = 1; });
    Array.prototype.forEach.call(view.querySelectorAll('.cl'), function (el) {
      var n = parseInt(el.getAttribute('data-line'), 10);
      if (set[n]) el.classList.add('cl-err'); else el.classList.remove('cl-err');
    });
  }

  function renderCodeView() {
    var ta = $('#ed-st-code'), view = $('#ed-st-view'), gut = $('#ed-st-gutter');
    if (!ta || !view) return;
    var code = ta.value;
    if (typeof PlcST !== 'undefined' && PlcST.highlight) {
      view.innerHTML = PlcST.highlight(code);
    } else {
      view.innerHTML = code.split('\n').map(function (line, idx) {
        var esc = line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        esc = esc.replace(AR_RUN, function (m) { return '\u2066' + m + '\u2069'; });
        return '<span class="cl" data-line="' + (idx + 1) + '"><span dir="ltr">' + esc + '</span></span>';
      }).join('\n');
    }
    // الطول بيتظبط على صندوق الكتابة نفسه، عشان مايفضلش شريط زيادة تحت المحرر
    var boxH = ta.offsetHeight + 'px';
    view.style.height = boxH;
    if (gut) gut.style.height = boxH;
    if (gut) {
      var n = code.split('\n').length;
      var nums = [];
      for (var k = 1; k <= n; k++) nums.push(k);
      gut.textContent = nums.join('\n');
    }
    stSyncScroll();
    markStErrors();
    markGutterErrors();
  }

  // روح لسطر معيّن في المحرر وحدد مكان الخطأ
  function stGotoLine(line, col) {
    var ta = $('#ed-st-code');
    if (!ta) return;
    var lines = ta.value.split('\n');
    var target = Math.max(1, Math.min(line || 1, lines.length));
    var start = 0;
    for (var i = 0; i < target - 1; i++) start += lines[i].length + 1;
    var pos = start + Math.max(0, (col || 1) - 1);
    ta.focus();
    ta.setSelectionRange(pos, pos + 1);
    var lh = parseFloat(getComputedStyle(ta).lineHeight) || 22;
    ta.scrollTop = Math.max(0, (target - 3) * lh);
    stSyncScroll();
  }

  function markGutterErrors() {
    var gut = $('#ed-st-gutter');
    if (!gut) return;
    var set = {};
    stErrLines.forEach(function (n) { set[n] = 1; });
    gut.innerHTML = gut.textContent.split('\n').map(function (num, i) {
      return set[i + 1] ? '<span class="gut-err">' + num + '</span>' : num;
    }).join('\n');
  }

  // لوحة القوالب: كل قالب معروض هنا لازم يترجم فعلًا (test/st-templates.test.js)
  function stInsert(code) {
    var ta = $('#ed-st-code');
    if (!ta) return;
    var a = ta.selectionStart, b = ta.selectionEnd;
    var before = ta.value.slice(0, a), after = ta.value.slice(b);
    var pad = before.length && !/\n$/.test(before) ? '\n' : '';
    ta.value = before + pad + code + after;
    ta.selectionStart = ta.selectionEnd = a + pad.length + code.length;
    renderCodeView();
    applyST(ta.value, { silent: false });
    ta.focus();
  }

  function renderSTHelp() {
    var grid = $('#ed-st-help-grid');
    if (!grid || typeof PlcST === 'undefined' || !PlcST.TEMPLATES) return;
    grid.innerHTML = '';
    PlcST.TEMPLATES.forEach(function (t) {
      grid.appendChild(h('div', { class: 'tpl' }, [
        h('div', { class: 'tpl-txt' }, [
          h('div', { class: 'tpl-title', text: t.title }),
          h('div', { class: 'tpl-note', text: t.note })
        ]),
        h('button', { class: 'tpl-ins', type: 'button', text: 'أدرج', onclick: function () { stInsert(t.code); } })
      ]));
    });
  }

  // إكمال العناوين والكلمات: بيقترح على حسب الكلمة اللي تحت المؤشر
  function stSuggest() {
    var box = $('#ed-st-suggest'), ta = $('#ed-st-code');
    if (!box || !ta) return;
    var upto = ta.value.slice(0, ta.selectionStart);
    var m = /[A-Za-z_][A-Za-z0-9_.]*$/.exec(upto);
    box.innerHTML = '';
    if (!m || m[0].length < 1) { box.hidden = true; return; }
    var pre = m[0].toUpperCase();
    var cands = [];
    var dl = $('#addr-list');
    if (dl) {
      Array.prototype.forEach.call(dl.options, function (o) {
        var v = String(o.value || '').toUpperCase();
        if (v && v.indexOf(pre) === 0 && v !== pre) cands.push(v);
      });
    }
    Object.keys(PlcST && PlcST.KW ? PlcST.KW : {}).forEach(function (k) {
      if (k.indexOf(pre) === 0 && k !== pre) cands.push(k);
    });
    cands = cands.filter(function (v, idx) { return cands.indexOf(v) === idx; }).slice(0, 8);
    if (!cands.length) { box.hidden = true; return; }
    var hint = h('span', { class: 'sg-hint', text: 'إكمال (Tab)' });
    box.appendChild(hint);
    cands.forEach(function (cand) {
      box.appendChild(h('button', {
        class: 'sg', type: 'button', text: cand,
        onclick: function () { stApplySuggestion(cand); }
      }));
    });
    box.hidden = false;
  }

  function stApplySuggestion(word) {
    var ta = $('#ed-st-code');
    if (!ta) return;
    var a = ta.selectionStart, upto = ta.value.slice(0, a);
    var m = /[A-Za-z_][A-Za-z0-9_.]*$/.exec(upto);
    if (!m) return;
    var start = a - m[0].length;
    ta.value = ta.value.slice(0, start) + word + ta.value.slice(a);
    ta.selectionStart = ta.selectionEnd = start + word.length;
    var box = $('#ed-st-suggest');
    if (box) box.hidden = true;
    renderCodeView();
    applyST(ta.value, { silent: true });
    ta.focus();
  }

  function editorMode() {
    if (state.editorMode) return state.editorMode;
    if (state.program && state.program.lang === 'FBD') return 'fbd';
    if (state.program && state.program.lang === 'SFC') return 'sfc';
    if (state.program && state.program.lang === 'IL') return 'il';
    return (state.program && state.program.st) ? 'st' : 'ladder';
  }

  // واجهة صغيرة للوحدات الخارجية (POUs) — بدون كشف الحالة الداخلية
  window.PlcAppApi = {
    program: function () { return state.program; },
    reload: function () { try { Plc.indexNodes(state.program); rt.load(compileProgram(state.program)); } catch (e) {} },
    save: function () { return saveStore(); },
    pouEnter: function (id) { return pouEnter(id); },
    pouExit: function () { return pouExit(); },
    pouBody: function () { return pouBody ? { name: pouBody.pou.name, rungs: state.program.rungs.length } : null; },
    toast: toast
  };

  function compileProgram(p) {
    var c = clean(p);
    if (c.lang === 'FBD' && c.fbd && window.PlcFBD) {
      var res = window.PlcFBD.toLadder(c.fbd);
      c.rungs = res.rungs;
    }
    if (c.lang === 'SFC' && c.sfc && window.PlcSFC) {
      var sres = window.PlcSFC.toLadder(c.sfc);
      c.rungs = sres.rungs;
    }
    if (c.lang === 'IL' && window.PlcIL) {
      var ires = window.PlcIL.toLadder(c.il || '');
      c.rungs = ires.rungs;
    }
    // بلوكات POUs: بتتوسّع لرنقات عادية ورا رنقات البرنامج — نفس ماكينة التنفيذ
    if (window.PlcPou) {
      try {
        if (window.PlcPou.normalize) window.PlcPou.normalize(c);
        c.rungs = window.PlcPou.expandAll(c);
      } catch (e) { /* بلوك بايظ مايوقفش البرنامج */ }
    }
    return c;
  }

  function setEditorMode(mode) {
    state.editorMode = mode;
    renderEditor();
  }

  // ترجمة كود ST وتطبيقه على البرنامج الحالي — لو فيه أخطاء مابنغيّرش البرنامج الشغال
  function applyST(code, opts) {
    var errsBox = $('#ed-st-errors');
    var res = (typeof PlcST !== 'undefined') ? PlcST.compile(code) : { ok: false, errors: [{ line: 1, msg: 'مترجم ST مش محمّل' }] };
    stErrLines = (res.errors || []).map(function (e) { return e.line; });
    markStErrors();
    markGutterErrors();
    if (errsBox) {
      errsBox.innerHTML = '';
      if (!res.ok) {
        res.errors.slice(0, 8).forEach(function (e) {
          errsBox.appendChild(h('div', {
            class: 'st-err', text: 'سطر ' + e.line + ':' + (e.col || 1) + ' — ' + e.msg,
            title: 'دوس تروح للسطر ده',
            onclick: function () { stGotoLine(e.line, e.col); }
          }));
        });
      } else if (!opts || !opts.silent) {
        errsBox.appendChild(h('div', { class: 'st-ok', text: 'الكود سليم — بيتنفّذ مع دورة المسح.' }));
      }
    }
    if (res.ok) {
      state.program.st = code;
      state.program.lang = 'ST';
      if (opts && opts.reload) {
        rt.load(compileProgram(state.program));
        toast('اتطبّق على البرنامج');
      }
      saveStore();
    }
    return res;
  }

  /* ===== FBD ===== */
  function fbdProgram() {
    if (!state.program.fbd) state.program.fbd = { blocks: [] };
    return state.program.fbd;
  }

  function applyFBD() {
    var box = $('#ed-fbd-errors');
    var res = window.PlcFBD ? window.PlcFBD.toLadder(fbdProgram()) : { errors: ['محرك FBD مش محمّل'], rungs: [] };
    if (box) {
      box.innerHTML = '';
      if (res.errors.length) {
        res.errors.slice(0, 6).forEach(function (m) { box.appendChild(h('div', { class: 'st-err', text: m })); });
      }
    }
    state.program.lang = 'FBD';
    state.program.st = '';
    state.program.rungs = res.rungs;
    Plc.indexNodes(state.program);
    rt.load(compileProgram(state.program));
    saveStore();
  }

  // ===== Instruction List =====
  function applyIL(code, opts) {
    var box = $('#ed-il-errors');
    if (typeof window.PlcIL === 'undefined') return { ok: false, errors: [{ line: 1, msg: 'محوّل IL مش محمّل' }] };
    var res = window.PlcIL.toLadder(code);
    if (box) {
      box.innerHTML = '';
      if (res.errors.length) {
        res.errors.slice(0, 8).forEach(function (m) { box.appendChild(h('div', { class: 'st-err', text: m })); });
      } else if (!opts || !opts.silent) {
        box.appendChild(h('div', { class: 'st-ok', text: 'الـIL اتحوّل لـ' + res.rungs.length + ' رنق — بيتنفّذ مع دورة المسح.' }));
      }
    }
    if (!res.errors.length) {
      state.program.il = code;
      state.program.lang = 'IL';
      if (opts && opts.reload) { rt.load(compileProgram(state.program)); }
      saveStore();
    }
    return { ok: res.errors.length === 0, errors: res.errors, rungs: res.rungs.length };
  }

  function renderIL() {
    var ta = $('#ed-il-code'), view = $('#ed-il-view'), gut = $('#ed-il-gutter');
    if (!ta || !view) return;
    var code = ta.value;
    if (typeof window.PlcIL !== 'undefined' && window.PlcIL.highlightIL) {
      view.innerHTML = window.PlcIL.highlightIL(code);
    } else {
      view.innerHTML = code.split('\n').map(function (l, i) {
        var esc = l.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        return '<span class="cl" data-line="' + (i + 1) + '"><span class="tk-op">' + esc + '</span></span>';
      }).join('\n');
    }
    if (gut) {
      var n = code.split('\n').length, nums = [];
      for (var k = 1; k <= n; k++) nums.push(k);
      gut.textContent = nums.join('\n');
      gut.style.height = ta.offsetHeight + 'px';
    }
    view.style.height = ta.offsetHeight + 'px';
    view.scrollTop = ta.scrollTop; view.scrollLeft = ta.scrollLeft;
    if (gut) gut.scrollTop = ta.scrollTop;
  }

  function renderFBD() {
    var host = $('#fbd-blocks');
    if (!host) return;
    var prog = fbdProgram();
    host.innerHTML = '';
    if (!prog.blocks.length) {
      host.appendChild(h('p', { class: 'hint', text: 'مفيش بلوكات. ضيف بلوك من تحت، أو ابدأ من مثال: ' }));
      host.appendChild(h('button', {
        class: 'btn btn-ghost btn-sm', text: 'مثال تشغيل/إيقاف بقفل ذاتي', type: 'button',
        onclick: function () { state.program.fbd = window.PlcFBD.exampleStartStop(); applyFBD(); renderFBD(); }
      }));
      return;
    }
    prog.blocks.forEach(function (b, i) {
      var row = h('div', { class: 'fbd-block', dir: 'ltr' });
      var tsel = h('select', { class: 'input fbd-type' });
      tsel.innerHTML = Object.keys(window.PlcFBD.TYPES).map(function (k) {
        return '<option value="' + k + '"' + (k === b.type ? ' selected' : '') + '>' + window.PlcFBD.TYPES[k].label + '</option>';
      }).join('');
      tsel.addEventListener('change', function () { b.type = tsel.value; applyFBD(); renderFBD(); });
      row.appendChild(tsel);

      var inField = h('div', { class: 'fbd-field' });
      inField.appendChild(h('span', { class: 'fbd-lab', text: 'مدخل' }));
      var ins = h('input', { class: 'input fbd-ins', dir: 'ltr', value: (b.in || []).join(', '), placeholder: 'I0.0, M0.0' });
      ins.addEventListener('change', function () {
        b.in = ins.value.split(',').map(function (x) { return x.trim().toUpperCase(); }).filter(Boolean);
        applyFBD(); renderFBD();
      });
      inField.appendChild(ins);
      row.appendChild(inField);

      row.appendChild(h('span', { class: 'fbd-arrow', text: '→' }));

      var outField = h('div', { class: 'fbd-field' });
      outField.appendChild(h('span', { class: 'fbd-lab', text: 'مخرج' }));
      var out = h('input', { class: 'input fbd-out', dir: 'ltr', value: b.out || '', placeholder: 'Q0.1' });
      out.addEventListener('change', function () { b.out = out.value.trim().toUpperCase(); applyFBD(); renderFBD(); });
      outField.appendChild(out);
      row.appendChild(outField);

      if (b.type === 'TON' || b.type === 'TOF' || b.type === 'CTU') {
        var preField = h('div', { class: 'fbd-field' });
        preField.appendChild(h('span', { class: 'fbd-lab', text: b.type === 'CTU' ? 'العدد' : 'مللي ثانية' }));
        var pre = h('input', { class: 'input fbd-pre', type: 'number', min: '1', value: b.preset || (b.type === 'CTU' ? 5 : 1000) });
        pre.addEventListener('change', function () { b.preset = parseInt(pre.value, 10) || 1; applyFBD(); });
        preField.appendChild(pre);
        row.appendChild(preField);
      }

      row.appendChild(h('button', {
        class: 'icon-btn danger', text: '✕', title: 'حذف البلوك', type: 'button',
        onclick: function () { prog.blocks.splice(i, 1); applyFBD(); renderFBD(); }
      }));
      host.appendChild(row);
    });
  }

  /* ===== SFC ===== */
  function sfcProgram() {
    if (!state.program.sfc) {
      state.program.sfc = window.PlcSFC ? window.PlcSFC.empty()
        : { start: 'I0.0', steps: [{ id: 's1', name: 'الخطوة ١', bit: 'M10.0', initial: true, actions: [], next: '' }], transitions: [] };
    }
    if (!state.program.sfc.start) state.program.sfc.start = 'I0.0';
    return state.program.sfc;
  }

  function parseActions(str) {
    return String(str || '').split(',').map(function (x) {
      var t = x.trim().toUpperCase();
      if (!t) return null;
      var parts = t.split(':');
      return { addr: parts[0].trim(), type: (parts[1] || 'N').trim() };
    }).filter(Boolean);
  }

  function fmtActions(list) {
    return (list || []).map(function (a) { return a.addr + ':' + (a.type || 'N'); }).join(', ');
  }

  function sfcSync() {
    var prog = sfcProgram();
    prog.transitions = [];
    prog.steps.forEach(function (st, i) {
      st.initial = i === 0;
      if (i < prog.steps.length - 1) {
        prog.transitions.push({ id: 't' + (i + 1), cond: String(st.next || '').trim().toUpperCase() });
      }
    });
  }

  function applySFC() {
    var prog = sfcProgram();
    sfcSync();
    var box = $('#ed-sfc-errors');
    var res = window.PlcSFC ? window.PlcSFC.toLadder(prog) : { errors: ['محرك SFC مش محمّل'], rungs: [] };
    if (box) {
      box.innerHTML = '';
      res.errors.slice(0, 6).forEach(function (m) { box.appendChild(h('div', { class: 'st-err', text: m })); });
      if (!res.errors.length) box.appendChild(h('div', { class: 'st-ok', text: 'التسلسل سليم — ' + res.rungs.length + ' رنق بيتنفّذوا مع دورة المسح.' }));
    }
    state.program.lang = 'SFC';
    state.program.st = '';
    state.program.rungs = res.rungs;
    Plc.indexNodes(state.program);
    rt.load(compileProgram(state.program));
    saveStore();
  }

  function sfcField(label, value, placeholder, onchange, extra) {
    var box = h('div', { class: 'fbd-field' });
    box.appendChild(h('span', { class: 'fbd-lab', text: label }));
    var inp = h('input', Object.assign({ class: 'input', dir: 'ltr', value: value || '', placeholder: placeholder }, extra || {}));
    inp.addEventListener('change', function () { onchange(inp.value); });
    box.appendChild(inp);
    return box;
  }

  function renderSFC() {
    var host = $('#sfc-steps');
    if (!host) return;
    var prog = sfcProgram();
    host.innerHTML = '';
    prog.steps.forEach(function (st, i) {
      var row = h('div', { class: 'sfc-step', dir: 'ltr' });
      row.appendChild(h('span', { class: 'sfc-num', text: String(i + 1) }));

      row.appendChild(sfcField('بيت الخطوة', st.bit, 'M10.0', function (v) { st.bit = v.trim().toUpperCase(); applySFC(); renderSFC(); }));

      var nameBox = h('div', { class: 'fbd-field' });
      nameBox.appendChild(h('span', { class: 'fbd-lab', text: 'اسم الخطوة' }));
      var nameInp = h('input', { class: 'input sfc-name', value: st.name || '', placeholder: 'استنى أزازة' });
      nameInp.addEventListener('change', function () { st.name = nameInp.value; applySFC(); });
      nameBox.appendChild(nameInp);
      row.appendChild(nameBox);

      row.appendChild(sfcField('الأفعال', fmtActions(st.actions), 'Q0.1:N, Q0.0:S', function (v) { st.actions = parseActions(v); applySFC(); }));

      if (i < prog.steps.length - 1) {
        row.appendChild(sfcField('الانتقال للخطوة ' + (i + 2), st.next, 'I0.3', function (v) { st.next = v.trim().toUpperCase(); applySFC(); renderSFC(); }));
      } else {
        row.appendChild(h('span', { class: 'sfc-last', text: 'آخر خطوة' }));
      }

      row.appendChild(h('button', {
        class: 'icon-btn danger', text: '✕', title: 'حذف الخطوة', type: 'button',
        onclick: function () { prog.steps.splice(i, 1); applySFC(); renderSFC(); }
      }));
      host.appendChild(row);
    });

    if (!prog.steps.length) {
      host.appendChild(h('p', { class: 'hint', text: 'مفيش خطوات. ضيف خطوة، أو ابدأ من مثال: ' }));
      host.appendChild(h('button', {
        class: 'btn btn-ghost btn-sm', text: 'مثال تعبئة — ٣ خطوات', type: 'button',
        onclick: function () {
          state.program.sfc = window.PlcSFC.exampleFill();
          state.program.sfc.steps.forEach(function (st, i) { if (i < 2) st.next = state.program.sfc.transitions[i].cond; });
          applySFC(); renderSFC();
        }
      }));
    }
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
    fitDesc();
    var mode = editorMode();
    var ladderBtn = $('#ed-mode-ladder'), stBtn = $('#ed-mode-st'), fbdBtn = $('#ed-mode-fbd'), sfcBtn = $('#ed-mode-sfc'), ilBtn = $('#ed-mode-il');
    var stWrap = $('#ed-st-wrap'), fbdWrap = $('#ed-fbd-wrap'), sfcWrap = $('#ed-sfc-wrap'), rungsHost = $('#rungs-editor'), addRung = $('#btn-add-rung');
    if (sfcBtn) sfcBtn.classList.toggle('on', mode === 'sfc');
    if (ilBtn) ilBtn.classList.toggle('on', mode === 'il');
    var ilWrap = $('#ed-il-wrap');
    if (ilWrap) ilWrap.hidden = mode !== 'il';
    if (mode === 'il') {
      var ilc = $('#ed-il-code');
      if (ilc && ilc.value !== (state.program.il || '')) ilc.value = state.program.il || window.PlcIL.EXAMPLE;
      renderIL();
      if (ilc && !ilc._wired) {
        ilc._wired = 1;
        var it = null;
        ilc.addEventListener('input', function () {
          clearTimeout(it);
          var self = this;
          renderIL();
          it = setTimeout(function () { applyIL(self.value, { silent: true, reload: true }); }, 400);
        });
        ilc.addEventListener('scroll', function () { renderIL(); });
      }
      applyIL(ilc ? ilc.value : '', { silent: true, reload: true });
    }
    if (sfcWrap) sfcWrap.hidden = mode !== 'sfc';
    if (mode === 'sfc') renderSFC();
    if (ladderBtn) ladderBtn.classList.toggle('on', mode === 'ladder');
    if (stBtn) stBtn.classList.toggle('on', mode === 'st');
    if (fbdBtn) fbdBtn.classList.toggle('on', mode === 'fbd');
    if (stWrap) stWrap.hidden = mode !== 'st';
    if (fbdWrap) fbdWrap.hidden = mode !== 'fbd';
    if (rungsHost) rungsHost.hidden = mode !== 'ladder';
    if (addRung) addRung.hidden = mode !== 'ladder';
    if (mode === 'fbd') renderFBD();
    if (mode === 'st') {
      var code = $('#ed-st-code');
      if (code && code.value !== (state.program.st || '')) code.value = state.program.st || '';
      renderSTHelp();
      renderCodeView();
      if (code && !code._wired) {
        code._wired = 1;
        var timer = null;
        code.addEventListener('input', function () {
          clearTimeout(timer);
          var self = this;
          renderCodeView();
          timer = setTimeout(function () { applyST(self.value, { silent: true }); }, 500);
        });
        code.addEventListener('scroll', function () { stSyncScroll(); });
        code.addEventListener('keydown', function (e) {
          var sg = $('#ed-st-suggest');
          var hasSg = sg && !sg.hidden;
          if (e.key === 'Tab') {
            e.preventDefault();
            if (hasSg) { stApplySuggestion(sg.querySelector('.sg').textContent); return; }
            var t = this, a = t.selectionStart, b = t.selectionEnd;
            t.value = t.value.slice(0, a) + '  ' + t.value.slice(b);
            t.selectionStart = t.selectionEnd = a + 2;
            renderCodeView();
          }
          if (e.key === 'Escape' && hasSg) { sg.hidden = true; }
          if (e.key === 'Enter') {
            var pos = this.selectionStart;
            var lineStart = this.value.lastIndexOf('\n', pos - 1) + 1;
            var line = this.value.slice(lineStart, pos);
            var ind = (/^[ \t]*/.exec(line) || [''])[0];
            if (/\b(THEN|DO|ELSE|VAR|END_VAR)\s*$/i.test(line.trim()) || /\b(THEN|DO)\s*$/i.test(line)) ind += '  ';
            e.preventDefault();
            this.value = this.value.slice(0, pos) + '\n' + ind + this.value.slice(this.selectionEnd);
            this.selectionStart = this.selectionEnd = pos + 1 + ind.length;
            renderCodeView();
            clearTimeout(code._t2);
            code._t2 = setTimeout(function () { applyST(code.value, { silent: true }); }, 400);
          }
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            applyST(this.value, { reload: true });
          }
        });
        code.addEventListener('keyup', function (e) {
          if (e.key === 'Tab' || e.key === 'Enter' || e.key === 'Escape') return;
          stSuggest();
        });
        code.addEventListener('click', function () { stSuggest(); });
        code.addEventListener('blur', function () { var sg = $('#ed-st-suggest'); if (sg) sg.hidden = true; });
      }
      applyST(state.program.st || '', { silent: true });
    }

    var host = $('#rungs-editor');
    host.innerHTML = '';

    state.program.rungs.forEach(function (rung, idx) {
      var card = h('div', { class: 'rung-ed' });
      card.addEventListener('click', function (e) {
        if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
        if (e.target && e.target.closest && e.target.closest('.slot')) return;
        selRungIdx = idx;
        clearSel();
        $$('.rung-ed').forEach(function (c) { c.classList.remove('rung-sel'); });
        card.classList.add('rung-sel');
      });
      var cmt = h('input', {
        class: 'input', value: rung.comment || '', placeholder: 'تعليق على الرنق',
        oninput: function () { rung.comment = cmt.value; renderLadders(); saveStore(); }
      });
      var head = h('div', { class: 'rung-ed-head' }, [
        h('span', { class: 'rung-ed-num', text: String(idx + 1) }),
        cmt,
        h('button', {
          class: 'mini-btn', text: '↑', title: 'طلّع الرنق فوق',
          onclick: function () {
            if (idx === 0) return;
            var rs = state.program.rungs;
            var t = rs[idx - 1]; rs[idx - 1] = rs[idx]; rs[idx] = t;
            changed(); renderEditor();
          }
        }),
        h('button', {
          class: 'mini-btn', text: '↓', title: 'نزّل الرنق تحت',
          onclick: function () {
            var rs = state.program.rungs;
            if (idx >= rs.length - 1) return;
            var t = rs[idx + 1]; rs[idx + 1] = rs[idx]; rs[idx] = t;
            changed(); renderEditor();
          }
        }),
        h('button', {
          class: 'mini-btn', text: '＋ فوق', title: 'رنق جديد فوق ده',
          onclick: function () {
            state.program.rungs.splice(idx, 0, {
              id: Plc.newId('r'), comment: '', nodes: [makeContact()],
              out: { id: Plc.newId('o'), kind: 'coil', addr: 'Q0.0' }
            });
            changed(); renderEditor();
          }
        }),
        h('button', {
          class: 'mini-btn', text: '⧉', title: 'تكرار الرنق',
          onclick: function () {
            state.program.rungs.splice(idx + 1, 0, cloneRung(rung));
            changed(); renderEditor();
            toast('الرنق اتكرر');
          }
        }),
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

    renderTags();
    refreshAddrList();

    liveRefs.slice(refStart).forEach(function (r) { r._pv = true; });
    valueRefs.slice(valStart).forEach(function (r) { r._pv = true; });
  }

  function renderTags() {
    var host = $('#tags-editor');
    if (!host || !state.program) return;
    host.innerHTML = '';
    var addrs = collectAddrs(state.program).filter(function (a) { return a.kind !== 'word'; });
    if (!addrs.length) {
      host.appendChild(h('p', { class: 'hint', text: 'مفيش عناوين في البرنامج ده.' }));
      return;
    }
    addrs.forEach(function (item) {
      var key = String(item.addr).toUpperCase();
      var inp = h('input', {
        class: 'input tag-in',
        value: tagOf(state.program, key),
        placeholder: IO_NAMES[key] || item.addr,
        'data-addr': key,
        oninput: function () {
          state.program.tags = state.program.tags || {};
          var v = inp.value.trim();
          if (v) state.program.tags[key] = v; else delete state.program.tags[key];
          renderLadders();
          renderBits();
          saveStore();
        }
      });
      var desc = h('input', {
        class: 'input tag-desc',
        value: (state.program.tagDesc || {})[key] || '',
        placeholder: 'وصف الوسم (اختياري)',
        oninput: function () {
          state.program.tagDesc = state.program.tagDesc || {};
          var dv = desc.value.trim();
          if (dv) state.program.tagDesc[key] = dv; else delete state.program.tagDesc[key];
          renderLadders();
          saveStore();
        }
      });
      host.appendChild(h('div', { class: 'tag-row' }, [
        h('code', { class: 'tag-addr', text: key }),
        inp,
        desc
      ]));
    });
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
    $('#ed-desc').addEventListener('input', function () { fitDesc();
      state.program.desc = this.value;
      $('#ladder-desc').textContent = this.value;
      saveStore();
    });

    var ml = $('#ed-mode-ladder'), ms = $('#ed-mode-st'), mf = $('#ed-mode-fbd');
    if (mf) mf.addEventListener('click', function () {
      state.editorMode = 'fbd';
      if (!state.program.fbd) state.program.fbd = { blocks: [] };
      state.program.lang = 'FBD';
      applyFBD();
      renderEditor();
    });
    var msfc = $('#ed-mode-sfc');
    if (msfc) msfc.addEventListener('click', function () {
      state.editorMode = 'sfc';
      state.program.lang = 'SFC';
      state.program.st = '';
      sfcProgram();
      applySFC();
      renderEditor();
    });
    var sfcEx = $('#btn-sfc-example');
    if (sfcEx) sfcEx.addEventListener('click', function () {
      var prog = window.PlcSFC.exampleFill();
      prog.steps.forEach(function (st, i) { if (i < prog.transitions.length) st.next = prog.transitions[i].cond; });
      state.program.sfc = prog;
      state.program.lang = 'SFC';
      applySFC();
      renderSFC();
      toast('مثال التعبئة اتحمّل — دوس تشغيل في المشغّل');
    });
    var addStep = $('#btn-add-step');
    if (addStep) addStep.addEventListener('click', function () {
      var prog = sfcProgram();
      var n = prog.steps.length;
      prog.steps.push({ id: 's' + (n + 1), name: 'خطوة ' + (n + 1), bit: 'M1.' + n, actions: [], next: '' });
      applySFC(); renderSFC();
    });
    var addBlock = $('#btn-add-block');
    if (addBlock) addBlock.addEventListener('click', function () {
      fbdProgram().blocks.push({ id: 'b' + Date.now().toString(36), type: 'AND', in: ['I0.0', 'I0.1'], out: 'Q0.0' });
      applyFBD();
      renderFBD();
    });
    if (ml && !ml._w) { ml._w = 1; ml.addEventListener('click', function () { setEditorMode('ladder'); }); }
    if (ms && !ms._w) { ms._w = 1; ms.addEventListener('click', function () { setEditorMode('st'); }); }
    var mil = $('#ed-mode-il');
    if (mil && !mil._w) {
      mil._w = 1;
      mil.addEventListener('click', function () {
        if (!state.program.il) state.program.il = (window.PlcIL ? window.PlcIL.EXAMPLE : '');
        setEditorMode('il');
      });
    }
    var bil = $('#btn-il-example');
    if (bil && !bil._w) {
      bil._w = 1;
      bil.addEventListener('click', function () {
        var t = $('#ed-il-code');
        if (t) { t.value = window.PlcIL ? window.PlcIL.EXAMPLE : ''; renderIL(); applyIL(t.value, { reload: true }); }
      });
    }

    $$('.pal-btn').forEach(function (b) {
      b.addEventListener('click', function () { setPendingEl(b.getAttribute('data-el')); });
      b.addEventListener('pointerdown', function (e) {
        startPtrDrag({ type: 'el', elType: b.getAttribute('data-el') }, e);
      });
    });
    var bu = $('#btn-undo'), br = $('#btn-redo');
    if (bu) bu.addEventListener('click', undoEdit);
    if (br) br.addEventListener('click', redoEdit);
    blocksRender();
    if (!document._blkWired) {
      document._blkWired = 1;
      blocksLoad();
      var sb = $('#btn-save-block');
      if (sb) sb.addEventListener('click', blocksSaveCurrent);
      var bn = $('#block-name');
      if (bn) bn.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); blocksSaveCurrent(); } });
    }
    if (!document._histWired) {
      document._histWired = 1;
      document.addEventListener('keydown', function (e) {
        if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
        var k = e.key.toLowerCase();
        if (!(e.ctrlKey || e.metaKey)) return;
        if (k === 'z') { e.preventDefault(); if (e.shiftKey) redoEdit(); else undoEdit(); }
        else if (k === 'y') { e.preventDefault(); redoEdit(); }
        else if (k === 'c') {
          if (selEl && selEl.nodes && selEl.nodes[selEl.index]) {
            nodeClip = JSON.stringify(selEl.nodes[selEl.index]);
            rungClip = null;
            toast('العنصر اتنسخ');
          } else if (selRungIdx >= 0 && state.program.rungs[selRungIdx]) {
            rungClip = JSON.stringify(state.program.rungs[selRungIdx]);
            nodeClip = null;
            toast('الرنق اتنسخ');
          }
        } else if (k === 'v') {
          if (nodeClip) {
            e.preventDefault();
            var target = selEl && selEl.nodes ? selEl.nodes : (selRungIdx >= 0 ? state.program.rungs[selRungIdx].nodes : state.program.rungs[0].nodes);
            var atE = selEl && selEl.nodes ? selEl.index + 1 : target.length;
            target.splice(atE, 0, cloneNode(JSON.parse(nodeClip)));
            changed(); renderEditor();
            toast('العنصر اتلزق');
            return;
          }
          if (!rungClip) return;
          e.preventDefault();
          var copy = cloneRung(JSON.parse(rungClip));
          var at = selRungIdx >= 0 ? selRungIdx + 1 : state.program.rungs.length;
          state.program.rungs.splice(at, 0, copy);
          selRungIdx = at;
          changed(); renderEditor();
          toast('الرنق اتلزق');
        } else if (k === 'd') {
          e.preventDefault();
          if (selSet.length) {
            var gs = [];
            selSet.forEach(function (x) {
              if (!x.nodes || !x.nodes[x.index]) return;
              var g = gs.filter(function (gg) { return gg.nodes === x.nodes; })[0];
              if (!g) { g = { nodes: x.nodes, idx: [] }; gs.push(g); }
              g.idx.push(x.index);
            });
            gs.forEach(function (g) {
              g.idx.sort(function (a, b) { return b - a; }).forEach(function (i) {
                g.nodes.splice(i + 1, 0, cloneNode(g.nodes[i]));
              });
            });
            changed(); renderEditor();
            toast('اتكرر ' + selSet.length + ' عناصر');
          } else if (selRungIdx >= 0 && state.program.rungs[selRungIdx]) {
            state.program.rungs.splice(selRungIdx + 1, 0, cloneRung(state.program.rungs[selRungIdx]));
            selRungIdx = selRungIdx + 1;
            changed(); renderEditor();
            toast('الرنق اتكرر');
          }
        }
      });
    }
    if (!document._delWired) {
      document._delWired = 1;
      document.addEventListener('keydown', function (e) {
        if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
        if (e.key !== 'Delete' && e.key !== 'Backspace') return;
        if (!selEl) return;
        e.preventDefault();
        if (selEl && selEl.out) { toast('المخرج بيتغيّر من القايمة، مينفعش يتمسح', true); return; }
        var n = selSet.length || 1;
        if (deleteSelection()) toast(n > 1 ? 'اتمسح ' + n + ' عناصر' : 'العنصر اتحذف');
      });
    }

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
      var payload = { format: 'sallam-program', version: (window.PlcPou ? window.PlcPou.SCHEMA : 2), program: clean(state.program) };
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

  /* ============================ العملية ============================ */

  function updateProcessCard(snap) {
    var card = $('#process-card');
    if (!card) return;
    var pr = snap.process;
    var isProcess = !!pr;
    card.hidden = !isProcess;
    // كروت السير مالهاش معنى في محطة الضخ
    ['.motor-card', '.conveyor-card', '.io-card'].forEach(function (q) {
      var el = $(q);
      if (el) el.style.display = isProcess ? 'none' : '';
    });
    var machine = $('.machine');
    if (machine) machine.classList.toggle('process-mode', isProcess);
    var ovBtn = $('#btn-overload');
    if (ovBtn) {
      ovBtn.style.display = '';
      var lbl = ovBtn.firstChild;
      if (lbl && lbl.nodeType === 3) lbl.textContent = isProcess ? 'اقفل صمام الطرد ' : 'أوفرلود ';
      var mini = $('#overload-state');
      if (mini) {
        var pl = rt.snap.plant || { ins: {} };
        mini.textContent = isProcess ? (valveClosed ? 'مقفول' : 'مفتوح') : ((pl.ins && pl.ins.overload) ? 'فاصل' : 'سليم');
      }
    }
    if (!isProcess) return;

    var pct = Math.max(0, Math.min(100, pr.levelPct || 0));
    var fill = $('#proc-level-fill');
    if (fill) fill.style.width = pct.toFixed(1) + '%';
    var bar = card.querySelector('.proc-bar');
    if (bar) {
      bar.classList.toggle('alarm', pct > 80 || pct < 10);
      bar.classList.toggle('warn', !(pct > 80 || pct < 10) && (pct > 65 || pct < 25));
    }
    $('#proc-level').textContent = pct.toFixed(0) + '%';
    $('#proc-press').textContent = (pr.pressure || 0).toFixed(2) + ' بار';
    $('#proc-flow').textContent = (pr.qOut || 0).toFixed(1) + ' لتر/ث';
    $('#proc-temp').textContent = (pr.temp || 0).toFixed(0) + '°';
    $('#proc-litres').textContent = Math.round(pr.litresPumped || 0);

    var state = $('#proc-state');
    if (state) {
      var txt = pr.tripDry ? 'فصل: سحب جاف' : pr.tripOverload ? 'فصل: حماية حرارية' : pr.pumpOn ? 'المضخة شغالة' : 'المضخة واقفة';
      state.textContent = txt;
      state.style.color = (pr.tripDry || pr.tripOverload) ? '#ff6b6f' : '';
    }

    var chips = $('#proc-chips');
    if (chips) {
      var defs = [
        ['المضخة', pr.pumpOn, 'on'],
        ['صمام التغذية', pr.inletOpen, 'on'],
        ['صمام الطرد', pr.outletOpen, 'on'],
        ['منسوب عالي', pr.alarms && pr.alarms.highLevel, 'bad'],
        ['منسوب واطي', pr.alarms && pr.alarms.lowLevel, 'bad'],
        ['ضغط عالي', pr.alarms && pr.alarms.highPressure, 'bad'],
        ['صمام أمان', pr.reliefOpen, 'bad'],
        ['فصل حراري', pr.tripOverload || pr.tripDry, 'bad']
      ];
      chips.innerHTML = '';
      defs.forEach(function (d) {
        chips.appendChild(h('span', {
          class: 'proc-chip' + (d[1] ? ' ' + d[2] : ''),
          text: d[0]
        }));
      });
    }
  }

  /* ============================ المصنع 3D ========================== */

  // تظبيط طول المشهد عشان الأزرار واللمبات تبان كاملة فوق شريط التنقل
  function fitStage() {
    var host = $('#plant3d-host');
    if (!host || !host.offsetParent) return;
    var ctrls = document.querySelector('.p3d-controls');
    var tabbar = document.querySelector('.tabbar');
    var top = host.getBoundingClientRect().top;
    var limit = (tabbar ? tabbar.getBoundingClientRect().top : window.innerHeight) - 14;
    var reserve = (ctrls ? ctrls.getBoundingClientRect().height : 48) + 18;
    var h = Math.round(limit - reserve - top);
    if (h > 0) host.style.height = Math.max(280, h) + 'px';
  }

  // حاوية المشهد: مشهد واحد بس (صالة التعبئة)
  function hallHost() {
    var base = $('#plant3d-host');
    var el = document.getElementById('stage-hall');
    if (!el) {
      el = document.createElement('div');
      el.id = 'stage-hall';
      el.className = 'stage-host';
      base.insertBefore(el, base.firstChild);
    }
    return el;
  }

  function isPlantDemo(p) { return !!(p && p.plant === 'bottling'); }

  // كارت العرض: المشهد بيشتغل على مشروع خط التعبئة. مفيش تبديل صامت لأي برنامج.
  function wire3DOffer() {
    var open = $('#p3d-open-demo'), keep = $('#p3d-keep');
    if (open && !open._w) {
      open._w = 1;
      open.addEventListener('click', function () {
        selectProgram('bottling-line');
        var o = $('#p3d-offer'); if (o) o.hidden = true;
        renderPlant3D();
      });
    }
    if (keep && !keep._w) {
      keep._w = 1;
      keep.addEventListener('click', function () {
        var o = $('#p3d-offer'); if (o) o.hidden = true;
        toast('تمام — برنامجك زي ما هو. المشهد بيشتغل على مشروع خط التعبئة بس.');
      });
    }
  }

  function renderPlant3D() {
    var offer = $('#p3d-offer');
    var host = hallHost();
    wire3DOffer();
    if (!isPlantDemo(state.program)) {
      if (offer) offer.hidden = false;
      return;
    }
    if (offer) offer.hidden = true;
    if (!hall3d) {
      fitStage();
      hall3d = (typeof PlcHall3D !== 'undefined') ? PlcHall3D.create(host, rt) : null;
      if (!hall3d) {
        host.innerHTML = '<p class="hint" style="padding:18px">المتصفح مش بيدعم WebGL، فالمشهد ثلاثي الأبعاد مش هيشتغل. تبويب «المشغّل» شغال عادي.</p>';
        return;
      }
      if (window.__sallam) window.__sallam.hall = hall3d;
    }
    fitStage();
    hall3d.resize();
    hall3d.update(rt.snap);
    wire3DControls();
  }


  // الوصف في المحرر: يطول مع النص بدل ما يتقص
  function fitDesc() {
    var d = $('#ed-desc');
    if (!d) return;
    d.style.height = 'auto';
    d.style.height = Math.min(240, Math.max(56, d.scrollHeight + 6)) + 'px';
  }

  function wire3DControls() {
    var rv = $('#plant3d-reset-view');
    if (rv && !rv._w) {
      rv._w = 1;
      rv.addEventListener('click', function () { if (hall3d) hall3d.resetView(); });
    }
    var st = $('#p3d-start'), sp = $('#p3d-stop'), rs = $('#p3d-reset'), ov = $('#p3d-overload');
    if (st && !st._w) {
      st._w = 1;
      var press = function (el, name) {
        el.addEventListener('pointerdown', function (e) { e.preventDefault(); rt.press(name); el.classList.add('pressed'); });
        ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach(function (ev) {
          el.addEventListener(ev, function () { rt.release(name); el.classList.remove('pressed'); });
        });
        el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      };
      press(st, 'start');
      press(sp, 'stop');
      rs.addEventListener('click', function () { rt.press('reset'); setTimeout(function () { rt.release('reset'); }, 120); toast('ريست'); });
    }
    if (ov && !ov._w) {
      ov._w = 1;
      ov.addEventListener('click', function () {
        var on = rt.toggleOverload();
        toast(on ? 'الأوفرلود فصل — البرنامج هو اللي بيوقف الخط' : 'الأوفرلود رجع سليم');
      });
    }
  }

  function updatePlant3DOverlay(snap) {
    var b = snap.bottling;
    if (!b) return;
    var belt = $('#p3d-belt'), fill = $('#p3d-fill'), tank = $('#p3d-tank'), cnt = $('#p3d-count');
    if (belt) { belt.textContent = b.conveyor ? 'السير شغال' : 'السير واقف'; belt.classList.toggle('on', !!b.conveyor); }
    if (fill) { fill.textContent = 'تعبئة ' + b.fillPct + '٪'; fill.classList.toggle('on', b.valve === 1); }
    if (tank) { tank.textContent = 'الخزان ' + Math.round(b.tankPct) + '٪'; tank.classList.toggle('on', b.pump === 1); }
    if (cnt) {
      var c = rt.counter('C1');
      cnt.textContent = 'أزاز ' + (c ? c.acc : 0);
      cnt.classList.toggle('on', b.capper === 1);
    }
  }

  /* ============================ لوحة الخط =========================== */

  function lamp(el, state) {
    if (!el) return;
    el.classList.toggle('on', state === 'on');
    el.classList.toggle('warn', state === 'warn');
    el.classList.toggle('bad', state === 'bad');
  }

  function updateLineCard(snap) {
    var card = $('#line-card');
    if (!card) return;
    var L = snap.line;
    card.hidden = !L;

    // كروت المحطة الواحدة مالهاش معنى في الخط
    var machine = document.querySelector('.machine');
    if (machine) machine.classList.toggle('line-mode', !!L);
    ['.motor-card', '.conveyor-card', '.io-card', '#process-card'].forEach(function (q) {
      var el = $(q);
      if (el && L) el.style.display = 'none';
      else if (el && !L) el.style.display = '';
    });
    if (!L) return;

    var set = function (id, txt, cls) {
      var el = $(id);
      if (!el) return;
      el.textContent = txt;
      if (cls !== undefined) { el.classList.remove('on', 'bad'); if (cls) el.classList.add(cls); }
    };

    var running = L.p1.on || L.p2.on || L.filler.conveyor;
    var trips = L.trips.any;
    set('#line-state', trips ? 'فصل حماية' : (running ? 'الخط شغال' : 'الخط واقف'));
    set('#line-run', running ? 'شغال' : 'واقف', running ? 'on' : '');
    set('#line-flow', (L.p1.q + L.p2.fillQ).toFixed(0) + ' لتر/ث');
    set('#line-bottles', L.filler.filled + ' معبأة · ' + L.filler.packed + ' مقفولة');
    var press = !!(L.alarms && L.alarms.highPress);
    set('#line-trips', trips ? 'فاصلة' : (press ? 'ضغط عالي' : 'سليمة'), (trips || press) ? 'bad' : '');

    // T-101
    set('#st-t1-pct', Math.round(L.t1.pct) + '%');
    set('#st-t1-temp', Math.round(L.t1.temp) + '°');
    var b1 = $('#st-t1-bar');
    if (b1) {
      b1.style.width = Math.max(0, Math.min(100, L.t1.pct)) + '%';
      b1.classList.toggle('low', L.t1.pct < 15);
    }
    lamp(document.querySelector('[data-lamp="t1"]'), L.t1.pct < 12 ? 'bad' : (L.alarms.lowT1 || L.alarms.highT1 ? 'warn' : 'on'));

    // P-101
    set('#st-p1-flow', L.p1.q.toFixed(0) + ' لتر/ث');
    set('#st-p1-press', L.p1.pressure.toFixed(1) + ' بار');
    lamp(document.querySelector('[data-lamp="p1"]'), L.p1.on ? 'on' : (trips ? 'bad' : ''));
    if (typeof updateSafetyNote === 'function') updateSafetyNote();

    // HX
    set('#st-hx-temp', Math.round(L.hx.tOut) + '°');
    set('#st-hx-out', L.hx.heater ? 'سخان شغال' : 'سخان مقفول');
    lamp(document.querySelector('[data-lamp="hx"]'), L.alarms.hxTemp ? 'bad' : (L.hx.heater ? 'on' : ''));

    // T-102
    set('#st-t2-pct', Math.round(L.t2.pct) + '%');
    set('#st-t2-temp', Math.round(L.t2.temp) + '°');
    var b2 = $('#st-t2-bar');
    if (b2) {
      b2.style.width = Math.max(0, Math.min(100, L.t2.pct)) + '%';
      b2.classList.toggle('low', L.t2.pct < 15);
    }
    lamp(document.querySelector('[data-lamp="t2"]'), L.alarms.highT2 ? 'warn' : (L.t2.pct > 12 ? 'on' : 'bad'));

    // P-102
    set('#st-p2-flow', (L.p2.fillQ || 0).toFixed(1) + ' لتر/ث');
    set('#st-p2-press', L.p2.pressure.toFixed(1) + ' بار');
    lamp(document.querySelector('[data-lamp="p2"]'), L.p2.on ? 'on' : '');

    // التعبئة
    set('#st-fill-state', L.filler.valve ? 'بيعبّي' : (L.filler.conveyor ? 'السير ماشي' : 'مقفول'));
    set('#st-fill-count', L.filler.filled + ' عبوة');
    lamp(document.querySelector('[data-lamp="fill"]'), L.alarms.spill ? 'bad' : (L.filler.conveyor ? 'on' : ''));
  }

  /* ============================== التحقق ============================ */

  function currentProject() {
    var sel = $('#proj-select');
    var list = window.PlcProjects || [];
    var id = sel ? sel.value : (list[0] && list[0].id);
    return list.filter(function (p) { return p.id === id; })[0] || list[0];
  }

  // ربط قائمة المشاريع مرة واحدة من أول تحميل — قبل كده كانت بتتربط أول ما تفتح تاب التحقق بس،
  // فاختيار مشروع من تاب تاني مكانش بيعمل حاجة.
  var projWired = false;
  function wireProjectSelect() {
    if (projWired) return;
    var sel = $('#proj-select');
    if (!sel) return;
    if (!sel.options.length) {
      (window.PlcProjects || []).forEach(function (p) {
        var o = document.createElement('option');
        o.value = p.id;
        o.textContent = p.name;
        sel.appendChild(o);
      });
    }
    sel.addEventListener('change', function () { showProject(); clearResults(); });
    var btn = $('#btn-verify');
    if (btn) btn.addEventListener('click', function () { runVerify(); });
    var fbtn = $('#btn-verify-fast');
    if (fbtn) fbtn.addEventListener('click', function () { runVerify({ fast: true }); });
    var refBtn = $('#btn-load-ref');
    if (refBtn) refBtn.addEventListener('click', loadRefSolution);
    var dlBtn = $('#btn-dl-ref');
    if (dlBtn) dlBtn.addEventListener('click', downloadRefSolution);
    projWired = true;
  }

  function renderVerify() {
    var sel = $('#proj-select');
    var list = window.PlcProjects || [];
    if (sel && !sel.options.length) {
      list.forEach(function (p) {
        var o = document.createElement('option');
        o.value = p.id;
        o.textContent = p.name;
        sel.appendChild(o);
      });
    }
    wireProjectSelect();
    showProject();
  }

  function showProject() {
    var p = currentProject();
    if (!p) return;
    $('#proj-name').textContent = p.name;
    var chip = $('#proj-stage');
    if (chip) {
      if (p.stage) { chip.hidden = false; chip.textContent = 'المرحلة ' + p.stage; }
      else chip.hidden = true;
    }
    renderProgress();
    $('#proj-brief').textContent = p.brief || '';
    var steps = $('#proj-steps');
    steps.innerHTML = '';
    (p.steps || []).forEach(function (t) {
      steps.appendChild(h('li', { text: t }));
    });
  }

  function loadRefSolution() {
    var p = currentProject();
    if (!p || !p.refProgram) { toast('المشروع ده مفيش له حل مرجعي', true); return; }
    var seed = (window.PlcPrograms || []).filter(function (x) { return x.id === p.refProgram; })[0];
    if (!seed) { toast('برنامج الحل مش موجود', true); return; }
    var copy = JSON.parse(JSON.stringify(seed.rungs || []));
    (function reid(ns) {
      (ns || []).forEach(function (n) {
        n.id = Plc.newId(n.kind === 'group' ? 'g' : 'c');
        if (n.branches) n.branches.forEach(reid);
      });
    })(copy);
    copy.forEach(function (r) { if (r.out) r.out.id = Plc.newId('o'); });
    state.program.rungs = copy;
    state.program.st = '';
    state.program.lang = 'LAD';
    if (p.plant) state.program.plant = p.plant;
    else if (seed.plant) state.program.plant = seed.plant;
    state.editorMode = 'ladder';
    Plc.indexNodes(state.program);
    changed();
    renderEditor();
    toast('الحل المرجعي اتحمّل — تقدر ترجّع بـCtrl+Z');
  }

  // الحل المرجعي كملف يتنزّل ويتفتح في المحرر
  function refProgramFor(p) {
    if (!p || !p.refProgram) return null;
    return (window.PlcPrograms || []).filter(function (x) { return x.id === p.refProgram; })[0] || null;
  }

  function downloadRefSolution() {
    var p = currentProject();
    var seed = refProgramFor(p);
    if (!seed) { toast('المشروع ده مفيش له حل مرجعي', true); return; }
    var prog = JSON.parse(JSON.stringify(seed));
    prog.id = (p.id || 'project') + '-solution';
    prog.name = (p.name || 'حل') + ' — الحل المرجعي';
    var payload = { format: 'sallam-program', version: 2, program: prog, project: p.id, stage: p.stage || 0 };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'sallam-' + (p.id || 'project') + '-solution.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast('نزّل الحل: ' + a.download);
  }

  /* ===== تقدّم المتعلم: المشاريع اللي عدّت محفوظة على الجهاز ===== */
  var PROGRESS_KEY = 'sallam.progress.v1';

  function readProgress() {
    try {
      var raw = window.localStorage ? window.localStorage.getItem(PROGRESS_KEY) : null;
      var obj = raw ? JSON.parse(raw) : {};
      return obj && typeof obj === 'object' ? obj : {};
    } catch (e) { return {}; }
  }

  function writeProgress(all) {
    try { window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(all)); } catch (e) {}
  }

  function markProgress(p, res) {
    if (!p || !p.id || !res) return;
    var all = readProgress();
    var prev = all[p.id] || null;
    var rec = { passed: res.passed, total: res.total, at: Date.now(), done: !!(prev && prev.done) };
    if (res.ok) rec.done = true;
    if (prev && prev.passed > rec.passed && !rec.done) { rec.passed = prev.passed; rec.total = prev.total; }
    all[p.id] = rec;
    writeProgress(all);
    renderProgress();
  }

  function renderProgress() {
    var list = window.PlcProjects || [];
    var all = readProgress();
    var done = list.filter(function (x) { return all[x.id] && all[x.id].done; }).length;
    var el = $('#proj-progress');
    if (el) el.textContent = done ? 'خلصت ' + done + ' من ' + list.length + ' مراحل' : '';
    var chip = $('#proj-stage');
    var p = currentProject();
    if (chip && p && p.stage) {
      var isDone = !!(all[p.id] && all[p.id].done);
      chip.className = 'stage-chip' + (isDone ? ' stage-done' : '');
      chip.textContent = 'المرحلة ' + p.stage + (isDone ? ' ✓' : '');
    }
  }

  function clearResults() {
    $('#verify-summary').textContent = '';
    $('#verify-results').innerHTML =
      '<p class="hint">دوس «اختبر برنامجي» — المحقق بيشغّل برنامجك على سيناريو حقيقي ويحكم على اللي المخرجات عملته، مش على شكل الكود.</p>';
  }

  function runVerify(opts) {
    var fast = !!(opts && opts.fast);
    var p = currentProject();
    if (!p || typeof PlcVerify === 'undefined') return;
    var btn = $('#btn-verify');
    var fbtn = $('#btn-verify-fast');
    if (btn) btn.disabled = true;
    if (fbtn) fbtn.disabled = true;
    var progForCheck = compileProgram(state.program);
    if (p.plant) progForCheck.plant = p.plant;
    var sumEl = $('#verify-summary');
    var barBox = $('#verify-progress'), barFill = $('#verify-progress-fill');
    var cancelBtn = $('#btn-verify-cancel');
    var cancelTok = { cancelled: false };
    var running = false;
    var setBar = function (pct, show) {
      if (barBox) barBox.style.display = show ? 'block' : 'none';
      if (barFill) barFill.style.width = Math.max(0, Math.min(100, pct)) + '%';
    };
    if (cancelBtn) {
      cancelBtn.style.display = 'inline-block';
      cancelBtn.disabled = false;
      cancelBtn.onclick = function () {
        if (!running) return;   // مفيش فحص شغال: الزرار مش بيعمل حاجة
        cancelTok.cancelled = true;
        cancelBtn.disabled = true;
        if (sumEl) sumEl.textContent = 'بيلغي…';
      };
    }
    running = true;
    var unblock = function () {
      running = false;
      if (btn) btn.disabled = false;
      if (fbtn) fbtn.disabled = false;
      if (cancelBtn) cancelBtn.style.display = 'none';
      setBar(100, false);
    };

    function render(res) {
      var vmode = $('#verify-mode');
      if (vmode) vmode.textContent = fast ? 'فحص سريع: خطوة ١٠ مللي — نفس الفحوص والنتائج، أسرع بس' : '';
      var sum = $('#verify-summary');
      sum.textContent = res.passed + ' من ' + res.total + (res.ok ? ' — كله تمام' : ' — فيه ' + res.failed + ' فشل');
      sum.className = 'card-note ' + (res.ok ? 'vsum-ok' : 'vsum-bad');
      markProgress(p, res);

      var host = $('#verify-results');
      host.innerHTML = '';
      var lastScen = null;
      res.checks.forEach(function (c) {
        if (c.scenario && c.scenario !== lastScen) {
          lastScen = c.scenario;
          host.appendChild(h('div', { class: 'prog-note', style: 'margin:8px 0 2px;font-size:11.5px;color:#7d8b9c', text: c.scenario }));
        }
        var meta = '';
        if (!c.ok && c.expected !== undefined) {
          meta = 'المتوقع: ' + c.expected + ' — اللي حصل: ' + c.actual + (c.at ? ' عند ' + (c.at / 1000).toFixed(1) + 'ث' : '');
        } else if (!c.ok && c.detail) {
          meta = c.detail;
        }
        host.appendChild(h('div', { class: 'vcheck ' + (c.ok ? 'ok' : 'bad') }, [
          h('span', { class: 'mark', text: c.ok ? '✓' : '✗' }),
          h('span', { class: 'vtxt' }, [
            h('span', { text: c.title }),
            meta ? h('span', { class: 'vmeta', text: meta }) : null
          ])
        ]));
      });
      toast(res.ok ? 'نجح: ' + res.passed + '/' + res.total : 'فشل ' + res.failed + ' من ' + res.total, !res.ok);
      unblock();
    }

    // نسخة غير متزامنة: سيناريو كل دورة — الصفحة مابتتجمّدش وفي تقدّم ظاهر
    if (PlcVerify.runAsync) {
      var optsAsync = fast ? { stepMs: 10 } : {};
      optsAsync.cancel = cancelTok;
      PlcVerify.runAsync(progForCheck, p, optsAsync, function (i, n, title) {
        if (sumEl) {
          sumEl.textContent = 'بيفحص ' + (i + 1) + ' من ' + n + ' — ' + title;
          sumEl.className = 'card-note';
        }
        setBar((i / Math.max(1, n)) * 100, true);
      }).then(function (res) {
        if (res && res.cancelled) {
          if (sumEl) {
            sumEl.textContent = 'الفحص اتلغى — اتنفّذ ' + res.checks.length + ' فحص لحد دلوقتي';
            sumEl.className = 'card-note';
          }
          unblock();
          return;
        }
        render(res);
      }).catch(function (e) {
        toast('المحقق وقع: ' + e.message, true);
        unblock();
      });
      return;
    }

    var res;
    try {
      res = PlcVerify.run(progForCheck, p, fast ? { stepMs: 10 } : null);
    } catch (e) {
      toast('المحقق وقع: ' + e.message, true);
      unblock();
      return;
    }
    render(res);
  }

  /* ==================== دائرة أمان وأعطال المخارج ==================== */
  var FAULT_OUTS = ['Q0.0', 'Q0.1', 'Q0.2', 'Q0.3', 'Q0.4', 'Q0.5'];

  // حالة الأمان محليًا: اللقطة اللي جاية من الـworker بتتأخر دورة أو اتنين،
  // فلو الزرار اعتمد عليها كان بيدوس على نفس الحالة مرتين.
  var estopLocal = false, estopSentAt = 0;
  var anaHist = [];   // آخر ٦٠ قراءة للمنسوب — الشريط اللي بيوضّح الضوضاء
  var anaFiltHist = [];

  function currentEstop() {
    var st = rt && rt.plant ? rt.plant.state : null;
    if (st && typeof st.estop === 'boolean' && (Date.now() - estopSentAt) > 800) estopLocal = st.estop;
    return !!estopLocal;
  }

  function renderSafety() {
    var box = $('#fault-rows');
    if (!box) return;
    if (!box.children.length) {
      FAULT_OUTS.forEach(function (a) {
        var wrap = h('label', { class: 'mb-num' });
        wrap.appendChild(h('span', { text: a, style: 'font-size:11px;color:#8ea0b5' }));
        var sel = h('select', { class: 'input', id: 'fault-' + a.replace('.', '-') });
        [['', 'سليم'], ['open', 'قطع'], ['short', 'قصر']].forEach(function (o) {
          sel.appendChild(h('option', { value: o[0], text: o[1] }));
        });
        sel.addEventListener('change', function () {
          if (rt && rt.setFault) rt.setFault(a, sel.value);
          updateSafetyNote();
        });
        wrap.appendChild(sel);
        box.appendChild(wrap);
      });
      var clr = $('#btn-clear-log');
      if (clr) clr.addEventListener('click', function () {
        if (rt && rt.clearEvents) rt.clearEvents();
        var el = $('#event-log'); if (el) el._n = -1;
        toast('السجل اتمسح');
      });
      var dbsel = $('#dev-band'), ddsel = $('#dev-delay');
      if (dbsel) dbsel.addEventListener('change', applyDevAlarm);
      if (ddsel) ddsel.addEventListener('change', applyDevAlarm);
      var slsel = $('#scale-lo'), shsel = $('#scale-hi');
      if (slsel) slsel.addEventListener('change', applyScale);
      if (shsel) shsel.addEventListener('change', applyScale);
      var ftsel = $('#filter-tau');
      if (ftsel) ftsel.addEventListener('change', applyFilter);
      var nlsel = $('#noise-level');
      if (nlsel) nlsel.addEventListener('change', applyNoise);
      var vosel = $('#valve-open'), vcsel = $('#valve-close');
      if (vosel) vosel.addEventListener('change', applyValve);
      if (vcsel) vcsel.addEventListener('change', applyValve);
      var dmsel = $('#drive-mode'), drsel = $('#drive-ramp');
      if (dmsel) dmsel.addEventListener('change', applyDrive);
      if (drsel) drsel.addEventListener('change', applyDrive);
      var eb = $('#btn-estop');
      if (eb) eb.addEventListener('click', function () {
        var next = !currentEstop();
        estopLocal = next;
        estopSentAt = Date.now();
        if (rt && rt.estop) rt.estop(next);
        updateSafetyNote();
        toast(next ? 'E-stop اتفصل — المخارج اتقطعت' : 'E-stop اتفك — الحمولة رجعت');
      });
    }
    updateSafetyNote();
    applyDrive();
    applyValve();
    applyNoise();
    applyFilter();
    applyScale();
    applyDevAlarm();
  }

  function applyDrive() {
    var dm = $('#drive-mode'), dr = $('#drive-ramp');
    if (!dm) return;
    var mode = dm.value;
    var rampMs = Math.round((parseFloat(dr && dr.value) || 2) * 1000);
    if (rt && rt.setDrive) rt.setDrive({ mode: mode, rampMs: rampMs });
    var note = $('#drive-note');
    if (note) {
      note.textContent = mode === 'dol' ? 'مباشر: سرعة فورًا وتيار بدء عالي'
        : mode === 'soft' ? 'Soft: تيار محدود ٣× ومنحدر ' + (rampMs / 1000) + 'ث'
        : 'VFD: منحدر ' + (rampMs / 1000) + 'ث وتيار محدود ١.٥×';
    }
  }

  function applyValve() {
    var op = $('#valve-open'), cl = $('#valve-close');
    if (!op) return;
    var openMs = Math.round((parseFloat(op.value) || 0.34) * 1000);
    var closeMs = Math.round((parseFloat(cl && cl.value) || 0.34) * 1000);
    if (rt && rt.setValveTiming) rt.setValveTiming({ openMs: openMs, closeMs: closeMs });
    var note = $('#valve-note');
    if (note) note.textContent = 'فتح ' + (openMs / 1000) + 'ث · قفل ' + (closeMs / 1000) + 'ث — التعبئة مش بتبدأ قبل ما الصمام يفتح';
  }

  function applyDevAlarm() {
    var bd = $('#dev-band'), dl = $('#dev-delay');
    if (!bd || !dl) return;
    var band = Math.max(0.5, parseFloat(bd.value) || 10);
    var delayMs = Math.max(0, Math.round((parseFloat(dl.value) || 0) * 1000));
    if (rt && rt.setDevAlarm) rt.setDevAlarm({ band: band, delayMs: delayMs });
    var note = $('#dev-note');
    if (note) note.textContent = 'إنذار انحراف الحلقة: ±' + band + '٪ لمدة ' + (delayMs / 1000) + 'ث — بيتسجل في السجل';
  }

  function applyScale() {
    var lo = $('#scale-lo'), hi = $('#scale-hi');
    if (!lo || !hi) return;
    var l = parseFloat(lo.value), h = parseFloat(hi.value);
    if (!isFinite(l)) l = 0;
    if (!isFinite(h)) h = 100;
    if (rt && rt.setScale) rt.setScale({ lo: l, hi: h });
    var note = $('#scale-note');
    if (note) note.textContent = '٤ مللي = ' + l + ' · ٢٠ مللي = ' + h + ' — البرنامج بيقرا القيمة الهندسية';
  }

  function applyFilter() {
    var ft = $('#filter-tau');
    if (!ft) return;
    var tauMs = Math.round((parseFloat(ft.value) || 0) * 1000);
    if (rt && rt.setFilter) rt.setFilter({ tauMs: tauMs });
    var note = $('#filter-note');
    if (note) note.textContent = tauMs === 0 ? 'بدون فلتر: البرنامج بيقرا القراءة الخام'
      : 'فلتر أول درجة τ=' + (tauMs / 1000) + 'ث — بيقلل الضوضاء وبيأخر الاستجابة بنفس المقدار';
  }

  function applyNoise() {
    var nl = $('#noise-level');
    if (!nl) return;
    var pct = Math.max(0, Math.min(20, parseFloat(nl.value) || 0));
    if (rt && rt.setNoise) rt.setNoise({ levelPct: pct });
    var note = $('#noise-note');
    if (note) note.textContent = pct === 0 ? 'حساس نضيف: القراءة ثابتة' : 'ضوضاء ±' + pct + '٪ على قراءة المنسوب (MW10 و MW20)';
  }

  function updateSafetyNote() {
    var st = rt && rt.plant ? rt.plant.state : null;
    var note = $('#safe-state'), es = $('#estop-state');
    if (!st) return;
    var trip = currentEstop();
    var faults = (st.outOpen || []).length + (st.outShort || []).length;
    if (note) {
      note.textContent = trip ? 'E-stop فاصل' : (faults ? faults + ' عطل مخرج' : 'سليمة');
      note.className = 'card-note ' + (trip || faults ? 'vsum-bad' : 'vsum-ok');
    }
    if (es) es.textContent = trip ? 'فاصل — المخارج مقطوعة' : 'مفصول';
  }

  /* ============================== الشاشة ============================ */

  /* ===== محرر الشاشة: سحب وإفلات + ربط ===== */
  var hmiEdit = false;
  var pouBody = null;   // {pou, real, tmp} — وضع تحرير جسم بلوك مخصص

  function pouBodyActive() { return !!pouBody; }

  function pouEnter(pouId) {
    var prog = state.program;
    if (!prog || pouBody) return false;
    var pou = (prog.pous || []).filter(function (x) { return x.id === pouId; })[0];
    if (!pou) return false;
    if (!Array.isArray(pou.body)) pou.body = [];
    var tmp = {};
    Object.keys(prog).forEach(function (k) { tmp[k] = prog[k]; });
    tmp.name = 'جسم البلوك — ' + (pou.name || 'بدون اسم');
    tmp.desc = 'بتكتب الجسم هنا بعناوين رموز زي %start% — الـinstance بيدّي كل رمز عنوانه وقت التشغيل.';
    tmp.note = 'الجسم ده بيتنفّذ مرة لكل instance من البلوك ده. الأزرار وأحداث الماكينة (تشغيل/إيقاف/أوفرلود) بتتحدد في البرنامج الرئيسي، والجسم بياخدها كمدخلات عبر رموزه.';
    tmp.rungs = pou.body;
    pouBody = { pou: pou, real: prog, tmp: tmp };
    state.program = tmp;
    selRungIdx = -1;
    hist = []; histIdx = -1;
    setTab('ladder');
    pushHist();
    renderPouBanner();
    changed();
    toast('بقيت بتعدّل جسم البلوك: ' + (pou.name || ''));
    return true;
  }

  function pouExit() {
    if (!pouBody) return false;
    pouBody.pou.body = state.program.rungs;
    state.program = pouBody.real;
    pouBody = null;
    selRungIdx = -1;
    hist = []; histIdx = -1;
    renderPouBanner();
    changed();
    if (window.PlcPouUi && window.PlcPouUi.refresh) window.PlcPouUi.refresh();
    toast('رجعنا للبرنامج الرئيسي — جسم البلوك اتحفظ');
    return true;
  }

  // بيبني نسخة من الجسم بعناوين مبدئية عشان الفحص يبقى حقيقي بدون رموز
  function pouPreviewProgram() {
    if (!pouBody) return null;
    var copy = {};
    Object.keys(state.program).forEach(function (k) { copy[k] = state.program[k]; });
    copy.rungs = (window.PlcPou && PlcPou.previewRungs) ? PlcPou.previewRungs(pouBody.pou) : state.program.rungs;
    return copy;
  }

  function renderPouBanner() {
    var host = $('#panel-ladder');
    var old = $('#pou-body-banner');
    if (old) old.remove();
    if (!pouBody) return;
    if (!host) return;
    var bar = h('div', { class: 'pou-body-banner', id: 'pou-body-banner' }, [
      h('span', { class: 'pou-body-title', text: 'وضع تحرير جسم البلوك: ' + (pouBody.pou.name || '') }),
      h('span', { class: 'pou-body-note', text: 'العناوين هنا رموز (%start%) — بتتحوّل لعناوين حقيقية لكل instance.' }),
      h('button', { class: 'btn btn-sm', type: 'button', text: 'خلصت — ارجع للبرنامج', onclick: function () { pouExit(); } })
    ]);
    host.insertBefore(bar, host.firstChild);
  }
  var hmiSel = null;

  // شاشات متعددة: كل شاشة كائن مستقل في hmis، والمؤشر hmiId بيقول النشطة.
  // state.program.hmi بيفضل يشاور على نفس كائن الشاشة النشطة (مرجع، مش نسخة)
  // عشان كل كود الرسم والتعديل القديم يشتغل زي ما هو.
  function hmiScreens() {
    var p = state.program;
    if (!Array.isArray(p.hmis) || !p.hmis.length) {
      var base = p.hmi || PlcHMI.defaultScreen(p);
      base.id = base.id || 'custom';
      base.name = base.name || 'شاشة ١';
      p.hmis = [base];
      p.hmiId = base.id;
    }
    p.hmis.forEach(function (s, i) {
      if (!s.id) s.id = 'scr' + i;
      if (!s.name) s.name = 'شاشة ' + (i + 1);
    });
    var active = null;
    p.hmis.forEach(function (s) { if (s.id === p.hmiId) active = s; });
    if (!active) active = p.hmis[0];
    if (p.hmiId !== active.id || (window.__hmiLog && window.__hmiLog.length < 40)) {
      window.__hmiLog = window.__hmiLog || [];
      window.__hmiLog.push({ id: active.id, ids: p.hmis.map(function (x) { return x.id; }), stack: (new Error()).stack.split('\n').slice(2, 5).join(' | ') });
    }
    p.hmiId = active.id;
    p.hmi = active;
    return p.hmis;
  }

  function hmiScreen() {
    hmiScreens();
    return state.program.hmi;
  }

  function hmiSwitchTo(id) {
    state.program.hmiId = id;
    hmiSel = null;
    var target = null;
    hmiScreens().forEach(function (x) { if (x.id === id) target = x; });
    if (target) state.program.hmi = target;
    saveStore();
    renderHMI();
  }

  function hmiNewScreen() {
    var list = hmiScreens();
    var id = 'scr' + Date.now().toString(36);
    list.push({ id: id, name: 'شاشة ' + (list.length + 1), w: 900, h: 540, elements: [] });
    hmiSwitchTo(id);
    toast('شاشة جديدة — ضيف عناصرها من وضع التحرير');
  }

  function hmiSave() {
    state.program.hmi = hmiScreen();
    // ممنوع نغيّر id الشاشة هنا: تغييره بيكسر ربطها بالمصفوفة، والشاشة النشطة
    // بترجع للشاشة المولّدة تلقائيًا.
    if (!state.program.hmi.id) state.program.hmi.id = 'custom';
    state.program.hmiId = state.program.hmi.id;
    saveStore();
    var bindEl = $('#hmi-bind');
    if (bindEl) bindEl.textContent = 'محفوظة مع البرنامج';
  }

  function hmiAdd(type) {
    var scr = hmiScreen();
    var n = scr.elements.length;
    var base = { id: 'c' + Date.now().toString(36), x: 60 + (n % 5) * 24, y: 120 + (n % 7) * 26 };
    var node;
    if (type === 'button') node = Object.assign(base, { type: 'button', w: 180, h: 96, label: 'زرار', bind: 'M0.0' });
    else if (type === 'lamp') node = Object.assign(base, { type: 'lamp', w: 120, h: 74, label: 'لمبة', bind: 'Q0.0', color: 'green' });
    else if (type === 'numeric') node = Object.assign(base, { type: 'numeric', w: 180, h: 66, label: 'قيمة', bind: 'MW10' });
    else if (type === 'bar') node = Object.assign(base, { type: 'bar', w: 240, h: 60, label: 'نسبة', bind: 'MW10', min: 0, max: 100 });
    else if (type === 'trend') node = Object.assign(base, { type: 'trend', w: 360, h: 170, label: 'منسوب الخزان', bind: 'MW10', min: 0, max: 100, samples: 120, color: 'blue' });
    else if (type === 'alarm') node = Object.assign(base, { type: 'alarm', w: 380, h: 170, label: 'سجل الأعطال', rows: 6 });
    else node = Object.assign(base, { type: 'text', w: 240, h: 34, text: 'نص', size: 16, color: '#e8eef6' });
    // مانسمحش لعنصر جديد إنه يخرج بره حدود الشاشة
    node.x = Math.max(0, Math.min(node.x, scr.w - 60));
    node.y = Math.max(0, Math.min(node.y, scr.h - 40));
    node.w = Math.max(40, Math.min(node.w, scr.w - node.x));
    node.h = Math.max(30, Math.min(node.h, scr.h - node.y));
    scr.elements.push(node);
    hmiSel = node.id;
    hmiSave();
    renderHMI();
  }

  function hmiDelete(id) {
    var scr = hmiScreen();
    scr.elements = scr.elements.filter(function (e) { return e.id !== id; });
    if (hmiSel === id) hmiSel = null;
    hmiSave();
    renderHMI();
  }

  function hmiRenderEditor(host, screen) {
    host.innerHTML = '';
    var frame = h('div', { class: 'hmi-frame' });
    var scr = h('div', { class: 'hmi-screen hmi-edit-screen' });
    scr.style.width = screen.w + 'px';
    scr.style.height = screen.h + 'px';
    frame.appendChild(scr);
    host.appendChild(frame);
    scr.style.left = '0';
    scr.style.top = '0';
    scr.style.right = 'auto';
    scr.style.bottom = 'auto';
    frame.style.width = '100%';
    frame.style.maxWidth = '100%';
    var avail = frame.clientWidth || host.clientWidth || screen.w;
    var scale = avail / screen.w;
    if (!isFinite(scale) || scale <= 0) scale = 1;
    if (scale > 1.35) scale = 1.35;
    scr.style.transform = 'scale(' + scale + ')';
    scr.style.transformOrigin = 'top left';
    frame.style.height = Math.round(screen.h * scale) + 'px';
    frame.style.overflow = 'hidden';

    screen.elements.forEach(function (node) {
      var box = h('div', {
        class: 'hmi-edit-box' + (hmiSel === node.id ? ' sel' : ''),
        style: 'left:' + node.x + 'px;top:' + node.y + 'px;width:' + (node.w || 120) + 'px;height:' + (node.h || 50) + 'px'
      });
      box.appendChild(h('span', { class: 'hmi-edit-type', text: node.type }));
      box.appendChild(h('span', { class: 'hmi-edit-bind', text: node.bind || node.text || '' }));
      box.addEventListener('pointerdown', function (ev) {
        hmiSel = node.id;
        var startX = ev.clientX, startY = ev.clientY;
        var ox = node.x, oy = node.y;
        box.setPointerCapture(ev.pointerId);
        function move(e2) {
          node.x = Math.max(0, Math.round(ox + (e2.clientX - startX) / scale));
          node.y = Math.max(0, Math.round(oy + (e2.clientY - startY) / scale));
          box.style.left = node.x + 'px';
          box.style.top = node.y + 'px';
        }
        function up() {
          box.removeEventListener('pointermove', move);
          box.removeEventListener('pointerup', up);
          hmiSave();
          renderHMI();
        }
        box.addEventListener('pointermove', move);
        box.addEventListener('pointerup', up);
        ev.preventDefault();
      });
      scr.appendChild(box);
    });
  }

  function hmiRenderInspector() {
    var box = $('#hmi-inspector');
    if (!box) return;
    if (!hmiEdit) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = '';
    var scr = hmiScreen();
    var node = scr.elements.filter(function (e) { return e.id === hmiSel; })[0];
    if (!node) {
      box.appendChild(h('p', { class: 'an-hint', text: 'اضغط على عنصر في الشاشة عشان تعدّل ربطه، أو ضيف عنصر جديد من الشريط فوق.' }));
      return;
    }
    box.appendChild(h('span', { class: 'hmi-insp-title', text: 'العنصر: ' + node.type }));
    function field(label, key, opts) {
      opts = opts || {};
      var inp = h('input', {
        class: 'input', value: node[key] == null ? '' : String(node[key]), dir: opts.ltr ? 'ltr' : 'auto',
        placeholder: opts.placeholder || ''
      });
      inp.addEventListener('input', function () {
        var v = inp.value;
        node[key] = opts.num ? (parseFloat(v) || 0) : v;
        hmiSave();
      });
      box.appendChild(h('label', { class: 'hmi-field' }, [h('span', { text: label }), inp]));
      return inp;
    }
    if (node.type === 'text') field('النص', 'text');
    else field('الاسم', 'label');
    if (node.type !== 'text' && node.type !== 'alarm') field('العنوان (bind)', 'bind', { ltr: true, placeholder: 'M0.0' });
    if (node.type === 'bar' || node.type === 'trend') { field('أقل قيمة', 'min', { num: true, ltr: true }); field('أكبر قيمة', 'max', { num: true, ltr: true }); }
    if (node.type === 'trend') field('عدد النقاط', 'samples', { num: true, ltr: true });
    if (node.type === 'alarm') {
      field('عدد الصفوف', 'rows', { num: true, ltr: true });
      var sel = h('select', { class: 'input' }, [
        h('option', { value: 'all', text: 'كل الأحداث' }),
        h('option', { value: 'bad', text: 'الأعطال بس' })
      ]);
      sel.value = node.filter || 'all';
      sel.addEventListener('change', function () { node.filter = sel.value; hmiSave(); renderHMI(); });
      box.appendChild(h('label', { class: 'hmi-field' }, [h('span', { text: 'يعرض' }), sel]));
    }
    box.appendChild(h('button', {
      class: 'btn btn-ghost btn-sm', text: 'احذف العنصر', type: 'button',
      onclick: function () { hmiDelete(node.id); }
    }));
  }

  function wireHMIEditor() {
    var btn = $('#hmi-edit');
    if (btn) btn.addEventListener('click', function () {
      hmiEdit = !hmiEdit;
      btn.textContent = hmiEdit ? 'معاينة' : 'وضع التحرير';
      btn.classList.toggle('on', hmiEdit);
      var pal = $('#hmi-palette'), note = $('#hmi-edit-note');
      if (pal) pal.hidden = !hmiEdit;
      if (note) note.hidden = !hmiEdit;
      renderHMI();
    });
    var pal = $('#hmi-palette');
    if (pal) pal.addEventListener('click', function (ev) {
      var t = ev.target && ev.target.getAttribute('data-add');
      if (t) hmiAdd(t);
    });
  }

  function renderHMI() {
    var host = $('#hmi-host');
    if (!host || !state.program) return;
    var allScreens = hmiScreens();
    var screen = state.program.hmi;
    var selScr = $('#hmi-screen-sel');
    if (selScr) {
      var html = allScreens.map(function (s, i) {
        return '<option value="' + s.id + '">' + (s.name || ('شاشة ' + (i + 1))) + '</option>';
      }).join('');
      if (selScr.innerHTML !== html) selScr.innerHTML = html;
      selScr.value = screen.id;
      if (!selScr._w) { selScr._w = 1; selScr.addEventListener('change', function () { hmiSwitchTo(this.value); }); }
    }
    var addScr = $('#hmi-add-screen');
    if (addScr && !addScr._w) { addScr._w = 1; addScr.addEventListener('click', hmiNewScreen); }
    if (hmiEdit) {
      hmiRenderEditor(host, screen);
      hmiRenderInspector();
    } else {
      hmiView = PlcHMI.render(host, screen, rt, { histKey: (state.program.id || 'prog') + ':' + (screen.id || 's1') });
      hmiRenderInspector();
    }
    var nameEl = $('#hmi-name');
    if (nameEl) nameEl.textContent = screen.name || 'شاشة المشغّل';
    var bindEl = $('#hmi-bind');
    if (bindEl) bindEl.textContent = screen.id === 'auto' ? 'مولّدة من البرنامج' : 'محفوظة مع البرنامج';
  }

  /* ============================== الساعة ============================ */

  function wireClock() {
    var pauseBtn = $('#btn-pause');
    if (pauseBtn) pauseBtn.addEventListener('click', function () {
      rt.setRunning(!rt.snap.running);
      toast(rt.snap.running ? 'الساعة شغالة' : 'الساعة واقفة');
    });

    var speedSel = $('#speed-select');
    if (speedSel) {
      speedSel.innerHTML = [['0.25', '×¼'], ['0.5', '×½'], ['1', '×1'], ['2', '×2'], ['5', '×5']]
        .map(function (o) { return '<option value="' + o[0] + '">' + o[1] + '</option>'; }).join('');
      speedSel.value = '1';
      speedSel.addEventListener('change', function () { rt.setSpeed(parseFloat(speedSel.value)); });
    }

    var stepBtn = $('#btn-step');
    if (stepBtn) stepBtn.addEventListener('click', function () {
      if (rt.snap.running) rt.setRunning(false);
      rt.step();
      toast('دورة مسح واحدة');
    });
  }

  /* ============================== الإقلاع =========================== */

  function buildProgSelects() {
    ['#prog-select', '#prog-select-2', '#prog-select-3', '#prog-select-4'].forEach(function (q) {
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
    wireClock();
    initAnalog();
    mbInit();
    wireHMIEditor();

    // كل صورة حالة بترسم، بس مش أكتر من ~٢٠ مرة في الثانية
    rt.onSnap(function () {
      var t = Date.now();
      if (t - lastUI < 45) return;
      lastUI = t;
      tickUI();
      tickAnalog(rt.snap);
      tickIoTable(rt.snap);
      mbTick();
    });
    setInterval(tickUI, 300);
    requestAnimationFrame(rafLoop);
    tickUI();

    // طول المشهد بيتظبط مع الشاشة ومع شريط التنقل
    window.addEventListener('resize', fitStage);
    window.addEventListener('orientationchange', function () { setTimeout(fitStage, 150); });
    if (window.ResizeObserver) {
      var tb = document.querySelector('.tabbar');
      if (tb) new ResizeObserver(fitStage).observe(tb);
    }

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function () {});
      });
    }
  }

  // مقبض للتشخيص والاختبار الآلي
  window.__sallam = {
    rt: rt, state: state, setTab: setTab, selectProgram: selectProgram,
    hmi: function () { return hmiView; },
    fitStage: fitStage,
    verify: function () { return PlcVerify.run(clean(state.program), currentProject()); },
    load: function (id) { selectProgram(id); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
