/* حارس: نسخة المحرك اللي في المتصفح (engine-v68.js) لازم تكون نفس نسخة الاختبارات (engine.js) */
'use strict';
const fs = require('fs');
const path = require('path');
const a = fs.readFileSync(path.join(__dirname, '..', 'engine.js'), 'utf8');
const b = fs.readFileSync(path.join(__dirname, '..', 'engine-v68.js'), 'utf8');
if (a === b) { console.log('  ✓ engine.js و engine-v68.js متطابقين\n\nنجح: 1'); process.exit(0); }
console.log('  ✗ engine-v68.js مختلف عن engine.js — انسخ التعديلات للاتنين\n\nفشل 1');
process.exit(1);
