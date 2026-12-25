#!/usr/bin/env node
/* سَلَّم — جسر Modbus TCP ↔ WebSocket
 *
 * المتصفح مابيفتحش TCP خام. الجسر ده بيفتح TCP للجهاز ويتكلم WebSocket مع الصفحة،
 * والإطارات اللي بتعدّي هي إطارات Modbus TCP خام (MBAP + PDU) زي ما هي.
 *
 *   node sallam-modbus-bridge.js --host 192.168.1.50 --port 502
 *   node sallam-modbus-bridge.js --simulate          # سليف Modbus محلي للاختبار
 *
 * من غير أي مكتبات: WebSocket server مكتوب على RFC 6455 + net.Socket.
 */
'use strict';

const net = require('net');
const http = require('http');
const crypto = require('crypto');

const args = {};
process.argv.slice(2).forEach((a, i, arr) => {
  if (a.startsWith('--')) {
    const k = a.slice(2);
    const v = arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true;
    args[k] = v;
  }
});

const WS_PORT = Number(args['ws-port'] || 8765);
const UNIT = Number(args.unit || 1);
const SIMULATE = !!args.simulate;
const TCP_HOST = String(args.host || '127.0.0.1');
const TCP_PORT = Number(args.port || (SIMULATE ? 15020 : 502));

/* ------------------------- سليف Modbus TCP للاختبار ------------------------- */
function startSlave(port, unit) {
  const coils = new Array(64).fill(false);
  const regs = new Array(64).fill(0);
  for (let i = 0; i < 16; i++) regs[i] = 100 + i;      // قيم ابتدائية واضحة
  coils[0] = true; coils[3] = true;

  const server = net.createServer((sock) => {
    let buf = Buffer.alloc(0);
    sock.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      while (buf.length >= 6) {
        const len = buf.readUInt16BE(4);
        if (buf.length < 6 + len) break;
        const frame = buf.subarray(0, 6 + len);
        buf = buf.subarray(6 + len);
        const resp = handle(frame);
        if (resp) sock.write(resp);
      }
    });
    sock.on('error', () => {});
  });

  function handle(frame) {
    const tid = frame.readUInt16BE(0);
    const u = frame[6];
    const pduIn = frame.subarray(7);
    const fc = pduIn[0];
    const start = pduIn.readUInt16BE(1);
    let pdu;
    if (u !== unit && u !== 0) return null;
    if (fc === 1 || fc === 2) {
      const qty = pduIn.readUInt16BE(3);
      const bytes = Math.ceil(qty / 8);
      pdu = Buffer.alloc(2 + bytes);
      pdu[0] = fc; pdu[1] = bytes;
      for (let i = 0; i < qty; i++) if (coils[start + i]) pdu[2 + (i >> 3)] |= 1 << (i % 8);
    } else if (fc === 3 || fc === 4) {
      const qty = pduIn.readUInt16BE(3);
      pdu = Buffer.alloc(2 + qty * 2);
      pdu[0] = fc; pdu[1] = qty * 2;
      for (let i = 0; i < qty; i++) pdu.writeUInt16BE(regs[start + i] & 0xffff, 2 + i * 2);
    } else if (fc === 5) {
      const on = pduIn.readUInt16BE(3) === 0xFF00;
      coils[start] = on;
      pdu = Buffer.from(pduIn.subarray(0, 5));
    } else if (fc === 6) {
      regs[start] = pduIn.readUInt16BE(3);
      pdu = Buffer.from(pduIn.subarray(0, 5));
    } else {
      pdu = Buffer.from([fc | 0x80, 1]);
    }
    const head = Buffer.alloc(7);
    head.writeUInt16BE(tid, 0); head.writeUInt16BE(0, 2); head.writeUInt16BE(pdu.length + 1, 4); head[6] = unit;
    const out = Buffer.concat([head, pdu]);
    log('slave ← ' + hex(frame) + '  →  ' + hex(out));
    return out;
  }

  server.listen(port, '127.0.0.1');
  return server;
}

