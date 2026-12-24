/* اختبارات Structured Text — بتشتغل على المحرك الحقيقي مش على محاكي وهمي */
'use strict';

var assert = require('assert');
var Plc = require('../engine.js');
var PlcST = require('../st.js');

var pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + (e && e.message)); }
}

function engineWith(src, program) {
  var e = new Plc.Engine({ scanMs: 20 });
  e.load(program || { rungs: [] });
  var p = PlcST.prepare(src);
  assert.ok(p.ok, 'الكود لازم يترجم: ' + JSON.stringify(p.errors));
  e.st = p;
  return e;
}

function scan(e, n, dt) { for (var i = 0; i < (n || 1); i++) e.scan(dt || 20); }

console.log('\n١) الترجمة والأخطاء');
t('كود سليم بيترجم', function () {
  var r = PlcST.compile('x := 1;');
  assert.ok(r.ok);
});
t('IF مفتوح من غير END_IF بيرجّع خطأ عربي برقم سطر', function () {
  var r = PlcST.compile('IF TRUE THEN\nx := 1;\n');
  assert.ok(!r.ok);
  assert.ok(/END_IF/.test(r.errors[0].msg));
  assert.strictEqual(r.errors[0].line, 1);
});
t('نوع مش معروف بيترجّع خطأ', function () {
  var r = PlcST.compile('VAR x : FLOAT; END_VAR x := 1;');
  assert.ok(!r.ok);
  assert.ok(/نوع/.test(r.errors[0].msg));
});
t('رمز مش مفهوم بيرجّع سطر وعمود', function () {
  var r = PlcST.compile('x := 1 # 2;');
  assert.ok(!r.ok);
  assert.ok(r.errors[0].line === 1);
});
t('كود فاضي بيرجّع خطأ', function () {
  var r = PlcST.compile('   ');
  assert.ok(!r.ok);
});

console.log('\n٢) الإسناد والحساب');
t('إسناد رقم لكلمة MW', function () {
  var e = engineWith('MW10 := 42;');
  scan(e);
  assert.strictEqual(e.getWord('MW10'), 42);
});
t('حساب مركب بأولوية صح', function () {
  var e = engineWith('MW0 := 2 + 3 * 4;');
  scan(e);
  assert.strictEqual(e.getWord('MW0'), 14);
});
t('قوسين بيغيّروا الأولوية', function () {
  var e = engineWith('MW0 := (2 + 3) * 4;');
  scan(e);
  assert.strictEqual(e.getWord('MW0'), 20);
});
t('قسمة صحيحة وباقي', function () {
  var e = engineWith('MW0 := 7 / 2; MW1 := 7 MOD 2;');
  scan(e);
  assert.strictEqual(e.getWord('MW0'), 3);
  assert.strictEqual(e.getWord('MW1'), 1);
});
t('قسمة على صفر مابتكسرش المحرك', function () {
  var e = engineWith('MW0 := 5 / 0;');
  scan(e);
  assert.strictEqual(e.getWord('MW0'), 0);
  assert.ok(e.st.rt.lastError && /صفر/.test(e.st.rt.lastError.msg));
});
t('متغير محلي بيعيش بين الدورات', function () {
  var e = engineWith('VAR n : INT; END_VAR n := n + 1; MW0 := n;');
  scan(e, 5);
  assert.strictEqual(e.getWord('MW0'), 5);
});

