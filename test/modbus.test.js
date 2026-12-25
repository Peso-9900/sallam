/* محاكي Modbus: خريطة السجلات، قراءة/كتابة، وردود الأخطاء القياسية */
'use strict';
const MB = require('../modbus.js');
let pass = 0, fail = 0;
function ok(n, c, x) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x) : '')); } }

/* ذاكرة وهمية بسيطة بتحاكي PLC */
function mem() {
  const bits = {}, words = {};
  return {
    bits, words,
    getBit: (a) => !!bits[a],
    setBit: (a, v) => { bits[a] = !!v; },
    getWord: (a) => (typeof words[a] === 'number' ? words[a] : 0),
    setWord: (a, v) => { words[a] = v; }
  };
}

const m = MB.map();
ok('الخريطة فيها ١٦ coil', m.coils.length === 16, m.coils.length);
ok('الخريطة فيها ١٦ holding register', m.holding.length === 16, m.holding.length);
ok('أول coil = M0.0 و عنوانه 00001', m.coils[0].plc === 'M0.0' && m.coils[0].modbus === '00001', m.coils[0]);
ok('أول register = MW0 و عنوانه 40001', m.holding[0].plc === 'MW0' && m.holding[0].modbus === '40001', m.holding[0]);

const io = mem();

/* 06: كتابة register */
let r = MB.exec({ fc: 6, addr: 4, value: 1234 }, io);
ok('كتابة MW4 = 1234 نجحت', r.ok && io.words['MW4'] === 1234, r);
ok('رد الكتابة إيكو للعنوان والقيمة', r.hex === '06 00 04 04 D2', r.hex);

/* 03: قراءة register */
r = MB.exec({ fc: 3, addr: 4, count: 2 }, io);
ok('قراءة سجلين', r.ok && r.words[0] === 1234 && r.words[1] === 0, r.words);
ok('طول الرد = fc + bytecount + 2*cnt', r.bytes.length === 2 + 2 * 2, r.bytes.length);

/* 05: كتابة coil */
r = MB.exec({ fc: 5, addr: 8, value: 1 }, io);
ok('كتابة coil رقم ٨ = Q0.0', r.ok && io.bits['Q0.0'] === true && r.wrote.plc === 'Q0.0', r.wrote);

/* 01: قراءة coils */
r = MB.exec({ fc: 1, addr: 8, count: 2 }, io);
ok('قراءة coil بترجّع البت', r.ok && r.bits[0] === 1 && r.bits[1] === 0, r.bits);

/* أخطاء */
r = MB.exec({ fc: 3, addr: 15, count: 5 }, io);
ok('عنوان بره الخريطة = exception 02', !r.ok && r.exception === 2, r.hex);
r = MB.exec({ fc: 99, addr: 0, value: 1 }, io);
ok('function code مش مدعوم = exception 01', !r.ok && r.exception === 1, r.hex);
r = MB.exec({ fc: 5, addr: 99, value: 1 }, io);
ok('coil بره الخريطة = exception 02', !r.ok && r.exception === 2, r.hex);

/* قيمة ١٦ بت بتتحول لسالبة صح في السجل */
r = MB.exec({ fc: 6, addr: 0, value: 65535 }, io);
ok('٦٥٥٣٥ في السجل = -1 في PLC', r.ok && io.words['MW0'] === -1, io.words['MW0']);

console.log('\n' + (fail ? 'فشل: ' + fail : 'نجح: ' + pass));
process.exit(fail ? 1 : 0);
