// Asks the router at home to let people through to this PC, in the two ways that routers know: UPnP, and NAT-PMP. Used by the Windows version when
// the board is open to the Internet. The router forgets it after an hour, so the board asks again while it runs, and takes it back when it stops.
import { spawnSync } from 'node:child_process';
import dgram from 'node:dgram';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { WIN } from './platform.js';

const HOUR = 3600, KINDS = ['WANIPConnection:2', 'WANIPConnection:1', 'WANPPPConnection:1'], quad = ip => { const p = String(ip).split('.').map(Number); return p.length === 4 && p.every(x => Number.isInteger(x) && x >= 0 && x < 256) ? p : null; };
// home: an address inside a house. shared: one that a provider gives to many homes at once, so that nobody can be reached there. public: a real one.
export function kindOf(ip) { const p = quad(ip); if (!p) return ''; const [a, b] = p; if (a === 100 && b >= 64 && b < 128) return 'shared'; if (a === 10 || (a === 192 && b === 168) || (a === 172 && b > 15 && b < 32)) return 'home'; return a === 0 || a === 127 || a > 223 || (a === 169 && b === 254) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) ? '' : 'public'; }

export const gatewayIn = text => { for (const l of text.split(/\r?\n/)) { const m = l.trim().match(/^0\.0\.0\.0\s+0\.0\.0\.0\s+(\d+\.\d+\.\d+\.\d+)\s/); if (m && quad(m[1])) return m[1]; } return ''; };
export function gateway() {
  if (WIN) return gatewayIn(spawnSync('route', ['print', '-4', '0.0.0.0'], { encoding: 'latin1', windowsHide: true, timeout: 10000 }).stdout || '');
  try { for (const l of readFileSync('/proc/net/route', 'utf8').split('\n').slice(1)) { const [, to, by] = l.split('\t'); if (to === '00000000' && by) return by.match(/../g).reverse().map(x => parseInt(x, 16)).join('.'); } } catch { /* another system */ } return '';
}

