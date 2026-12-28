// SSH: the text side of the board over an encrypted connection.
// This file speaks the SSH-2 protocol (RFC 4251 to 4254). Every cipher, key exchange and signature is OpenSSL's, through node:crypto.
// Nobody signs in to SSH itself: the connection is encrypted, and then the board asks who is there, as it does everywhere else.
// There is no shell, no SFTP and no forwarding behind it. A session can reach the board's own screens, and the files it can send and get there go by ZMODEM, like on Telnet.
import net from 'node:net';
import crypto from 'node:crypto';
import path from 'node:path';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dataDir } from '../db.js';
import { blocked, Fail, limit, Line, lines, need, netOf, VERSION } from '../core.js';
import { Hangup, Term, fromCp437 } from './term.js';
import { onEvent, session } from './screens.js';

const MSG = { DISCONNECT: 1, IGNORE: 2, UNIMPLEMENTED: 3, DEBUG: 4, SERVICE_REQUEST: 5, SERVICE_ACCEPT: 6, EXT_INFO: 7, KEXINIT: 20, NEWKEYS: 21, KEX_INIT: 30, KEX_REPLY: 31, AUTH_REQUEST: 50, AUTH_FAILURE: 51, AUTH_SUCCESS: 52, GLOBAL: 80, GLOBAL_OK: 81, GLOBAL_NO: 82, OPEN: 90, OPEN_OK: 91, OPEN_NO: 92, WINDOW: 93, DATA: 94, EXT_DATA: 95, EOF: 96, CLOSE: 97, REQUEST: 98, REQ_OK: 99, REQ_NO: 100 };
const HOSTKEYS = { 'ssh-ed25519': ['ed25519', null], 'ecdsa-sha2-nistp256': ['ecdsa', 'sha256'], 'rsa-sha2-512': ['rsa', 'sha512'], 'rsa-sha2-256': ['rsa', 'sha256'] };
const KEX = ['curve25519-sha256', 'curve25519-sha256@libssh.org', 'ecdh-sha2-nistp256', 'diffie-hellman-group14-sha256'];
const CIPHERS = { 'aes256-gcm@openssh.com': [32, 12, 'aes-256-gcm'], 'aes128-gcm@openssh.com': [16, 12, 'aes-128-gcm'], 'aes256-ctr': [32, 16, 'aes-256-ctr'], 'aes192-ctr': [24, 16, 'aes-192-ctr'], 'aes128-ctr': [16, 16, 'aes-128-ctr'] };
const MACS = { 'hmac-sha2-256-etm@openssh.com': [32, 'sha256', true], 'hmac-sha2-512-etm@openssh.com': [64, 'sha512', true], 'hmac-sha2-256': [32, 'sha256', false], 'hmac-sha2-512': [64, 'sha512', false] };
const IDENT = `SSH-2.0-Longline_${VERSION}`, MAX = 35000, WINDOW = 65536, REKEY = { bytes: 2 ** 30, packets: 2 ** 30 }; // RFC 4253 asks for new keys after a gigabyte
export const tune = REKEY; // the tests ask for new keys sooner

/* ---------- pieces of packets ---------- */
const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; }, str = s => { const b = Buffer.isBuffer(s) ? s : Buffer.from(s); return Buffer.concat([u32(b.length), b]); };
const mpint = b => { let i = 0; while (i < b.length && !b[i]) i++; b = b.subarray(i); return str(b.length && b[0] & 128 ? Buffer.concat([Buffer.from([0]), b]) : b); };
class Bad extends Error { constructor(why, code = 2) { super(why); this.reason = code; } }
class Read { constructor(b) { this.b = b; this.i = 0; } take(n) { if (n < 0 || this.i + n > this.b.length) throw new Bad('short packet'); const r = this.b.subarray(this.i, this.i += n); return r; } byte() { return this.take(1)[0]; } bool() { return !!this.byte(); } u32() { return this.take(4).readUInt32BE(); } str() { return this.take(this.u32()); } text() { return this.str().toString('utf8'); } names() { const s = this.str().toString('latin1'); return s ? s.split(',') : []; } }

