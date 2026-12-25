/* المحقق بيحكم على ST زي السلم — ولازم يرفض البرنامج الفاضي والكود اللي مش بيترجم */
'use strict';
const V = require('../verify.js');
const P = require('../programs.js');
const PJ = require('../projects.js');
let pass = 0, fail = 0;
function ok(n, c, x) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x) : '')); } }

const projects = PJ.projects ? PJ.projects() : PJ;
const proj = projects[0];

/* ١) برنامج ST سليم بياخد الدرجة الكاملة */
const st = JSON.parse(JSON.stringify(P.filter(p => p.id === 'st-bottling')[0]));
const good = V.run(st, proj);
ok('برنامج ST بياخد الدرجة الكاملة', good.ok && good.passed === good.total, { passed: good.passed, total: good.total });
ok('فيه فحص إن كود ST بيترجم', good.checks.some(c => c.id === 'static:st' && c.ok), good.checks.map(c => c.id));

/* ٢) نفس البرنامج لو القفل الذاتي اتكسر — لازم يفشل */
const broken = JSON.parse(JSON.stringify(st));
broken.st = broken.st.split('\n').map(l => /M0\.0\s*:=/.test(l) ? l.replace(/M0\.0\s*:=.*/, 'M1.1 := FALSE;') : l).join('\n');
const rb = V.run(broken, proj);
ok('ST مكسور (قفل ذاتي اتشال) بيفشل', !rb.ok && rb.failed >= 1, { passed: rb.passed, total: rb.total });

/* ٣) السيناريو بيقيس رد فعل ST على دوسة — مش شكل الكود */
ok('السيناريو بيدوس زرار فعلاً', (proj.scenarios || []).some(s => (s.steps || []).some(x => x.press)), 'no press step');

/* ٤) كود ST فيه خطأ نحوي — يترفض قبل أي حكم */
const bad = JSON.parse(JSON.stringify(st));
bad.st = bad.st.replace('END_VAR', '');
const rbad = V.run(bad, proj);
const stCheck = rbad.checks.filter(c => c.id === 'static:st')[0];
ok('ST بخطأ نحوي بيتفضح', !rbad.ok && stCheck && !stCheck.ok, stCheck);
ok('رسالة الخطأ فيها رقم السطر', stCheck && /سطر/.test(String(stCheck.detail)), stCheck && stCheck.detail);

/* ٥) البرنامج الفاضي مابيتقيّمش كإنه نجح */
const empty = { id: 'x', name: 'x', rungs: [], st: '', uses: [], tags: {} };
const re = V.run(empty, proj);
ok('البرنامج الفاضي مابينجحش', !re.ok, { passed: re.passed, total: re.total });
ok('وفيه فحص بيقول إنه فاضي', re.checks.some(c => c.id === 'static:empty' && !c.ok), re.checks[0]);

/* ٦) السلم لسه بياخد الدرجة الكاملة (مفيش انحدار) */
const ladder = JSON.parse(JSON.stringify(P.filter(p => p.id === 'motor-start-stop')[0]));
const rl = V.run(ladder, proj);
ok('برنامج السلم لسه بينجح', rl.ok, { passed: rl.passed, total: rl.total });

console.log('\n' + (fail ? 'فشل: ' + fail : 'نجح: ' + pass));
process.exit(fail ? 1 : 0);
