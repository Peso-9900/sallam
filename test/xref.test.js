/* cross-reference: فين كل عنوان مستخدم في السلم وST */
'use strict';
const X = require('../xref.js');
const PROGRAMS = require('../programs.js');
let pass = 0, fail = 0;
function ok(n, c, x) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x) : '')); } }

const bottle = JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === 'bottling-line')[0]));
const r = X.crossRef(bottle, 'I0.3');
ok('I0.3 مستخدم في رنقات', r.rungs.length >= 2, r.rungs);
ok('الرنق اللي فيه I0.3 له تعليق', typeof r.rungs[0].comment === 'string' && r.rungs[0].comment.length > 0, r.rungs[0]);
ok('عنوان مش مستخدم = صفر', X.crossRef(bottle, 'M9.7').total === 0, X.crossRef(bottle, 'M9.7'));

const outRef = X.crossRef(bottle, 'Q0.1');
ok('Q0.1 بيتلقط كمخرج رنق', outRef.rungs.length >= 1, outRef.rungs);

const cmpRef = X.crossRef(bottle, 'MW10');
ok('MW10 بيتلقط من المقارنة والعمليات', cmpRef.rungs.length >= 1, cmpRef.rungs);

const stProg = JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === 'st-analog')[0]));
const stRef = X.crossRef(stProg, 'MW20');
ok('MW20 في كود ST بالسطر', stRef.st.length >= 1, stRef.st);
ok('رقم السطر والنص موجودين', stRef.st[0].line > 0 && typeof stRef.st[0].text === 'string', stRef.st[0]);

const withComment = { rungs: [], st: '(* MW99 هنا في تعليق *)\nMW0 := 1;' };
ok('العنوان جوه تعليق ST مابيتحسبش', X.crossRef(withComment, 'MW99').total === 0, X.crossRef(withComment, 'MW99'));

const pid = JSON.parse(JSON.stringify(PROGRAMS.filter(p => p.id === 'pid-level')[0]));
const pidRef = X.crossRef(pid, 'MW13');
ok('MW13 (نقطة ضبط PID) بيتلقط من البلوك', pidRef.rungs.length >= 2, pidRef.rungs);

console.log('\n' + (fail ? 'فشل: ' + fail : 'نجح: ' + pass));
process.exit(fail ? 1 : 0);