/* ---------- the board's own keys ---------- */
const keys = {}; // ed25519, ecdsa, rsa -> { key, blob }
export function loadKeys() {
  const dir = path.join(dataDir, 'ssh'); mkdirSync(dir, { recursive: true, mode: 0o700 });
  for (const [kind, make] of Object.entries({ ed25519: () => crypto.generateKeyPairSync('ed25519'), ecdsa: () => crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }), rsa: () => crypto.generateKeyPairSync('rsa', { modulusLength: 3072 }) })) {
    const f = path.join(dir, `host_${kind}.pem`); if (!existsSync(f)) { writeFileSync(f, make().privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 }); chmodSync(f, 0o600); } const key = crypto.createPrivateKey(readFileSync(f)), jwk = crypto.createPublicKey(key).export({ format: 'jwk' }), d = k => Buffer.from(jwk[k], 'base64url');
    keys[kind] = { key, blob: kind === 'ed25519' ? Buffer.concat([str('ssh-ed25519'), str(d('x'))]) : kind === 'ecdsa' ? Buffer.concat([str('ecdsa-sha2-nistp256'), str('nistp256'), str(Buffer.concat([Buffer.from([4]), d('x'), d('y')]))]) : Buffer.concat([str('ssh-rsa'), mpint(d('e')), mpint(d('n'))]) };
  }
}
// What SSH programs show the first time, so a member can check they reached the right board.
export const fingerprint = () => (keys.ed25519 || (existsSync(path.join(dataDir, 'ssh', 'host_ed25519.pem')) && loadKeys()), keys.ed25519) ? 'SHA256:' + crypto.createHash('sha256').update(keys.ed25519.blob).digest('base64').replace(/=+$/, '') : '';
function sign(alg, data) {
  const [kind, hash] = HOSTKEYS[alg], { key } = keys[kind]; if (kind !== 'ecdsa') return Buffer.concat([str(alg), str(crypto.sign(hash, data, key))]);
  const s = crypto.sign(hash, data, { key, dsaEncoding: 'ieee-p1363' }); return Buffer.concat([str(alg), str(Buffer.concat([mpint(s.subarray(0, 32)), mpint(s.subarray(32))]))]);
}
// Agrees on a secret with the other side's public value. Gives our public value and the secret.
const X_DER = Buffer.from('302a300506032b656e032100', 'hex');
function agree(kex, theirs) {
  if (kex.startsWith('curve')) { if (theirs.length !== 32) throw new Bad('bad key', 3); const k = crypto.generateKeyPairSync('x25519'), z = crypto.diffieHellman({ privateKey: k.privateKey, publicKey: crypto.createPublicKey({ key: Buffer.concat([X_DER, theirs]), format: 'der', type: 'spki' }) }); if (!z.some(x => x)) throw new Bad('bad key', 3); return [k.publicKey.export({ type: 'spki', format: 'der' }).subarray(-32), z]; }
  if (kex.startsWith('ecdh')) { if (theirs.length !== 65 || theirs[0] !== 4) throw new Bad('bad key', 3); const e = crypto.createECDH('prime256v1'); const pub = e.generateKeys(); return [pub, e.computeSecret(theirs)]; }
  const d = crypto.createDiffieHellmanGroup('modp14'), p = BigInt('0x' + d.getPrime('hex')), e = BigInt('0x' + (theirs.toString('hex') || '0')); if (e <= 1n || e >= p - 1n) throw new Bad('bad key', 3); const pub = d.generateKeys(); return [pub, d.computeSecret(theirs)];
}

/* ---------- one direction of the stream ---------- */
class Cipher { // seals when out is true, opens otherwise
  constructor(out, name, macName, key, iv, mac) { [, , this.alg] = CIPHERS[name]; this.out = out; this.gcm = this.alg.endsWith('gcm'); if (this.gcm) { this.key = key; this.iv = Buffer.from(iv); } else { [this.macLen, this.hash, this.etm] = MACS[macName]; this.mac = mac; this.c = out ? crypto.createCipheriv(this.alg, key, iv) : crypto.createDecipheriv(this.alg, key, iv); } }
  bump() { for (let i = 11; i >= 4; i--) if (++this.iv[i] & 255) break; }
  tag(seq, ...b) { const h = crypto.createHmac(this.hash, this.mac).update(u32(seq)); for (const x of b) h.update(x); return h.digest(); }
  seal(seq, len, body) { if (this.gcm) { const c = crypto.createCipheriv(this.alg, this.key, this.iv); c.setAAD(len); const r = Buffer.concat([len, c.update(body), c.final(), c.getAuthTag()]); this.bump(); return r; } if (this.etm) { const x = this.c.update(body); return Buffer.concat([len, x, this.tag(seq, len, x)]); } return Buffer.concat([this.c.update(Buffer.concat([len, body])), this.tag(seq, len, body)]); }
}

