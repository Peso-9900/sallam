/* سلم — محرك تنفيذ منطق السلم (Ladder Logic Runtime)
 *
 * المحرك ده مستقل عن الواجهة: بياخد برنامج (شبكة رنقات) وبينفّذه في دورة مسح ثابتة،
 * بنفس الترتيب اللي أي PLC حقيقي بيعمله:
 *
 *   1) قراءة المدخلات (I) في «صورة المدخلات» — نسخة واحدة في أول الدورة
 *   2) حل المنطق من أعلى لتحت، ومن الشمال لليمين، على الصورة دي
 *   3) كتابة المخرجات: صورة المخرجات بتنزل على المخارج الفيزيائية مرة واحدة في آخر الدورة
 *   4) تحديث الماكينة الافتراضية (اللي بتغيّر المدخلات الفيزيائية للدورة الجاية)
 *
 * المدخلات اللي بتتغير أثناء الدورة مابتأثرش على نفس الدورة، والماكينة مابتشوفش
 * المخرج غير بعد ما الدورة تخلص — زي الـ PLC الحقيقي بالظبط.
 *
 * ملاحظة مقصودة: الملف (coil) بيكتب في صورة المخرجات في نفس اللحظة، فالرنق اللي
 * بعده بيقرا القيمة الجديدة في نفس الدورة (ده سلوك Rockwell وSiemens). اللي مابيحصلش
 * جوه الدورة هو إن المخرج الفيزيائي يتغيّر — ده بيتم مرة واحدة في آخر الدورة.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.Plc = factory(); }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  var AREA_SIZE = { I: 64, Q: 64, M: 256, MW: 256, MD: 64 };
  var WORD_MIN = -2147483648, WORD_MAX = 2147483647;

  /* ------------------------------------------------------------------ */
  /* العناوين                                                            */
  /* ------------------------------------------------------------------ */

  // I0.0 / Q0.3 / M0.1 / M12 / M0 / T1 / C2 / T1.DN / T1.EN / T1.TT / C1.DN
  function parseAddr(addr) {
    if (typeof addr !== 'string') return null;
    var a = addr.trim().toUpperCase().replace(/\s+/g, '');
    var m = /^([IQM])(\d+)\.([0-7])$/.exec(a);
    if (m) {
      var area = m[1], byte = parseInt(m[2], 10), bit = parseInt(m[3], 10);
      var idx = byte * 8 + bit;
      if (idx >= AREA_SIZE[area]) return null;
      return { area: area, index: idx };
    }
    m = /^M(\d+)$/.exec(a);
    if (m) {
      var mi = parseInt(m[1], 10);
      if (mi >= AREA_SIZE.M) return null;
      return { area: 'M', index: mi };
    }
    m = /^MD(\d+)$/.exec(a);
    if (m) {
      var mdi = parseInt(m[1], 10);
      if (mdi >= AREA_SIZE.MD) return null;
      return { area: 'MD', index: mdi };
    }
    m = /^([TC])(\d+)(?:\.(DN|EN|TT))?$/.exec(a);
    if (m) {
      var n = parseInt(m[2], 10);
      if (n < 1 || n > 99) return null;
      var member = m[3] || '';
      // العدّاد مالوش .EN ولا .TT — ليه .DN بس
      if (m[1] === 'C' && member && member !== 'DN') return null;
      return { area: m[1], index: n, member: member };
    }
    return null;
  }

  // تقريب الكلمة لمدى ١٦ بت بإشارة (زي INT في PLC)
  function toWord(v) {
    var n = Math.round(Number(v) || 0);
    n = n & 0xFFFF;
    return n > 32767 ? n - 65536 : n;
  }

  function isBitArea(addr) {
    var p = parseAddr(addr);
    return !!p && (p.area === 'I' || p.area === 'Q' || p.area === 'M');
  }

  // MW12 — كلمة ذاكرة (عدد صحيح ٣٢ بت)
  function parseWord(addr) {
    if (typeof addr !== 'string') return null;
    var a = addr.trim().toUpperCase().replace(/\s+/g, '');
    var m = /^MW(\d+)$/.exec(a);
    if (!m) return null;
    var i = parseInt(m[1], 10);
    if (i >= AREA_SIZE.MW) return null;
    return { area: 'MW', index: i };
  }

  /* المعاملات: رقم ثابت، أو MW، أو بت (I/Q/M)، أو عدّاد C، أو مؤقت T */
  function parseOperand(op) {
    if (typeof op === 'number' && isFinite(op)) return { type: 'lit', value: Math.round(op) };
    if (typeof op !== 'string') return null;
    var s = op.trim().toUpperCase().replace(/\s+/g, '');
    if (!s) return null;
    if (/^-?\d+$/.test(s)) return { type: 'lit', value: parseInt(s, 10) };
    if (/^-?\d+\.\d+$/.test(s)) return { type: 'lit', value: parseFloat(s), real: true };
    var w = parseWord(s);
    if (w) return { type: 'word', index: w.index };
    var p = parseAddr(s);
    if (p) {
      if (p.area === 'T') return { type: 'timer', index: p.index };
      if (p.area === 'C') return { type: 'counter', index: p.index };
      if (p.area === 'MD') return { type: 'real', index: p.index };
      return { type: 'bit', addr: s };
    }
    return null;
  }

  var CMP_OPS = ['==', '<>', '>', '>=', '<', '<='];

  function compare(a, op, b) {
    switch (op) {
      case '==': return a === b;
      case '<>': return a !== b;
      case '>': return a > b;
      case '>=': return a >= b;
      case '<': return a < b;
      case '<=': return a <= b;
      default: return false;
    }
  }

  function clampWord(v) {
    if (!isFinite(v)) return 0;
    v = Math.round(v);
    if (v > WORD_MAX) return WORD_MAX;
    if (v < WORD_MIN) return WORD_MIN;
    return v;
  }

  /* ------------------------------------------------------------------ */
  /* المحرك                                                              */
  /* ------------------------------------------------------------------ */

  function Engine(opts) {
    opts = opts || {};
    this.scanMs = opts.scanMs || 20;
    // bits.I = المدخلات الفيزيائية (الماكينة بتكتبها)، bits.Q = المخارج الفيزيائية (الماكينة بتقراها)
    // bits.M = ذاكرة البرنامج (بتعيش بين الدورات زي ما هي)
    this.bits = {
      I: new Uint8Array(AREA_SIZE.I),
      Q: new Uint8Array(AREA_SIZE.Q),
      M: new Uint8Array(AREA_SIZE.M)
    };
    // صور الدورة: البرنامج بيقرا ويكتب هنا، والنقل للفيزيائي في أول وآخر الدورة
    this.images = {
      I: new Uint8Array(AREA_SIZE.I),
      Q: new Uint8Array(AREA_SIZE.Q)
    };
    this.words = new Int32Array(AREA_SIZE.MW);
    // منطقة أرقام عائمة (REAL) — MD0..MD63، ٣٢ بت زي IEC
    this.reals = new Float32Array(AREA_SIZE.MD);
    this.timers = Object.create(null);
    this.counters = Object.create(null);
    this.program = null;
    this.scanCount = 0;
    this.scanUs = 0;
    this.cycleMs = 0;
    this.clockMs = 0;
    this.overruns = 0;
    this.divZero = 0;
    this._ons = Object.create(null);
    this._edge = Object.create(null);
    this.running = false;
    this._handle = null;
    this._last = 0;
    this.onAfterScan = null;
    this.inputSource = null; // { readInputs(engine) } — الماكينة الافتراضية
  }

  Engine.prototype.load = function (program) {
    this.program = program;
    this.reset();
    this._index();
  };

  // بنجهّز المؤقتات والعدادات من البرنامج قبل أول دورة
  Engine.prototype._index = function () {
    var self = this;
    if (!this.program) return;
    this.program.rungs.forEach(function (rung) {
      var out = rung.out;
      if (!out) return;
      if (out.kind === 'TON' || out.kind === 'TOF' || out.kind === 'RTO') {
        self.timer(out.addr, out.kind, out.preset || 0);
      } else if (out.kind === 'CTU' || out.kind === 'CTD') {
        self.counter(out.addr, out.preset || 0, out.kind);
      }
    });
  };

  Engine.prototype.timer = function (addr, type, preset) {
    var key = String(addr).toUpperCase();
    var t = this.timers[key];
    if (!t) {
      t = this.timers[key] = { addr: key, type: type || 'TON', preset: preset || 0, acc: 0, en: false, dn: false };
    }
    if (type) t.type = type;
    if (typeof preset === 'number') t.preset = preset;
    return t;
  };

  Engine.prototype.counter = function (addr, preset, type) {
    var key = String(addr).toUpperCase();
    var c = this.counters[key];
    if (!c) {
      // العدّاد التنازلي بيبدأ محمّل بالـ preset وبيعدّ لتحت
      c = this.counters[key] = {
        addr: key, type: type || 'CTU', preset: preset || 0,
        acc: (type === 'CTD' ? (preset || 0) : 0), dn: (type === 'CTD' && !(preset > 0)), prevCu: false
      };
    }
    if (type) c.type = type;
    if (typeof preset === 'number') c.preset = preset;
    return c;
  };

  Engine.prototype.reset = function () {
    this._ons = Object.create(null);
    this._edge = Object.create(null);
    this.bits.I.fill(0);
    this.bits.Q.fill(0);
    this.bits.M.fill(0);
    this.images.I.fill(0);
    this.images.Q.fill(0);
    this.words.fill(0);
    this.reals.fill(0);
    var k;
    for (k in this.timers) { this.timers[k].acc = 0; this.timers[k].dn = false; this.timers[k].en = false; }
    for (k in this.counters) {
      var cc = this.counters[k];
      cc.acc = cc.type === 'CTD' ? cc.preset : 0;
      cc.dn = cc.type === 'CTD';
      cc.prevCu = false;
    }
    this.scanCount = 0;
    this.clockMs = 0;
  };

  /* ---------------------- قراءة/كتابة البتات ------------------------ */

  // القراءة للبرنامج: I و Q من صور الدورة، M من الذاكرة الحيّة
  Engine.prototype.getBit = function (addr) {
    var p = parseAddr(addr);
    if (!p) return false;
    if (p.area === 'T') {
      var t = this.timers['T' + p.index];
      if (!t) return false;
      if (p.member === 'EN') return !!t.en;
      if (p.member === 'TT') return !!(t.en && !t.dn);
      return !!t.dn;
    }
    if (p.area === 'C') { var c = this.counters['C' + p.index]; return !!(c && c.dn); }
    if (p.area === 'I') return !!this.images.I[p.index];
    if (p.area === 'Q') return !!this.images.Q[p.index];
    return !!this.bits.M[p.index];
  };

  Engine.prototype.setBit = function (addr, v) {
    var p = parseAddr(addr);
    if (!p) return;
    if (p.area === 'T') { var t = this.timers['T' + p.index]; if (t) t.dn = !!v; return; }
    if (p.area === 'C') { var c = this.counters['C' + p.index]; if (c) c.dn = !!v; return; }
    // كتابة البرنامج على Q بتروح لصورة المخرجات، والفيزيائي بيتحدّث في آخر الدورة
    if (p.area === 'Q') { this.images.Q[p.index] = v ? 1 : 0; return; }
    if (p.area === 'I') { this.bits.I[p.index] = v ? 1 : 0; return; }
    this.bits.M[p.index] = v ? 1 : 0;
  };

  // صورة المخرجات الفيزيائية اللي الماكينة بتقراها
  Engine.prototype.outputBit = function (addr) {
    var p = parseAddr(addr);
    if (!p || p.area !== 'Q') return false;
    return !!this.bits.Q[p.index];
  };

  /* ------------------------- كلمات الذاكرة -------------------------- */

  Engine.prototype.getReal = function (addr) {
    var p = parseAddr(addr);
    if (!p || p.area !== 'MD') return 0;
    return this.reals[p.index];
  };

  Engine.prototype.setReal = function (addr, v) {
    var p = parseAddr(addr);
    if (!p || p.area !== 'MD') return;
    var n = Number(v);
    this.reals[p.index] = isFinite(n) ? n : 0;
  };

  Engine.prototype.getWord = function (addr) {
    var p = parseWord(addr);
    return p ? this.words[p.index] : 0;
  };

  Engine.prototype.setWord = function (addr, v) {
    var p = parseWord(addr);
    if (!p) return;
    this.words[p.index] = clampWord(v);
  };

  // قيمة أي معامل لحظة التنفيذ (بتتقرا من الحالة الحالية للمحرك)
  Engine.prototype.operandValue = function (op) {
    var p = parseOperand(op);
    if (!p) return 0;
    if (p.type === 'lit') return p.value;
    if (p.type === 'real') return this.reals[p.index];
    if (p.type === 'word') return this.words[p.index];
    if (p.type === 'bit') return this.getBit(p.addr) ? 1 : 0;
    if (p.type === 'counter') { var c = this.counters['C' + p.index]; return c ? c.acc : 0; }
    if (p.type === 'timer') { var t = this.timers['T' + p.index]; return t ? t.acc : 0; }
    return 0;
  };

  // المخرجات: للقراءة بس من برّه — بنكتب في I من الماكينة الافتراضية فقط
  Engine.prototype.forceInput = function (addr, v) {
    var p = parseAddr(addr);
    if (!p || p.area !== 'I') return;
    this.bits.I[p.index] = v ? 1 : 0;
  };

  /* -------------------------- دورة المسح ---------------------------- */

  Engine.prototype.scan = function (dtMs) {
    var t0 = now();
    if (!this.program) return;
    var dt = typeof dtMs === 'number' ? dtMs : this.scanMs;
    if (dt < 0) dt = 0;
    this.clockMs += dt;
    this.scanCount++;
    // متوسط زمن الدورة الفعلي (مش الزمن الاسمي)
    this.cycleMs = this.cycleMs ? this.cycleMs * 0.85 + dt * 0.15 : dt;

    // ١) صورة المدخلات: نسخة واحدة من المدخلات الفيزيائية. أي تغيير بعد كده
    // مابيوصلش للبرنامج غير في الدورة الجاية.
    this.images.I.set(this.bits.I);

    var self = this;
    for (var i = 0; i < this.program.rungs.length; i++) {
      var rung = this.program.rungs[i];
      if (!rung._live) rung._live = Object.create(null);
      var live = rung._live;
      var power = this._evalSeries(rung.nodes, true, live);
      live.__rung = power;
      this._applyOutput(rung.out, power, dt, live);
    }

    // ٢ب) كتلة Structured Text (لو موجودة): بتشتغل في نفس الدورة بعد الرنقات،
    // بنفس الذاكرة والمؤقتات — يعني متغيرات السلم وST مشتركة فعلًا.
    if (this.st && typeof this.st.run === 'function') {
      this.st.run(this, dt);
    }

    // ٣) كتابة المخرجات: صورة المخرجات بتنزل على المخارج الفيزيائية مرة واحدة
    this.bits.Q.set(this.images.Q);

    this.scanUs = Math.round((now() - t0) * 1000);
    if (this.scanUs > this.scanMs * 1000) this.overruns++;
    if (typeof this.onAfterScan === 'function') this.onAfterScan(this, dt);
  };

  function now() {
    if (typeof performance !== 'undefined' && performance.now) return performance.now();
    return Date.now();
  }

  // سلسلة عناصر: كل عنصر لازم يكون موصّل عشان الكهربا تكمل
  Engine.prototype._evalSeries = function (nodes, power, live) {
    var p = power;
    if (!nodes) return false;
    for (var i = 0; i < nodes.length; i++) {
      p = this._evalNode(nodes[i], p, live);
    }
    return p;
  };

  Engine.prototype._evalNode = function (node, power, live) {
    if (!node) return power;
    if (node.kind === 'contact') {
      var bit = this.getBit(node.addr);
      var closed = node.type === 'NC' ? !bit : !!bit;
      // التوصيل الفعلي = العنصر مقفول AND الكهربا واصلاله
      var flow = power && closed;
      live[node.id] = flow;
      node._closed = closed;
      node._flow = flow;
      return flow;
    }
    // تلامس حافة: P = حافة صاعدة، N = حافة هابطة. بيدّي كهربا لدورة واحدة بس.
    if (node.kind === 'edge') {
      var eb = this.getBit(node.addr);
      var ekey = node.id || ('edge_' + node.addr + '_' + (node.type || 'P'));
      var ewas = !!this._edge[ekey];
      var epulse = node.type === 'N' ? (ewas && !eb) : (!ewas && eb);
      this._edge[ekey] = eb;
      node._closed = epulse;
      node._bit = eb;
      var ef = power && epulse;
      live[node.id] = ef;
      node._flow = ef;
      return ef;
    }
    if (node.kind === 'compare') {
      var va = this.operandValue(node.a);
      var vb = this.operandValue(node.b);
      var hit = compare(va, node.op, vb);
      node._closed = hit;
      node._value = va + ' ' + node.op + ' ' + vb;
      var f = power && hit;
      live[node.id] = f;
      node._flow = f;
      return f;
    }
    if (node.kind === 'group') {
      var any = false;
      var branchFlows = [];
      for (var b = 0; b < node.branches.length; b++) {
        var r = this._evalSeries(node.branches[b], power, live);
        branchFlows.push(r);
        if (r) any = true;
      }
      node._branchFlows = branchFlows;
      var out = power && any;
      live[node.id] = out;
      node._flow = out;
      return out;
    }
    return power;
  };

  Engine.prototype._applyOutput = function (out, power, dt, live) {
    if (!out) return;
    switch (out.kind) {
      case 'coil':
        this.setBit(out.addr, power);
        break;
      case 'set':
        if (power) this.setBit(out.addr, true);
        break;
      case 'reset':
        if (power) this.setBit(out.addr, false);
        break;
      case 'TON': {
        var t = this.timer(out.addr, 'TON', out.preset || 0);
        t.preset = out.preset || 0;
        t.en = power;
        if (power) {
          t.acc = Math.min(t.acc + dt, t.preset);
          t.dn = t.acc >= t.preset;
        } else {
          // فقد التمكين قبل الوصول للـ preset = يصفّر (سلوك TON القياسي)
          t.acc = 0;
          t.dn = false;
        }
        break;
      }
      case 'TOF': {
        var f = this.timer(out.addr, 'TOF', out.preset || 0);
        f.preset = out.preset || 0;
        f.en = power;
        if (power) {
          f.acc = 0;
          f.dn = true;
        } else if (f.dn) {
          f.acc = Math.min(f.acc + dt, f.preset);
          if (f.acc >= f.preset) f.dn = false;
        }
        break;
      }
      case 'RTO': {
        // مؤقت حافظ: بيعدّ وهو مُمكَّن، وبيفضل محتفظ بالقيمة لو التمكين فصل
        var rt = this.timer(out.addr, 'RTO', out.preset || 0);
        rt.preset = out.preset || 0;
        rt.en = power;
        if (power && rt.acc < rt.preset) {
          rt.acc = Math.min(rt.acc + dt, rt.preset);
        }
        rt.dn = rt.acc >= rt.preset;
        break;
      }
      case 'RTR': {
        // تصفير المؤقت الحافظ — بيدوي على العنوان اللي في addr
        if (!power) break;
        var rp = parseAddr(out.addr);
        if (rp && rp.area === 'T') {
          var rr = this.timers['T' + rp.index];
          if (rr) { rr.acc = 0; rr.dn = false; }
        }
        break;
      }
      case 'ONS': {
        // نبضة واحدة بس عند الحافة الصاعدة: المخرج بيفضل ١ لدورة واحدة
        var key = out.id || ('ons' + out.addr);
        var was = !!this._ons[key];
        this.setBit(out.addr, power && !was);
        this._ons[key] = power;
        break;
      }
      case 'OSF': {
        // نبضة واحدة عند الحافة الهابطة
        var fkey = 'f' + (out.id || out.addr);
        var fwas = !!this._ons[fkey];
        this.setBit(out.addr, !power && fwas);
        this._ons[fkey] = power;
        break;
      }
      case 'CTU': {
        var c = this.counter(out.addr, out.preset || 0, 'CTU');
        c.preset = out.preset || 0;
        if (power && !c.prevCu) {
          c.acc++;
          if (c.acc >= c.preset) c.dn = true;
        }
        c.prevCu = power;
        break;
      }
      case 'CTD': {
        // عدّاد تنازلي: بيبدأ من الـ preset وبيعدّ لتحت على الحافة الصاعدة
        var cd = this.counter(out.addr, out.preset || 0, 'CTD');
        cd.preset = out.preset || 0;
        if (power && !cd.prevCu) cd.acc--;
        cd.prevCu = power;
        cd.dn = cd.acc <= 0;
        break;
      }
      case 'CTUD': {
        // عدّاد طالع/نازل: up على out.a وdown على out.b
        var cu = this.counter(out.addr, out.preset || 0, 'CTUD');
        cu.preset = out.preset || 0;
        var downPow = out.b ? !!this.getBit(String(out.b)) : false;
        var upEdge = power && !cu.prevCu;
        var downEdge = downPow && !cu.prevCd;
        if (upEdge && !downEdge) cu.acc++;
        else if (downEdge && !upEdge) cu.acc--;
        cu.prevCu = power;
        cu.prevCd = downPow;
        cu.dn = cu.acc >= cu.preset;
        break;
      }
      case 'BSL':
      case 'BSR': {
        if (!power) break;
        // إزاحة سجل بت على كلمة: عدد البتات من المعامل a
        var wcur = this.getWord(out.addr) & 0xffff;
        var nshift = Math.max(1, Math.min(15, Math.round(Number(this.operandValue(out.a)) || 1)));
        var carryIn = out.c ? (this.getBit(String(out.c)) ? 1 : 0) : 0;
        var wnext = wcur;
        for (var si = 0; si < nshift; si++) {
          if (out.kind === 'BSL') wnext = ((wnext << 1) & 0xffff) | carryIn;
          else wnext = (wnext >>> 1) | (carryIn ? 0x8000 : 0);
        }
        this.setWord(out.addr, wnext & 0xffff);
        break;
      }
      case 'RMOV':
      case 'RADD':
      case 'RSUB':
      case 'RMUL':
      case 'RDIV': {
        if (!power) break;
        // حساب عائم على MD: المعاملات بتترقّى تلقائيًا (MW → float)
        var va = Number(this.operandValue(out.a));
        var vb = Number(this.operandValue(out.b == null ? 0 : out.b));
        var vr = va;
        if (out.kind === 'RADD') vr = va + vb;
        else if (out.kind === 'RSUB') vr = va - vb;
        else if (out.kind === 'RMUL') vr = va * vb;
        else if (out.kind === 'RDIV') vr = vb === 0 ? 0 : va / vb;
        this.setReal(out.addr, vr);
        break;
      }
      case 'PID': {
        // حلقة PID موضعية: نفس معادلة بلوك ST بالظبط (نفس الحدود ومنع تشبّع التكامل)
        if (!this.pidState) this.pidState = Object.create(null);
        var pkey = String(out.addr).toUpperCase();
        var ts = dt / 1000;
        var pv = this.operandValue(out.pv);
        var sp = this.operandValue(out.sp);
        var kp = Number(out.kp) || 0, ki = Number(out.ki) || 0, kd = Number(out.kd) || 0;
        var lo = out.min == null ? 0 : Number(out.min);
        var hi = out.max == null ? 100 : Number(out.max);
        var err = sp - pv;
        var stt = this.pidState[pkey];
        if (!stt) stt = this.pidState[pkey] = { i: 0, prev: err };

        // وضع يدوي: بلوك PID بيقبل بت وضع (man) وكلمة مخرج يدوي (manVal).
        // التكامل بيتحسب بحيث لما ترجع لتلقائي المخرج مايقفزش — ده الـbumpless transfer.
        var manual = out.man ? !!this.getBit(String(out.man)) : false;
        if (manual) {
          var mv = out.manVal != null ? Number(this.operandValue(out.manVal)) : (stt.manOut == null ? lo : stt.manOut);
          if (!isFinite(mv)) mv = stt.manOut == null ? lo : stt.manOut;
          var mclamped = Math.max(lo, Math.min(hi, mv));
          var dTermM = kd * ((err - stt.prev) / ts);
          if (ki !== 0) stt.i = (mclamped - kp * err - dTermM) / ki;
          stt.prev = err;
          stt.manOut = mclamped;
          this.setWord(out.addr, Math.round(mclamped));
          break;
        }

        stt.i += err * ts;
        var raw = kp * err + ki * stt.i + kd * ((err - stt.prev) / ts);
        var clamped = Math.max(lo, Math.min(hi, raw));
        if (clamped !== raw) stt.i -= err * ts;  // anti-windup
        stt.prev = err;
        stt.manOut = clamped;   // آخر مخرج تلقائي = نقطة البداية لو اتحول ليدوي
        this.setWord(out.addr, Math.round(clamped));
        break;
      }
      case 'MOV':
        if (power) this.setWord(out.addr, this.operandValue(out.a));
        break;
      case 'ADD':
        if (power) this.setWord(out.addr, this.operandValue(out.a) + this.operandValue(out.b));
        break;
      case 'SUB':
        if (power) this.setWord(out.addr, this.operandValue(out.a) - this.operandValue(out.b));
        break;
      case 'MUL':
        if (power) this.setWord(out.addr, this.operandValue(out.a) * this.operandValue(out.b));
        break;
      case 'DIV': {
        if (!power) break;
        var den = this.operandValue(out.b);
        // القسمة على صفر: الناتج صفر بدل ما المحرك يرمي — PLC حقيقي بيحط خطأ، إحنا بنحطه في عدّاد
        if (den === 0) { this.setWord(out.addr, 0); this.divZero++; }
        else this.setWord(out.addr, Math.trunc(this.operandValue(out.a) / den));
        break;
      }
      case 'MOD': {
        if (!power) break;
        var md = this.operandValue(out.b);
        if (md === 0) { this.setWord(out.addr, 0); this.divZero++; }
        else this.setWord(out.addr, this.operandValue(out.a) % md);
        break;
      }
      case 'NEG':
        if (power) this.setWord(out.addr, -this.operandValue(out.a));
        break;
      case 'ABS':
        if (power) this.setWord(out.addr, Math.abs(this.operandValue(out.a)));
        break;
      case 'SQRT': {
        if (!power) break;
        var sv = this.operandValue(out.a);
        this.setWord(out.addr, sv > 0 ? Math.round(Math.sqrt(sv)) : 0);
        break;
      }
      case 'SHL':
        if (power) this.setWord(out.addr, toWord(this.operandValue(out.a) * Math.pow(2, Math.max(0, Math.min(31, this.operandValue(out.b))))));
        break;
      case 'SHR':
        if (power) this.setWord(out.addr, toWord(this.operandValue(out.a) / Math.pow(2, Math.max(0, Math.min(31, this.operandValue(out.b))))));
        break;
      case 'ROL': {
        if (!power) break;
        var rv = toWord(this.operandValue(out.a)) & 0xFFFF;
        var rn = Math.max(0, this.operandValue(out.b)) % 16;
        this.setWord(out.addr, toWord(((rv << rn) | (rv >>> (16 - rn))) & 0xFFFF));
        break;
      }
      case 'ROR': {
        if (!power) break;
        var rv2 = toWord(this.operandValue(out.a)) & 0xFFFF;
        var rn2 = Math.max(0, this.operandValue(out.b)) % 16;
        this.setWord(out.addr, toWord(((rv2 >>> rn2) | (rv2 << (16 - rn2))) & 0xFFFF));
        break;
      }
      case 'WAND':
        if (power) this.setWord(out.addr, toWord(this.operandValue(out.a) & this.operandValue(out.b)));
        break;
      case 'WOR':
        if (power) this.setWord(out.addr, toWord(this.operandValue(out.a) | this.operandValue(out.b)));
        break;
      case 'WXOR':
        if (power) this.setWord(out.addr, toWord(this.operandValue(out.a) ^ this.operandValue(out.b)));
        break;
      case 'MASK': {
        // بت الماسك في b: لو ١ بيسيب البت، لو ٠ بيصفّره
        if (!power) break;
        this.setWord(out.addr, toWord(this.operandValue(out.a) & this.operandValue(out.b)));
        break;
      }
      case 'SCALE': {
        // تحويل إشارة تناظرية: a = الخام (٠..٣٢٧٦٧ مثلاً)، b = أعلى المدى الهندسي
        // الناتج = a / 32767 * b (بنسبة خطية) — الحساب في out.min/out.max لو موجودين
        if (!power) break;
        var raw = this.operandValue(out.a);
        var hi = this.operandValue(out.b) || 0;
        var lo = typeof out.min === 'number' ? out.min : 0;
        var rawMax = typeof out.max === 'number' && out.max > 0 ? out.max : 32767;
        var val = lo + (raw / rawMax) * (hi - lo);
        this.setWord(out.addr, Math.round(val));
        break;
      }
      case 'RES': {
        if (!power) break;
        var p = parseAddr(out.addr);
        if (!p) break;
        if (p.area === 'C') {
          var cc = this.counters['C' + p.index];
          if (cc) { cc.acc = cc.type === 'CTD' ? cc.preset : 0; cc.dn = cc.type === 'CTD' ? cc.acc <= 0 : false; }
        } else if (p.area === 'T') {
          var tt = this.timers['T' + p.index];
          if (tt) { tt.acc = 0; tt.dn = false; }
        } else {
          this.setBit(out.addr, false);
        }
        break;
      }
    }
    if (live) live.__out = power;
  };

  /* ------------------------ حلقة التشغيل ---------------------------- */

  Engine.prototype.start = function () {
    if (this.running) return;
    this.running = true;
    var self = this;
    this._last = now();
    var tick = function () {
      if (!self.running) return;
      var t = now();
      var dt = t - self._last;
      self._last = t;
      // لو التاب كان في الخلفية: منقفزش الوقت عشان المؤقتات تفضل واقعية
      if (dt > 250) dt = self.scanMs;
      if (self.inputSource && self.inputSource.readInputs) self.inputSource.readInputs(self);
      self.scan(dt);
      if (self.inputSource && self.inputSource.update) self.inputSource.update(self, dt);
      self._handle = setTimeout(tick, Math.max(0, self.scanMs - (now() - t)));
    };
    this._handle = setTimeout(tick, this.scanMs);
  };

  Engine.prototype.stop = function () {
    this.running = false;
    if (this._handle) { clearTimeout(this._handle); this._handle = null; }
  };

  /* --------------------------- تحقق -------------------------------- */

  var OUTPUT_KINDS = ['coil', 'set', 'reset', 'TON', 'TOF', 'RTO', 'CTU', 'CTD', 'CTUD', 'RES', 'RTR', 'ONS', 'OSF',
    'MOV', 'ADD', 'SUB', 'MUL', 'DIV', 'MOD', 'NEG', 'ABS', 'SQRT',
    'SHL', 'SHR', 'BSL', 'BSR', 'ROL', 'ROR', 'WAND', 'WOR', 'WXOR', 'MASK', 'SCALE', 'PID',
    'RMOV', 'RADD', 'RSUB', 'RMUL', 'RDIV'];
  var MATH_KINDS = ['MOV', 'ADD', 'SUB', 'MUL', 'DIV', 'MOD', 'NEG', 'ABS', 'SQRT',
    'SHL', 'SHR', 'BSL', 'BSR', 'ROL', 'ROR', 'WAND', 'WOR', 'WXOR', 'MASK', 'SCALE'];
  var REAL_KINDS = ['RMOV', 'RADD', 'RSUB', 'RMUL', 'RDIV'];

  function validate(program) {
    var errors = [];
    if (!program || !Array.isArray(program.rungs)) {
      return ['البرنامج مش سليم: مفيش رنقات'];
    }
    program.rungs.forEach(function (rung, i) {
      var label = 'الرنق ' + (i + 1);
      walk(rung.nodes, label);
      var out = rung.out;
      if (!out || OUTPUT_KINDS.indexOf(out.kind) === -1) {
        errors.push(label + ': المخرج مش معروف');
        return;
      }
      if (REAL_KINDS.indexOf(out.kind) !== -1) {
        var rp = parseAddr(out.addr);
        if (!rp || rp.area !== 'MD') { errors.push(label + ': ناتج الحساب العائم لازم يكون MD0 إلى MD63 (' + out.addr + ')'); return; }
        var okA = parseOperand(out.a) !== null;
        var okB = out.kind === 'RMOV' || out.b == null || parseOperand(out.b) !== null;
        if (!okA || !okB) errors.push(label + ': معامل مش معروف في ' + out.kind);
        return;
      }
      var isMath = MATH_KINDS.indexOf(out.kind) !== -1 || out.kind === 'PID';
      var p = isMath ? parseWord(out.addr) : parseAddr(out.addr);
      if (!p) { errors.push(label + ': عنوان المخرج غلط (' + out.addr + ')'); return; }
      if (out.kind === 'TON' || out.kind === 'TOF' || out.kind === 'RTO') {
        if (p.area !== 'T') errors.push(label + ': المؤقت لازم يكون على T (مثال T1)');
        if (!(out.preset > 0)) errors.push(label + ': المؤقت محتاج زمن أكبر من صفر');
      } else if (out.kind === 'RTR') {
        if (p.area !== 'T') errors.push(label + ': تصفير المؤقت الحافظ لازم يكون على T');
      } else if (out.kind === 'ONS' || out.kind === 'OSF') {
        if (p.area === 'I') errors.push(label + ': نبضة ' + out.kind + ' بتكتب على مخرج، مش مدخل');
        if (p.area === 'T' || p.area === 'C') errors.push(label + ': نبضة ' + out.kind + ' بتكتب على بت (M أو Q)');
      } else if (out.kind === 'CTU' || out.kind === 'CTD' || out.kind === 'CTUD') {
        if (p.area !== 'C') errors.push(label + ': العداد لازم يكون على C (مثال C1)');
        if (!(out.preset >= 1)) errors.push(label + ': العداد محتاج قيمة أكبر من صفر');
        if (out.kind === 'CTUD' && out.b && !parseAddr(String(out.b))) errors.push(label + ': مدخل العدّ التنازلي غلط (' + out.b + ')');
      } else if (out.kind === 'RES') {
        if (p.area !== 'C' && p.area !== 'T' && p.area !== 'M' && p.area !== 'Q') {
          errors.push(label + ': RES بيتصفّر C أو T أو M أو Q');
        }
      } else if (out.kind === 'PID') {
        if (p.area !== 'MW') { errors.push(label + ': مخرج PID لازم يكون كلمة MW (مثال MW12)'); return; }
        if (out.man) { var pm = parseOperand(out.man); if (!pm || pm.type !== 'bit') errors.push(label + ': بت الوضع اليدوي لازم يكون بت (M0.2 مثلاً)'); }
        if (out.manVal) { var pv2 = parseOperand(out.manVal); if (!pv2 || (pv2.area && pv2.area !== 'MW')) errors.push(label + ': كلمة المخرج اليدوي لازم تكون MW'); }
        if (!parseOperand(out.pv)) errors.push(label + ': PID محتاج عنوان القياس PV (مثال MW10)');
        if (!parseOperand(out.sp)) errors.push(label + ': PID محتاج عنوان نقطة الضبط SP (مثال MW13)');
      } else if (MATH_KINDS.indexOf(out.kind) !== -1) {
        if (p.area !== 'MW') { errors.push(label + ': ناتج العملية لازم يتحط في MW (مثال MW10)'); return; }
        if (!parseOperand(out.a)) errors.push(label + ': المعامل الأول غلط (' + out.a + ')');
        var single = out.kind === 'MOV' || out.kind === 'BSL' || out.kind === 'BSR';
        if (!single && !parseOperand(out.b)) errors.push(label + ': المعامل الثاني غلط (' + out.b + ')');
      } else {
        if (p.area === 'I') errors.push(label + ': مينفعش تكتب على مدخل I — المدخلات بتيجي من الماكينة');
        if (p.area === 'T' || p.area === 'C') errors.push(label + ': الملف (coil) مينفعش على T أو C');
      }
    });

    function walk(nodes, label) {
      if (!nodes) return;
      nodes.forEach(function (n) {
        if (n.kind === 'contact') {
          var p = parseAddr(n.addr);
          if (!p) errors.push(label + ': عنوان غلط (' + n.addr + ')');
          if (n.type !== 'NO' && n.type !== 'NC') errors.push(label + ': نوع التلامس لازم NO أو NC');
        } else if (n.kind === 'edge') {
          if (!parseAddr(n.addr)) errors.push(label + ': عنوان غلط (' + n.addr + ')');
          if (n.type !== 'P' && n.type !== 'N') errors.push(label + ': تلامس الحافة لازم P أو N');
        } else if (n.kind === 'compare') {
          if (!parseOperand(n.a)) errors.push(label + ': معامل المقارنة غلط (' + n.a + ')');
          if (!parseOperand(n.b)) errors.push(label + ': معامل المقارنة غلط (' + n.b + ')');
          if (CMP_OPS.indexOf(n.op) === -1) errors.push(label + ': عملية مقارنة مش معروفة (' + n.op + ')');
        } else if (n.kind === 'group') {
          if (!n.branches || !n.branches.length) errors.push(label + ': فرع متوازي فاضي');
          (n.branches || []).forEach(function (b) { walk(b, label); });
        } else {
          errors.push(label + ': عنصر مش معروف');
        }
      });
    }
    return errors;
  }

  /* ------------------------ أدوات البرنامج -------------------------- */

  var uidCounter = 0;
  function newId(prefix) {
    uidCounter++;
    return (prefix || 'n') + '_' + Date.now().toString(36) + uidCounter.toString(36);
  }

  // بيمشي على كل العناصر ويعطيها ids (الواجهة بتحتاجها للـ SVG)
  function indexNodes(program) {
    if (!program) return program;
    program.rungs.forEach(function (rung) {
      if (!rung.id) rung.id = newId('r');
      walk(rung.nodes);
      if (!rung.out.id) rung.out.id = newId('o');
    });
    function walk(nodes) {
      (nodes || []).forEach(function (n) {
        if (!n.id) n.id = newId('n');
        if (n.kind === 'group') (n.branches || []).forEach(walk);
      });
    }
    return program;
  }

  return {
    Engine: Engine,
    validate: validate,
    parseAddr: parseAddr,
    parseWord: parseWord,
    parseOperand: parseOperand,
    isBitArea: isBitArea,
    indexNodes: indexNodes,
    newId: newId,
    CMP_OPS: CMP_OPS,
    OUTPUT_KINDS: OUTPUT_KINDS,
    MATH_KINDS: MATH_KINDS,
    REAL_KINDS: REAL_KINDS
  };
});
