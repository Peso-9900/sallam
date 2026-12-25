/* سَلَّم — cross-reference: فين العنوان ده مستخدم في البرنامج؟
 * بيشتغل على البرنامج (سلم + ST) من غير أي اعتماد على الواجهة، عشان يتختبر لوحده.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.PlcXref = factory(); }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  function sameAddr(a, b) {
    return String(a || '').toUpperCase().trim() === String(b || '').toUpperCase().trim();
  }

  function nodeUses(node, addr, hits, rungIndex) {
    if (!node) return;
    if (node.kind === 'group') {
      (node.branches || []).forEach(function (br) {
        (br || []).forEach(function (n) { nodeUses(n, addr, hits, rungIndex); });
      });
      return;
    }
    if (node.kind === 'compare') {
      if (sameAddr(node.a, addr) || sameAddr(node.b, addr)) hits.push(rungIndex);
      return;
    }
    if (sameAddr(node.addr, addr)) hits.push(rungIndex);
  }

  /* استخدامات العنوان في رنقات السلم */
  function rungUses(program, addr) {
    var hits = [];
    ((program && program.rungs) || []).forEach(function (r, i) {
      nodeUses({ kind: 'group', branches: [r.nodes || []] }, addr, hits, i);
      var o = r.out || {};
      if (sameAddr(o.addr, addr) || sameAddr(o.a, addr) || sameAddr(o.b, addr) ||
          sameAddr(o.pv, addr) || sameAddr(o.sp, addr)) hits.push(i);
    });
    var uniq = [];
    hits.forEach(function (i) { if (uniq.indexOf(i) === -1) uniq.push(i); });
    return uniq.map(function (i) {
      var r = program.rungs[i];
      return { rung: i + 1, comment: (r && r.comment) || '' };
    });
  }

  /* استخدامات العنوان في كود ST — بالسطر، والتعليقات مابتتحسبش */
  function stUses(program, addr) {
    var src = (program && program.st) || '';
    if (!src) return [];
    var re = new RegExp('\\b' + String(addr).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
    var out = [];
    src.split('\n').forEach(function (line, i) {
      var code = line.replace(/\(\*.*?\*\)/g, '');
      if (re.test(code)) out.push({ line: i + 1, text: line.trim() });
    });
    return out;
  }

  function crossRef(program, addr) {
    var rungs = rungUses(program, addr);
    var st = stUses(program, addr);
    return { addr: String(addr || '').toUpperCase(), rungs: rungs, st: st, total: rungs.length + st.length };
  }

  return { crossRef: crossRef, rungUses: rungUses, stUses: stUses };
});