class Connection {
  constructor(sock, ip) {
    this.s = sock; this.ip = ip; this.buf = Buffer.alloc(0); this.their = null; this.inSeq = this.outSeq = 0; this.enc = this.dec = null; this.sid = null; this.kex = null; this.held = []; this.waiting = 0; this.sent = { bytes: 0, packets: 0 }; this.user = false; this.ch = null; this.first = true; this.strict = false; this.closed = false; this.head = null;
    sock.write(IDENT + '\r\n'); this.startKex();
  }
  /* ---- sending ---- */
  raw(p) {
    if (this.closed || !this.s.writable) return; const c = this.enc, block = c ? 16 : 8, base = c && (c.gcm || c.etm) ? 1 : 5; let pad = block - (base + p.length) % block; if (pad < 4) pad += block;
    const body = Buffer.concat([Buffer.from([pad]), p, crypto.randomBytes(pad)]), len = u32(body.length), out = c ? c.seal(this.outSeq, len, body) : Buffer.concat([len, body]); this.outSeq = (this.outSeq + 1) >>> 0; this.sent.bytes += out.length; this.sent.packets++; this.s.write(out);
  }
  send(type, ...parts) { const p = Buffer.concat([Buffer.from([type]), ...parts]); if (this.kex && type > 49) { this.held.push(p); if ((this.waiting += p.length) > 4e6) this.drop(); return; } this.raw(p); if (!this.kex && this.sid && type > 49 && (this.sent.bytes > REKEY.bytes || this.sent.packets > REKEY.packets)) this.startKex(); } // nothing but key exchange may travel during key exchange
  end(code = 11, why = 'Goodbye.') { if (this.closed) return; this.raw(Buffer.concat([Buffer.from([MSG.DISCONNECT]), u32(code), str(why), str('')])); this.closed = true; this.s.end(); setTimeout(() => this.s.destroy(), 2000).unref(); }
  drop() { this.closed = true; this.s.destroy(); }

  /* ---- receiving ---- */
  feed(d) {
    if (this.closed) return; this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    try {
      if (!this.their) { const i = this.buf.indexOf(10); if (i < 0) { if (this.buf.length > 255) throw new Bad('no version'); return; } const v = this.buf.subarray(0, i).toString('latin1').replace(/\r$/, ''); if (!/^SSH-(2\.0|1\.99)-[\x20-\x7e]*$/.test(v) || v.length > 253) throw new Bad('no version'); this.their = v; this.buf = this.buf.subarray(i + 1); }
      for (let p; !this.closed && (p = this.next());) this.packet(p);
    } catch (e) { if (!(e instanceof Bad)) { if (e?.code?.startsWith?.('ERR_') || /^error:|EVP|invalid|Unsupported/i.test(String(e?.message))) e = new Bad('bad key', 3); else console.error('ssh:', e); } this.end(e.reason || 2, e instanceof Bad ? e.message : 'Something went wrong.'); }
  }
  next() {
    const c = this.dec, b = this.buf; if (!c) { if (b.length < 4) return null; const n = this.size(b.readUInt32BE(), 8, 4); if (b.length < 4 + n) return null; this.buf = b.subarray(4 + n); return this.open(b.subarray(4, 4 + n)); }
    if (c.gcm || c.etm) {
      if (b.length < 4) return null; const n = this.size(b.readUInt32BE(), 16, 0), tail = c.gcm ? 16 : c.macLen; if (b.length < 4 + n + tail) return null; const len = b.subarray(0, 4), x = b.subarray(4, 4 + n), t = b.subarray(4 + n, 4 + n + tail); let p;
      if (c.gcm) { const d = crypto.createDecipheriv(c.alg, c.key, c.iv, { authTagLength: 16 }); d.setAAD(len); d.setAuthTag(t); p = d.update(x); try { d.final(); } catch { throw new Bad('corrupted', 5); } c.bump(); } else { if (!crypto.timingSafeEqual(c.tag(this.inSeq, len, x), t)) throw new Bad('corrupted', 5); p = c.c.update(x); }
      this.buf = b.subarray(4 + n + tail); return this.open(p);
    }
    if (!this.head) { if (b.length < 16) return null; this.head = c.c.update(b.subarray(0, 16)); this.buf = b.subarray(16); return this.next(); }
    const n = this.size(this.head.readUInt32BE(), 16, 4), rest = 4 + n - 16; if (b.length < rest + c.macLen) return null; const whole = Buffer.concat([this.head, c.c.update(b.subarray(0, rest))]); this.head = null; if (!crypto.timingSafeEqual(c.tag(this.inSeq, whole), b.subarray(rest, rest + c.macLen))) throw new Bad('corrupted', 5); this.buf = b.subarray(rest + c.macLen); return this.open(whole.subarray(4));
  }
  size(n, block, plus) { if (n < 8 || n > MAX || (n + plus) % block) throw new Bad('bad packet size'); return n; }
  open(b) { const pad = b[0]; if (pad < 4 || pad + 2 > b.length) throw new Bad('bad padding'); this.inSeq = (this.inSeq + 1) >>> 0; return b.subarray(1, b.length - pad); }

