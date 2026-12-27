/* سَلَّم — Structured Text (IEC 61131-3)
 *
 * مترجم ومفسّر حقيقي للنص المنظّم، بيشتغل جوه نفس دورة المسح بتاعة السلم:
 * نفس الذاكرة (I/Q/M/MW/T/C)، نفس المؤقتات والعدادات، ونفس ترتيب التنفيذ.
 *
 * اللي مدعوم في النسخة دي:
 *   - تعريفات: VAR ... END_VAR  بأنواع BOOL و INT و DINT و REAL
 *   - عناوين مباشرة زي I0.0 و Q0.3 و M10 و MW12 و T3 و C1 من غير تعريف
 *   - إسناد := وخ运算 حسابية + - * / MOD وعمليات مقارنة ومنطقية
 *   - IF / ELSIF / ELSE / END_IF
 *   - CASE / END_CASE  (بقيم ومجالات)
 *   - FOR ... TO ... BY ... DO / END_FOR
 *   - WHILE ... DO / END_WHILE  و REPEAT ... UNTIL ... END_REPEAT
 *   - EXIT و CONTINUE
 *   - بلوكات وظيفية: TON, TOF, CTU, CTD, R_TRIG, F_TRIG, RS, SR
 *   - دوال: RST(bit), SET(bit), ABS(x), MIN(a,b), MAX(a,b), LIMIT(lo,x,hi), INT(x), REAL(x)
 *   - تعليقات (* *) و //
 *
 * الأخطاء بترجع بالعربي مع رقم السطر والعمود.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.PlcST = factory(); }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* الكلمات المحجوزة                                                     */
  /* ------------------------------------------------------------------ */

  var KW = {};
  ('PROGRAM VAR END_VAR BOOL INT DINT REAL IF THEN ELSIF ELSE END_IF CASE OF END_CASE ' +
   'FOR TO BY DO END_FOR WHILE END_WHILE REPEAT UNTIL END_REPEAT EXIT CONTINUE ' +
   'AND OR XOR NOT MOD TRUE FALSE RETURN ARRAY OF STRING FUNCTION END_FUNCTION VAR_INPUT').split(' ').forEach(function (k) { KW[k] = true; });

  var FB_TYPES = { TON: 1, TOF: 1, CTU: 1, CTD: 1, R_TRIG: 1, F_TRIG: 1, RS: 1, SR: 1, PID: 1 };

  var FUNCS = { RST: 1, SET: 1, ABS: 1, MIN: 1, MAX: 1, LIMIT: 1, INT: 1, REAL: 1, SQRT: 1, LEN: 1, CONCAT: 1 };

  var AR_ERR = {
    'unexpected': 'حاجة مش متوقعة',
    'expect': 'متوقع',
    'unknown': 'اسم مش معروف',
    'type': 'نوع غلط',
    'addr': 'عنوان غلط'
  };

  function err(line, col, msg) {
    return { line: line, col: col, msg: msg };
  }

  /* ------------------------------------------------------------------ */
  /* التقطيع (Lexer)                                                      */
  /* ------------------------------------------------------------------ */

  var ADDR_RE = /^[IQM]\d+\.[0-7]$/i;
  var WORD_RE = /^MW\d+$/i;
  var REAL_RE = /^MD\d+$/i;
  var TMR_RE = /^[TC]\d+(\.(DN|EN|TT))?$/i;

  function isAddrName(s) {
    return ADDR_RE.test(s) || WORD_RE.test(s) || REAL_RE.test(s) || TMR_RE.test(s);
  }

  function lex(src) {
    var toks = [];
    var i = 0, line = 1, col = 1, n = src.length;
    function push(t, v, l, c) { toks.push({ t: t, v: v, line: l, col: c }); }
    while (i < n) {
      var ch = src[i];
      if (ch === '\n') { i++; line++; col = 1; continue; }
      if (ch === ' ' || ch === '\t' || ch === '\r') { i++; col++; continue; }
      // تعليق (* ... *)
      if (ch === '(' && src[i + 1] === '*') {
        var sl = line, sc = col;
        i += 2; col += 2;
        var closed = false;
        while (i < n) {
          if (src[i] === '*' && src[i + 1] === ')') { i += 2; col += 2; closed = true; break; }
          if (src[i] === '\n') { line++; col = 1; } else { col++; }
          i++;
        }
        if (!closed) throw { line: sl, col: sc, msg: 'تعليق (* مفتوح ومش مقفول بـ *)' };
        continue;
      }
      // تعليق //
      if (ch === '/' && src[i + 1] === '/') {
        while (i < n && src[i] !== '\n') i++;
        continue;
      }
      var l0 = line, c0 = col;
      // رقم
      if (/[0-9]/.test(ch)) {
        var num = '';
        while (i < n && /[0-9]/.test(src[i])) { num += src[i++]; col++; }
        if (src[i] === '.' && /[0-9]/.test(src[i + 1])) {
          num += src[i++]; col++;
          while (i < n && /[0-9]/.test(src[i])) { num += src[i++]; col++; }
          push('num', parseFloat(num), l0, c0);
          toks[toks.length - 1].lt = 'REAL';
        } else {
          push('num', parseInt(num, 10), l0, c0);
          toks[toks.length - 1].lt = 'INT';
        }
        continue;
      }
      // اسم أو عنوان (والعناوين ممكن يكون فيها نقطة: I0.0 / Q1.2 / MW10 / T1.DN)
      if (/[A-Za-z_]/.test(ch)) {
        var st0 = i, id = '';
        while (i < n && /[A-Za-z0-9_.]/.test(src[i])) { id += src[i++]; }
        if (isAddrName(id)) {
          col += (i - st0);
          push('addr', id.toUpperCase(), l0, c0);
          continue;
        }
        var dot = id.indexOf('.');
        if (dot > 0) { i = st0 + dot; id = id.slice(0, dot); }
        col += (i - st0);
        var up = id.toUpperCase();
        if (KW[up]) push('kw', up, l0, c0);
        else push('id', id, l0, c0);
        continue;
      }
      // نص بين علامتي تنصيص مفردة: 'ABC'
      if (ch === "'") {
        var sv = '';
        i++; col++;
        while (i < n && src[i] !== "'") {
          if (src[i] === '\n') throw { line: l0, col: c0, msg: 'نص مفتوح ومش مقفول بعلامة تنصيص' };
          sv += src[i++]; col++;
        }
        if (i >= n) throw { line: l0, col: c0, msg: 'نص مفتوح ومش مقفول بعلامة تنصيص' };
        i++; col++;
        push('str', sv, l0, c0);
        continue;
      }
      // عمليات مركبة
      var two = src.substr(i, 2);
      if (two === '..') { push('op', '..', l0, c0); i += 2; col += 2; continue; }
      if (two === ':=') { push('op', ':=', l0, c0); i += 2; col += 2; continue; }
      if (two === '<=' || two === '>=' || two === '<>' || two === '**') {
        push('op', two, l0, c0); i += 2; col += 2; continue;
      }
      if ('+-*/()<>=;,:.[]'.indexOf(ch) >= 0) {
        push('op', ch, l0, c0); i++; col++; continue;
      }
      throw { line: l0, col: c0, msg: 'رمز مش مفهوم: ' + ch };
    }
    push('eof', null, line, col);
    return toks;
  }

  /* ------------------------------------------------------------------ */
  /* التحليل (Parser)                                                     */
  /* ------------------------------------------------------------------ */

  function Parser(toks) {
    this.toks = toks;
    this.i = 0;
  }
  Parser.prototype.peek = function (k) { return this.toks[this.i + (k || 0)]; };
  Parser.prototype.next = function () { return this.toks[this.i++]; };
  Parser.prototype.isKw = function (v) { var t = this.peek(); return t.t === 'kw' && t.v === v; };
  Parser.prototype.isOp = function (v) { var t = this.peek(); return t.t === 'op' && t.v === v; };
  Parser.prototype.eatKw = function (v) {
    if (this.isKw(v)) { this.next(); return true; }
    return false;
  };
  Parser.prototype.expectKw = function (v) {
    if (this.isKw(v)) return this.next();
    var t = this.peek();
    throw { line: t.line, col: t.col, msg: 'متوقع «' + v + '»' };
  };
  Parser.prototype.expectOp = function (v) {
    if (this.isOp(v)) return this.next();
    var t = this.peek();
    throw { line: t.line, col: t.col, msg: 'متوقع «' + v + '»' };
  };
  Parser.prototype.expectId = function () {
    var t = this.peek();
    if (t.t === 'id' || t.t === 'addr') return this.next();
    throw { line: t.line, col: t.col, msg: 'متوقع اسم' };
  };

  // program: [VAR block] statements
  Parser.prototype.parseProgram = function () {
    var vars = [];
    var fbs = [];
    if (this.isKw('PROGRAM')) {
      this.next();
      this.expectId();
    }
    while (this.isKw('VAR')) {
      this.next();
      while (!this.isKw('END_VAR')) {
        if (this.peek().t === 'eof') throw { line: this.peek().line, col: this.peek().col, msg: 'قسم VAR مفتوح ومش مقفول بـ END_VAR' };
        var t = this.expectId();
        this.expectOp(':');
        var ty = this.peek();
        if (ty.t === 'kw' && ty.v === 'ARRAY') {
          this.next();
          this.expectOp('[');
          var loT = this.peek();
          if (loT.t !== 'num') throw { line: loT.line, col: loT.col, msg: 'بداية المصفوفة لازم تكون رقم' };
          this.next();
          this.expectOp('..');
          var hiT = this.peek();
          if (hiT.t !== 'num') throw { line: hiT.line, col: hiT.col, msg: 'نهاية المصفوفة لازم تكون رقم' };
          this.next();
          this.expectOp(']');
          if (!this.isKw('OF')) throw { line: this.peek().line, col: this.peek().col, msg: 'المصفوفة محتاجة OF ونوع العنصر' };
          this.next();
          var et = this.peek();
          if (!(et.t === 'kw' && (et.v === 'INT' || et.v === 'DINT' || et.v === 'REAL'))) {
            throw { line: et.line, col: et.col, msg: 'نوع عناصر المصفوفة لازم يكون INT أو DINT أو REAL' };
          }
          this.next();
          if (hiT.v < loT.v) throw { line: hiT.line, col: hiT.col, msg: 'نهاية المصفوفة أصغر من بدايتها' };
          this.expectOp(';');
          vars.push({ name: t.v, type: 'ARRAY', lo: loT.v, hi: hiT.v, elem: et.v, line: t.line });
          continue;
        }
        if (ty.t === 'kw' && ty.v === 'STRING') {
          this.next();
          var slen = 32;
          if (this.isOp('[')) {
            this.next();
            var sn = this.peek();
            if (sn.t !== 'num') throw { line: sn.line, col: sn.col, msg: 'طول النص لازم يكون رقم' };
            this.next();
            slen = sn.v;
            this.expectOp(']');
          }
          this.expectOp(';');
          vars.push({ name: t.v, type: 'STRING', len: slen, line: t.line });
          continue;
        }
        var isType = (ty.t === 'kw' && (ty.v === 'BOOL' || ty.v === 'INT' || ty.v === 'DINT' || ty.v === 'REAL')) ||
          (ty.t === 'id' && FB_TYPES[String(ty.v).toUpperCase()]);
        if (!isType) {
          throw { line: ty.line, col: ty.col, msg: 'متوقع نوع (BOOL أو INT أو DINT أو REAL) أو بلوك وظيفي (TON/TOF/CTU/CTD)' };
        }
        this.next();
        var typeName = ty.v;
        var init = null;
        if (this.isOp(':=')) { this.next(); init = this.parseExpr(); }
        this.expectOp(';');
        if (FB_TYPES[String(typeName).toUpperCase()]) {
          fbs.push({ name: t.v, type: String(typeName).toUpperCase(), line: t.line });
        } else {
          vars.push({ name: t.v, type: typeName, init: init, line: t.line });
        }
      }
      this.expectKw('END_VAR');
    }
    var body = [];
    while (this.peek().t !== 'eof') body.push(this.parseStatement());
    return { vars: vars, fbs: fbs, body: body };
  };

  Parser.prototype.parseStatement = function () {
    var t = this.peek();
    if (t.t === 'kw') {
      switch (t.v) {
        case 'IF': return this.parseIf();
        case 'CASE': return this.parseCase();
        case 'FOR': return this.parseFor();
        case 'WHILE': return this.parseWhile();
        case 'REPEAT': return this.parseRepeat();
        case 'EXIT': this.next(); this.expectOp(';'); return { k: 'exit', line: t.line };
        case 'CONTINUE': this.next(); this.expectOp(';'); return { k: 'continue', line: t.line };
        case 'RETURN': this.next(); this.expectOp(';'); return { k: 'return', line: t.line };
        case 'END_IF': case 'END_CASE': case 'END_FOR': case 'END_WHILE': case 'END_REPEAT':
        case 'ELSE': case 'ELSIF': case 'UNTIL':
          throw { line: t.line, col: t.col, msg: '«' + t.v + '» ملهاش بداية مقابلة' };
      }
    }
    if ((t.t === 'id' || t.t === 'addr') && this.peek(1) && this.peek(1).t === 'op' && this.peek(1).v === '(') {
      return this.parseCall();
    }
    // إسناد
    var target = this.parseAssignable();
    this.expectOp(':=');
    var value = this.parseExpr();
    this.expectOp(';');
    return { k: 'assign', target: target, value: value, line: t.line };
  };

  Parser.prototype.parseAssignable = function () {
    var t = this.expectId();
    if (this.isOp('.')) {
      this.next();
      var f = this.expectId();
      return { k: 'field', base: { k: 'name', name: t.v, line: t.line }, field: f.v.toUpperCase(), line: t.line };
    }
    if (this.isOp('[')) {
      this.next();
      var idx = this.parseExpr();
      this.expectOp(']');
      return { k: 'index', base: { k: 'name', name: t.v, line: t.line }, index: idx, line: t.line };
    }
    return { k: 'name', name: t.v, line: t.line };
  };

  Parser.prototype.parseCall = function () {
    var t = this.next();
    this.expectOp('(');
    var args = [];
    while (!this.isOp(')')) {
      var nt = this.peek();
      if (nt.t === 'id' && this.peek(1) && this.peek(1).t === 'op' && this.peek(1).v === ':=') {
        var nm = this.next().v.toUpperCase();
        this.next();
        args.push({ name: nm, value: this.parseExpr(), line: nt.line });
      } else {
        args.push({ name: null, value: this.parseExpr(), line: nt.line });
      }
      if (this.isOp(',')) { this.next(); continue; }
      break;
    }
    this.expectOp(')');
    this.expectOp(';');
    return { k: 'call', name: t.v, args: args, line: t.line };
  };

  Parser.prototype.parseIf = function () {
    var t = this.expectKw('IF');
    var branches = [];
    var cond = this.parseExpr();
    this.expectKw('THEN');
    var body = [];
    while (!this.isKw('ELSIF') && !this.isKw('ELSE') && !this.isKw('END_IF')) {
      if (this.peek().t === 'eof') throw { line: t.line, col: t.col, msg: 'IF مفتوح ومش مقفول بـ END_IF' };
      body.push(this.parseStatement());
    }
    branches.push({ cond: cond, body: body });
    while (this.isKw('ELSIF')) {
      this.next();
      var c2 = this.parseExpr();
      this.expectKw('THEN');
      var b2 = [];
      while (!this.isKw('ELSIF') && !this.isKw('ELSE') && !this.isKw('END_IF')) {
        if (this.peek().t === 'eof') throw { line: t.line, col: t.col, msg: 'IF مفتوح ومش مقفول بـ END_IF' };
        b2.push(this.parseStatement());
      }
      branches.push({ cond: c2, body: b2 });
    }
    var elseBody = null;
    if (this.isKw('ELSE')) {
      this.next();
      elseBody = [];
      while (!this.isKw('END_IF')) {
        if (this.peek().t === 'eof') throw { line: t.line, col: t.col, msg: 'IF مفتوح ومش مقفول بـ END_IF' };
        elseBody.push(this.parseStatement());
      }
    }
    this.expectKw('END_IF');
    if (this.isOp(';')) this.next();
    return { k: 'if', branches: branches, elseBody: elseBody, line: t.line };
  };

  Parser.prototype.parseCase = function () {
    var t = this.expectKw('CASE');
    var subject = this.parseExpr();
    this.expectKw('OF');
    var cases = [];
    var elseBody = null;
    while (!this.isKw('END_CASE')) {
      if (this.peek().t === 'eof') throw { line: t.line, col: t.col, msg: 'CASE مفتوح ومش مقفول بـ END_CASE' };
      if (this.isKw('ELSE')) {
        this.next();
        elseBody = [];
        while (!this.isKw('END_CASE')) elseBody.push(this.parseStatement());
        break;
      }
      var labels = [];
      for (;;) {
        var lo = this.parseExpr();
        var hi = null;
        if (this.isOp('..')) {
          this.next();
          hi = this.parseExpr();
        } else if (this.peek().t === 'op' && this.peek().v === '.') {
          this.next();
          if (this.isOp('.')) this.next();
          hi = this.parseExpr();
        }
        labels.push({ lo: lo, hi: hi });
        if (this.isOp(',')) { this.next(); continue; }
        break;
      }
      this.expectOp(':');
      var body = [];
      while (!this.isKw('END_CASE') && !this.isKw('ELSE') && !this.isCaseLabel()) {
        if (this.peek().t === 'eof') throw { line: t.line, col: t.col, msg: 'CASE مفتوح ومش مقفول بـ END_CASE' };
        body.push(this.parseStatement());
      }
      cases.push({ labels: labels, body: body });
    }
    this.expectKw('END_CASE');
    if (this.isOp(';')) this.next();
    return { k: 'case', subject: subject, cases: cases, elseBody: elseBody, line: t.line };
  };

  // هل التوكن الحالي بداية تسمية حالة (رقم أو اسم)؟
  Parser.prototype.isCaseLabel = function () {
    var t = this.peek();
    if (!(t.t === 'num' || t.t === 'id' || t.t === 'addr')) return false;
    var n = this.peek(1);
    if (!n || n.t !== 'op') return false;
    return n.v === ':' || n.v === ',' || n.v === '.' || n.v === '..';
  };

  Parser.prototype.parseFor = function () {
    var t = this.expectKw('FOR');
    var v = this.expectId();
    this.expectOp(':=');
    var from = this.parseExpr();
    this.expectKw('TO');
    var to = this.parseExpr();
    var by = null;
    if (this.isKw('BY')) { this.next(); by = this.parseExpr(); }
    this.expectKw('DO');
    var body = [];
    while (!this.isKw('END_FOR')) {
      if (this.peek().t === 'eof') throw { line: t.line, col: t.col, msg: 'FOR مفتوح ومش مقفول بـ END_FOR' };
      body.push(this.parseStatement());
    }
    this.expectKw('END_FOR');
    if (this.isOp(';')) this.next();
    return { k: 'for', v: v.v, from: from, to: to, by: by, body: body, line: t.line };
  };

  Parser.prototype.parseWhile = function () {
    var t = this.expectKw('WHILE');
    var cond = this.parseExpr();
    this.expectKw('DO');
    var body = [];
    while (!this.isKw('END_WHILE')) {
      if (this.peek().t === 'eof') throw { line: t.line, col: t.col, msg: 'WHILE مفتوح ومش مقفول بـ END_WHILE' };
      body.push(this.parseStatement());
    }
    this.expectKw('END_WHILE');
    if (this.isOp(';')) this.next();
    return { k: 'while', cond: cond, body: body, line: t.line };
  };

  Parser.prototype.parseRepeat = function () {
    var t = this.expectKw('REPEAT');
    var body = [];
    while (!this.isKw('UNTIL')) {
      if (this.peek().t === 'eof') throw { line: t.line, col: t.col, msg: 'REPEAT مفتوح ومش مقفول بـ UNTIL' };
      body.push(this.parseStatement());
    }
    this.expectKw('UNTIL');
    var cond = this.parseExpr();
    this.expectKw('END_REPEAT');
    if (this.isOp(';')) this.next();
    return { k: 'repeat', cond: cond, body: body, line: t.line };
  };

  /* ------------------------------ تعبيرات --------------------------- */

  Parser.prototype.parseExpr = function () { return this.parseOr(); };

  Parser.prototype.parseOr = function () {
    var left = this.parseAnd();
    while (this.isKw('OR') || this.isKw('XOR')) {
      var op = this.next().v;
      left = { k: 'bin', op: op, a: left, b: this.parseAnd() };
    }
    return left;
  };
  Parser.prototype.parseAnd = function () {
    var left = this.parseNot();
    while (this.isKw('AND')) {
      this.next();
      left = { k: 'bin', op: 'AND', a: left, b: this.parseNot() };
    }
    return left;
  };
  Parser.prototype.parseNot = function () {
    if (this.isKw('NOT')) { this.next(); return { k: 'un', op: 'NOT', a: this.parseNot() }; }
    return this.parseCmp();
  };
  Parser.prototype.parseCmp = function () {
    var left = this.parseAdd();
    for (;;) {
      var t = this.peek();
      if (t.t === 'op' && (t.v === '=' || t.v === '<>' || t.v === '<' || t.v === '>' || t.v === '<=' || t.v === '>=')) {
        this.next();
        left = { k: 'bin', op: t.v, a: left, b: this.parseAdd() };
      } else break;
    }
    return left;
  };
  Parser.prototype.parseAdd = function () {
    var left = this.parseMul();
    for (;;) {
      var t = this.peek();
      if (t.t === 'op' && (t.v === '+' || t.v === '-')) {
        this.next();
        left = { k: 'bin', op: t.v, a: left, b: this.parseMul() };
      } else break;
    }
    return left;
  };
  Parser.prototype.parseMul = function () {
    var left = this.parseUnary();
    for (;;) {
      var t = this.peek();
      if (t.t === 'op' && (t.v === '*' || t.v === '/')) {
        this.next();
        left = { k: 'bin', op: t.v, a: left, b: this.parseUnary() };
      } else if (this.isKw('MOD')) {
        this.next();
        left = { k: 'bin', op: 'MOD', a: left, b: this.parseUnary() };
      } else break;
    }
    return left;
  };
  Parser.prototype.parseUnary = function () {
    if (this.isOp('-')) { this.next(); return { k: 'un', op: '-', a: this.parseUnary() }; }
    if (this.isOp('+')) { this.next(); return this.parseUnary(); }
    return this.parsePrimary();
  };
  Parser.prototype.parsePrimary = function () {
    var t = this.peek();
    if (t.t === 'num') { this.next(); return { k: 'num', v: t.v, lt: t.lt || 'INT' }; }
    if (t.t === 'kw' && (t.v === 'TRUE' || t.v === 'FALSE')) { this.next(); return { k: 'num', v: t.v === 'TRUE' ? 1 : 0 }; }
    // دوال التحويل القياسية: INT(x), REAL(x), DINT(x)
    if (t.t === 'kw' && (t.v === 'INT' || t.v === 'DINT' || t.v === 'REAL') && this.peek(1) && this.peek(1).t === 'op' && this.peek(1).v === '(') {
      this.next(); this.next();
      var cargs = [this.parseExpr()];
      this.expectOp(')');
      return { k: 'fn', name: t.v, args: cargs, line: t.line };
    }
    if (t.t === 'op' && t.v === '(') {
      this.next();
      var e = this.parseExpr();
      this.expectOp(')');
      return e;
    }
    if (t.t === 'addr') {
      this.next();
      if (this.isOp('.')) {
        this.next();
        var fa = this.expectId();
        return { k: 'field', base: { k: 'name', name: t.v, line: t.line }, field: fa.v.toUpperCase(), line: t.line };
      }
      return { k: 'addr', v: t.v, line: t.line };
    }
    if (t.t === 'id') {
      // استدعاء دالة داخل تعبير: ABS(x)
      if (this.peek(1) && this.peek(1).t === 'op' && this.peek(1).v === '(') {
        this.next(); this.next();
        var args = [];
        while (!this.isOp(')')) {
          args.push(this.parseExpr());
          if (this.isOp(',')) { this.next(); continue; }
          break;
        }
        this.expectOp(')');
        return { k: 'fn', name: t.v.toUpperCase(), args: args, line: t.line };
      }
      this.next();
      if (this.isOp('.')) {
        this.next();
        var f = this.expectId();
        return { k: 'field', base: { k: 'name', name: t.v, line: t.line }, field: f.v.toUpperCase(), line: t.line };
      }
      if (this.isOp('[')) {
        this.next();
        var ix = this.parseExpr();
        this.expectOp(']');
        return { k: 'index', base: { k: 'name', name: t.v, line: t.line }, index: ix, line: t.line };
      }
      return { k: 'name', name: t.v, line: t.line };
    }
    if (t.t === 'str') { this.next(); return { k: 'str', v: t.v, line: t.line }; }
    throw { line: t.line, col: t.col, msg: 'تعبير مش مكتمل' };
  };

  /* ------------------------------------------------------------------ */
  /* المفسّر                                                             */
  /* ------------------------------------------------------------------ */

  function toInt(v) { return Math.round(Number(v) || 0); }

  // بلوك FUNCTION ... END_FUNCTION: بيتشال من البرنامج الرئيسي وبيتسجّل كدالة
  // بتتنفّذ بنفس المفسّر، وبتقدر تقرا المدخلات وتكتب على المخارج.
  function splitFunctions(toks) {
    var funcs = {};
    var main = [];
    var i = 0;
    var isW = function (t, w) { return t && String(t.v).toUpperCase() === w; };
    while (i < toks.length) {
      if (isW(toks[i], 'FUNCTION')) {
        var head = toks[i];
        var nameTok = toks[++i];
        if (!nameTok || nameTok.t !== 'id') throw { line: head.line, col: head.col, msg: 'FUNCTION لازم يكون بعدها اسم الدالة' };
        i++;
        var retType = 'INT';
        if (toks[i] && toks[i].t === 'op' && toks[i].v === ':') {
          i++;
          if (!toks[i]) throw { line: head.line, col: head.col, msg: 'نوع رجوع الدالة ناقص' };
          retType = String(toks[i].v).toUpperCase();
          i++;
        }
        var params = [];
        if (isW(toks[i], 'VAR_INPUT')) {
          i++;
          while (toks[i] && !isW(toks[i], 'END_VAR')) {
            if (toks[i].t !== 'id') throw { line: toks[i].line, col: toks[i].col, msg: 'اسم مدخل غلط في VAR_INPUT' };
            var pn = String(toks[i].v).toUpperCase();
            i++;
            if (toks[i] && toks[i].v === ':') i++;
            var pt = toks[i] ? String(toks[i].v).toUpperCase() : 'INT';
            i++;
            params.push({ name: pn, type: pt });
            if (toks[i] && toks[i].v === ';') i++;
          }
          if (!toks[i]) throw { line: head.line, col: head.col, msg: 'VAR_INPUT مفتوح ومش مقفول بـ END_VAR' };
          i++;
        }
        var bodyStart = i;
        var bodyEnd = -1;
        var depth = 0;
        while (i < toks.length) {
          if (isW(toks[i], 'FUNCTION')) depth++;
          if (isW(toks[i], 'END_FUNCTION')) {
            if (depth === 0) { bodyEnd = i; break; }
            depth--;
          }
          i++;
        }
        if (bodyEnd < 0) throw { line: head.line, col: head.col, msg: 'FUNCTION مفتوح ومش مقفول بـ END_FUNCTION' };
        var bodyToks = toks.slice(bodyStart, bodyEnd);
        bodyToks.push({ t: 'eof', v: null, line: head.line, col: 1 });
        var sub = new Parser(bodyToks);
        var body = [];
        while (sub.peek() && sub.peek().t !== 'eof') body.push(sub.parseStatement());
        funcs[String(nameTok.v).toUpperCase()] = {
          name: String(nameTok.v).toUpperCase(), retType: retType, params: params, body: body
        };
        i++;
        continue;
      }
      main.push(toks[i]);
      i++;
    }
    return { funcs: funcs, main: main };
  }

  function compile(src) {
    var res = { ok: false, errors: [], ast: null, funcs: {} };
    if (typeof src !== 'string' || !src.trim()) {
      res.errors.push({ line: 1, col: 1, msg: 'الكود فاضي' });
      return res;
    }
    try {
      var toks = lex(src);
      var split = splitFunctions(toks);
      res.funcs = split.funcs;
      var p = new Parser(split.main);
      res.ast = p.parseProgram();
      res.ok = true;
    } catch (e) {
      if (e && e.msg) res.errors.push({ line: e.line || 1, col: e.col || 1, msg: e.msg });
      else res.errors.push({ line: 1, col: 1, msg: 'خطأ في التحليل: ' + (e && e.message ? e.message : String(e)) });
    }
    return res;
  }

  /* حالة التشغيل: متغيرات محلية + نسخ البلوكات الوظيفية */
  function Runtime(compiled) {
    this.ast = compiled.ast;
    this.funcs = compiled.funcs || {};
    this.vars = Object.create(null);
    this.varTypes = Object.create(null);
    this.fb = Object.create(null);
    this.dt = 20;
    this.lastError = null;
    this.exited = false;
    var self = this;
    this.arr = Object.create(null);
    this.arrInfo = Object.create(null);
    this.str = Object.create(null);
    (this.ast.vars || []).forEach(function (v) {
      var upName = String(v.name).toUpperCase();
      if (v.type === 'ARRAY') {
        var len = v.hi - v.lo + 1;
        var a = new Array(len);
        for (var ai = 0; ai < len; ai++) a[ai] = 0;
        self.arr[upName] = a;
        self.arrInfo[upName] = { lo: v.lo, hi: v.hi, elem: v.elem };
        self.varTypes[upName] = v.elem;
        return;
      }
      if (v.type === 'STRING') {
        self.str[upName] = '';
        self.varTypes[upName] = 'STRING';
        return;
      }
      self.varTypes[upName] = v.type;
      var init = v.init ? evalExpr(self, null, v.init) : 0;
      if (v.type === 'BOOL') init = init ? 1 : 0;
      self.vars[upName] = init;
    });
    (this.ast.fbs || []).forEach(function (f) {
      self.fb[f.name.toUpperCase()] = { type: f.type, en: 0, acc: 0, dn: 0, prev: 0, q1: 0, key: f.name.toUpperCase() };
    });
  }

  function isBoolType(t) { return t === 'BOOL'; }

  // هل التعبير ده عشري (REAL)؟ بيتحكم في إن القسمة تبقى حقيقية مش صحيحة
  function isRealExpr(rt, e) {
    if (!e) return false;
    if (e.k === 'num') return e.lt === 'REAL';
    if (e.k === 'name') {
      var ty = rt.varTypes && rt.varTypes[String(e.name).toUpperCase()];
      return ty === 'REAL';
    }
    if (e.k === 'index') {
      var ity = rt.varTypes && rt.varTypes[String(e.base.name).toUpperCase()];
      return ity === 'REAL';
    }
    if (e.k === 'addr') return /^MD\d+$/i.test(String(e.v));
    if (e.k === 'fn') return e.name === 'REAL' || (e.args && e.args.some(function (a) { return isRealExpr(rt, a); }));
    if (e.k === 'bin') return isRealExpr(rt, e.a) || isRealExpr(rt, e.b);
    return false;
  }

  /* قراءة/كتابة عنوان مباشر عبر المحرك */
  function readAddr(engine, addr) {
    var up = String(addr).toUpperCase();
    if (/^MD\d+$/.test(up)) return engine.getReal(up);
    if (/^MW\d+$/.test(up)) return engine.getWord(up);
    // بت أو مؤقت أو عداد
    if (/^[TC]\d+$/.test(up)) return engine.getBit(up + '.DN') ? 1 : 0;
    return engine.getBit(up) ? 1 : 0;
  }

  function writeAddr(engine, addr, val) {
    var up = String(addr).toUpperCase();
    if (/^MD\d+$/.test(up)) { engine.setReal(up, val); return; }
    if (/^MW\d+$/.test(up)) { engine.setWord(up, toInt(val)); return; }
    engine.setBit(up, val ? 1 : 0);
  }

  function lookupName(rt, engine, name) {
    var up = String(name).toUpperCase();
    if (isAddrName(up)) return readAddr(engine, up);
    if (rt.str && up in rt.str) return rt.str[up];
    if (up in rt.vars) return rt.vars[up];
    if (up in rt.fb) return rt.fb[up].dn ? 1 : 0;
    return undefined;
  }

  // نداء دالة المستخدم: نطاق متغيرات مستقل، ونفس المحرك (بتقرا I وتكتب Q)
  function callUserFunc(rt, engine, fn, callNode) {
    var child = Object.create(rt);
    child.vars = Object.create(null);
    child.varTypes = Object.create(null);
    child.str = Object.create(null);
    child.arr = Object.create(null);
    child.arrInfo = Object.create(null);
    child.funcs = rt.funcs;
    child.exited = false;
    // اسم الدالة نفسه هو متغير الرجوع (زي ST القياسي)
    child.vars[fn.name] = 0;
    child.varTypes[fn.name] = fn.retType || 'INT';
    fn.params.forEach(function (p, idx) {
      var argNode = callNode.args[idx];
      var val = argNode ? evalExpr(rt, engine, argNode.value !== undefined ? argNode.value : argNode) : 0;
      if (p.type === 'BOOL') val = val ? 1 : 0;
      child.vars[p.name] = val;
      child.varTypes[p.name] = p.type;
    });
    execBlock(child, engine, fn.body);
    var out = child.vars[fn.name];
    return out === undefined ? 0 : out;
  }

  function evalExpr(rt, engine, e) {
    switch (e.k) {
      case 'num': return e.v;
      case 'str': return e.v;
      case 'index': {
        var an = String(e.base.name).toUpperCase();
        var av = rt.arr[an];
        if (!av) throw { line: e.line, msg: 'مصفوفة مش معروفة: ' + e.base.name };
        var info = rt.arrInfo[an];
        var ix = toInt(evalExpr(rt, engine, e.index));
        if (ix < info.lo || ix > info.hi) {
          throw { line: e.line, msg: 'فهرس ' + ix + ' بره حدود ' + e.base.name + ' [' + info.lo + '..' + info.hi + ']' };
        }
        return av[ix - info.lo];
      }
      case 'addr': return engine ? readAddr(engine, e.v) : 0;
      case 'name': {
        if (!engine) {
          var v = rt.vars[String(e.name).toUpperCase()];
          return v === undefined ? 0 : v;
        }
        var r = lookupName(rt, engine, e.name);
        if (r === undefined) throw { line: e.line, msg: 'اسم مش معروف: ' + e.name };
        return r;
      }
      case 'field': {
        var bname = String(e.base.name).toUpperCase();
        var inst = rt.fb[bname];
        if (!inst) {
          // عضو مؤقت أو عداد: T1.DN / C1.DN
          if (isAddrName(bname) && engine && (e.field === 'DN' || e.field === 'EN' || e.field === 'TT')) {
            return engine.getBit(bname + '.' + e.field) ? 1 : 0;
          }
          throw { line: e.line, msg: 'البلوك الوظيفي «' + e.base.name + '» مش معرّف' };
        }
        if (e.field === 'Q') return inst.dn ? 1 : 0;
        if (e.field === 'ET') return inst.acc;
        if (e.field === 'OUT') return Math.round(inst.out || 0);
        if (e.field === 'PV') return inst.pv || 0;
        if (e.field === 'ERR') return Math.round(inst.err || 0);
        throw { line: e.line, msg: 'الخاصية «' + e.field + '» مش موجودة في ' + inst.type };
      }
      case 'un':
        if (e.op === 'NOT') return evalExpr(rt, engine, e.a) ? 0 : 1;
        if (e.op === '-') return -evalExpr(rt, engine, e.a);
        return evalExpr(rt, engine, e.a);
      case 'bin': {
        if (e.op === 'AND') return (evalExpr(rt, engine, e.a) && evalExpr(rt, engine, e.b)) ? 1 : 0;
        if (e.op === 'OR') return (evalExpr(rt, engine, e.a) || evalExpr(rt, engine, e.b)) ? 1 : 0;
        if (e.op === 'XOR') return (!!evalExpr(rt, engine, e.a) !== !!evalExpr(rt, engine, e.b)) ? 1 : 0;
        var a = evalExpr(rt, engine, e.a);
        var b = evalExpr(rt, engine, e.b);
        switch (e.op) {
          case '+': return a + b;
          case '-': return a - b;
          case '*': return a * b;
          case '/':
            if (b === 0) { rt.lastError = { msg: 'قسمة على صفر' }; return 0; }
            // قسمة صحيحة زي IEC (7 / 2 = 3) إلا لو أي طرف عشري فتبقى حقيقية
            if (isRealExpr(rt, e.a) || isRealExpr(rt, e.b)) return a / b;
            return Math.trunc(a / b);
          case 'MOD':
            if (b === 0) { rt.lastError = { msg: 'باقي القسمة على صفر' }; return 0; }
            return a % b;
          case '=': return a === b ? 1 : 0;
          case '<>': return a !== b ? 1 : 0;
          case '<': return a < b ? 1 : 0;
          case '>': return a > b ? 1 : 0;
          case '<=': return a <= b ? 1 : 0;
          case '>=': return a >= b ? 1 : 0;
        }
        throw { line: e.line, msg: 'عملية مش معروفة: ' + e.op };
      }
      case 'fn': {
        var f = e.name;
        var a0 = e.args[0] ? evalExpr(rt, engine, e.args[0]) : 0;
        var a1 = e.args[1] ? evalExpr(rt, engine, e.args[1]) : 0;
        var a2 = e.args[2] ? evalExpr(rt, engine, e.args[2]) : 0;
        switch (f) {
          case 'ABS': return Math.abs(a0);
          case 'MIN': return Math.min(a0, a1);
          case 'MAX': return Math.max(a0, a1);
          case 'LIMIT': return Math.min(Math.max(a1, a0), a2);
          case 'INT': case 'DINT': return toInt(a0);
          case 'REAL': return Number(a0);
          case 'LEN': {
            var lv = e.args[0] ? evalExpr(rt, engine, e.args[0]) : '';
            return String(lv == null ? '' : lv).length;
          }
          case 'CONCAT': {
            var c0 = e.args[0] ? evalExpr(rt, engine, e.args[0]) : '';
            var c1 = e.args[1] ? evalExpr(rt, engine, e.args[1]) : '';
            return String(c0 == null ? '' : c0) + String(c1 == null ? '' : c1);
          }
          case 'SET': if (engine) writeAddr(engine, e.args[0].v, 1); return 1;
          case 'RST': if (engine) writeAddr(engine, e.args[0].v, 0); return 0;
          default: {
            var uf = rt.funcs && rt.funcs[f];
            if (uf) return callUserFunc(rt, engine, uf, e);
            throw { line: e.line, msg: 'دالة مش معروفة: ' + f };
          }
        }
      }
    }
    throw { line: e.line, msg: 'تعبير مش مفهوم' };
  }

  function assignTarget(rt, engine, t, val) {
    if (t.k === 'name') {
      var up = String(t.name).toUpperCase();
      if (isAddrName(up)) { writeAddr(engine, up, val); return; }
      if (up in rt.str) { rt.str[up] = String(val == null ? '' : val); return; }
      if (up in rt.arr) throw { line: t.line, msg: 'مصفوفة ' + t.name + ' محتاجة فهرس: ' + t.name + '[0] := ...' };
      if (!(up in rt.vars)) throw { line: t.line, msg: 'اسم مش معروف: ' + t.name };
      rt.vars[up] = val;
      return;
    }
    if (t.k === 'index') {
      var an = String(t.base.name).toUpperCase();
      var av = rt.arr[an];
      if (!av) throw { line: t.line, msg: 'مصفوفة مش معروفة: ' + t.base.name };
      var info = rt.arrInfo[an];
      var ix = toInt(evalExpr(rt, engine, t.index));
      if (ix < info.lo || ix > info.hi) {
        throw { line: t.line, msg: 'فهرس ' + ix + ' بره حدود ' + t.base.name + ' [' + info.lo + '..' + info.hi + ']' };
      }
      av[ix - info.lo] = info.elem === 'REAL' ? Number(val) : toInt(val);
      return;
    }
    if (t.k === 'field') {
      throw { line: t.line, msg: 'مش مسموح تكتب في خاصية بلوك مباشرة' };
    }
    throw { line: t.line, msg: 'هدف الإسناد غلط' };
  }

  /* تنفيذ بلوك وظيفي — نفس سلوك تعليمات السلم */
  // البلوكات اللي اسمها عنوان (T1, C1) بتستخدم نفس خزنة المؤقتات/العدادات
  // بتاعة السلم — عشان الحالة تبان في الواجهة وتكون مشتركة فعلًا.
  function engineSlot(engine, name, type) {
    var up = String(name || '').toUpperCase();
    if (/^T\d+$/.test(up) && engine && engine.timer) return engine.timer(up, type, 0);
    if (/^C\d+$/.test(up) && engine && engine.counter) return engine.counter(up, 0, type);
    return null;
  }

  function runFB(rt, engine, inst, args, name) {
    var get = function (n, dflt) {
      for (var i = 0; i < args.length; i++) if (args[i].name === n) return evalExpr(rt, engine, args[i].value);
      return dflt;
    };
    var slot = engineSlot(engine, name, inst.type);
    var IN = get('IN', get('CLK', get('CU', get('CD', 0))));
    var PT = get('PT', get('PV', 0));
    var RESET = get('RESET', 0);
    var dt = rt.dt || 20;
    switch (inst.type) {
      case 'PID': {
        // PID موضعي بحدود ومنع تشبّع التكامل (anti-windup)
        var pv = get('PV', 0), sp = get('SP', 0);
        var kp = get('KP', 1), ki = get('KI', 0), kd = get('KD', 0);
        var lo = get('MIN', 0), hi = get('MAX', 100);
        var ts = (rt.dt || 20) / 1000;
        var err = sp - pv;
        if (typeof inst.integral !== 'number') { inst.integral = 0; inst.prevErr = err; inst.out = 0; }
        inst.integral += err * ts;
        var deriv = (err - inst.prevErr) / ts;
        var out = kp * err + ki * inst.integral + kd * deriv;
        var clamped = Math.max(lo, Math.min(hi, out));
        // لو خرجنا الحد، مانسمحش للتكامل إنه يكبر في نفس الاتجاه
        if (clamped !== out) inst.integral -= err * ts;
        inst.out = clamped;
        inst.prevErr = err;
        inst.pv = pv; inst.err = err;
        break;
      }
      case 'TON':
        if (IN) {
          inst.en = 1;
          if (inst.acc < PT) inst.acc += dt;
          inst.dn = inst.acc >= PT ? 1 : 0;
        } else { inst.en = 0; inst.acc = 0; inst.dn = 0; }
        break;
      case 'TOF':
        if (IN) { inst.en = 1; inst.acc = 0; inst.dn = 1; }
        else {
          inst.en = 0;
          if (inst.acc < PT) inst.acc += dt;
          inst.dn = inst.acc >= PT ? 0 : 1;
        }
        break;
      case 'CTU': {
        var cu = IN ? 1 : 0;
        if (RESET) { inst.acc = 0; inst.dn = 0; }
        else if (cu && !inst.prev) {
          inst.acc++;
          if (inst.acc >= PT) inst.dn = 1;
        }
        inst.prev = cu;
        break;
      }
      case 'CTD': {
        var cd = IN ? 1 : 0;
        if (RESET) { inst.acc = PT; inst.dn = 0; }
        else if (cd && !inst.prev) {
          if (inst.acc > 0) inst.acc--;
          if (inst.acc <= 0) inst.dn = 1;
        }
        inst.prev = cd;
        break;
      }
      case 'R_TRIG': {
        var q = (IN && !inst.prev) ? 1 : 0;
        inst.prev = IN ? 1 : 0;
        inst.dn = q;
        break;
      }
      case 'F_TRIG': {
        var q2 = (!IN && inst.prev) ? 1 : 0;
        inst.prev = IN ? 1 : 0;
        inst.dn = q2;
        break;
      }
      case 'RS': {
        var s = get('S', 0), r = get('R1', get('R', 0));
        if (r) inst.dn = 0; else if (s) inst.dn = 1;
        break;
      }
      case 'SR': {
        var s2 = get('S1', get('S', 0)), r2 = get('R', 0);
        if (s2) inst.dn = 1; else if (r2) inst.dn = 0;
        break;
      }
    }
    if (slot) {
      slot.acc = inst.acc; slot.dn = inst.dn; slot.en = inst.en;
      if ('prevCu' in slot) slot.prevCu = inst.prev;
      inst.acc = slot.acc; inst.dn = slot.dn;
    }
  }

  var MAX_LOOP = 20000;

  function execBlock(rt, engine, stmts) {
    for (var i = 0; i < stmts.length; i++) {
      var s = stmts[i];
      if (s.k === 'assign') {
        assignTarget(rt, engine, s.target, evalExpr(rt, engine, s.value));
      } else if (s.k === 'call') {
        var nm = String(s.name).toUpperCase();
        if (FB_TYPES[nm]) {
          var inst = { type: nm, en: 0, acc: 0, dn: 0, prev: 0 };
          var existing = rt.fb[nm + '_' + (s.line || 0)];
          if (!existing) { existing = rt.fb[nm + '_' + (s.line || 0)] = inst; }
          runFB(rt, engine, existing, s.args, s.name);
          continue;
        }
        if (nm === 'RST' || nm === 'SET') {
          var target = s.args[0] && s.args[0].value;
          if (!target || target.k !== 'addr') throw { line: s.line, msg: nm + ' محتاجة عنوان مباشر زي M0.0' };
          writeAddr(engine, target.v, nm === 'SET' ? 1 : 0);
          continue;
        }
        // استدعاء بلوك معرّف في VAR
        var inst2 = rt.fb[nm];
        if (inst2) { runFB(rt, engine, inst2, s.args, s.name); continue; }
        throw { line: s.line, msg: 'بلوك أو دالة مش معروفة: ' + s.name };
      } else if (s.k === 'if') {
        var done = false, rIf = null;
        for (var b = 0; b < s.branches.length; b++) {
          if (evalExpr(rt, engine, s.branches[b].cond)) {
            rIf = execBlock(rt, engine, s.branches[b].body);
            done = true;
            break;
          }
        }
        if (!done && s.elseBody) rIf = execBlock(rt, engine, s.elseBody);
        if (rIf) return rIf;
      } else if (s.k === 'case') {
        var sub = evalExpr(rt, engine, s.subject);
        var hit = false, rCase = null;
        for (var c = 0; c < s.cases.length && !hit; c++) {
          for (var l = 0; l < s.cases[c].labels.length; l++) {
            var lab = s.cases[c].labels[l];
            var lo = evalExpr(rt, engine, lab.lo);
            var hi = lab.hi ? evalExpr(rt, engine, lab.hi) : lo;
            if (sub >= lo && sub <= hi) { rCase = execBlock(rt, engine, s.cases[c].body); hit = true; break; }
          }
        }
        if (!hit && s.elseBody) rCase = execBlock(rt, engine, s.elseBody);
        if (rCase) return rCase;
      } else if (s.k === 'for') {
        var from = toInt(evalExpr(rt, engine, s.from));
        var to = toInt(evalExpr(rt, engine, s.to));
        var by = s.by ? toInt(evalExpr(rt, engine, s.by)) : 1;
        if (by === 0) throw { line: s.line, msg: 'BY مينفعش تكون صفر' };
        var iter = 0;
        rt.vars[s.v.toUpperCase()] = from;
        for (var v = from; by > 0 ? v <= to : v >= to; v += by) {
          rt.vars[s.v.toUpperCase()] = v;
          var stop = execBlock(rt, engine, s.body);
          if (stop === 'exit') break;
          if (++iter > MAX_LOOP) throw { line: s.line, msg: 'حلقة FOR طويلة جدًا — اتأكد من حدودها' };
        }
      } else if (s.k === 'while') {
        var n2 = 0;
        while (evalExpr(rt, engine, s.cond)) {
          if (execBlock(rt, engine, s.body) === 'exit') break;
          if (++n2 > MAX_LOOP) throw { line: s.line, msg: 'حلقة WHILE مالهاش نهاية — الشرط بيفضل صح' };
        }
      } else if (s.k === 'repeat') {
        var n3 = 0;
        do {
          if (execBlock(rt, engine, s.body) === 'exit') break;
          if (++n3 > MAX_LOOP) throw { line: s.line, msg: 'حلقة REPEAT مالهاش نهاية' };
        } while (!evalExpr(rt, engine, s.cond));
      } else if (s.k === 'exit') {
        return 'exit';
      } else if (s.k === 'continue') {
        return 'continue';
      } else if (s.k === 'return') {
        return 'exit';
      }
    }
    return null;
  }

  /* ------------------------------------------------------------------ */
  /* الواجهة اللي المحرك بيستخدمها                                        */
  /* ------------------------------------------------------------------ */

  // بترجّع كائن جاهز للتنفيذ في كل دورة
  function prepare(src) {
    var c = compile(src);
    if (!c.ok) return { ok: false, errors: c.errors, run: function () {} };
    var rt = new Runtime(c);
    return {
      ok: true,
      errors: [],
      rt: rt,
      run: function (engine, dt) {
        rt.dt = dt || 20;
        rt.lastError = null;
        try {
          execBlock(rt, engine, rt.ast.body);
        } catch (e) {
          rt.lastError = { line: e.line || 0, msg: e.msg || (e && e.message ? e.message : String(e)), stack: e && e.stack ? String(e.stack).split('\n').slice(0, 4).join(' | ') : null };
        }
        if (rt.lastError && typeof engine.onStError === 'function') engine.onStError(rt.lastError);
      }
    };
  }


  /* ------------------------------------------------------------------ */
  /* تلوين الكود (للمحرر) — دالة نقية بترجّع HTML، عشان تتختبر لوحدها      */
  /* ------------------------------------------------------------------ */

  var AR_RUN = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]+(?:[\s،؛؟!.,:()\-]*[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]+)*/g;

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function bidi(s) { return String(s).replace(AR_RUN, function (m) { return '\u2066' + m + '\u2069'; }); }

  // أسماء العناوين اللي بنلوّنها: بتات، كلمات، أرقام عائمة، مؤقتات وعدادات
  var HL_ADDR = /^([IQM][0-3]\.[0-7]|MW(1[0-5]|[0-9])|MD([0-9]|[1-5][0-9]|6[0-3])|[TC][1-4](\.(DN|EN|TT))?)$/i;

  function highlight(code) {
    var text = String(code == null ? '' : code);
    var lines = [''];
    function push(html) {
      var parts = String(html).split('\n');
      for (var k = 0; k < parts.length; k++) {
        if (k > 0) lines.push('');
        lines[lines.length - 1] += parts[k];
      }
    }
    var i = 0, n = text.length;
    while (i < n) {
      var c = text[i];
      var two = text.substr(i, 2);
      if (two === '(*') {
        var end = text.indexOf('*)', i + 2);
        var body = end < 0 ? text.slice(i) : text.slice(i, end + 2);
        push('<span class="tk-cmt">' + bidi(esc(body)) + '</span>');
        i += body.length;
        continue;
      }
      if (c === "'") {
        var j = i + 1;
        while (j < n) {
          if (text[j] === "'" && text[j + 1] === "'") { j += 2; continue; }
          if (text[j] === "'") { j++; break; }
          if (text[j] === '\n') break;
          j++;
        }
        push('<span class="tk-str">' + bidi(esc(text.slice(i, j))) + '</span>');
        i = j;
        continue;
      }
      if (/[0-9]/.test(c)) {
        var m = /^[0-9]+(\.[0-9]+)?/.exec(text.slice(i));
        push('<span class="tk-num">' + esc(m[0]) + '</span>');
        i += m[0].length;
        continue;
      }
      if (/[A-Za-z_]/.test(c)) {
        var id = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)?/.exec(text.slice(i))[0];
        var up = id.toUpperCase();
        if (HL_ADDR.test(id)) push('<span class="tk-addr">' + esc(id) + '</span>');
        else if (KW[up]) push('<span class="tk-kw">' + esc(id) + '</span>');
        else if (FB_TYPES[up]) push('<span class="tk-fb">' + esc(id) + '</span>');
        else if (FUNCS && FUNCS[up]) push('<span class="tk-fn">' + esc(id) + '</span>');
        else push('<span class="tk-id">' + esc(id) + '</span>');
        i += id.length;
        continue;
      }
      var op = /^(:=|<=|>=|<>|\*\*|[=<>+\-*/&;,()\[\].:])/.exec(text.slice(i));
      if (op) { push('<span class="tk-op">' + esc(op[0]) + '</span>'); i += op[0].length; continue; }
      push(esc(c));
      i++;
    }
    return lines.map(function (l, idx) {
      return '<span class="cl" data-line="' + (idx + 1) + '">' + (l || '') + '</span>';
    }).join('\n');
  }


  /* ------------------------------------------------------------------ */
  /* قوالب جاهزة للمحرر — كل قالب لازم يترجم فعلًا (فيه اختبار بيمنع غيره) */
  /* ------------------------------------------------------------------ */

  var TEMPLATES = [
    { id: 'assign', title: 'تعيين بسيط', note: 'مخرج = شرط', code: 'Q0.0 := I0.0 AND NOT I0.1;' },
    { id: 'latch', title: 'قفل ذاتي', note: 'تشغيل/إيقاف مع أوفرلود', code: 'Q0.0 := (I0.0 OR Q0.0) AND NOT I0.1 AND NOT I0.2;' },
    { id: 'if', title: 'IF / ELSIF / ELSE', note: 'تفريع حسب شرط', code: 'IF MW10 > 70 THEN\n  Q0.5 := TRUE;\nELSIF MW10 < 20 THEN\n  Q0.5 := TRUE;\nELSE\n  Q0.5 := FALSE;\nEND_IF' },
    { id: 'case', title: 'CASE', note: 'اختيار حسب قيمة', code: 'CASE MW10 OF\n  0: Q0.0 := FALSE;\n  1..30: Q0.0 := TRUE;\nELSE\n  Q0.0 := FALSE;\nEND_CASE' },
    { id: 'for', title: 'FOR', note: 'تكرار بعدد معروف', code: 'FOR MW12 := 0 TO 4 BY 1 DO\n  MW13 := MW13 + 1;\nEND_FOR' },
    { id: 'while', title: 'WHILE', note: 'تكرار طول ما الشرط صح', code: 'WHILE MW13 < 5 DO\n  MW13 := MW13 + 1;\nEND_WHILE' },
    { id: 'repeat', title: 'REPEAT', note: 'تنفيذ مرة وبعدين اختبار الشرط', code: 'REPEAT\n  MW13 := MW13 + 1;\nUNTIL MW13 >= 5\nEND_REPEAT' },
    { id: 'ton', title: 'TON — تأخير وصل', note: 'مخرج بعد ٢ ثانية', code: 'TON(T1, 2000);\nQ0.3 := T1.DN AND I0.0;' },
    { id: 'tof', title: 'TOF — تأخير فصل', note: 'يفضل شغال ٥ ث بعد الإيقاف', code: 'TOF(T2, 5000);\nQ0.3 := T2.DN OR Q0.0;' },
    { id: 'ctu', title: 'CTU — عدّاد', note: 'يعدّ ٥ قطع ويقف', code: 'CTU(C1, 5);\nQ0.4 := C1.DN;\nIF I0.4 THEN\n  RST(C1);\nEND_IF' },
    { id: 'setrst', title: 'SET / RST', note: 'تثبيت وتصفير بت', code: 'IF I0.0 THEN\n  SET(Q0.4);\nEND_IF\nIF I0.1 THEN\n  RST(Q0.4);\nEND_IF' },
    { id: 'edge', title: 'حافة صاعدة', note: 'تنفيذ مرة واحدة مع كل ضغطة', code: 'IF I0.0 AND NOT M1.0 THEN\n  CTU(C1, 99);\nEND_IF;\nM1.0 := I0.0;' },
    { id: 'cmp', title: 'مقارنة ورياضيات', note: 'حساب على كلمات MW', code: 'MW15 := MW10 * 2 + 5;\nQ0.2 := MW15 > 100;' },
    { id: 'bits', title: 'عمليات بت', note: 'إزاحة وAND', code: 'MW11 := SHL(MW10, 1);\nMW12 := WAND(MW11, 255);' },
    { id: 'pid', title: 'PID — حلقة كاملة', note: 'منسوب الخزان على نقطة ضبط', code: 'VAR\n  loop : PID;\nEND_VAR\nIF MW13 = 0 THEN\n  MW13 := 55;\nEND_IF\nloop(PV := MW10, SP := MW13, KP := 2.5, KI := 0.6, KD := 0.4, MIN := 0, MAX := 100);\nMW12 := loop.OUT;\nQ0.3 := MW12 > 2;' },
    { id: 'array', title: 'ARRAY — سجل إزاحة', note: 'آخر ٨ قراءات في مصفوفة', code: 'VAR\n  hist : ARRAY[0..7] OF INT;\n  i : INT;\nEND_VAR\nIF I0.5 AND NOT M1.0 THEN\n  FOR i := 0 TO 6 DO\n    hist[7 - i] := hist[6 - i];\n  END_FOR;\n  hist[0] := MW10;\nEND_IF;\nM1.0 := I0.5;' },
    { id: 'func', title: 'FUNCTION — دالة بترجّع قيمة', note: 'تكتبها مرة وتستخدمها في أي مكان', code: 'FUNCTION Scale : INT\nVAR_INPUT raw : INT; lo : INT; hi : INT; END_VAR\n  Scale := (raw - lo) * 100 / (hi - lo);\nEND_FUNCTION\nMW15 := Scale(MW20, 0, 27648);' },
    { id: 'string', title: 'STRING', note: 'دمج نص', code: "VAR\n  msg : STRING[24];\nEND_VAR\nmsg := CONCAT('عبوة ', 'تمام');" }
  ];

  return {
    TEMPLATES: TEMPLATES,
    highlight: highlight,
    compile: compile,
    prepare: prepare,
    Runtime: Runtime,
    lex: lex,
    KW: KW,
    FB_TYPES: FB_TYPES
  };
});
