// The way FidoNet boards send files to each other over the Internet: BinkP (FTS-1026, 1027). This is the side that connects. Both sides say who they are, and then both send at once.
import crypto from 'node:crypto';
import { closeSync, fsyncSync, openSync, writeSync } from 'node:fs';
import net from 'node:net';
import { Fail, str } from './core.js';

const NUL = 0, ADR = 1, PWD = 2, FILE = 3, OK = 4, EOB = 5, GOT = 6, ERR = 7, BSY = 8, GET = 9, SKIP = 10, PIECE = 16384;
const no = (m, x) => Object.assign(new Fail(m, 502), x), why = (e, host, port) => e instanceof Fail ? e : no(e.code === 'ENOTFOUND' || e.code === 'EAI_AGAIN' ? `There is no address called ${host}.` : e.code === 'ECONNREFUSED' ? `${host} does not answer on port ${port}.` : /TIMEDOUT|UNREACH/.test(e.code) ? `${host} could not be reached.` : e.code === 'ECONNRESET' || e.code === 'EPIPE' ? 'The hub closed the connection.' : `The connection to ${host} failed.`);
// A file name on the line has no blanks, and signs that could be mistaken for something else are written as their number.
const put = s => String(s).replace(/[^A-Za-z0-9!#$%&'()+,.\-:;=@[\]^_`{}~]/g, c => [...Buffer.from(c)].map(x => '\\x' + x.toString(16).padStart(2, '0')).join('')), take = s => Buffer.from(s.replace(/\\x?([0-9a-f]{2})/gi, (_, x) => String.fromCharCode(parseInt(x, 16))), 'latin1').toString('utf8');
export const addr = s => { const m = String(s ?? '').trim().match(/^(\d{1,5}):(\d{1,5})\/(\d{1,5})(?:\.(\d{1,5}))?(?:@([\w.-]{1,40}))?$/); if (!m) return null; const [zone, net, node, point] = m.slice(1, 5).map(x => Number(x || 0)); return zone && Math.max(zone, net, node, point) < 65536 ? { zone, net, node, point, domain: m[5] || '' } : null; };
export const show = (a, far) => `${a.zone}:${a.net}/${a.node}${a.point ? '.' + a.point : ''}${far && a.domain ? '@' + a.domain : ''}`;

// The old cipher of PKZIP, which both sides may use once they know the password. It is weak, and still better than sending everything open.
const TABLE = Int32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? n >>> 1 ^ 0xedb88320 : n >>> 1; return n; });
class Keys {
  constructor(...words) { this.a = 0x12345678; this.b = 0x23456789; this.c = 0x34567890 | 0; for (const w of words) for (const x of Buffer.from(w, 'latin1')) this.turn(x); }
  turn(x) { this.a = TABLE[(this.a ^ x) & 255] ^ this.a >>> 8; this.b = Math.imul(this.b + (this.a & 255) | 0, 134775813) + 1 | 0; this.c = TABLE[(this.c ^ this.b >>> 24) & 255] ^ this.c >>> 8; }
  next() { const t = this.c & 0xffff | 2; return Math.imul(t, t ^ 1) >>> 8 & 255; }
  hide(b) { const o = Buffer.alloc(b.length); for (let i = 0; i < b.length; i++) { o[i] = b[i] ^ this.next(); this.turn(b[i]); } return o; }
  open(b) { for (let i = 0; i < b.length; i++) { b[i] ^= this.next(); this.turn(b[i]); } return b; }
}