function hex(b) { return Buffer.from(b).toString('hex').toUpperCase().replace(/(..)(?=.)/g, '$1 '); }
function log(...a) { console.log(new Date().toISOString().slice(11, 19), ...a); }

/* ------------------------- WebSocket server (RFC 6455) ------------------------- */
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function wsAccept(key) { return crypto.createHash('sha1').update(key + GUID).digest('base64'); }

function wsFrame(payload, opcode) {
  const p = Buffer.from(payload);
  const len = p.length;
  let head;
  if (len < 126) { head = Buffer.from([0x80 | (opcode || 2), len]); }
  else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | (opcode || 2); head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x80 | (opcode || 2); head[1] = 127; head.writeUInt32BE(0, 2); head.writeUInt32BE(len, 6); }
  return Buffer.concat([head, p]);
}

const server = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('sallam modbus bridge\n'); });

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    'Sec-WebSocket-Accept: ' + wsAccept(key) + '\r\n\r\n'
  );

  const target = net.connect(TCP_PORT, TCP_HOST);
  let pending = Buffer.alloc(0);
  let wsBuf = Buffer.alloc(0);

  target.on('connect', () => log('TCP متصل بـ ' + TCP_HOST + ':' + TCP_PORT));
  target.on('error', (e) => { log('TCP خطأ: ' + e.message); try { socket.write(wsFrame(Buffer.from('ERR ' + e.message), 1)); } catch (_) {} });
  target.on('data', (d) => { log('device → browser  ' + hex(d)); socket.write(wsFrame(d)); });
  target.on('close', () => { log('TCP قفل'); try { socket.end(); } catch (_) {} });

  socket.on('data', (chunk) => {
    wsBuf = Buffer.concat([wsBuf, chunk]);
    for (;;) {
      if (wsBuf.length < 2) return;
      const opcode = wsBuf[0] & 0x0f;
      const masked = (wsBuf[1] & 0x80) !== 0;
      let len = wsBuf[1] & 0x7f;
      let off = 2;
      if (len === 126) { if (wsBuf.length < 4) return; len = wsBuf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (wsBuf.length < 10) return; len = Number(wsBuf.readBigUInt64BE(2)); off = 10; }
      const maskLen = masked ? 4 : 0;
      if (wsBuf.length < off + maskLen + len) return;
      const mask = masked ? wsBuf.subarray(off, off + 4) : null;
      const payload = Buffer.from(wsBuf.subarray(off + maskLen, off + maskLen + len));
      if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
      wsBuf = wsBuf.subarray(off + maskLen + len);

      if (opcode === 8) { try { socket.end(); } catch (_) {} target.end(); return; }
      if (opcode === 9) { socket.write(wsFrame(payload, 10)); continue; }
      if (opcode === 1) { pending = Buffer.concat([pending, payload]); continue; }  // نص: مش مستخدم
      if (opcode === 2) { log('browser → device  ' + hex(payload)); target.write(payload); }
    }
  });

  socket.on('error', () => { try { target.destroy(); } catch (_) {} });
  socket.on('close', () => { try { target.destroy(); } catch (_) {} });
});

if (SIMULATE) {
  startSlave(TCP_PORT, UNIT);
  log('سليف Modbus محلي شغال على 127.0.0.1:' + TCP_PORT + ' (coils 0-63، registers 0-63)');
}
server.listen(WS_PORT, '127.0.0.1', () => {
  log('الجسر شغال: ws://127.0.0.1:' + WS_PORT + ' → ' + TCP_HOST + ':' + TCP_PORT + (SIMULATE ? ' (محاكي محلي)' : ''));
  log('افتح صفحة سَلَّم → تبويب Modbus → «جهاز حقيقي عبر جسر» → ws://127.0.0.1:' + WS_PORT);
});
