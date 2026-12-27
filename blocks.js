/* سَلَّم — مكتبة البلوكات (بتتشارك بين كل البرامج)
 *
 * الرنق بيتحفظ كبلوك باسم، وبعدين يتدرج في أي برنامج تاني. البلوك بيتخزن
 * كبيانات (نفس شكل الرنق)، ولحظة الإدراج بنعمل نسخة جديدة بمعرّفات جديدة
 * عشان مايبقاش فيه عنصرين بنفس الـid في نفس البرنامج.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PlcBlocks = factory();
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  var KEY = 'sallam.blocks.v1';
  var seq = 0;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function nextId(p) { seq++; return (p || 'b') + Date.now().toString(36) + seq; }

  function make(rung, name) {
    if (!rung || !rung.nodes || !rung.nodes.length) throw new Error('الرنق فاضي — مفيش حاجة تتحفظ');
    return {
      id: nextId('blk'),
      name: String(name || '').trim() || 'بلوك',
      comment: rung.comment || '',
      nodes: clone(rung.nodes),
      out: clone(rung.out || { kind: 'coil', addr: 'Q0.0' }),
      at: Date.now()
    };
  }

  // نسخة قابلة للإدراج: نفس المنطق بمعرّفات جديدة
  function fresh(block, idFn) {
    var gen = idFn || nextId;
    function walk(list) {
      return (list || []).map(function (n) {
        var c = clone(n);
        c.id = gen('c');
        if (c.kind === 'group' && c.branches) c.branches = c.branches.map(walk);
        return c;
      });
    }
    return {
      id: gen('r'),
      comment: block.comment || block.name || 'من المكتبة',
      nodes: walk(block.nodes),
      out: Object.assign(clone(block.out || { kind: 'coil', addr: 'Q0.0' }), { id: gen('o') })
    };
  }

  function validate(block) {
    var errs = [];
    if (!block || typeof block !== 'object') return ['البلوك مش بيانات'];
    if (!block.name) errs.push('البلوك من غير اسم');
    if (!Array.isArray(block.nodes) || !block.nodes.length) errs.push('البلوك من غير عناصر');
    if (!block.out || !block.out.addr) errs.push('البلوك من غير مخرج');
    return errs;
  }

  function load(raw) {
    var list;
    try { list = JSON.parse(raw || '[]'); } catch (e) { return []; }
    if (!Array.isArray(list)) return [];
    return list.filter(function (b) { return validate(b).length === 0; });
  }

  function add(list, block) {
    var errs = validate(block);
    if (errs.length) throw new Error(errs[0]);
    var out = (list || []).filter(function (b) { return b.id !== block.id; });
    out.unshift(block);
    return out;
  }

  function remove(list, id) {
    return (list || []).filter(function (b) { return b.id !== id; });
  }

  return { KEY: KEY, make: make, fresh: fresh, validate: validate, load: load, add: add, remove: remove };
});
