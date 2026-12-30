// Whether the Internet can reach a board, seen from outside. A board at home asks a board on the Internet, and that one tries to connect back.
// It only ever connects to whoever asked, so nobody can use it to look at somebody else's computers.
import https from 'node:https';
import http from 'node:http';
import net from 'node:net';
import tls from 'node:tls';
import { Fail, need } from './core.js';
import { kindOf } from './router.js';

export const KNOWN = ['http', 'https', 'ssh', 'telnet'], HELPER = 'https://longlinebbs.tech';
// open: a board answers there. other: something else does. closed: nothing does.
export const probe = (ip, port, kind, wait = 5000) => new Promise(ok => {
  let b = '', up = false; const s = kind === 'https' ? tls.connect({ host: ip, port, rejectUnauthorized: false }) : net.connect({ host: ip, port }), // whose certificate it is does not matter here
     end = r => { clearTimeout(t); s.destroy(); ok(r); }, t = setTimeout(() => end(up ? 'other' : 'closed'), wait), right = { http: /"ok":\s*true/, https: /"ok":\s*true/, ssh: /^SSH-/, telnet: /[\s\S]/ }[kind];
  s.on(kind === 'https' ? 'secureConnect' : 'connect', () => { up = true; if (kind === 'http' || kind === 'https') s.write('GET /api/health HTTP/1.0\r\nHost: longline\r\n\r\n'); }); s.on('data', d => { b += d.toString('latin1'); if (right.test(b)) end('open'); else if (b.length > 4000) end('other'); }); s.on('error', () => end(up ? 'other' : 'closed')); s.on('close', () => end(up ? 'other' : 'closed'));
});
let going = 0;
export async function reachBack(ip, want, { allow = x => kindOf(x) === 'public', wait } = {}) {
  ip = String(ip).replace(/^::ffff:/, ''); need(allow(ip), 'This check works for boards that ask from the Internet, over IPv4.'); const l = Object.entries(want && typeof want === 'object' ? want : {}).filter(([k]) => KNOWN.includes(k)); need(l.length && l.every(([, p]) => Number.isInteger(p) && p > 0 && p < 65536), 'Say which ports.'); need(going < 10, 'Others are being checked. Try again in a minute.', 503);
  going++; try { return { ip, ports: Object.fromEntries(await Promise.all(l.map(async ([k, p]) => [k, await probe(ip, p, k, wait)]))) }; } finally { going--; }
}
// The asking side. Over IPv4, because that is the way the router opened.
export const askOutside = (ports, base = process.env.LONGLINE_HELPER || HELPER) => new Promise((ok, no) => {
  const body = JSON.stringify({ ports }), u = new URL('/api/reach', base), bad = w => no(new Fail(w)), q = (u.protocol === 'http:' ? http : https).request(u, { method: 'POST', family: 4, timeout: 20000, headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } }, r => { let b = ''; r.setEncoding('utf8'); r.on('data', d => { b += d; if (b.length > 5000) q.destroy(); }); r.on('error', () => bad('no answer')); r.on('end', () => { let a; try { a = JSON.parse(b); } catch { return bad(r.statusCode === 404 ? 'off' : 'no answer'); } if (r.statusCode === 200 && a.ports) ok(a); else bad(r.statusCode === 404 ? 'off' : String(a.error || a.message || 'no answer')); }); });
  q.on('timeout', () => q.destroy()); q.on('error', () => bad('no answer')); q.end(body);
});