console.log('\n٣) التحكم في المسار');
t('IF / ELSIF / ELSE', function () {
  var src = 'IF MW1 = 1 THEN MW0 := 10; ELSIF MW1 = 2 THEN MW0 := 20; ELSE MW0 := 30; END_IF;';
  var e = engineWith(src);
  e.setWord('MW1', 2); scan(e);
  assert.strictEqual(e.getWord('MW0'), 20);
  e.setWord('MW1', 9); scan(e);
  assert.strictEqual(e.getWord('MW0'), 30);
});
t('CASE بقيم ومجال', function () {
  var src = 'CASE MW1 OF 1: MW0 := 100; 2,3: MW0 := 200; 10..12: MW0 := 300; ELSE MW0 := 999; END_CASE;';
  var e = engineWith(src);
  e.setWord('MW1', 3); scan(e);
  assert.strictEqual(e.getWord('MW0'), 200);
  e.setWord('MW1', 11); scan(e);
  assert.strictEqual(e.getWord('MW0'), 300);
  e.setWord('MW1', 77); scan(e);
  assert.strictEqual(e.getWord('MW0'), 999);
});
t('FOR بتجمع ١..٥', function () {
  var e = engineWith('VAR i : INT; s : INT; END_VAR s := 0; FOR i := 1 TO 5 DO s := s + i; END_FOR; MW0 := s;');
  scan(e);
  assert.strictEqual(e.getWord('MW0'), 15);
});
t('FOR بـ BY سالب', function () {
  var e = engineWith('VAR i : INT; s : INT; END_VAR s := 0; FOR i := 5 TO 1 BY -1 DO s := s + i; END_FOR; MW0 := s;');
  scan(e);
  assert.strictEqual(e.getWord('MW0'), 15);
});
t('WHILE بعدّاد', function () {
  var e = engineWith('VAR n : INT; s : INT; END_VAR n := 3; s := 0; WHILE n > 0 DO s := s + n; n := n - 1; END_WHILE; MW0 := s;');
  scan(e);
  assert.strictEqual(e.getWord('MW0'), 6);
});
t('EXIT بتخرج من الحلقة', function () {
  var e = engineWith('VAR i : INT; s : INT; END_VAR s := 0; FOR i := 1 TO 10 DO IF i = 4 THEN EXIT; END_IF; s := s + i; END_FOR; MW0 := s;');
  scan(e);
  assert.strictEqual(e.getWord('MW0'), 6);
});
t('حلقة مالهاش نهاية بترجّع خطأ مش هنج', function () {
  var e = engineWith('WHILE TRUE DO MW0 := MW0 + 1; END_WHILE;');
  scan(e);
  assert.ok(e.st.rt.lastError && /حلقة/.test(e.st.rt.lastError.msg));
});

console.log('\n٤) المدخلات والمخارج والذاكرة');
t('قراءة مدخل I0.0 من المحرك', function () {
  var e = engineWith('MW0 := 0; IF I0.0 THEN MW0 := 7; END_IF;');
  e.forceInput('I0.0', 1);
  scan(e);
  assert.strictEqual(e.getWord('MW0'), 7);
});
t('كتابة مخرج Q0.1 بتوصل للمخرج الفيزيائي آخر الدورة', function () {
  var e = engineWith('Q0.1 := 1;');
  scan(e);
  assert.strictEqual(e.bits.Q[1], 1);
});
t('SET و RST على بت', function () {
  var e = engineWith('IF I0.0 THEN SET(M0.5); END_IF; IF I0.1 THEN RST(M0.5); END_IF;');
  e.forceInput('I0.0', 1); scan(e);
  assert.ok(e.getBit('M0.5'));
  e.forceInput('I0.0', 0); e.forceInput('I0.1', 1); scan(e);
  assert.ok(!e.getBit('M0.5'));
});

console.log('\n٥) البلوكات الوظيفية');
t('TON بيعدّ لحد الـpreset وQ بتشتغل', function () {
  var src = 'VAR t1 : TON; END_VAR t1(IN := I0.0, PT := 100); Q0.0 := t1.Q; MW0 := t1.ET;';
  var e = engineWith(src);
  e.forceInput('I0.0', 1);
  scan(e, 3);
  assert.strictEqual(e.getWord('MW0'), 60);
  assert.strictEqual(e.bits.Q[0], 0);
  scan(e, 3);
  assert.strictEqual(e.getWord('MW0'), 100);
  assert.strictEqual(e.bits.Q[0], 1);
  e.forceInput('I0.0', 0); scan(e);
  assert.strictEqual(e.getWord('MW0'), 0);
  assert.strictEqual(e.bits.Q[0], 0);
});
t('CTU بيعدّ الحواف الصاعدة بس', function () {
  var src = 'VAR c1 : CTU; END_VAR c1(CU := I0.0, PV := 3); MW0 := c1.ET; Q0.0 := c1.Q;';
  var e = engineWith(src);
  for (var i = 0; i < 5; i++) { e.forceInput('I0.0', 1); scan(e); e.forceInput('I0.0', 0); scan(e); }
  assert.strictEqual(e.getWord('MW0'), 5);
  assert.strictEqual(e.bits.Q[0], 1);
});
t('R_TRIG بيطلع نبضة واحدة', function () {
  var src = 'VAR r1 : R_TRIG; END_VAR r1(IN := I0.0); Q0.0 := r1.Q;';
  var e = engineWith(src);
  e.forceInput('I0.0', 1); scan(e);
  assert.strictEqual(e.bits.Q[0], 1);
  scan(e);
  assert.strictEqual(e.bits.Q[0], 0);
});

console.log('\n٦) التعليقات');
t('تعليق (* *) و // بيتشالوا', function () {
  var e = engineWith('(* ده شرح *)\nMW0 := 5; // وده كمان\nMW1 := MW0 * 2;');
  scan(e);
  assert.strictEqual(e.getWord('MW1'), 10);
});

console.log('\n' + (fail ? 'فشل: ' + fail : 'نجح: ' + pass));
if (fail) process.exit(1);
