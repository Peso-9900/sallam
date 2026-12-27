/* فحص دائم: كل ملفات السكربت في index.html والـworker لازم تكون بنفس رقم النسخة
 * (السبب: رقم متفرج = الـworker بيحمّل نسخة قديمة من ملف في الكاش، والميزة بتختفي بصمت) */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
function ok(n, c, e) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (e !== undefined ? '  → ' + JSON.stringify(e) : '')); } }
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const worker = fs.readFileSync(path.join(root, 'worker-v137.js'), 'utf8');

function refs(text, re) {
  const out = [];
  let m;
  while ((m = re.exec(text)) !== null) out.push({ file: m[1], v: m[2] });
  return out;
}
const htmlRefs = refs(html, /src="([A-Za-z0-9._-]+\.js)\?v=(\d+)"/g);
const cssRefs = refs(html, /href="([A-Za-z0-9._-]+\.css)\?v=(\d+)"/g);
const workerRefs = refs(worker, /'([A-Za-z0-9._-]+\.js)\?v=(\d+)'/g);

const versions = new Set(htmlRefs.concat(workerRefs).concat(cssRefs).map(r => r.v));
console.log('  عدد المراجع: index=' + htmlRefs.length + ' worker=' + workerRefs.length + ' · النسخ: ' + [...versions].join(','));
ok('كل السكربتات في index.html ليها رقم نسخة', htmlRefs.length >= 20, htmlRefs.length);
ok('كل importScripts في الـworker ليها رقم نسخة', workerRefs.length >= 4, workerRefs.length);
ok('رقم نسخة واحد لكل الملفات', versions.size === 1, [...versions]);
ok('ملفات CSS بنفس رقم نسخة السكربتات (وإلا الكاش بيمسك CSS قديم)', cssRefs.length >= 1 && cssRefs.every(r => versions.has(r.v)), cssRefs);

const missing = htmlRefs.filter(r => !fs.existsSync(path.join(root, r.file))).map(r => r.file);
ok('كل ملف مذكور في index.html موجود فعلاً', missing.length === 0, missing);
const wmissing = workerRefs.filter(r => !fs.existsSync(path.join(root, r.file))).map(r => r.file);
ok('كل ملف في الـworker موجود فعلاً', wmissing.length === 0, wmissing);

// الملفات المشتركة بين الصفحة والـworker لازم تكون بنفس النسخة (ده اللي بيكسر بصمت)
const htmlMap = Object.fromEntries(htmlRefs.map(r => [r.file, r.v]));
const shared = workerRefs.filter(r => htmlMap[r.file]);
const mismatch = shared.filter(r => htmlMap[r.file] !== r.v).map(r => r.file + ': page=' + htmlMap[r.file] + ' worker=' + r.v);
ok('الملفات المشتركة بنفس النسخة في الاتنين', mismatch.length === 0, mismatch);

// engine.js و engine-v68.js لازم يفضلوا متطابقين (فحص تاني موجود، هنا للتذكير)
const a = fs.readFileSync(path.join(root, 'engine.js'), 'utf8');
const b = fs.readFileSync(path.join(root, 'engine-v68.js'), 'utf8');
ok('engine.js = engine-v68.js', a === b);

// نفس الحكاية للـST: المحرك في المتصفح بيحمّل st-v68.js، والاختبارات بتحمّل st.js
const st1 = fs.readFileSync(path.join(root, 'st.js'), 'utf8');
const st2 = fs.readFileSync(path.join(root, 'st-v68.js'), 'utf8');
ok('st.js = st-v68.js', st1 === st2);

console.log('\nنجح: ' + pass + ' · فشل: ' + fail);
process.exit(fail ? 1 : 0);
