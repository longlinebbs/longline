// ZMODEM: sending and getting files over the same connection as the screens.
// Written from Chuck Forsberg's description of the protocol. This file knows nothing about the board: it is given a link that carries bytes, and hands back files.
//   link: { write(bytes), room(most) a promise for when no more than that is waiting to go, pause(), resume(), escape: true when control characters may not survive the way in,
//     typed: true when a person may be at the other end, so that ESC or Ctrl-C ends it before it has begun }
import { crc32 } from 'node:zlib';
import { createReadStream } from 'node:fs';
import { open } from 'node:fs/promises';

const PAD = 0x2a, DLE = 0x18, XON = 0x11, F = { RQINIT: 0, RINIT: 1, SINIT: 2, ACK: 3, FILE: 4, SKIP: 5, NAK: 6, ABORT: 7, FIN: 8, RPOS: 9, DATA: 10, EOF: 11, FERR: 12, CRC: 13, CHALLENGE: 14, COMPL: 15, CAN: 16, COMMAND: 18, STDERR: 19 };
const E_ = 0x68, G = 0x69, Q = 0x6a, W = 0x6b; // how a piece of data ends: the last of a frame, more follows, more follows and answer, wait for the answer
const CARRIES = new Set([F.SINIT, F.FILE, F.DATA, F.COMMAND, F.STDERR]), MOST = 32768, PIECE = 1024, TIRED = 15, LONG = 30000;
const T16 = Uint16Array.from({ length: 256 }, (_, i) => { let c = i << 8; for (let k = 0; k < 8; k++) c = c & 0x8000 ? c << 1 ^ 0x1021 : c << 1; return c & 0xffff; });
export const crc16 = (b, c = 0) => { for (let i = 0; i < b.length; i++) c = (c << 8 & 0xffff) ^ T16[c >> 8 ^ b[i]]; return c; };
// What may not travel as it is. Carriage return always goes escaped, because Telnet may change what follows one.
const ESC = new Uint8Array(256), ALL = new Uint8Array(256); for (const c of [DLE, 0x10, 0x11, 0x13, 0x0d]) ESC[c] = ESC[c | 128] = 1; ESC[DLE | 128] = 0; for (let i = 0; i < 256; i++) ALL[i] = i === DLE || !(i & 0x60) ? 1 : 0;
function armour(parts, table) { let n = 0; for (const p of parts) n += p.length; const out = Buffer.allocUnsafe(n * 2); let o = 0; for (const p of parts) for (let i = 0; i < p.length; i++) { const c = p[i]; if (table[c]) { out[o++] = DLE; out[o++] = c ^ 0x40; } else out[o++] = c; } return out.subarray(0, o); }
const sum = (b, wide) => { const r = Buffer.alloc(wide ? 4 : 2); if (wide) r.writeUInt32LE(crc32(b)); else r.writeUInt16BE(crc16(b)); return r; };
const four = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };
export const hexHeader = (type, n = 0) => { const b = Buffer.concat([Buffer.from([type]), four(n)]); return Buffer.from('**\x18B' + Buffer.concat([b, sum(b)]).toString('hex') + '\r\n' + (type === F.FIN || type === F.ACK ? '' : '\x11'), 'latin1'); };
const binHeader = (type, n, wide, table) => { const b = Buffer.concat([Buffer.from([type]), four(n)]); return Buffer.concat([Buffer.from([PAD, DLE, wide ? 0x43 : 0x41]), armour([b, sum(b, wide)], table)]); };
const piece = (data, end, wide, table) => { const e = Buffer.from([end]); let c; if (wide) { c = Buffer.alloc(4); c.writeUInt32LE(crc32(e, crc32(data))); } else { c = Buffer.alloc(2); c.writeUInt16BE(crc16(e, crc16(data))); } return Buffer.concat([armour([data], table), Buffer.from([DLE, end]), armour([c], table)]); };
const GIVE_UP = Buffer.from([...Array(10).fill(DLE), ...Array(10).fill(8)]);

