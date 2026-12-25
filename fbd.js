/* سَلَّم — FBD (Function Block Diagram)
 *
 * FBD هنا مش رسمة: كل بلوك بيتحوّل لرنق سلم بنفس معنى البلوك (AND = تلامسات على التوالي،
 * OR = تفرّع، NOT = تلامس مقفول، TON/TOF/CTU = نفس تعليمات المؤقت والعداد)، والمحرك
 * بينفّذ الرنقات دي فعلاً على نفس الذاكرة والماكينة. يعني اللي بترسمه بيشتغل.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.PlcFBD = factory(); }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  var seq = 0;
  function nid(p) { return p + (++seq); }

  var TYPES = {
    AND: { label: 'AND (و)', ins: 2, kind: 'logic' },
    OR: { label: 'OR (أو)', ins: 2, kind: 'logic' },
    NOT: { label: 'NOT (نفي)', ins: 1, kind: 'logic' },
    TON: { label: 'TON (مؤقت تشغيل)', ins: 1, kind: 'timer' },
    TOF: { label: 'TOF (مؤقت إيقاف)', ins: 1, kind: 'timer' },
    CTU: { label: 'CTU (عدّاد صاعد)', ins: 1, kind: 'counter' },
    COIL: { label: 'COIL (نقل بت)', ins: 1, kind: 'logic' }
  };

  function contact(addr, type) { return { id: nid('c'), kind: 'contact', addr: addr, type: type || 'NO' }; }
  function group(branches) { return { id: nid('g'), kind: 'group', branches: branches }; }

  function empty() { return { blocks: [] }; }

  /* تحويل بلوك واحد لرنق */
  function blockToRung(b, index) {
    var t = String(b.type || '').toUpperCase();
    var ins = (b.in || []).filter(function (a) { return a && String(a).trim(); });
    var out = b.out && String(b.out).trim();
    if (!TYPES[t]) return { error: 'بلوك مش معروف: ' + b.type };
    if (!out) return { error: 'البلوك من غير مخرج' };
    if (ins.length < TYPES[t].ins) return { error: 'البلوك ' + t + ' محتاج ' + TYPES[t].ins + ' مدخل على الأقل' };

    var nodes;
    if (t === 'AND') nodes = ins.map(function (a) { return contact(a); });
    else if (t === 'OR') nodes = [group(ins.map(function (a) { return [contact(a)]; }))];
    else if (t === 'NOT') nodes = [contact(ins[0], 'NC')];
    else nodes = [contact(ins[0])];   // TON / TOF / CTU / COIL

    var o;
    if (t === 'TON' || t === 'TOF') o = { id: nid('o'), kind: t, addr: out, preset: Number(b.preset) || 1000 };
    else if (t === 'CTU') o = { id: nid('o'), kind: 'CTU', addr: out, preset: Number(b.preset) || 5 };
    else o = { id: nid('o'), kind: 'coil', addr: out };

    return {
      rung: {
        id: 'f' + (index + 1),
        comment: 'FBD: ' + (b.label || TYPES[t].label) + ' → ' + out,
        nodes: nodes,
        out: o
      }
    };
  }

  /* البرنامج كله → رنقات للمحرك */
  function toLadder(fbd) {
    var rungs = [];
    var errors = [];
    ((fbd && fbd.blocks) || []).forEach(function (b, i) {
      var r = blockToRung(b, i);
      if (r.error) { errors.push('البلوك ' + (i + 1) + ': ' + r.error); return; }
      rungs.push(r.rung);
    });
    return { rungs: rungs, errors: errors };
  }

  /* برنامج مثال جاهز: تشغيل/إيقاف بقفل ذاتي مبني من بلوكات */
  function exampleStartStop() {
    return {
      blocks: [
        { id: 'b1', type: 'OR', label: 'تشغيل أو قفل ذاتي', in: ['I0.0', 'M0.0'], out: 'M0.3' },
        { id: 'b2', type: 'NOT', label: 'الإيقاف مش مدوس', in: ['I0.1'], out: 'M0.2' },
        { id: 'b3', type: 'NOT', label: 'مفيش أوفرلود', in: ['I0.2'], out: 'M0.1' },
        { id: 'b4', type: 'AND', label: 'تشغيل AND مش إيقاف', in: ['M0.3', 'M0.2'], out: 'M0.4' },
        { id: 'b5', type: 'AND', label: 'AND مفيش أوفرلود', in: ['M0.4', 'M0.1'], out: 'M0.0' },
        { id: 'b6', type: 'COIL', label: 'سير النقل', in: ['M0.0'], out: 'Q0.0' },
        { id: 'b7', type: 'COIL', label: 'مضخة التغذية', in: ['M0.0'], out: 'Q0.3' },
        { id: 'b8', type: 'COIL', label: 'صمام التعبئة', in: ['M0.0'], out: 'Q0.1' }
      ]
    };
  }

  return { toLadder: toLadder, blockToRung: blockToRung, TYPES: TYPES, empty: empty, exampleStartStop: exampleStartStop };
});
