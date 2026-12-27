/* سَلَّم — Instruction List (IEC 61131-3)
 *
 * لغة قائمة التعليمات: كل سطر تعليمة، والمجموعة بتتحوّل لرنق سلم عادي —
 * يعني بتتنفّذ على نفس الماكينة زي أي برنامج سلم، مش لغة تانية منفصلة.
 *
 * المدعوم:
 *   LD  addr      ابدأ رنق بتلامس مفتوح
 *   LDI addr      ابدأ رنق بتلامس مقفول
 *   AND addr      تلامس مفتوح على التوالي
 *   ANI addr      تلامس مقفول على التوالي
 *   OR  addr      تفريع متوازي (مع اللي قبله)
 *   ORI addr      تفريع متوازي بتلامس مقفول
 *   OUT addr      ملف عادي ويقفل الرنق
 *   SET addr      ملف تثبيت
 *   RST addr      ملف تصفير
 *   (* ... *)     تعليق
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PlcIL = factory();
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  var seq = 0;
  function nid(p) { seq++; return p + seq; }

  function contact(addr, type) {
    return { id: nid('c'), kind: 'contact', addr: String(addr).toUpperCase(), type: type || 'NO' };
  }

  function toLadder(text) {
    var rungs = [];
    var errors = [];
    var lines = String(text == null ? '' : text).split('\n');
    var cur = null;          // {nodes, out}
    var pendingOr = null;    // تفريع مستني يتحل
    var group = null;        // مجموعة OR شغالة

    function ensure(ln) {
      if (!cur) {
        errors.push('سطر ' + ln + ': مفيش LD قبل التعليمات دي');
        cur = { nodes: [], comment: '' };
      }
      return cur;
    }

    function resolveOr() {
      if (!pendingOr) return;
      if (!group) {
        var prev = cur.nodes.pop();
        group = { id: nid('g'), kind: 'group', branches: prev ? [[prev]] : [[]] };
      }
      group.branches.push([contact(pendingOr.addr, pendingOr.type)]);
      pendingOr = null;
    }

    function endGroup() {
      if (group) { cur.nodes.push(group); group = null; }
    }

    function closeRung(outKind, addr, ln) {
      var r = ensure(ln);
      resolveOr();
      endGroup();
      if (!r.nodes.length) { errors.push('سطر ' + ln + ': رنق من غير تلامس'); }
      rungs.push({
        id: nid('r'), comment: r.comment || ('IL ' + (rungs.length + 1)),
        nodes: r.nodes,
        out: { id: nid('o'), kind: outKind, addr: String(addr).toUpperCase() }
      });
      cur = null;
    }

    lines.forEach(function (raw, i) {
      var ln = i + 1;
      var line = String(raw).replace(/\(\*[\s\S]*?\*\)/g, '').trim();
      if (!line) return;
      var parts = line.split(/\s+/);
      var op = parts[0].toUpperCase();
      var arg = parts.slice(1).join(' ').trim();

      if (op === 'LD' || op === 'LDI') {
        if (cur && cur.nodes.length) { errors.push('سطر ' + ln + ': رنق مفتوح من غير OUT قبل LD جديد'); cur = null; group = null; pendingOr = null; }
        cur = { nodes: [contact(arg, op === 'LDI' ? 'NC' : 'NO')], comment: '' };
        return;
      }
      if (op === 'AND' || op === 'ANI') {
        ensure(ln);
        resolveOr();
        endGroup();
        cur.nodes.push(contact(arg, op === 'ANI' ? 'NC' : 'NO'));
        return;
      }
      if (op === 'OR' || op === 'ORI') {
        ensure(ln);
        resolveOr();
        pendingOr = { addr: arg, type: op === 'ORI' ? 'NC' : 'NO' };
        return;
      }
      if (op === 'OUT') { closeRung('coil', arg, ln); return; }
      if (op === 'SET') { closeRung('set', arg, ln); return; }
      if (op === 'RST') { closeRung('reset', arg, ln); return; }
      errors.push('سطر ' + ln + ': تعليمة مش معروفة «' + parts[0] + '»');
    });

    if (cur && cur.nodes.length) errors.push('آخر رنق مفتوح من غير OUT');
    return { rungs: rungs, errors: errors };
  }

  var EXAMPLE = [
    '(* موتور بقفل ذاتي — نفس برنامج السلم بالـIL *)',
    'LD  I0.0',
    'OR  Q0.0',
    'ANI I0.1',
    'ANI I0.2',
    'OUT Q0.0'
  ].join('\n');

  return { toLadder: toLadder, EXAMPLE: EXAMPLE };
});