// files: [{ name, data }] to send. `room(name, size)` says where one that comes should be written, or nothing to leave it at the hub, and `came` hears when it is whole and safely on the disk.
// Gives { sent: [names the hub has], safe, hidden }. `safe` is whether the password went as an answer to a question, and not itself.
export function binkp({ host, port = 24554, me, hub, pass = '', about, files = [], room, came, seen, quick = 60000, most = 268435456 }) {
  return new Promise((done, bad) => {
    const s = net.connect({ host, port }), sent = [], queue = files.map(f => ({ ...f, time: Math.floor((f.time || Date.now()) / 1000) })), out = new Map(), key = f => `${f.name} ${f.data.length} ${f.time}`;
    let buf = Buffer.alloc(0), over = false, ok = false, asked = false, cram = '', crypt = false, inn = null, outn = null, sawEob = false, saidEob = false, cur = null, total = 0, moving = false, ear = null;
    const shut = () => { over = true; clearTimeout(ear); clearTimeout(all); if (cur?.fd !== undefined) try { closeSync(cur.fd); } catch { /* gone already */ } cur = null; }, fail = e => { if (over) return; shut(); s.destroy(); bad(Object.assign(why(e, host, port), { sent })); };
    const all = setTimeout(() => fail(no('It took too long.')), 1800000), hear = () => { clearTimeout(ear); ear = setTimeout(() => fail(no('The hub stopped answering.')), quick); };
    const raw = (b, top) => { const h = Buffer.alloc(2); h.writeUInt16BE((top ? 0x8000 : 0) | b.length); const x = Buffer.concat([h, b]); return s.write(outn ? outn.hide(x) : x); }, say = (c, t = '') => raw(Buffer.concat([Buffer.from([c]), Buffer.from(t, 'utf8')]), true);
    const quit = m => { try { say(ERR, 'Something is not right here.'); } catch { /* closed */ } fail(no(m)); }, finish = () => { if (over || !sawEob || !saidEob || out.size || cur) return; shut(); s.end(); setTimeout(() => s.destroy(), 3000).unref(); done({ sent, safe: !!cram || !pass, hidden: !!outn }); };
    async function send(f, from = 0) { moving = true; try { say(FILE, `${put(f.name)} ${f.data.length} ${f.time} ${from}`); for (let i = from; i < f.data.length && !over; i += PIECE) { if (!raw(f.data.subarray(i, i + PIECE))) await new Promise(r => { s.once('drain', r); s.once('close', r); }); hear(); } } finally { moving = false; } go(); }
    // Everything of ours, one after the other, and then the word that there is no more.
    function go() { if (over || !ok || moving) return; const f = queue.shift(); if (f) { out.set(key(f), f); return void send(f, f.from).catch(fail); } if (!saidEob && !out.size) { saidEob = true; say(EOB); } finish(); }
    const want = pick => { const [n, size, time] = pick.split(' '), k = `${take(n || '')} ${size} ${time}`, f = out.get(k) || [...out.values()].find(x => put(x.name) === n); return f; };
    // Some hubs offer encryption at once, and others only after it was offered to them. It counts either way.
    const auth = () => { if (asked) return; asked = true; if (cram && pass) { say(NUL, 'OPT CRYPT'); say(PWD, 'CRAM-MD5-' + crypto.createHmac('md5', Buffer.from(pass)).update(Buffer.from(cram, 'hex')).digest('hex')); } else say(PWD, pass || '-'); };
    const cmd = {
      [NUL](t) { const o = t.match(/^OPT\s+(.*)/i); if (!o || ok) return; for (const x of o[1].split(/\s+/)) { const m = x.match(/^CRAM-((?:[A-Z0-9]+\/)*MD5(?:\/[A-Z0-9]+)*)-([0-9a-f]+)$/i); if (m && !asked && m[2].length % 2 === 0) cram = m[2]; if (/^CRYPT$/i.test(x)) crypt = true; } },
      [ADR](t) { const h = addr(hub), all = t.split(/\s+/).map(addr).filter(Boolean); if (!all.some(a => show(a) === show(h))) return quit(all.length ? `${host} is ${show(all[0])}, and not ${show(h)}.` : 'The hub did not say its address.'); seen?.('Giving the password.'); auth(); },
      [OK](t) { if (!asked || ok) return; ok = true; if (pass && /non-?secure/i.test(t)) return fail(no('The hub does not know this board, or has no password for it.', { login: true })); if (cram && crypt && pass) { outn = new Keys(pass); inn = new Keys('-', pass); if (buf.length) buf = inn.open(Buffer.from(buf)); } go(); },
      [FILE](t) {
        if (!ok) return; if (cur) return quit('The hub began a new file before the last was whole.'); const [n, a, time, from] = t.split(' '), size = Number(a), name = take(n || ''); if (!name || !Number.isInteger(size) || size < 0) return quit('The hub sent something unexpected.');
        if (Number(from) !== 0) return say(GET, `${n} ${a} ${time} 0`); const to = total + size <= most ? room(name, size) : ''; if (!to) return say(SKIP, `${n} ${a} ${time}`); total += size; cur = { name, size, got: 0, id: `${n} ${a} ${time}`, to, fd: openSync(to, 'w', 0o600) }; if (!size) whole();
      },
      [EOB]() { if (ok) { sawEob = true; finish(); } },
      [GOT](t) { const f = want(t); if (!f) return; out.delete(key(f)); sent.push(f.name); go(); }, [SKIP](t) { const f = want(t); if (!f) return; out.delete(key(f)); go(); },
      [GET](t) { const f = want(t), from = Number(t.split(' ')[3]); if (!f || !Number.isInteger(from) || from < 0 || from > f.data.length) return; out.delete(key(f)); queue.unshift({ ...f, from }); go(); },
      [ERR](t) { fail(no(`The hub said: ${str(t, 200) || 'no'}`, { login: asked && !ok })); }, [BSY](t) { fail(no(`The hub is busy: ${str(t, 200) || 'try later'}`, { busy: true })); },
    };
    function whole() { const f = cur; fsyncSync(f.fd); closeSync(f.fd); cur = null; came(f.name, f.to); say(GOT, f.id); finish(); }
    function data(b) { if (!cur || !b.length) return; if (cur.got + b.length > cur.size) return quit('The hub sent more than it said.'); writeSync(cur.fd, b); cur.got += b.length; seen?.(`Getting ${str(cur.name, 40)}: ${Math.ceil(cur.got / 1024).toLocaleString('en')} KB so far.`, true); if (cur.got === cur.size) whole(); }
    s.setKeepAlive(true, 30000); hear();
    s.on('connect', () => { for (const x of [`SYS ${about.name}`, `ZYZ ${about.sysop}`, `LOC ${about.place || 'Internet'}`, 'NDL 115200,TCP,BINKP', `TIME ${new Date().toUTCString()}`, `VER ${about.program} binkp/1.0`]) say(NUL, x); say(ADR, me); });
    s.on('data', d => { if (over) return; hear(); d = Buffer.from(d); buf = Buffer.concat([buf, inn ? inn.open(d) : d]); try { while (!over && buf.length >= 2) { const h = buf.readUInt16BE(0), n = h & 0x7fff; if (buf.length < 2 + n) break; const b = buf.subarray(2, 2 + n); buf = buf.subarray(2 + n); if (!(h & 0x8000)) data(b); else if (n) cmd[b[0]]?.(b.subarray(1).toString('utf8').replace(/\0+$/, '')); } } catch (e) { fail(e); } });
    s.on('error', fail); s.on('close', () => fail(no('The hub closed the connection.')));
  });
}
