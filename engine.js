/* سلم — محرك تنفيذ منطق السلم (Ladder Logic Runtime)
 *
 * المحرك ده مستقل عن الواجهة: بياخد برنامج (شبكة رنقات) وبينفّذه في دورة مسح ثابتة،
 * بنفس الترتيب اللي أي PLC حقيقي بيعمله:
 *
 *   1) قراءة المدخلات (I) — نسخة واحدة في أول الدورة
 *   2) حل المنطق من أعلى لتحت، ومن الشمال لليمين
 *   3) كتابة المخرجات (Q)
 *   4) تحديث الماكينة الافتراضية (اللي بتغيّر المدخلات للدورة الجاية)
 *
 * المدخلات اللي بتتغير أثناء الدورة مابتأثرش على نفس الدورة — زي الـ PLC الحقيقي بالظبط.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.Plc = factory(); }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  var AREA_SIZE = { I: 64, Q: 64, M: 256 };

  /* ------------------------------------------------------------------ */
  /* العناوين                                                            */
  /* ------------------------------------------------------------------ */

  // I0.0 / Q0.3 / M0.1 / M12 / M0 / T1 / C2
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
    m = /^([TC])(\d+)$/.exec(a);
    if (m) {
      var n = parseInt(m[2], 10);
      if (n < 1 || n > 99) return null;
      return { area: m[1], index: n };
    }
    return null;
  }

  function isBitArea(addr) {
    var p = parseAddr(addr);
    return !!p && (p.area === 'I' || p.area === 'Q' || p.area === 'M');
  }

  /* ------------------------------------------------------------------ */
  /* المحرك                                                              */
  /* ------------------------------------------------------------------ */

  function Engine(opts) {
    opts = opts || {};
    this.scanMs = opts.scanMs || 20;
    this.bits = {
      I: new Uint8Array(AREA_SIZE.I),
      Q: new Uint8Array(AREA_SIZE.Q),
      M: new Uint8Array(AREA_SIZE.M)
    };
    this.timers = Object.create(null);
    this.counters = Object.create(null);
    this.program = null;
    this.scanCount = 0;
    this.scanUs = 0;
    this.cycleMs = 0;
    this.clockMs = 0;
    this.overruns = 0;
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
      if (out.kind === 'TON' || out.kind === 'TOF') {
        self.timer(out.addr, out.kind, out.preset || 0);
      } else if (out.kind === 'CTU') {
        self.counter(out.addr, out.preset || 0);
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

  Engine.prototype.counter = function (addr, preset) {
    var key = String(addr).toUpperCase();
    var c = this.counters[key];
    if (!c) {
      c = this.counters[key] = { addr: key, preset: preset || 0, acc: 0, dn: false, prevCu: false };
    }
    if (typeof preset === 'number') c.preset = preset;
    return c;
  };

  Engine.prototype.reset = function () {
    this.bits.I.fill(0);
    this.bits.Q.fill(0);
    this.bits.M.fill(0);
    var k;
    for (k in this.timers) { this.timers[k].acc = 0; this.timers[k].dn = false; this.timers[k].en = false; }
    for (k in this.counters) { this.counters[k].acc = 0; this.counters[k].dn = false; this.counters[k].prevCu = false; }
    this.scanCount = 0;
    this.clockMs = 0;
  };

  /* ---------------------- قراءة/كتابة البتات ------------------------ */

  Engine.prototype.getBit = function (addr) {
    var p = parseAddr(addr);
    if (!p) return false;
    if (p.area === 'T') { var t = this.timers['T' + p.index]; return !!(t && t.dn); }
    if (p.area === 'C') { var c = this.counters['C' + p.index]; return !!(c && c.dn); }
    return !!this.bits[p.area][p.index];
  };

  Engine.prototype.setBit = function (addr, v) {
    var p = parseAddr(addr);
    if (!p) return;
    if (p.area === 'T') { var t = this.timers['T' + p.index]; if (t) t.dn = !!v; return; }
    if (p.area === 'C') { var c = this.counters['C' + p.index]; if (c) c.dn = !!v; return; }
    this.bits[p.area][p.index] = v ? 1 : 0;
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

    var self = this;
    for (var i = 0; i < this.program.rungs.length; i++) {
      var rung = this.program.rungs[i];
      if (!rung._live) rung._live = Object.create(null);
      var live = rung._live;
      var power = this._evalSeries(rung.nodes, true, live);
      live.__rung = power;
      this._applyOutput(rung.out, power, dt, live);
    }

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
      case 'CTU': {
        var c = this.counter(out.addr, out.preset || 0);
        c.preset = out.preset || 0;
        if (power && !c.prevCu) {
          c.acc++;
          if (c.acc >= c.preset) c.dn = true;
        }
        c.prevCu = power;
        break;
      }
      case 'RES': {
        if (!power) break;
        var p = parseAddr(out.addr);
        if (!p) break;
        if (p.area === 'C') {
          var cc = this.counters['C' + p.index];
          if (cc) { cc.acc = 0; cc.dn = false; }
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

  var OUTPUT_KINDS = ['coil', 'set', 'reset', 'TON', 'TOF', 'CTU', 'RES'];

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
      var p = parseAddr(out.addr);
      if (!p) { errors.push(label + ': عنوان المخرج غلط (' + out.addr + ')'); return; }
      if (out.kind === 'TON' || out.kind === 'TOF') {
        if (p.area !== 'T') errors.push(label + ': المؤقت لازم يكون على T (مثال T1)');
        if (!(out.preset > 0)) errors.push(label + ': المؤقت محتاج زمن أكبر من صفر');
      } else if (out.kind === 'CTU') {
        if (p.area !== 'C') errors.push(label + ': العداد لازم يكون على C (مثال C1)');
        if (!(out.preset >= 1)) errors.push(label + ': العداد محتاج قيمة أكبر من صفر');
      } else if (out.kind === 'RES') {
        if (p.area !== 'C' && p.area !== 'T' && p.area !== 'M' && p.area !== 'Q') {
          errors.push(label + ': RES بيتصفّر C أو T أو M أو Q');
        }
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
    isBitArea: isBitArea,
    indexNodes: indexNodes,
    newId: newId
  };
});
