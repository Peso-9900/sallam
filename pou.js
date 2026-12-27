/* سَلَّم — POUs: بلوكات وظيفية قابلة لإعادة الاستخدام + UDT
 *
 * الفكرة: البلوك بيتكتب مرة (body) بعناوين رموز زي %start% و%T1%، والـinstance
 * بيدّي كل رمز عنوان حقيقي. وقت التحميل بنوسّع الـinstances لرنقات عادية
 * وبنحطها ورا رنقات البرنامج الرئيسي — فالماكينة بتفضل بتنفّذ قائمة رنقات مسطحة
 * زي ما هي، وسلوك البرامج القديمة مايتغيّرش.
 *
 * schemaVersion:
 *   1 — برنامج قديم جدًا (rungs بس)
 *   2 — الحالي (rungs + st + hmi + tags + plant)
 *   3 — بيضيف pous و udts و instances (كلها اختيارية، ولو مش موجودة بتتحوّل لمصفوفات فاضية)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.PlcPou = factory(); }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  var SCHEMA = 3;
  var seq = 0;
  function nid(p) { seq++; return (p || 'p') + seq.toString(36) + Math.floor(Math.random() * 1296).toString(36); }

  /* ------------------------- بلوكات جاهزة ------------------------- */
  function builtins() {
    return [
      {
        id: 'fb-seal-in', name: 'قفل ذاتي (تشغيل/إيقاف/أوفرلود)', kind: 'fb',
        params: [
          { name: 'start', label: 'زرار تشغيل', addr: true },
          { name: 'stop', label: 'زرار إيقاف', addr: true },
          { name: 'overload', label: 'أوفرلود', addr: true },
          { name: 'out', label: 'المخرج', addr: true }
        ],
        body: [{
          comment: 'قفل ذاتي: التشغيل بيلف حوالين المخرج نفسه',
          nodes: [{ kind: 'group', branches: [[{ kind: 'contact', addr: '%start%', type: 'NO' }], [{ kind: 'contact', addr: '%out%', type: 'NO' }]] },
                  { kind: 'contact', addr: '%stop%', type: 'NC' },
                  { kind: 'contact', addr: '%overload%', type: 'NC' }],
          out: { kind: 'coil', addr: '%out%' }
        }]
      },
      {
        id: 'fb-ton-lamp', name: 'لمبة بعد تأخير TON', kind: 'fb',
        params: [
          { name: 'enable', label: 'شرط التشغيل', addr: true },
          { name: 'lamp', label: 'اللمبة', addr: true },
          { name: 'T', label: 'المؤقت', addr: true, kind: 'timer' },
          { name: 'preset', label: 'الزمن (مللي)', value: 3000 }
        ],
        body: [
          { comment: 'المؤقت بيعدّ طول ما الشرط واصل', nodes: [{ kind: 'contact', addr: '%enable%', type: 'NO' }], out: { kind: 'TON', addr: '%T%', preset: '%preset%' } },
          { comment: 'لما المؤقت يخلص اللمبة تنوّر', nodes: [{ kind: 'contact', addr: '%T%', type: 'NO' }], out: { kind: 'coil', addr: '%lamp%' } }
        ]
      },
      {
        id: 'fb-ctu-batch', name: 'عدّاد دفعة CTU', kind: 'fb',
        params: [
          { name: 'count', label: 'حساس العدّ', addr: true },
          { name: 'reset', label: 'إعادة ضبط', addr: true },
          { name: 'C', label: 'العداد', addr: true, kind: 'counter' },
          { name: 'preset', label: 'الحد', value: 5 },
          { name: 'done', label: 'لمبة اكتمال الدفعة', addr: true }
        ],
        body: [
          { comment: 'كل نبضة على الحساس = عدّة واحدة', nodes: [{ kind: 'contact', addr: '%count%', type: 'NO' }], out: { kind: 'CTU', addr: '%C%', preset: '%preset%' } },
          { comment: 'لمبة اكتمال الدفعة', nodes: [{ kind: 'contact', addr: '%C%', type: 'NO' }], out: { kind: 'coil', addr: '%done%' } },
          { comment: 'إعادة الضبط', nodes: [{ kind: 'contact', addr: '%reset%', type: 'NO' }], out: { kind: 'RES', addr: '%C%' } }
        ]
      }
    ];
  }

  /* ------------------------- normalize / migrate ------------------------- */
  function normalize(p) {
    if (!p || typeof p !== 'object') return p;
    if (!Array.isArray(p.pous)) p.pous = [];
    if (!Array.isArray(p.udts)) p.udts = [];
    if (!Array.isArray(p.instances)) p.instances = [];
    if (typeof p.schemaVersion !== 'number') p.schemaVersion = SCHEMA;
    if (p.schemaVersion < SCHEMA) p.schemaVersion = SCHEMA;
    p.pous.forEach(function (f) {
      if (!f.id) f.id = nid('fb');
      if (!Array.isArray(f.params)) f.params = [];
      if (!Array.isArray(f.body)) f.body = [];
      if (!f.kind) f.kind = 'fb';
    });
    p.instances.forEach(function (i) {
      if (!i.id) i.id = nid('in');
      if (!i.map || typeof i.map !== 'object') i.map = {};
    });
    p.udts.forEach(function (u) {
      if (!u.id) u.id = nid('udt');
      if (!Array.isArray(u.fields)) u.fields = [];
    });
    return p;
  }

  // بياخد أي حاجة محفوظة (برنامج واحد، أو متجر {v, programs}) ويرجّعها v3
  function migrate(raw) {
    if (!raw || typeof raw !== 'object') return raw;
    if (Array.isArray(raw.programs)) {
      raw.programs = raw.programs.map(normalize);
      raw.v = Math.max(Number(raw.v) || 1, SCHEMA);
      return raw;
    }
    return normalize(raw);
  }

  /* ------------------------- توسيع البلوكات ------------------------- */
  function subst(val, map) {
    if (typeof val === 'string') {
      var m = /^%([A-Za-z0-9_]+)%$/.exec(val);
      if (m && map[m[1]] !== undefined) return map[m[1]];
      return val;
    }
    return val;
  }

  function cloneWithMap(node, map) {
    if (Array.isArray(node)) return node.map(function (x) { return cloneWithMap(x, map); });
    if (!node || typeof node !== 'object') return subst(node, map);
    var out = {};
    Object.keys(node).forEach(function (k) {
      var v = node[k];
      if (k === 'id') return;
      if (k === 'addr') { out[k] = subst(v, map); return; }
      if (k === 'preset' || k === 'type' || k === 'kind') { out[k] = subst(v, map); return; }
      out[k] = cloneWithMap(v, map);
    });
    out.id = nid('e');
    return out;
  }

  /* ------------------------- بلوكات مخصصة يكتبها المستخدم ------------------------- */
  // سطور زي: start = زرار تشغيل   |   T = المؤقت (timer)   |   preset = 3000
  function parseParams(text) {
    var out = [];
    var lines = String(text || '').split(/\r?\n/);
    lines.forEach(function (line) {
      var t = line.trim();
      if (!t || t.charAt(0) === '#') return;
      var kind = '';
      var km = /\(\s*(timer|counter|value)\s*\)\s*$/i.exec(t);
      if (km) { kind = km[1].toLowerCase(); t = t.slice(0, km.index).trim(); }
      var parts = t.split('=');
      var name = (parts.shift() || '').trim();
      if (!name) return;
      var rest = parts.join('=').trim();
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) return;
      var pr = { name: name, label: rest || name, addr: true };
      if (kind === 'timer' || kind === 'counter') pr.kind = kind;
      if (kind === 'value') {
        pr.addr = false;
        pr.value = rest === '' ? 0 : (Number(rest) || 0);
        pr.label = name;
      }
      out.push(pr);
    });
    return out;
  }

  function newPou(name, params) {
    var nm = String(name || '').trim();
    if (!nm) return null;
    return { id: nid('fb'), name: nm, kind: 'fb', params: params || [], body: [] };
  }

  // عنوان مبدئي لكل رمز حسب نوعه — للمعاينة والفحص قبل ما الـinstance يدّي عنوان حقيقي
  function paramDefaults(pou) {
    var map = {};
    ((pou && pou.params) || []).forEach(function (p) {
      if (p.value !== undefined) { map[p.name] = p.value; return; }
      if (p.kind === 'timer') { map[p.name] = 'T1'; return; }
      if (p.kind === 'counter') { map[p.name] = 'C1'; return; }
      map[p.name] = 'M0.0';
    });
    return map;
  }

  // نسخة من الجسم بعناوين مبدئية — للفحص والعرض بس، مش للتنفيذ
  function previewRungs(pou) {
    var map = paramDefaults(pou);
    return ((pou && pou.body) || []).map(function (r) {
      var copy = cloneWithMap(r, map);
      copy.id = nid('r');
      return copy;
    });
  }

  function findFb(program, typeId) {
    var list = (program.pous || []).concat(builtins());
    return list.filter(function (f) { return f.id === typeId; })[0] || null;
  }

  function expandInstance(program, inst) {
    var fb = findFb(program, inst.typeId || inst.type);
    if (!fb) return [];
    var map = {};
    Object.keys(inst.map || {}).forEach(function (k) { map[k] = inst.map[k]; });
    // قيم ثابتة من تعريف البلوك (زي preset)
    fb.params.forEach(function (p) {
      if (map[p.name] === undefined && p.value !== undefined) map[p.name] = p.value;
    });
    return fb.body.map(function (r) {
      var copy = cloneWithMap(r, map);
      copy.id = nid('r');
      if (copy.out && !copy.out.id) copy.out.id = nid('o');
      copy.comment = '[' + (inst.name || fb.name) + '] ' + (r.comment || '');
      return copy;
    });
  }

  // رنقات البرنامج الرئيسي + كل الـinstances موسّعة، بترتيب التعريف
  function expandAll(program) {
    if (!program) return [];
    var rungs = Array.isArray(program.rungs) ? program.rungs.slice() : [];
    (program.instances || []).forEach(function (inst) {
      rungs = rungs.concat(expandInstance(program, inst));
    });
    return rungs;
  }

  function missingParams(program, inst) {
    var fb = findFb(program, inst.typeId || inst.type);
    if (!fb) return ['نوع البلوك مش موجود'];
    return fb.params.filter(function (p) {
      if (p.addr && !(inst.map && inst.map[p.name])) return p.label || p.name;
      return false;
    }).map(function (x) { return typeof x === 'string' ? x : (x.label || x.name); });
  }

  /* ------------------------- UDT ------------------------- */
  function udtAddr(program, ref) {
    var parts = String(ref || '').split('.');
    if (parts.length !== 2) return null;
    var u = (program.udts || []).filter(function (x) { return x.name === parts[0]; })[0];
    if (!u) return null;
    var f = (u.fields || []).filter(function (x) { return x.name === parts[1]; })[0];
    return f ? f.addr : null;
  }

  // استبدال المراجع Struct.field في كود ST بعناوينها
  function resolveUdtRefs(code, program) {
    var out = String(code || '');
    (program.udts || []).forEach(function (u) {
      (u.fields || []).forEach(function (f) {
        var re = new RegExp('\\b' + u.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\.' + f.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'g');
        out = out.replace(re, f.addr);
      });
    });
    return out;
  }

  return {
    SCHEMA: SCHEMA, builtins: builtins, normalize: normalize, migrate: migrate,
    expandAll: expandAll, expandInstance: expandInstance, findFb: findFb,
    missingParams: missingParams, udtAddr: udtAddr, resolveUdtRefs: resolveUdtRefs,
    parseParams: parseParams, newPou: newPou, paramDefaults: paramDefaults, previewRungs: previewRungs
  };
});