  /* ---- agreeing on keys ---- */
  startKex() { const list = a => str(a.join(',')); const p = Buffer.concat([Buffer.from([MSG.KEXINIT]), crypto.randomBytes(16), list([...KEX, ...(this.sid ? [] : ['kex-strict-s-v00@openssh.com'])]), list(Object.keys(HOSTKEYS)), list(Object.keys(CIPHERS)), list(Object.keys(CIPHERS)), list(Object.keys(MACS)), list(Object.keys(MACS)), list(['none']), list(['none']), str(''), str(''), Buffer.from([0]), u32(0)]); this.kex = { mine: p, step: 0 }; this.sent = { bytes: 0, packets: 0 }; this.raw(p); }
  kexInit(p) {
    if (this.kex?.step) throw new Bad('unexpected key exchange'); if (!this.kex) this.startKex(); const k = this.kex, r = new Read(p); r.take(17); const t = Array.from({ length: 8 }, () => r.names()), follows = (r.names(), r.names(), r.bool());
    const pick = (theirs, ours, what) => { const x = theirs.find(v => ours.includes(v)); if (!x) throw new Bad(`no common ${what}`, 3); return x; };
    if (this.first) { this.strict = t[0].includes('kex-strict-c-v00@openssh.com'); if (this.strict && this.inSeq !== 1) throw new Bad('unexpected packet'); }
    k.alg = pick(t[0], KEX, 'key exchange'); k.host = pick(t[1], Object.keys(HOSTKEYS), 'host key'); k.in = pick(t[2], Object.keys(CIPHERS), 'cipher'); k.out = pick(t[3], Object.keys(CIPHERS), 'cipher'); k.macIn = k.in.includes('gcm') ? null : pick(t[4], Object.keys(MACS), 'mac'); k.macOut = k.out.includes('gcm') ? null : pick(t[5], Object.keys(MACS), 'mac'); if (!t[6].includes('none') || !t[7].includes('none')) throw new Bad('no common compression', 3);
    k.theirs = Buffer.from(p); k.skip = follows && (t[0][0] !== KEX[0] || t[1][0] !== Object.keys(HOSTKEYS)[0]); k.step = 1;
  }
  kexReply(p) {
    const k = this.kex; if (k?.step !== 1) throw new Bad('unexpected key exchange'); if (k.skip) { k.skip = false; return; } const r = new Read(p); r.byte(); const dh = k.alg.startsWith('diffie'), theirs = Buffer.from(r.str()), val = dh ? Buffer.from(theirs[0] === 0 ? theirs.subarray(1) : theirs) : theirs, [pub, z] = agree(k.alg, val);
    const blob = keys[HOSTKEYS[k.host][0]].blob, put = dh ? mpint : str, K = mpint(z), H = crypto.createHash('sha256').update(Buffer.concat([str(this.their), str(IDENT), str(k.theirs), str(k.mine), str(blob), put(val), put(pub), K])).digest(); this.sid ||= H;
    const derive = (c, n) => { let out = crypto.createHash('sha256').update(K).update(H).update(c).update(this.sid).digest(); while (out.length < n) out = Buffer.concat([out, crypto.createHash('sha256').update(K).update(H).update(out).digest()]); return out.subarray(0, n); };
    const make = (out, name, mac, [a, b, c]) => { const [kl, il] = CIPHERS[name]; return new Cipher(out, name, mac, derive(b, kl), derive(a, il), mac ? derive(c, MACS[mac][0]) : null); };
    this.raw(Buffer.concat([Buffer.from([MSG.KEX_REPLY]), str(blob), put(pub), str(sign(k.host, H))])); this.raw(Buffer.from([MSG.NEWKEYS])); this.enc = make(true, k.out, k.macOut, 'BDF'); if (this.strict) this.outSeq = 0; k.ready = make(false, k.in, k.macIn, 'ACE'); k.step = 2;
  }
  newKeys() { const k = this.kex; if (k?.step !== 2) throw new Bad('unexpected new keys'); this.dec = k.ready; if (this.strict) this.inSeq = 0; this.kex = null; this.first = false; const h = this.held.splice(0); this.waiting = 0; for (const p of h) this.raw(p); }

