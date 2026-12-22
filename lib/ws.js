// A small RFC 6455 WebSocket server side: text and binary, fragmentation, ping/pong, size limits.
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX = 1 << 20;

export class Socket extends EventEmitter {
  constructor(sock) {
    super(); this.s = sock; this.buf = Buffer.alloc(0); this.parts = []; this.partLen = 0; this.op = 0; this.open = true; this.alive = true;
    sock.setNoDelay(true); sock.setTimeout(0);
    sock.on('data', d => this.#data(d)); sock.on('error', () => this.#end()); sock.on('close', () => this.#end()); sock.on('end', () => this.#end());
    this.timer = setInterval(() => { if (!this.alive) return this.#end(); this.alive = false; this.#frame(9, Buffer.alloc(0)); }, 30000);
  }
  send(data) {
    if (!this.open) return;
    if (this.s.writableLength > 8 * MAX) return this.#end(); // a member who stopped reading
    this.#frame(typeof data === 'string' ? 1 : 2, Buffer.from(data));
  }
  close(code = 1000) { if (!this.open) return; const b = Buffer.alloc(2); b.writeUInt16BE(code); this.#frame(8, b); this.s.end(); this.#end(false); }
  #frame(op, p) {
    if (!this.s.writable) return;
    let h;
    if (p.length < 126) h = Buffer.from([0x80 | op, p.length]);
    else if (p.length < 65536) { h = Buffer.alloc(4); h[0] = 0x80 | op; h[1] = 126; h.writeUInt16BE(p.length, 2); }
    else { h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = 127; h.writeBigUInt64BE(BigInt(p.length), 2); }
    this.s.write(Buffer.concat([h, p]));
  }
  #data(d) {
    this.alive = true; this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    while (this.open && this.buf.length >= 2) {
      const b = this.buf, fin = b[0] & 0x80, op = b[0] & 15; let len = b[1] & 127, o = 2;
      if (!(b[1] & 0x80) || (b[0] & 0x70)) return this.close(1002);
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); o = 4; }
      else if (len === 127) { if (b.length < 10) return; const n = b.readBigUInt64BE(2); if (n > BigInt(MAX)) return this.close(1009); len = Number(n); o = 10; }
      if (len + this.partLen > MAX) return this.close(1009);
      if (b.length < o + 4 + len) return;
      const mask = b.subarray(o, o + 4), p = Buffer.from(b.subarray(o + 4, o + 4 + len));
      for (let i = 0; i < len; i++) p[i] ^= mask[i & 3];
      this.buf = b.subarray(o + 4 + len);
      if (op >= 8) { if (!fin || len > 125) return this.close(1002); if (op === 8) return this.close(); if (op === 9) this.#frame(10, p); continue; }
      if (op) { if (this.parts.length) return this.close(1002); this.op = op; } else if (!this.parts.length) return this.close(1002);
      this.parts.push(p); this.partLen += len;
      if (fin) { const m = Buffer.concat(this.parts); this.parts = []; this.partLen = 0; this.emit('message', this.op === 1 ? m.toString('utf8') : m); }
    }
  }
  #end(destroy = true) { if (destroy) this.s.destroy(); if (!this.open) return; this.open = false; clearInterval(this.timer); this.emit('close'); }
}

export function upgrade(req, sock, head) {
  const key = req.headers['sec-websocket-key'];
  if (!key || String(req.headers.upgrade).toLowerCase() !== 'websocket') { sock.end('HTTP/1.1 400 Bad Request\r\n\r\n'); return null; }
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + crypto.createHash('sha1').update(key + GUID).digest('base64') + '\r\n\r\n');
  const ws = new Socket(sock); if (head?.length) setImmediate(() => sock.emit('data', head)); return ws;
}