// Why a transfer did not go through: 'gone' (they disconnected), 'stopped' (they gave up), 'silent' (nobody answered), 'broken' (too many errors).
export class Stopped extends Error { constructor(why) { super(why); this.why = why; } }

// Turns what arrives into headers and pieces of data, wherever it was cut in two on the way.
export class Reader {
  constructor(on, typed) { this.on = on; this.typed = typed; this.st = 0; this.cans = 0; this.esc = false; this.buf = Buffer.allocUnsafe(MOST + 8); this.n = 0; this.want = 0; this.wide = false; this.end = 0; this.begun = false; }
  // 0 looking for a header, 1 after an asterisk, 2 which kind, 3 hex digits, 4 a header in bytes, 5 the end of a hex header's line, 6 data, 7 the sum after data
  feed(b) {
    for (let i = 0; i < b.length; i++) {
      let c = b[i]; if (c === DLE) { if (++this.cans >= 5) { this.st = 0; this.esc = false; this.cans = 0; this.on({ cancel: true }); continue; } } else this.cans = 0;
      switch (this.st) {
        case 0: if (c === PAD) this.st = 1; else if (this.typed && !this.begun && (c === 3 || c === 27)) this.on({ cancel: true }); break;
        case 1: if (c === DLE) this.st = 2; else if (c !== PAD) this.st = 0; break;
        case 2: this.n = 0; this.esc = false; if (c === 0x42) this.st = 3; else if (c === 0x41 || c === 0x43) { this.wide = c === 0x43; this.want = this.wide ? 9 : 7; this.st = 4; } else this.st = c === PAD ? 1 : 0; break;
        case 3: c &= 0x7f; if (c === 0x11 || c === 0x13) break; if (!(c >= 0x30 && c <= 0x39 || c >= 0x61 && c <= 0x66)) { this.st = 0; this.on({ bad: true }); break; } this.buf[this.n++] = c; if (this.n === 14) { const h = Buffer.from(this.buf.toString('latin1', 0, 14), 'hex'); this.wide = false; this.#header(h, true); } break;
        case 5: if (c === 0x0d || c === 0x8d) break; if (c === 0x0a || c === 0x8a) { this.st = 6; break; } this.st = 6; i--; if (c === DLE) this.cans--; break;
        default: { // 4, 6 and 7 are escaped
          if (c === 0x11 || c === 0x13 || c === 0x91 || c === 0x93) break;
          if (this.esc) {
            if (c === DLE) break; this.esc = false; if (this.st === 6 && c >= E_ && c <= W) { this.end = c; this.len = this.n; this.want = this.n + (this.wide ? 4 : 2); this.st = 7; break; }
            if (c === 0x6c) c = 0x7f; else if (c === 0x6d) c = 0xff; else if ((c & 0x60) === 0x40) c ^= 0x40; else { this.#lost(); break; }
          } else if (c === DLE) { this.esc = true; break; }
          if (this.n >= MOST && this.st === 6) { this.#lost(); break; } this.buf[this.n++] = c;
          if (this.st === 4 && this.n === this.want) this.#header(Buffer.from(this.buf.subarray(0, this.n)), false); else if (this.st === 7 && this.n === this.want) this.#data();
        }
      }
    }
  }
  #lost() { this.st = 0; this.esc = false; this.on({ bad: true }); }
  #header(b, hex) { const body = b.subarray(0, 5); if (!sum(body, this.wide).equals(b.subarray(5))) return this.#lost(); this.begun = true; this.n = 0; this.esc = false; this.st = CARRIES.has(body[0]) ? hex ? 5 : 6 : 0; this.on({ type: body[0], pos: body.readUInt32LE(1), flags: body[4] }); }
  #data() { const d = Buffer.from(this.buf.subarray(0, this.len)), got = this.buf.subarray(this.len, this.want), e = Buffer.from([this.end]), ok = this.wide ? got.readUInt32LE() === crc32(e, crc32(d)) : got.readUInt16BE() === crc16(e, crc16(d)); if (!ok) return this.#lost(); this.n = 0; this.esc = false; this.st = this.end === E_ || this.end === W ? 0 : 6; this.on({ data: d, end: this.end }); }
}

export class Zmodem {
  constructor(link) { this.link = link; this.q = []; this.held = 0; this.stuck = false; this.wake = null; this.over = null; this.reader = new Reader(e => { if (e.cancel) return this.stop('stopped'); this.q.push(e); this.held += e.data?.length || 0; if (this.held > 1048576 && !this.stuck) { this.stuck = true; link.pause?.(); } this.wake?.(); }, link.typed); }
  feed(b) { if (!this.over) this.reader.feed(b); }
  stop(why = 'gone') { this.over ||= why; this.wake?.(); }
  write(b) { if (this.over !== 'gone') this.link.write(b); }
  #alive() { if (this.over) throw new Stopped(this.over); }
  // The next thing to arrive, or null when nothing has for a while.
  async next(ms) {
    for (const until = Date.now() + ms; ;) {
      this.#alive(); if (this.q.length) { const e = this.q.shift(); this.held -= e.data?.length || 0; if (this.stuck && this.held < 262144) { this.stuck = false; this.link.resume?.(); } return e; }
      const left = until - Date.now(); if (left <= 0) return null; await new Promise(ok => { const t = setTimeout(ok, left); this.wake = () => { clearTimeout(t); ok(); }; }); this.wake = null;
    }
  }
  // Tells the other side it is over, when it is not they who ended it.
  abort() { if (this.over !== 'gone') this.link.write(GIVE_UP); }

  /* ---------- sending ---------- */
  // files: [{ name (bytes or text), path, size, at (ms), begin() }]. begin is called when they really want it. What it throws ends the transfer.
  // Gives back the files that arrived; one that they already have, or do not want, is not among them.
  async send(files, { wait = 45000 } = {}) {
    const done = []; try {
      this.write(Buffer.from('rz\r')); let hello = null; for (const until = Date.now() + wait; !hello;) { if (Date.now() >= until) throw new Stopped('silent'); this.write(hexHeader(F.RQINIT)); for (const t = Date.now() + 10000; !hello && Date.now() < t;) { const e = await this.next(Math.min(t, until) - Date.now()); if (!e) break; if (e.type === F.RINIT) hello = e; else if (e.type === F.CHALLENGE) this.write(hexHeader(F.ACK, e.pos)); } }
      const wide = !!(hello.flags & 0x20), table = hello.flags & 0x40 ? ALL : ESC, window = hello.pos & 0xffff || (hello.flags & 2 ? 0 : PIECE); let left = files.length, bytes = files.reduce((n, f) => n + f.size, 0);
      for (const f of files) { if (await this.#one(f, { wide, table, window, left, bytes })) done.push(f); left--; bytes -= f.size; }
      for (let n = 0; n < 4; n++) { this.write(hexHeader(F.FIN)); let e; for (const t = Date.now() + 5000; (e = await this.next(t - Date.now())) && e.type !== F.FIN;); if (e) { this.write(Buffer.from('OO')); break; } }
      return done;
    } catch (e) { if (e instanceof Stopped && (e.why === 'gone' || e.why === 'stopped')) { e.done = done; throw e; } this.abort(); e.done = done; throw e; }
  }
  async #one(f, o) {
    const name = Buffer.isBuffer(f.name) ? f.name : Buffer.from(f.name), info = Buffer.concat([name, Buffer.from([0]), Buffer.from(`${f.size} ${Math.floor((f.at || 0) / 1000).toString(8)} 100644 0 ${o.left} ${o.bytes}`), Buffer.from([0])]), offer = () => { asked = Date.now(); this.write(Buffer.concat([binHeader(F.FILE, 0x01000000, o.wide, o.table), piece(info, W, o.wide, o.table)])); }; let asked = 0;
    offer(); let at = -1; for (let n = 0; at < 0;) {
      const e = await this.next(20000); if (!e || e.type === F.NAK || e.type === F.RINIT && Date.now() - asked > 5000) { /* they still ask what there is, so the name did not get through */ if (++n > 6) throw new Stopped(e ? 'broken' : 'silent'); offer(); continue; }
      if (e.type === F.SKIP) return false; if (e.type === F.RPOS) at = e.pos; else if (e.type === F.CRC) this.write(hexHeader(F.CRC, await sumOf(f.path, e.pos || f.size))); else if (e.type === F.FERR || e.type === F.ABORT) throw new Stopped('stopped'); else if (e.type === F.FIN) throw new Stopped('stopped');
    }
    // Opened and read from before it counts as begun, because that is when it is paid for.
    const h = await open(f.path, 'r'); let faults = 0, best = -1, moved = Date.now();
    try {
      if (f.size) { const last = Math.min(at, f.size - 1); if (!(await h.read(Buffer.alloc(1), 0, 1, last)).bytesRead || (await h.stat()).size < f.size) throw new Error('The file is shorter than it was.'); } f.begin?.();
      for (;;) {
        // One error can bring several requests to go back, while they read what was on its way already. Let that go out, and heed the last. Going back to
        // the same place for half a minute is a line that does not work.
        if (best >= 0) { await this.link.room?.(0); const said = this.#heard(); if (said === 'skip') return false; if (said >= 0) at = said; }
        if (at > f.size) at = f.size; if (at > best) { best = at; faults = 0; moved = Date.now(); } else if (++faults > TIRED && Date.now() - moved > LONG) throw new Stopped('broken');
        const r = await this.#from(h, at, f.size, o); if (r === 'skip') return false; if (r >= 0) { at = r; continue; }
        const e = await this.#ending(f.size); if (e === 'skip') return false; if (e < 0) return true; at = e;
      }
    } finally { await h.close(); }
  }
  // What they said while we were sending. -1 for nothing that matters.
  #heard() { this.#alive(); let back = -1; while (this.q.length) { const e = this.q.shift(); if (e.type === F.RPOS) back = e.pos; if (e.type === F.SKIP) return 'skip'; if (e.type === F.FERR || e.type === F.ABORT || e.type === F.FIN) throw new Stopped('stopped'); } return back; }
  // Sends from a place to the end. Gives the place to go back to if they ask for one.
  async #from(h, at, size, o) {
    this.write(binHeader(F.DATA, at, o.wide, o.table)); const big = Buffer.allocUnsafe(PIECE * 32); let due = o.window; if (at >= size) { this.write(piece(Buffer.alloc(0), E_, o.wide, o.table)); return -1; }
    while (at < size) {
      await this.link.room?.(); const said = this.#heard(); if (said !== -1) return said; const { bytesRead } = await h.read(big, 0, Math.min(big.length, size - at), at); if (!bytesRead) throw new Error('The file is shorter than it was.'); const out = [];
      for (let i = 0; i < bytesRead;) {
        const n = Math.min(PIECE, bytesRead - i, o.window ? due : PIECE), last = at + n >= size, stop = o.window && n === due && !last; out.push(piece(big.subarray(i, i + n), last ? E_ : stop ? W : G, o.wide, o.table)); i += n; at += n; if (o.window) due -= n;
        if (stop) { this.write(Buffer.concat(out.splice(0))); due = o.window; for (let k = 0, got = false; !got;) { const e = await this.next(20000); if (!e) { if (++k > 5) throw new Stopped('silent'); return at - o.window; } if (e.type === F.ACK) { if (e.pos === at) got = true; } else if (e.type === F.RPOS) return e.pos; else if (e.type === F.SKIP) return 'skip'; else if (e.type === F.FIN || e.type === F.ABORT || e.type === F.FERR) throw new Stopped('stopped'); } this.write(binHeader(F.DATA, at, o.wide, o.table)); }
      }
      if (out.length) this.write(Buffer.concat(out));
    } return -1;
  }
  // Says that was all of it, and waits for them to have it. On a slow line a lot may still be on its way, so this is patient.
  async #ending(size) {
    for (let n = 0; n < 10; n++) { await this.link.room?.(); this.write(hexHeader(F.EOF, size)); for (const t = Date.now() + 30000; Date.now() < t;) { const e = await this.next(t - Date.now()); if (!e || e.type === F.NAK) break; if (e.type === F.RINIT) return -1; if (e.type === F.RPOS) return e.pos; if (e.type === F.SKIP) return 'skip'; if (e.type === F.FIN || e.type === F.ABORT || e.type === F.FERR) throw new Stopped('stopped'); } } throw new Stopped('silent');
  }

  /* ---------- getting ---------- */
  // offer({ name (bytes), size (null when they do not say), at }) gives { write(data), end(), drop() }, any of them a promise, or null to let one go by. What write throws ends the transfer.
  async receive(offer, { wait = 180000 } = {}) {
    let sink = null, at = 0, moved = Date.now(), last, began = false, quiet = 0, faults = 0, best = 0, named = null, wanted = null; const first = Date.now(), ready = () => hexHeader(F.RINIT, (0x23 | (this.link.escape ? 0x40 : 0)) * 0x1000000), say = b => this.write(last = b);
    const back = () => { if (at > best) { best = at; faults = 0; moved = Date.now(); } if (++faults > TIRED && Date.now() - moved > LONG) throw new Stopped('broken'); say(hexHeader(F.RPOS, at)); };
    try {
      say(ready()); for (;;) {
        const e = await this.next(began ? 15000 : 20000);
        if (!e) { if (began ? ++quiet > 6 : Date.now() - first >= wait) throw new Stopped('silent'); this.write(last); continue; } quiet = 0;
        if (e.bad) { if (!began) continue; if (sink && wanted === F.DATA) { wanted = null; back(); } else if (!sink) { if (++faults > TIRED) throw new Stopped('broken'); this.write(hexHeader(F.NAK)); } continue; }
        if (e.data) {
          if (wanted === F.SINIT) { wanted = null; this.write(hexHeader(F.ACK, 1)); }
          else if (wanted === F.FILE) {
            wanted = null; if (sink) { if (named?.equals(e.data)) { this.write(hexHeader(F.RPOS, at)); continue; } await sink.drop?.(); sink = null; } named = e.data; const z = e.data.indexOf(0), [size, time] = e.data.subarray(z < 0 ? e.data.length : z + 1).toString('latin1').split(/[\s\0]/); sink = await offer({ name: Buffer.from(z < 0 ? e.data : e.data.subarray(0, z)), size: /^\d+$/.test(size) ? Number(size) : null, at: /^[0-7]+$/.test(time || '') ? parseInt(time, 8) * 1000 : 0 }); at = best = faults = 0, moved = Date.now(); say(hexHeader(sink ? F.RPOS : F.SKIP));
          } else if (wanted === F.DATA && sink) { await sink.write(e.data); at += e.data.length; if (at > 0xffffffff) throw new Stopped('broken'); if (e.end === Q || e.end === W) this.write(hexHeader(F.ACK, at)); if (e.end === E_ || e.end === W) wanted = null; last = hexHeader(F.RPOS, at); }
          continue;
        }
        wanted = null; switch (e.type) {
          case F.RQINIT: if (!sink) say(ready()); break;
          case F.SINIT: began = true; wanted = F.SINIT; break; case F.FILE: began = true; wanted = F.FILE; break;
          case F.DATA: if (!sink) break; if (e.pos === at) wanted = F.DATA; else back(); break;
          case F.EOF: if (!sink || e.pos !== at) { if (sink && e.pos > at) back(); else if (!sink && began) this.write(ready()); break; } { const s = sink; sink = null; named = null; await s.end(); at = best = faults = 0, moved = Date.now(); say(ready()); } break;
          case F.FIN: this.write(hexHeader(F.FIN)); if (sink) throw new Stopped('stopped'); return;
          case F.NAK: this.write(last); break; case F.FERR: case F.ABORT: case F.CAN: throw new Stopped('stopped');
          case F.COMMAND: throw new Stopped('broken'); // a request to run something here. Never.
        }
      }
    } catch (e) { if (sink) try { await sink.drop?.(); } catch { /* what went wrong is said already */ } if (!(e instanceof Stopped && (e.why === 'gone' || e.why === 'stopped'))) this.abort(); throw e; }
  }
}
async function sumOf(path, n) { let c = 0; if (n) for await (const b of createReadStream(path, { end: n - 1 })) c = crc32(b, c); return c; }
