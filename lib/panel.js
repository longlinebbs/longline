// What the control panel of the Windows version asks for. Longline.exe shows the window; what it says and does comes from here, so that it is
// tried together with the rest of the board. Answers are plain lines, because the window is a small program that reads no JSON.
import dns from 'node:dns/promises';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Fail } from './core.js';
import { facts, isBackup, madeHere, scope } from './backup.js';
import { wake } from './extras.js';
import { dosbox, fetchDosbox, folderOf, keepIn, ownFolder } from './dosbox.js';
import { WIN } from './platform.js';
import { askBoard } from './live.js';
import { described } from './games.js';
import { mb, openModule } from './pack.js';
import { HOME as CATALOG } from '../modules/catalog/cat.js';
import { inside as usesOf } from '../modules/catalog/shelf.js';
import { isBuiltIn } from './modules.js';
import * as names from './names.js';
import { askOutside } from './reach.js';
import { kindOf, openUp } from './router.js';

const LISTS = { http: 8023, ssh: 2222, telnet: 2323 }, NAMES = { http: 'the browser', ssh: 'SSH', telnet: 'Telnet' }, HERE = '127.0.0.1', ALL = '0.0.0.0';
const nameOf = k => `LONGLINE_${k.toUpperCase()}`, isOff = v => /^(0|no|off|)$/i.test(v);
// HOST:PORT, [HOST]:PORT or PORT. null is off.
function place(k, v, host = HERE) { v = String(v ?? `${host}:${LISTS[k]}`).trim(); if (isOff(v)) return null; const m = v.match(/^(?:(\[[^\]]+\]|[^:]*):)?(\d{1,5})$/); return m ? { host: m[1] || HERE, port: Number(m[2]) } : { host: HERE, port: LISTS[k] }; }
const now = env => { const http = place('http', env.LONGLINE_HTTP); return { http, ssh: place('ssh', env.LONGLINE_SSH, http?.host), telnet: place('telnet', env.LONGLINE_TELNET, http?.host) }; }; // without a line of their own, SSH and Telnet answer where the browser does
// Everything that listens, HTTPS and the port that sends people on to it too, when the board has a name. Two of them on one port, on addresses that overlap, cannot both start.
const SAYS = { ...NAMES, https: 'HTTPS', plain: 'the page that sends people on to HTTPS' }, big = s => s[0].toUpperCase() + s.slice(1);
const listeners = (env, l = now(env)) => { const at = (k, v) => place(k, v, l.http?.host || HERE), own = v => /:/.test(String(v ?? '')); const all = { ...l }; if (nameOfBoard(env)) for (const [k, v] of [['https', env.LONGLINE_HTTPS || '443'], ['plain', env.LONGLINE_PLAIN || '80']]) { const p = at(k, v); all[k] = p && !own(v) ? { ...p, host: l.http?.host || HERE } : p; } return Object.entries(all).filter(([, p]) => p); };
const bare = h => h.replace(/^\[|\]$/g, '').replace(/^localhost$/i, HERE), meets = (a, b) => { a = bare(a); b = bare(b); return a === b || [a, b].some(x => x === ALL || x === '::'); };
function apart(l) { for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) if (l[i][1].port === l[j][1].port && meets(l[i][1].host, l[j][1].host)) throw new Fail(`${big(SAYS[l[j][0]])} and ${SAYS[l[i][0]]} cannot have the same port, ${l[i][1].port}. Nothing was changed.`); }
const reachOf = p => { const h = Object.values(p).filter(Boolean).map(x => x.host); return h.every(x => x === HERE || x === 'localhost') ? 'pc' : h.every(x => x === ALL) ? 'home' : 'own'; };
export const isOpen = (env = process.env) => /^(1|yes|on)$/i.test(env.LONGLINE_OPEN || '') && reachOf(now(env)) === 'home', nameOfBoard = (env = process.env) => String(env.LONGLINE_NAME || '').trim(), tlsOf = env => env.LONGLINE_TLS || '', safeOf = (env = process.env) => { const n = nameOfBoard(env), s = n && tlsOf(env) ? names.state(tlsOf(env), n) : null; return s ? { ...s, name: n, port: place('https', env.LONGLINE_HTTPS || '443')?.port || 443 } : null; };
// What the router has to let in. With a certificate that is HTTPS instead of the plain page, and port 80, which only sends people on.
export function portsOf(env = process.env) { const p = Object.fromEntries(Object.entries(now(env)).filter(([, x]) => x).map(([k, x]) => [k, x.port])), s = safeOf(env); if (!nameOfBoard(env)) return p; const plain = place('plain', env.LONGLINE_PLAIN || '80')?.port || 80; if (!s) return { ...p, plain }; const { http: _, ...rest } = p; return { https: s.port, plain, ...rest }; }
const dailyOn = env => !/^(0|no|off)$/i.test(env.LONGLINE_DAILY_BACKUP || '');

