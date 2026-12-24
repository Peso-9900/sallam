/* تعليمات الحساب والبت الجديدة — على المحرك الحقيقي */
'use strict';
const Plc = require('../engine.js');
let pass = 0, fail = 0;
function ok(n, c, x) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x) : '')); } }
function run(outs) {
  const e = new Plc.Engine({ scanMs: 20 });
  e.load({ rungs: outs.map((o, i) => ({ id: 'r' + i, nodes: [], out: o })) });
  e.scan();
  return e;
}
console.log('\nتعليمات الكلمات');
let e;
e = run([{ kind: 'MOV', addr: 'MW0', a: '120' }, { kind: 'SHL', addr: 'MW1', a: 'MW0', b: '3' }]);
ok('SHL 120 << 3 = 960', e.getWord('MW1') === 960, e.getWord('MW1'));
e = run([{ kind: 'MOV', addr: 'MW0', a: '960' }, { kind: 'SHR', addr: 'MW1', a: 'MW0', b: '2' }]);
ok('SHR 960 >> 2 = 240', e.getWord('MW1') === 240, e.getWord('MW1'));
e = run([{ kind: 'MOV', addr: 'MW0', a: '12' }, { kind: 'WAND', addr: 'MW1', a: 'MW0', b: '10' }]);
ok('AND 12 & 10 = 8', e.getWord('MW1') === 8, e.getWord('MW1'));
e = run([{ kind: 'MOV', addr: 'MW0', a: '12' }, { kind: 'WOR', addr: 'MW1', a: 'MW0', b: '10' }]);
ok('OR 12 | 10 = 14', e.getWord('MW1') === 14, e.getWord('MW1'));
e = run([{ kind: 'MOV', addr: 'MW0', a: '12' }, { kind: 'WXOR', addr: 'MW1', a: 'MW0', b: '10' }]);
ok('XOR 12 ^ 10 = 6', e.getWord('MW1') === 6, e.getWord('MW1'));
e = run([{ kind: 'MOV', addr: 'MW0', a: '7' }, { kind: 'MOD', addr: 'MW1', a: 'MW0', b: '3' }]);
ok('7 MOD 3 = 1', e.getWord('MW1') === 1, e.getWord('MW1'));
e = run([{ kind: 'MOV', addr: 'MW0', a: '49' }, { kind: 'SQRT', addr: 'MW1', a: 'MW0' }]);
ok('SQRT 49 = 7', e.getWord('MW1') === 7, e.getWord('MW1'));
e = run([{ kind: 'MOV', addr: 'MW0', a: '-25' }, { kind: 'ABS', addr: 'MW1', a: 'MW0' }]);
ok('ABS -25 = 25', e.getWord('MW1') === 25, e.getWord('MW1'));
e = run([{ kind: 'MOV', addr: 'MW0', a: '25' }, { kind: 'NEG', addr: 'MW1', a: 'MW0' }]);
ok('NEG 25 = -25', e.getWord('MW1') === -25, e.getWord('MW1'));
e = run([{ kind: 'MOV', addr: 'MW0', a: '16384' }, { kind: 'SCALE', addr: 'MW1', a: 'MW0', b: '100', max: 32767 }]);
ok('SCALE: 16384 من 32767 → ~50%', Math.abs(e.getWord('MW1') - 50) <= 1, e.getWord('MW1'));
e = run([{ kind: 'MOV', addr: 'MW0', a: '1' }, { kind: 'ROL', addr: 'MW1', a: 'MW0', b: '15' }]);
ok('ROL 1 << 15 = -32768 (مدى ١٦ بت)', e.getWord('MW1') === -32768, e.getWord('MW1'));
e = run([{ kind: 'MOV', addr: 'MW0', a: '-32768' }, { kind: 'ROR', addr: 'MW1', a: 'MW0', b: '15' }]);
ok('ROR -32768 >> 15 دورة = 1', e.getWord('MW1') === 1, e.getWord('MW1'));
console.log('\n' + (fail ? 'فشل: ' + fail : 'نجح: ' + pass));
if (fail) process.exit(1);
