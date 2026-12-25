/* سَلَّم — SFC (Sequential Function Chart)
 *
 * الخطوات بتتكتب كبيتات (M10.x)، والانتقالات شروط على بايت، والتحويل بيرجّع رنقات سلم
 * المحرك بينفّذها بنفس الماسح — يعني التسلسل بيشتغل على المصنع مش رسمة.
 *
 * قاعدة كل خطوة (نفس منطق IEC 61131-3):
 *   S_i := (S_i OR (S_(i-1) AND T_(i-1))) AND NOT S_(i+1)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.PlcSFC = factory(); }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  var seq = 0;
  function nid(p) { return p + (++seq); }
  function contact(addr, type) { return { id: nid('c'), kind: 'contact', addr: addr, type: type || 'NO' }; }
  function group(branches) { return { id: nid('g'), kind: 'group', branches: branches }; }

  function empty() {
    return {
      start: 'I0.0',
      steps: [
        { id: 's1', name: 'الخطوة ١', bit: 'M1.0', initial: true, actions: [] }
      ],
      transitions: []
    };
  }

  /* تحويل التسلسل لرنقات */
  function toLadder(sfc) {
    var rungs = [];
    var errors = [];
    var steps = (sfc && sfc.steps) || [];
    var trans = (sfc && sfc.transitions) || [];
    if (!steps.length) { errors.push('مفيش خطوات'); return { rungs: rungs, errors: errors }; }

    var initial = steps.filter(function (s) { return s.initial; });
    if (initial.length !== 1) errors.push('لازم خطوة ابتدائية واحدة بالظبط (عندك ' + initial.length + ')');

    steps.forEach(function (s, i) {
      if (!s.bit) { errors.push('الخطوة ' + (i + 1) + ' من غير بيت'); return; }
    });
    if (errors.length) return { rungs: rungs, errors: errors };

    /* رنق لكل خطوة */
    steps.forEach(function (s, i) {
      var prev = i > 0 ? steps[i - 1] : null;
      var next = i < steps.length - 1 ? steps[i + 1] : null;
      var t = prev ? trans[i - 1] : null;
      if (prev && (!t || !t.cond)) { errors.push('الانتقال قبل الخطوة ' + (i + 1) + ' من غير شرط'); return; }

      var branches = [[contact(s.bit)]];
      if (prev) branches.push([contact(prev.bit), contact(t.cond)]);
      var nodes = [group(branches)];
      if (next) nodes.push(contact(next.bit, 'NC'));
      if (!prev) {
        /* الخطوة الابتدائية: بتشتغل بزرار التشغيل، وبتفصل لما اللي بعدها يشتغل */
        nodes = [group([[contact(s.bit)], [contact(sfc.start || 'I0.0')]])];
        if (next) nodes.push(contact(next.bit, 'NC'));
      }

      rungs.push({
        id: 's' + (i + 1),
        comment: 'SFC: ' + (s.name || s.bit),
        nodes: nodes,
        out: { id: nid('o'), kind: 'coil', addr: s.bit }
      });

      /* أفعال الخطوة */
      (s.actions || []).forEach(function (a, j) {
        if (!a.addr) { errors.push('فعل من غير عنوان في ' + (s.name || s.bit)); return; }
        var kind = String(a.type || 'N').toUpperCase();
        var o;
        if (kind === 'S') o = { id: nid('o'), kind: 'set', addr: a.addr };
        else if (kind === 'R') o = { id: nid('o'), kind: 'reset', addr: a.addr };
        else o = { id: nid('o'), kind: 'coil', addr: a.addr };
        rungs.push({
          id: 's' + (i + 1) + 'a' + (j + 1),
          comment: 'SFC: ' + (s.name || s.bit) + ' → ' + a.addr,
          nodes: [contact(s.bit)],
          out: o
        });
      });
    });

    return { rungs: rungs, errors: errors };
  }

  /* تسلسل مثال: تعبئة — ٣ خطوات */
  function exampleFill() {
    return {
      start: 'I0.0',
      steps: [
        { id: 's1', name: 'استنى أزازة', bit: 'M1.0', initial: true, actions: [{ addr: 'Q0.0', type: 'S' }] },
        { id: 's2', name: 'افتح الصمام', bit: 'M1.1', actions: [{ addr: 'Q0.0', type: 'R' }, { addr: 'Q0.1', type: 'N' }] },
        { id: 's3', name: 'اقفل وامشي', bit: 'M1.2', actions: [{ addr: 'Q0.0', type: 'S' }] }
      ],
      transitions: [
        { id: 't1', cond: 'I0.3' },
        { id: 't2', cond: 'I0.4' }
      ]
    };
  }

  return { toLadder: toLadder, empty: empty, exampleFill: exampleFill };
});