export function settings(env = process.env) {
  const p = now(env); return { http: p.http?.port ?? LISTS.http, ssh: p.ssh ? 'on' : 'off', sshport: p.ssh?.port ?? LISTS.ssh, telnet: p.telnet ? 'on' : 'off', telnetport: p.telnet?.port ?? LISTS.telnet, reach: isOpen(env) ? 'net' : reachOf(p), daily: dailyOn(env) ? 'on' : 'off' };
}
// Changes only the lines it has to. Notes, other settings and the order of the file stay. The first line with a name is the one that counts.
export function rewrite(text, set) {
  const nl = /\r\n/.test(text) || !text ? '\r\n' : '\n', l = text.split(/\r?\n/); for (const [k, v] of Object.entries(set)) { const i = l.findIndex(x => new RegExp(`^\\ufeff?\\s*${k}\\s*=`).test(x)); if (i >= 0) l[i] = `${l[i].startsWith('\ufeff') ? '\ufeff' : ''}${k}=${v}`; else { while (l.length && !l.at(-1).trim()) l.pop(); l.push(`${k}=${v}`, ''); } } return l.join(nl);
}
const freePort = (host, port) => new Promise((ok, no) => { const s = net.createServer().once('error', e => no(new Fail(e.code === 'EADDRINUSE' ? `Port ${port} is used by another program on this PC. Choose another one.` : e.code === 'EACCES' ? `Windows keeps port ${port} for itself. Choose another one.` : `Port ${port} cannot be used: ${e.message}`))).listen(port, host.replace(/^\[|\]$/g, ''), () => s.close(() => ok())); });
// Answers 'same', 'saved', or 'restart' when the board has to start again for it.
const hasSysop = dir => { try { const d = new DatabaseSync(path.join(dir, 'board.db'), { readOnly: true }); try { return !!d.prepare(`SELECT 1 FROM users WHERE status='active' AND class='SYSOP'`).get(); } finally { d.close(); } } catch { return false; } };
export async function save(file, want, env = process.env, dir = '', ready = () => []) {
  const opening = want.reach === 'net' && !isOpen(env);
  if (want.reach === 'net' && dir && !hasSysop(dir)) throw new Fail('This board has no sysop yet. Open the board and choose a username and password first. Then it can be open to the Internet.');
  const old = now(env), next = {}, host = { pc: HERE, home: ALL, net: ALL }[want.reach]; if (!host && want.reach !== 'own') throw new Fail('Choose who can reach the board.');
  for (const k of Object.keys(LISTS)) { const v = String(want[k] ?? ''); if (k !== 'http' && v === 'off') { next[k] = null; continue; } if (!/^\d{1,5}$/.test(v) || Number(v) < 1 || Number(v) > 65535) throw new Fail(`The port for ${NAMES[k]} is a number from 1 to 65535.`); next[k] = { host: host || (old[k] || old.http)?.host || HERE, port: Number(v) }; }
  apart(listeners(env, next));
  const mine = new Set(Object.values(old).filter(Boolean).map(p => p.port)); for (const p of Object.values(next)) if (p && !mine.has(p.port)) await freePort(p.host, p.port);
  const set = {}, line = p => p ? `${p.host}:${p.port}` : 'off'; for (const k of Object.keys(LISTS)) if (line(old[k]) !== line(next[k])) set[nameOf(k)] = line(next[k]); if (['on', 'off'].includes(want.daily) && (want.daily === 'on') !== dailyOn(env)) set.LONGLINE_DAILY_BACKUP = want.daily;
  if ((want.reach === 'net') !== /^(1|yes|on)$/i.test(env.LONGLINE_OPEN || '') && want.reach !== 'own') set.LONGLINE_OPEN = want.reach === 'net' ? 'on' : 'off';
  if (opening) { const no = await ready(); if (no.length) throw new Fail(`The Checkup found something to put right first:\n\n${no.join('\n')}\n\nThe whole Checkup is in the Console, in your browser.`); }
  if (!Object.keys(set).length) return 'same'; const t = `${file}.new`; try { writeFileSync(t, rewrite(existsSync(file) ? readFileSync(file, 'utf8') : '', set)); renameSync(t, file); } catch (e) { rmSync(t, { force: true }); throw new Fail(`longline.conf could not be saved: ${e.message}`); } return 'restart';
}
export function backups(dir, into) {
  let l = []; try { l = readdirSync(into).filter(f => /\.tar\.gz$/i.test(f)); } catch (e) { if (e.code !== 'ENOENT') throw new Fail(`The backup folder ${into} cannot be read: ${e.message}`); }
  l = l.filter(f => { try { return statSync(path.join(into, f)).isFile(); } catch { return false; } }); const known = facts(dir, l.map(f => path.join(into, f)));
  return l.flatMap(f => { const p = path.join(into, f); try { const s = statSync(p), w = known.get(path.resolve(p))?.what; return w ? [{ at: Math.round(s.mtimeMs / 1000), size: s.size, what: w === 'full' ? 'all' : w, file: p }] : []; } catch { return []; } }).sort((a, b) => b.at - a.at);
}
export async function look(dir, file) { if (!file || !existsSync(file) || !statSync(file).isFile()) throw new Fail('There is no such file.'); if (!await isBackup(file)) throw new Fail(`${path.basename(file)} is not a Longline backup.`); return madeHere(dir, file) ? 'mine' : 'other'; }