  /* ---- what the other side asks for ---- */
  packet(p) {
    const type = p[0]; if (type === MSG.DISCONNECT) return this.drop();
    if (type === MSG.KEXINIT) return this.kexInit(p); if (type === MSG.KEX_INIT) return this.kexReply(p); if (type === MSG.NEWKEYS) return this.newKeys(); if (this.first) { if (!this.strict && [MSG.IGNORE, MSG.DEBUG, MSG.UNIMPLEMENTED].includes(type)) return; throw new Bad('unexpected packet'); }
    if ([MSG.IGNORE, MSG.DEBUG, MSG.UNIMPLEMENTED, MSG.EXT_INFO].includes(type)) return; const r = new Read(p); r.byte();
    if (type === MSG.SERVICE_REQUEST) { const s = r.text(); if (s !== 'ssh-userauth') throw new Bad('no such service', 7); return this.send(MSG.SERVICE_ACCEPT, str(s)); }
    if (type === MSG.AUTH_REQUEST) { if (this.user) return; if (++this.asked > 20) throw new Bad('too many tries'); r.text(); if (r.text() !== 'ssh-connection') throw new Bad('no such service', 7); this.user = true; return this.send(MSG.AUTH_SUCCESS); } // the board asks for the name and password itself, inside
    if (!this.user) throw new Bad('not yet');
    switch (type) {
      case MSG.GLOBAL: r.str(); if (r.bool()) this.send(MSG.GLOBAL_NO); return;
      case MSG.OPEN: { const kind = r.text(), id = r.u32(), win = r.u32(), most = r.u32(); if (kind !== 'session' || this.ch) return this.send(MSG.OPEN_NO, u32(id), u32(1), str('This board only offers its own screens.'), str('')); this.ch = { id, win, most: Math.min(Math.max(most, 1), 32768), got: 0, q: [], size: 0, cols: 80, rows: 24 }; return this.send(MSG.OPEN_OK, u32(id), u32(0), u32(WINDOW), u32(32768)); }
    }
    const c = this.ch; if (type >= MSG.WINDOW && type <= MSG.REQ_NO) { if (!c || r.u32() !== 0) throw new Bad('no such channel'); }
    switch (type) {
      case MSG.WINDOW: c.win = Math.min(0xffffffff, c.win + r.u32()); return this.pump();
      case MSG.DATA: { const d = r.str(); c.got += d.length; if (c.got > WINDOW) throw new Bad('window exceeded'); if (c.got > WINDOW / 2) { this.send(MSG.WINDOW, u32(c.id), u32(c.got)); c.got = 0; } return this.ondata?.(Buffer.from(d)); }
      case MSG.EXT_DATA: case MSG.REQ_OK: case MSG.REQ_NO: return; case MSG.EOF: return this.onclose?.(); case MSG.CLOSE: this.onclose?.(); if (!c.shut) { c.shut = true; this.send(MSG.CLOSE, u32(c.id)); } return this.end();
      case MSG.REQUEST: { const what = r.text(), reply = r.bool(); let ok = false; if (what === 'pty-req') { r.str(); this.sized(r.u32(), r.u32()); ok = true; } else if (what === 'window-change') { this.sized(r.u32(), r.u32()); ok = true; } else if (what === 'shell' && !c.shell) c.shell = ok = true; if (reply) this.send(ok ? MSG.REQ_OK : MSG.REQ_NO, u32(c.id)); if (what === 'shell' && ok) this.onshell?.(); return; }
      default: this.raw(Buffer.concat([Buffer.from([MSG.UNIMPLEMENTED]), u32(this.inSeq - 1)]));
    }
  }
  sized(cols, rows) { const c = this.ch; if (cols >= 20 && cols <= 400) c.cols = cols; if (rows >= 8 && rows <= 200) c.rows = rows; this.onsize?.(c.cols, c.rows); }
  write(b) { const c = this.ch; if (!c || c.shut || this.closed) return; c.q.push(b); c.size += b.length; if (c.size > 4e6) return this.drop(); this.pump(); }
  pump() { const c = this.ch; while (c.q.length && c.win > 0 && !this.closed) { const b = c.q[0], n = Math.min(b.length, c.win, c.most); this.send(MSG.DATA, u32(c.id), str(b.subarray(0, n))); c.win -= n; c.size -= n; if (n === b.length) c.q.shift(); else c.q[0] = b.subarray(n); } if (c.ending && !c.q.length && !c.shut) { c.shut = true; this.send(MSG.REQUEST, u32(c.id), str('exit-status'), Buffer.from([0]), u32(0)); this.send(MSG.EOF, u32(c.id)); this.send(MSG.CLOSE, u32(c.id)); setTimeout(() => this.end(), 1500).unref(); } }
  finish() { const c = this.ch; if (!c) return this.end(); c.ending = true; this.pump(); }
}

