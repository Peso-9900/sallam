/* اختبارات إطارات Modbus الحقيقية: CRC، MBAP، RTU، وتحليل الردود والاستثناءات */
'use strict';
const M = require('../modbus-real.js');

let pass = 0, fail = 0;
const fails = [];
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; fails.push(name); console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}
function eq(name, a, b) { const s = JSON.stringify(a) === JSON.stringify(b); ok(name, s, s ? null : { actual: a, expected: b }); }
function section(t) { console.log('\n' + t); }

section('١) CRC16 بتاع Modbus');
{
  // المثال القياسي: 01 03 00 00 00 0A → CRC = C5 CD على السلك (low byte أول)
  eq('CRC لطلب قراءة ١٠ سجلات', M.crc16([1, 3, 0, 0, 0, 10]), 0xCDC5);
  eq('إطار RTU كامل', M.hex(M.rtuFrame(1, M.pdu(3, 0, 10))), '01 03 00 00 00 0A C5 CD');
}

section('٢) إطار Modbus TCP (MBAP)');
{
  const f = M.tcpFrame(1, 1, M.pdu(3, 0, 4));
  eq('ترانزاكشن + بروتوكول + طول + unit', M.hex(f), '00 01 00 00 00 06 01 03 00 00 00 04');
  eq('الطول = PDU + unit', (f[4] << 8) | f[5], 6);
  eq('كتابة register واحدة', M.hex(M.pdu(6, 2, 1, [777])), '06 00 02 03 09');
  eq('كتابة coil', M.hex(M.pdu(5, 1, 1, [1])), '05 00 01 FF 00');
}

section('٣) تحليل الردود');
{
  const words = M.parsePdu([3, 8, 0, 100, 0, 101, 3, 9, 0, 103], 3, 4);
  eq('قراءة holding', words.values, [100, 101, 777, 103]);
  const bits = M.parsePdu([1, 1, 0x09], 1, 4);
  eq('قراءة coils', bits.values, [true, false, false, true]);
  const ex = M.parsePdu([0x83, 2], 3, 1);
  ok('استثناء ٢ = عنوان غير موجود', !ex.ok && ex.exception === 2, ex);
  const bad = M.parsePdu([4, 2, 0, 1], 3, 1);
  ok('function code مختلف = مرفوض', !bad.ok, bad);
}

section('٤) رد قصير أو مش متطابق');
{
  const m = M.master({ kind: 'ws', send: () => Promise.resolve(new Uint8Array([0, 1])) }, { unit: 1 });
  return m.readHolding(0, 2).then((r) => {
    ok('رد قصير بيترفض', !r.ok && /قصير/.test(r.error), r);
    console.log('\n' + (fail ? 'فشل ' + fail : 'نجح: ' + pass));
    process.exit(fail ? 1 : 0);
  });
}