// The addresses this PC has on the network at home. Those of virtual machines and tunnels lead nowhere for the others.
// Where the system does not say which networks there are, there are none that are known.
const networks = () => { try { return os.networkInterfaces(); } catch { return null; } };
export function atHome(nets = networks() || {}) { return Object.entries(nets).filter(([n]) => !/virtual|vethernet|vmware|vbox|wsl|docker|loopback|tailscale|zerotier|vpn|tun|bluetooth/i.test(n)).flatMap(([, l]) => l || []).filter(a => a.family === 'IPv4' && !a.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)).map(a => a.address).slice(0, 3); }
// One line for everybody who is on, and a dot at the end, so that a file that is only half written is not taken for a whole one.
const plain = s => String(s ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').trim();
export const onLines = rows => [...rows.map(r => [plain(r.name), { web: 'Browser', ssh: 'SSH', telnet: 'Telnet' }[r.kind] || plain(r.kind), plain(r.where), Math.floor(r.since / 1000)].join('\t')), '.', ''].join('\r\n');

// The doors of the board, and the games in the folder for doors that are no door yet: [name, state, folder].
export function doors(dir) {
  let l = []; const keep = keepIn(dir); if (existsSync(path.join(dir, 'board.db'))) try { const d = new DatabaseSync(path.join(dir, 'board.db'), { readOnly: true }); try { l = d.prepare('SELECT name,runs,cwd,enabled FROM doors ORDER BY name').all(); } finally { d.close(); } } catch { /* a board from before there were doors */ }
  const out = l.map(d => { const f = d.cwd ? folderOf(dir, d.cwd) : '', there = !!f && existsSync(f); return [plain(d.name), d.runs !== 'DOS' ? 'A Linux program' : !there ? 'Its folder is missing' : d.enabled ? 'On' : 'Off', there ? f : plain(d.cwd)]; }), have = new Set(out.map(x => x[2].toLowerCase()));
  let more = []; try { more = readdirSync(keep, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => path.join(keep, e.name)); } catch { /* there is no such folder yet */ }
  return [...out, ...more.filter(f => ![...have].some(h => h === f.toLowerCase() || h.startsWith(f.toLowerCase() + path.sep))).map(f => [path.basename(f), 'Not a door yet', f])];
}
// A game that is moved here with the mouse keeps the permissions of where it was, and then the board's own account cannot open it. This gives it those of the folder.
function giveDoors(dir) { const k = keepIn(dir); mkdirSync(k, { recursive: true }); if (WIN) spawnSync('icacls', [path.join(k, '*'), '/reset', '/T', '/C', '/Q'], { stdio: 'ignore', windowsHide: true, timeout: 60000 }); return k; }
// Opens the game in a window, so that its setup program can be used. Drive C: is the folder, as it is when a member plays.
export const dosConf = folder => ['[sdl]', 'autolock=false', '[dosbox]', 'quit warning=false', 'fastbioslogo=true', 'startbanner=false', '[autoexec]', `mount c "${folder.replace(/"/g, '')}"`, 'c:', ''].join('\r\n');
function openDos(folder) {
  const exe = dosbox(); if (!exe) throw new Fail('DOSBox-X is not here yet. Choose Get DOSBox-X first.'); if (!folder || !existsSync(folder) || !statSync(folder).isDirectory()) throw new Fail('That folder is not there.');
  const f = path.join(os.tmpdir(), `longline-dos-${process.pid}.conf`); writeFileSync(f, dosConf(folder)); spawn(exe, ['-conf', f, '-nopromptfolder', '-fastlaunch'], { cwd: folder, detached: true, stdio: 'ignore' }).on('error', () => {}).unref(); return 'open';
}

// How far people from the Internet get: [what, how it is], then a line with a dot, then what to do about it in plain words.
// What the Checkup says must be fixed before strangers come. That nothing is encrypted yet is said, and asked about, in the window itself.
export function mustFix() { const r = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(import.meta.dirname, 'cli.js'), 'check'], { encoding: 'utf8', env: { ...process.env, LONGLINE_OPEN: 'on' }, windowsHide: true, timeout: 60000 }); return String(r.stdout || '').split(/\r?\n/).filter(x => /^FIX /.test(x) && !/unencrypted|as root/.test(x)).map(x => x.slice(5).trim()); }
const secret = async () => { let b = ''; for await (const c of process.stdin) { b += c; if (b.length > 400) break; } return b.trim(); };
export function named(env = process.env) { const n = nameOfBoard(env), d = tlsOf(env), s = safeOf(env), free = !n || !!names.duck(n); return { kind: free ? 'free' : 'own', name: free ? names.duck(n) : n, haskey: d && names.token(d) ? 'yes' : 'no', until: s ? Math.floor(s.to / 1000) : 0, port: s?.port || 443 }; }
const put = (file, set) => { const t = `${file}.new`; try { writeFileSync(t, rewrite(existsSync(file) ? readFileSync(file, 'utf8') : '', set)); renameSync(t, file); } catch (e) { rmSync(t, { force: true }); throw new Fail(`longline.conf could not be saved: ${e.message}`); } };
// Many routers open no port below 1024 for a program. Then HTTPS moves to a high one, and the address of the board says which.
async function highPort(env) { const l = now(env), mine = new Set(listeners(env).map(([, p]) => p.port)); for (let p = 8024; p < 8040; p++) if (!mine.has(p)) try { await freePort(l.http?.host || HERE, p); return p; } catch { /* the next one */ } return 0; }
export async function httpsPort(file, port, env = process.env) { port = Number(port); if (!nameOfBoard(env)) throw new Fail('The board has no domain name yet.'); if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Fail('A port is a number from 1 to 65535.'); apart(listeners({ ...env, LONGLINE_HTTPS: String(port) })); if (port !== safeOf(env)?.port) await freePort(now(env).http?.host || HERE, port); put(file, { LONGLINE_HTTPS: String(port) }); return 'restart'; }
// A free name is made ready at once: DuckDNS learns the address, and the certificate comes. For a name of one's own the board has to show the proof
// itself, so it is only written down here, and the board gets the certificate after its restart.
export async function takeName(file, want, key, { env = process.env, get = names.secure, ask } = {}) {
  const d = tlsOf(env); if (!d) throw new Fail('This works in the installed version of Longline Server for Windows only.'); if (want.terms !== 'yes') throw new Fail('Read the terms of Let\'s Encrypt, and tick the box if you agree. Without them there is no certificate.'); const free = want.kind === 'free', name = names.tidy(want.name, free), f = names.files(d); let port = 443;
  const mine = safeOf(env)?.port; if (mine) port = mine; else try { apart(listeners({ ...env, LONGLINE_NAME: name, LONGLINE_HTTPS: '443' })); await freePort(now(env).http?.host || HERE, 443); } catch { port = await highPort(env); if (!port) throw new Fail('Port 443 is used by another program on this PC, and so are the others that Longline tried.'); }
  if (free) { key = key || names.token(d); if (!key) throw new Fail('Paste the token too. It is at the top of your page at duckdns.org.'); if (!/^[\w-]{8,100}$/.test(key)) throw new Fail('That does not look like a token from DuckDNS. It is at the top of your page at duckdns.org.'); await names.tellDuck(name, key, {}, ask); mkdirSync(d, { recursive: true, mode: 0o700 }); writeFileSync(f.duck, key + '\n', { mode: 0o600 }); if (!names.state(d, name) || names.state(d, name).due) await get(d, name); }
  else if (!isOpen(env)) throw new Fail('For your own domain name, the board has to be open to the Internet first, because Let\'s Encrypt looks at it from outside. Under Settings, choose Everybody on the Internet. At the company you got the domain name from, let it point to the address of your home, and come back here.');
  put(file, { LONGLINE_NAME: name, LONGLINE_HTTPS: String(port) }); return 'restart';
}
export async function dropName(file, { env = process.env, ask } = {}) { const d = tlsOf(env), n = nameOfBoard(env); if (names.duck(n) && names.token(d)) await names.tellDuck(n, names.token(d), { clear: 'true' }, ask).catch(() => {}); put(file, { LONGLINE_NAME: '' }); if (d) for (const x of ['cert', 'key', 'duck']) rmSync(names.files(d)[x], { force: true }); return 'restart'; }
const CALLED = { https: 'Browser (HTTPS)', plain: 'Browser (HTTP)', http: 'Browser', ssh: 'SSH', telnet: 'Telnet' };
export async function internet({ env = process.env, lan, open = openUp, ask = askOutside, where = n => dns.resolve4(n) } = {}) {
  if (!isOpen(env)) return ['.', 'The board is not open to the Internet. You can change that under Settings: choose Everybody on the Internet.'].join('\n');
  const nets = lan === undefined ? networks() : {}, unseen = !nets; lan ??= atHome(nets || {})[0] || '';
  const { plain, ...want } = portsOf(env), safe = safeOf(env), name = nameOfBoard(env), nums = [...Object.values(want), ...(plain ? [plain] : [])], main = Object.values(want), r = await open(nums, lan), rows = [], tips = []; let out = null, no = '', bare = false;
  // A helper that answers for all of it says so at once. One that turns the question down is asked about each service by itself, and what it leaves out stays unchecked.
  try { out = await ask(want); } catch (e) { no = e.message; if (/^Say which ports/.test(no)) for (const [k, p] of Object.entries(want)) try { const x = await ask({ [k]: p }); out = { ip: x.ip, ports: { ...out?.ports, ...x.ports } }; } catch { /* that one stays unchecked */ } }
  // Something that answers without encryption on the port for HTTPS shows that the port is open, and no more than that. Nothing there, or another program, is an answer.
  if (want.https && (out ? !out.ports.https : /^Say which ports/.test(no))) try { const x = await ask({ http: want.https }); bare = x.ports.http === 'open'; out = { ip: x.ip, ports: { ...out?.ports, ...(bare || !x.ports.http ? {} : { https: x.ports.http }) } }; } catch { /* it stays unchecked */ }
  let door = null; if (plain && out) try { door = (await ask({ http: plain })).ports.http ?? null; } catch { /* then only the router's word counts */ } const works = p => p === plain ? door === 'open' : !!out && Object.entries(want).some(([k, x]) => x === p && out.ports[k] === 'open');
  // What the router said about each port, and whether people get in, are two things: a port can be open by hand, or open in the router and shut behind it.
  const wan = out?.ip || (kindOf(r.wan) === 'public' ? r.wan : ''), keys = Object.keys(want), byHand = nums.filter(p => r.ports[p] && works(p)), taken = nums.filter(p => r.ports[p] === 'taken' && !works(p)), refused = nums.filter(p => r.ports[p] && r.ports[p] !== 'taken' && !works(p)), passed = out ? keys.filter(k => out.ports[k] === 'open') : [], unsure = out ? keys.filter(k => !out.ports[k]) : [], failing = out ? keys.filter(k => out.ports[k] && out.ports[k] !== 'open') : keys.filter(k => !r.way || r.ports[want[k]]), all = !!out && passed.length === keys.length;
  const second = kindOf(r.wan) === 'home', apartNow = kindOf(r.wan) === 'shared' || !!(out && r.wan && r.wan !== out.ip), offer = safe && lan && r.way && want.https < 1024 && r.ports[want.https] && !passed.includes('https') && (passed.length || !(second || apartNow)) ? await highPort(env) : 0, page = r.gw ? `http://${r.gw}` : 'the address on its label', a = [];
  const SHORT = { https: 'HTTPS', http: 'the browser', ssh: 'SSH', telnet: 'Telnet' }, and = l => l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] || '', upper = t => t.replace(/^./, c => c.toUpperCase()), ports = l => `port${l.length > 1 ? 's' : ''} ${and(l)}`, conflict = taken.length ? `The router reports a conflict on ${ports(taken)}.` : '', declined = refused.length ? `${taken.length ? 'It' : 'The router'} declined the request for ${ports(refused)}.` : '';
  rows.push(['Router', unseen ? 'The address of this PC on the home network is not available' : !lan ? 'No local network detected' : !r.way ? (all ? 'Set up by hand' : 'Does not open ports by itself') : [conflict, declined].filter(Boolean).join(' ') || (byHand.length ? `${upper(ports(byHand))} ${byHand.length > 1 ? 'are' : 'is'} set up by hand` : 'Router configured port forwarding automatically')]);
  if (name) { try { a.push(...await where(name)); } catch { /* not known yet */ } rows.push(['Domain name', `${name} ${!a.length ? 'is not known yet' : !wan ? `points to ${a[0]}` : a.includes(wan) ? 'points here' : `points to ${a[0]}, not here`}`]); rows.push(['Certificate', !safe ? 'None yet' : safe.over ? 'Expired' : `Valid until ${new Date(safe.to).toLocaleDateString('en-US')}. Renewal is automatic.`]); }
  const strays = !!name && !!wan && !a.includes(wan), sure = !!name && !!wan && a.includes(wan), old = !!safe?.over, EXPIRED = 'Your HTTPS certificate has expired. Check the Log tab for renewal errors. Test the HTTPS address again after renewal before sharing it.', address = safe ? `https://${safe.name}${safe.port === 443 ? '' : `:${safe.port}`}` : '';
  rows.push(['Public IP address', wan || (r.wan ? `${r.wan}, which is not a real one` : 'Not known')]); for (const k of keys) rows.push([`${CALLED[k]}, port ${want[k]}`, !out ? 'Not checked' : { open: 'Reachable from the Internet', other: 'Another program answers', closed: 'The external connection test failed.' }[out.ports[k]] || (k === 'https' && bare ? 'Responded, but HTTPS is not verified' : 'Not checked')]); if (plain) rows.push([`Redirect to HTTPS, port ${plain}`, { open: 'Reachable from the Internet', other: 'Unexpected response', closed: 'Connection failed' }[door] || 'Not checked']);
  const astray = `${a.length ? `The domain name ${name} points to ${and(a)}, and this board is at ${wan}.` : `The domain name ${name} is not known on the Internet yet.`} Do not share it until it points here. ${/\.duckdns\.org$/i.test(name) ? 'Longline tells DuckDNS the address by itself. Wait a few minutes, and choose Check again. If it stays like this, check the domain and the token on the Domain name tab.' : `Change its DNS A record to ${wan} where you manage the domain. That can take some hours to be known everywhere. Then choose Check again.`}`;
  if (all && strays) tips.push(`The board can be reached at ${wan}.`, astray, ...(old ? [EXPIRED] : []));
  else if (all && old) tips.push('The Internet can reach this board, but do not share its HTTPS address yet.', EXPIRED);
  else if (all) tips.push(`The Internet can reach this board. ${safe ? 'Tell people this address:' : 'Its address for now:'}\n\n${safe ? `  ${address}\n` : want.http ? `  http://${out.ip}:${want.http}\n` : ''}${want.ssh ? `  SSH: ${safe ? safe.name : out.ip}, port ${want.ssh}\n` : ''}${want.telnet ? `  Telnet: ${safe ? safe.name : out.ip}, port ${want.telnet}\n` : ''}\n${safe ? `The browser and SSH are encrypted.${want.telnet ? ' Telnet never is.' : ''}` : `Your provider may change it at any time, and the browser is not encrypted. ${name ? 'The certificate is not here yet; the Log tab may say why.' : 'Set up a domain name and HTTPS on the Domain name tab.'} Until then, use this for a short test.`}\n\nTry it with a phone that has Wi-Fi turned off. From inside your own home this address often does not open, or shows the page of your router, because many routers cannot send you back in. That is no fault of the board.${safe && safe.port !== 443 ? `\n\nShare the whole address, with https:// and :${safe.port}. Without the number, a browser may say that the site does not support a secure connection.` : ''}`);
  else {
    if (unseen) tips.push('The system did not say which networks this PC is on, so Longline could not ask the router to open ports. The checks from outside still count.');
    else if (!lan) tips.push('Longline found no home network on this PC. Is it connected to your router, by cable or Wi-Fi?');
    if (out && failing.length) tips.push([`${upper(and(failing.map(k => `${SHORT[k]} on port ${want[k]}`)))} failed the external check.`, passed.length ? `${upper(and(passed.map(k => SHORT[k])))} passed.` : '', conflict, refused.filter(p => p !== plain).length ? `Your router declined the request for ${ports(refused.filter(p => p !== plain))}.` : ''].filter(Boolean).join(' '));
    if (unsure.length) tips.push(`${bare ? `The compatibility check received an HTTP response on port ${want.https}. ` : ''}${upper(and(unsure.map(k => SHORT[k])))} still need${unsure.length > 1 ? '' : 's'} to be verified. Choose Check again in a few minutes.${!failing.length && passed.length ? ` ${upper(and(passed.map(k => SHORT[k])))} passed.` : ''}`);
    if (old) tips.push(EXPIRED);
    if (offer) tips.push(`Choose “Use port ${offer}”, then “Check again”.${old || strays ? '' : ' If HTTPS passes and the hostname is correct, copy the full HTTPS address from Board.'}${passed.length ? ` Leave the working ${and(passed.map(k => SHORT[k]))} settings unchanged.` : ''}`);
    if (second) tips.push(`There is a second router in front of yours: yours has the address ${r.wan}, which is not on the Internet. The one from your provider has to pass people on too. Often it can be set to bridge mode; ask your provider.`);
    else if (apartNow) tips.push(`${out && r.wan !== out.ip ? 'The router and the external check report different addresses.' : `Your router has the address ${r.wan}, which providers share among homes.`} Check for another router or ask your provider whether your connection supports incoming IPv4 connections.${passed.length ? ' Leave working services unchanged.' : ''}`);
    else if (failing.some(k => !r.way || r.ports[want[k]])) tips.push(`${offer ? `Or keep port ${want.https}, and open it by hand. ` : 'Your router has to let people in. '}Open the page of the router in your browser: ${page}\nSign in with your router’s administrator credentials, and look for Port forwarding (also called Virtual server, NAT or Applications). Add ${failing.length === 1 ? 'this' : 'one for each of these'}:\n\n${failing.map(k => `  ${CALLED[k].padEnd(8)}  outside port ${want[k]}, TCP, to ${lan || 'this PC'}, port ${want[k]}`).join('\n')}${passed.length ? '\n\nThe others work, and need nothing.' : '\n\nMany routers also have a switch called UPnP. With that on, Longline does this by itself.'}`);
    else if (out && failing.length && !passed.length) tips.push('The router says that it let people in, but nobody gets through. Look at the firewall of a virus scanner, if there is one, and whether the board runs. Some providers also block ports.');
    if (out && strays) tips.push(astray);
    if (!out) {
      const off = no === 'off' || no === 'no answer' ? 'The external check is unavailable.' : `The external check said: ${no}`, phone = 'You can try it yourself: turn off Wi-Fi on your phone, and open';
      if (name && !a.length) tips.push(`${off} The domain name ${name} is not known on the Internet yet. Check its DNS record, then select Check again.`);
      else if (strays) tips.push(`${off} The domain resolves to a different address than the router reports: ${and(a)} instead of ${wan}. Verify the public address and DNS record, then select Check again.`);
      else if (name && !sure) tips.push(`${off} Longline does not know your public address, so it cannot tell whether ${name} points here. Verify the public address and DNS record, then select Check again.`);
      else if (name) tips.push(address && !old ? `${off} ${phone} ${address} in its browser.` : off);
      else tips.push(wan && want.http ? `${off} ${phone} http://${wan}:${want.http} in its browser.` : off);
    }
  }
  const own = name && !/\.duckdns\.org$/i.test(name);
  if (plain && door === 'other') tips.push(`Port ${plain} responded, but Longline didn’t receive the expected reply. Check which service handles port ${plain} and where the router forwards it.${own ? ` Let's Encrypt uses this port to give and renew the certificate of your own domain name.` : ''}`);
  else if (plain && own && door === 'closed') tips.push(`Port ${plain} cannot be reached from the Internet. Let's Encrypt uses it to give and renew the certificate of your own domain name. Forward it by hand: outside port ${plain}, TCP, to ${lan || 'this PC'}, port ${plain}.`);
  else if (plain && door !== 'open' && (!r.way ? !all : r.ports[plain])) tips.push(`Port ${plain} is only for people who type the name without https in front, and for the certificate of your own domain name. ${r.way ? 'The router did not open it. The other services do not need it.' : 'The other services do not need it.'} To have it, forward it by hand: outside port ${plain}, TCP, to ${lan || 'this PC'}, port ${plain}.`);
  return [...rows.map(x => x.join('\t')), '.', ...tips.join('\n\n').split('\n')].join('\n');
}

/* ---------- modules that were added ---------- */
// The running board knows their names. When it is stopped, their own files say, as far as reading goes: nothing of theirs is run for this.
const spoken = (files, id) => { const text = f => files.get(f)?.toString('utf8') || ''; for (const f of ['game.json', 'module.json']) try { const j = JSON.parse(text(f)); if (j.name) return { name: plain(j.name), version: plain(j.version) }; } catch { /* the next one */ } const s = text('index.js'), g = k => s.match(new RegExp(`\\b${k}:\\s*(['"\`])((?:\\\\.|(?!\\1).){1,60})\\1`))?.[2].replace(/\\(.)/g, '$1') || ''; return { name: plain(g('name')) || id, version: plain(g('version')) }; };
const onDisk = dir => { const at = path.join(dir, 'modules'); try { return readdirSync(at, { withFileTypes: true }).filter(e => e.isDirectory() && /^[\w-]+$/.test(e.name) && !isBuiltIn(e.name)).map(e => { const m = new Map(); for (const f of ['game.json', 'module.json', 'index.js']) try { m.set(f, readFileSync(path.join(at, e.name, f))); } catch { /* it has none */ } return { id: e.name, ...spoken(m, e.name) }; }); } catch { return []; } };
const letFile = dir => path.join(dir, 'catalog', 'install-from.txt'), letLines = dir => { try { return readFileSync(letFile(dir), 'utf8').split(/\r?\n/).map(x => x.trim()).filter(Boolean); } catch { return []; } };
export async function added(dir, ask = askBoard) {
  let live = null; try { live = await ask(dir, { do: 'modules' }); } catch { /* a board that cannot say */ } const l = onDisk(dir).map(d => { const m = Array.isArray(live) && live.find(x => x.id === d.id); return [d.id, plain(m?.name || d.name), plain(m?.version || d.version), !Array.isArray(live) ? 'The board is stopped' : !m ? 'Counts from the next restart' : m.error ? `Does not start: ${plain(m.error)}` : m.enabled ? 'On' : 'Turned off']; });
  return [letLines(dir).includes(CATALOG) ? 'on' : 'off', ...l.sort((a, b) => a[1].localeCompare(b[1])).map(x => x.join('\t'))].join('\n');
}
// What is in a file, before anything of it runs: its name, whether it replaces one, and what to know before saying yes.
export async function lookInto(dir, file) {
  if (!file || !existsSync(file) || !statSync(file).isFile()) throw new Fail('There is no such file.'); const m = await openModule(file); try {
    if (isBuiltIn(m.id)) throw new Fail(`${m.id} comes with Longline, so it is not added this way.`); const s = spoken(m.files, m.id), had = onDisk(dir).find(x => x.id === m.id), game = m.files.has('game.json'), t = [`${s.name}${s.version ? ` ${s.version}` : ''}`, had ? `It takes the place of ${had.name}${had.version ? ` ${had.version}` : ''}. What that has saved is kept.` : '']; let nets = []; if (game) try { nets = described(m.files.get('game.json')).net; } catch { /* adding it says what is wrong */ }
    if (game) t.push(`It is a game that runs in the player's browser, shut off from the board. It has no code for this PC, and cannot reach what members have written.${nets.length ? ` It may fetch files from ${nets.join(' and ')}.` : ''}`); else { const u = usesOf(m.files).map(x => x.what.replace('on the server', 'on this PC')); t.push('It is a program that runs on this PC, inside the board. It can reach everything on the board, including what members have written in private. Go on only if you trust whoever wrote it.'); if (u.length) t.push(`Going by its text, it ${u.length > 1 ? `${u.slice(0, -1).join(', ')} and ${u.at(-1)}` : u[0]}.`); }
    if (m.size) t.push(`Its big files take ${mb(m.size)}.`); return [m.id, ...t.filter((x, i) => i !== 1 || x)].join('\n');
  } finally { m.close?.(); }
}
// Lets the catalog in the browser put modules on by itself: the one of Longline, and no other. It is said here, on the PC, so that a stolen password for the board is not enough.
export function letCatalog(dir, on) { const l = letLines(dir).filter(x => x !== CATALOG); if (on) l.push(CATALOG); if (!l.length) rmSync(letFile(dir), { force: true }); else { mkdirSync(path.dirname(letFile(dir)), { recursive: true }); writeFileSync(letFile(dir), l.join('\n') + '\n'); } return on ? 'on' : 'off'; }

export async function panel(what, args, { conf, dir, into }) {
  const show = o => Object.entries(o).map(([k, v]) => `${k}=${v}`).join('\n');
  if (what === 'settings') return show(settings()); if (what === 'save') return save(conf, Object.fromEntries(args.map(a => a.split(/=(.*)/s).slice(0, 2))), process.env, dir, mustFix); if (what === 'named') return show(named()); if (what === 'name') return takeName(conf, Object.fromEntries(args.map(a => a.split(/=(.*)/s).slice(0, 2))), await secret()); if (what === 'httpsport') return httpsPort(conf, args[0]); if (what === 'unname') return dropName(conf); if (what === 'internet') return internet(); if (what === 'look') return `${await look(dir, args[0])}\n${scope(dir, args[0]) || 'unknown'}`;
  if (what === 'doors') return [`${dosbox()}\t${giveDoors(dir)}`, ...doors(dir).map(d => d.join('\t'))].join('\n'); if (what === 'modules') return added(dir); if (what === 'modlook') return lookInto(dir, args[0]); if (what === 'letcatalog') return letCatalog(dir, args[0] === 'on'); if (what === 'dosbox') { const f = await fetchDosbox(ownFolder()); await wake(dir, process.env.LONGLINE_HOME).catch(() => false); return f; } if (what === 'dos') return openDos(args[0]);
  if (what === 'backups') return backups(dir, into).map(b => [b.at, b.size, b.what, b.file].join('\t')).join('\n'); throw new Fail('The control panel asked for something that this version does not know.');
}