const early = new Set(); // connections that have not reached the board yet
export function listenSsh(port, host) {
  loadKeys();
  const srv = net.createServer(s => {
    const ip = (s.remoteAddress || '').replace(/^::ffff:/, ''); s.on('error', () => {}); if (blocked(ip)) return s.destroy(); try { limit('ssh:' + netOf(ip), 20, 60000); } catch { return s.destroy(); } if (early.size >= 60 || [...early].filter(c => netOf(c.ip) === netOf(ip)).length >= 8) return s.destroy();
    s.setNoDelay(true); s.setKeepAlive(true, 60000); const c = new Connection(s, ip); c.asked = 0; early.add(c); const late = setTimeout(() => { if (early.has(c)) c.drop(); }, 30000); late.unref(); s.on('close', () => { early.delete(c); c.closed = true; c.onclose?.(); }); s.on('data', d => c.feed(d));
    c.onshell = async () => {
      early.delete(c); let line, probe = null; const dec = new TextDecoder('utf-8'), t = new Term({ write: b => c.write(b), charset: 'utf8', cols: c.ch.cols, rows: c.ch.rows }); c.onsize = (w, h) => { t.cols = w; t.rows = h; line?.onSize?.(w, h); t.poke?.(); }; t.wire = { take: null, clean: true, exact() {}, queued: () => c.ch.size + s.writableLength, pause: () => s.pause(), resume: () => s.resume() }; c.ondata = b => { if (t.wire.take) return t.wire.take(b); if (probe) return probe(b); t.input(t.charset === 'utf8' ? dec.decode(b, { stream: true }) : fromCp437(b)); }; c.onclose = () => { line?.close(); t.kill(); };
      try {
        need([...lines.values()].filter(l => !l.user).length < 40, 'Too many people are signing in at once. Try again in a minute.', 503); line = new Line({ kind: 'ssh', ip, hangup: () => setTimeout(() => c.finish(), 50) }); line.onEvent = onEvent(line, t); setTimeout(() => { if (!line.user) line.hangup('Signing in took too long. Come back when you are ready.'); }, 300000).unref();
        const cs = await new Promise(ok => { let got = ''; const tm = setTimeout(() => ok(null), 1500); probe = b => { got += b.toString('latin1'); const m = got.match(/\x1b\[\d+;(\d+)R/); if (m) { clearTimeout(tm); ok(m[1] === '2' ? 'utf8' : 'cp437'); } }; c.write(Buffer.from('\r\xe2\x96\x88\x1b[6n', 'latin1')); }); probe = null; c.write(Buffer.from(cs ? '\r\x1b[K' : '\r   \r')); t.charset = cs || 'utf8'; // the same question Telnet asks: which letters do you read?
        await session(line, t);
      } catch (e) { if (e instanceof Fail) t.say(e.message); else if (!(e instanceof Hangup)) console.error('ssh session:', e); }
      line?.close(); setTimeout(() => c.finish(), 100);
    };
  }); srv.maxConnections = 500; srv.listen(port, host); return srv;
}