/* ---------- UPnP ---------- */
// Only what is on the same network is asked, and never anything that an answer points to elsewhere.
const say = (url, { method = 'GET', headers = {}, body, wait = 4000 } = {}) => new Promise((ok, no) => {
  const q = http.request(url, { method, headers: { ...headers, connection: 'close', ...(body ? { 'content-length': Buffer.byteLength(body) } : {}) }, timeout: wait }, r => { let b = ''; r.setEncoding('utf8'); r.on('data', d => { b += d; if (b.length > 300000) q.destroy(new Error('too long')); }); r.on('end', () => ok({ status: r.statusCode, body: b })); r.on('error', no); });
  q.on('timeout', () => q.destroy(new Error('no answer'))); q.on('error', no); q.end(body);
});
const inside = (b, t) => b.match(new RegExp(`<(?:\\w+:)?${t}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${t}>`, 'i'))?.[1].trim() ?? '', esc = s => String(s).replace(/[<>&'"]/g, c => `&#${c.charCodeAt(0)};`);
export function serviceIn(xml, at) {
  const list = xml.match(/<service>[\s\S]*?<\/service>/gi) || []; for (const k of KINDS) for (const s of list) { const type = inside(s, 'serviceType'); if (!type.endsWith(':' + k)) continue; let u; try { u = new URL(inside(s, 'controlURL').replace(/&amp;/g, '&'), inside(xml, 'URLBase') || at); } catch { continue; } if (u.protocol === 'http:' && u.hostname === new URL(at).hostname) return { type, url: u.href }; } return null;
}
export function search(from, { to = '239.255.255.250', port = 1900, wait = 2500 } = {}) {
  return new Promise(ok => {
    const s = dgram.createSocket({ type: 'udp4' }), found = new Map(), done = () => { try { s.close(); } catch { /* closed */ } ok([...found.keys()]); };
    s.on('error', done); s.on('message', (m, r) => { const u = m.toString('latin1').match(/^location:\s*(\S+)/im)?.[1]; try { const x = new URL(u); if (x.protocol === 'http:' && x.hostname === r.address) found.set(x.href, 1); } catch { /* not an address */ } });
    s.bind(0, from, () => { try { s.setMulticastTTL(2); if (from) s.setMulticastInterface(from); } catch { /* one network only */ } for (const st of ['urn:schemas-upnp-org:device:InternetGatewayDevice:1', 'urn:schemas-upnp-org:device:InternetGatewayDevice:2', 'upnp:rootdevice']) s.send(`M-SEARCH * HTTP/1.1\r\nHOST: ${to}:${port}\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: ${st}\r\n\r\n`, port, to, () => {}); setTimeout(done, wait); });
  });
}
async function call(gw, action, args = {}) {
  const r = await say(gw.url, { method: 'POST', headers: { 'content-type': 'text/xml; charset="utf-8"', soapaction: `"${gw.type}#${action}"` }, body: `<?xml version="1.0"?>\r\n<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:${action} xmlns:u="${gw.type}">${Object.entries(args).map(([k, v]) => `<${k}>${esc(v)}</${k}>`).join('')}</u:${action}></s:Body></s:Envelope>` });
  if (r.status !== 200) throw Object.assign(new Error(inside(r.body, 'errorDescription') || `answer ${r.status}`), { upnp: Number(inside(r.body, 'errorCode')) || 0 }); return r.body;
}
async function upnp(from, o) { for (const at of (await search(from, o)).slice(0, 8)) try { const r = await say(at), g = r.status === 200 && serviceIn(r.body, at); if (g) return { way: 'upnp', ...g, name: inside(r.body, 'friendlyName').replace(/&#?\w+;/g, ' ').slice(0, 60), from }; } catch { /* the next one */ } return null; }
const mapUp = (gw, port, secs) => call(gw, 'AddPortMapping', { NewRemoteHost: '', NewExternalPort: port, NewProtocol: 'TCP', NewInternalPort: port, NewInternalClient: gw.from, NewEnabled: 1, NewPortMappingDescription: 'Longline BBS', NewLeaseDuration: secs });

/* ---------- NAT-PMP ---------- */
const pmp = (gw, msg, size, { port = 5351, wait = 1500 } = {}) => new Promise((ok, no) => { const s = dgram.createSocket('udp4'), t = setTimeout(() => end(null), wait), end = (r, e) => { clearTimeout(t); try { s.close(); } catch { /* closed */ } e ? no(e) : ok(r); }; s.on('error', () => end(null)); s.on('message', (m, r) => { if (r.address === gw && m.length >= size && m[0] === 0 && m[1] === msg[1] + 128) end(m); }); s.send(msg, port, gw, () => {}); setTimeout(() => { try { s.send(msg, port, gw, () => {}); } catch { /* closed */ } }, wait / 3).unref(); });
async function natpmp(gw, o) { const m = gw && await pmp(gw, Buffer.from([0, 0]), 12, o); return m && !m.readUInt16BE(2) ? { way: 'natpmp', gw, wan: [...m.subarray(8, 12)].join('.'), o } : null; }
async function mapPmp(g, port, secs) { const b = Buffer.alloc(12); b[1] = 2; b.writeUInt16BE(port, 4); b.writeUInt16BE(secs ? port : 0, 6); b.writeUInt32BE(secs, 8); const m = await pmp(g.gw, b, 16, g.o); if (!m || m.readUInt16BE(2)) throw new Error('refused'); if (secs && m.readUInt16BE(10) !== port) throw Object.assign(new Error('taken'), { upnp: 718 }); }

// ports: numbers. Answers which way worked, the address outside, and for each port '' or why not. Nothing is thrown: a router that does not help is no error.
export async function openUp(ports, from, { ssdp, nat, gw = gateway() } = {}) {
  const out = { way: '', wan: '', name: '', gw, ports: Object.fromEntries(ports.map(p => [p, 'closed'])), handle: null }; if (!from) return out; const g = await upnp(from, ssdp).catch(() => null) || await natpmp(gw, nat).catch(() => null); if (!g) return out; out.way = g.way; out.handle = g; out.name = g.name || '';
  try { out.wan = g.way === 'upnp' ? inside(await call(g, 'GetExternalIPAddress'), 'NewExternalIPAddress') : g.wan; } catch { /* it does not say */ } if (!quad(out.wan) || out.wan === '0.0.0.0') out.wan = '';
  for (const p of ports) try { if (g.way === 'natpmp') await mapPmp(g, p, HOUR); else try { await mapUp(g, p, HOUR); } catch (e) { if (![725, 402, 501].includes(e.upnp)) throw e; await mapUp(g, p, 0); } /* some routers only know "for good" */ out.ports[p] = ''; } catch (e) { out.ports[p] = e.upnp === 718 ? 'taken' : 'refused'; } return out;
}
export async function closeUp(handle, ports) { if (handle) await Promise.allSettled(ports.map(p => handle.way === 'natpmp' ? mapPmp(handle, p, 0) : call(handle, 'DeletePortMapping', { NewRemoteHost: '', NewExternalPort: p, NewProtocol: 'TCP' }))); }
