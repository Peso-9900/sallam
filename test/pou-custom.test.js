/* بلوكات مخصصة: تحليل الرموز، بناء البلوك، والعناوين المبدئية للمعاينة، وتوسيع الـinstance. */
'use strict';
const P = require('../pou.js');
let pass = 0, fail = 0;
function ok(n, c, e) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (e !== undefined ? '  → ' + JSON.stringify(e) : '')); } }

const params = P.parseParams('start = زرار تشغيل\nlamp = اللمبة\nT = المؤقت (timer)\nC = العدّاد (counter)\npreset = 2500 (value)\n# تعليق\n\nاسم غلط = x');
ok('بيقرا الرموز الأربعة + القيمة', params.length === 5, params.length);
ok('العنوان الحقيقي بيتسجّل addr:true', params[0].name === 'start' && params[0].addr === true && params[0].label === 'زرار تشغيل', params[0]);
ok('المؤقت نوعه timer', params[2].kind === 'timer' && params[2].name === 'T', params[2]);
ok('العداد نوعه counter', params[3].kind === 'counter', params[3]);
ok('القيمة نوعها value ومش عنوان', params[4].addr === false && params[4].value === 2500, params[4]);
ok('السطر اللي فيه مسافة في الاسم بيتجاهل', params.every(p => /^[A-Za-z_][A-Za-z0-9_]*$/.test(p.name)));

const fb = P.newPou('قفل بمؤقت', params);
ok('البلوك الجديد له id واسم وجسم فاضي', !!fb.id && fb.name === 'قفل بمؤقت' && Array.isArray(fb.body) && fb.body.length === 0);
ok('اسم فاضي = null', P.newPou('   ', params) === null);

const def = P.paramDefaults(fb);
ok('المؤقت بياخد T1 في المعاينة', def.T === 'T1', def.T);
ok('العداد بياخد C1', def.C === 'C1');
ok('العنوان العادي M0.0', def.start === 'M0.0');

// توسيع instance لبلوك مخصص
const program = { rungs: [], pous: [fb], instances: [], udts: [] };
fb.body = [{ comment: 'جسم', nodes: [{ kind: 'contact', addr: '%start%', type: 'NO' }], out: { kind: 'coil', addr: '%lamp%' } }];
program.instances.push({ id: 'i1', typeId: fb.id, name: 'قفل ١', map: { start: 'I0.0', lamp: 'Q0.6' } });
const exp = P.expandInstance(program, program.instances[0]);
ok('اتوسّع لرنق واحد', exp.length === 1, exp.length);
ok('رمز الدخل اتحوّل لعنوان حقيقي', exp[0].nodes[0].addr === 'I0.0', exp[0].nodes[0].addr);
ok('رمز المخرج اتحوّل', exp[0].out.addr === 'Q0.6', exp[0].out.addr);
ok('التعليق بيوضّح البلوك', /قفل ١/.test(exp[0].comment), exp[0].comment);
ok('مفيش رموز فاضلة في الجسم', JSON.stringify(exp[0]).indexOf('%') === -1);

// معاينة الجسم بعناوين مبدئية (للفحص قبل وجود instance)
const prev = P.previewRungs(fb);
ok('المعاينة بتستبدل الرموز بعناوين مبدئية', prev[0].nodes[0].addr === 'M0.0' && prev[0].out.addr === 'M0.0', prev[0].nodes[0].addr);

// بلوك ناقص عنوان: missingParams
const miss = P.missingParams(program, { id: 'i2', typeId: fb.id, map: { start: 'I0.1' } });
ok('العناوين الناقصة بتتبلّغ كلها', miss.length === 3 && miss.indexOf('اللمبة') !== -1, miss);

console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
process.exit(fail ? 1 : 0);
