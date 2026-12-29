// What the control panel of the Windows version asks for. Longline.exe shows the window; what it says and does comes from here, so that it is
// tried together with the rest of the board. Answers are plain lines, because the window is a small program that reads no JSON.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Fail } from './core.js';
import { isBackup, madeHere } from './backup.js';
import { dosbox, fetchDosbox, folderOf, keepIn, ownFolder } from './dosbox.js';
import { WIN } from './platform.js';
import { askOutside } from './reach.js';
import { kindOf, openUp } from './router.js';

const LISTS = { http: 8023, ssh: 2222, telnet: 2323 }, NAMES = { http: 'the browser', ssh: 'SSH', telnet: 'Telnet' }, HERE = '127.0.0.1', ALL = '0.0.0.0';
const nameOf = k => `LONGLINE_${k.toUpperCase()}`, isOff = v => /^(0|no|off|)$/i.test(v);
// HOST:PORT, [HOST]:PORT or PORT. null is off.
function place(k, v, host = HERE) { v = String(v ?? `${host}:${LISTS[k]}`).trim(); if (isOff(v)) return null; const m = v.match(/^(?:(\[[^\]]+\]|[^:]*):)?(\d{1,5})$/); return m ? { host: m[1] || HERE, port: Number(m[2]) } : { host: HERE, port: LISTS[k] }; }
const now = env => { const http = place('http', env.LONGLINE_HTTP); return { http, ssh: place('ssh', env.LONGLINE_SSH, http?.host), telnet: place('telnet', env.LONGLINE_TELNET, http?.host) }; }; // without a line of their own, SSH and Telnet answer where the browser does
const reachOf = p => { const h = Object.values(p).filter(Boolean).map(x => x.host); return h.every(x => x === HERE || x === 'localhost') ? 'pc' : h.every(x => x === ALL) ? 'home' : 'own'; };
export const isOpen = (env = process.env) => /^(1|yes|on)$/i.test(env.LONGLINE_OPEN || '') && reachOf(now(env)) === 'home', portsOf = (env = process.env) => Object.fromEntries(Object.entries(now(env)).filter(([, p]) => p).map(([k, p]) => [k, p.port]));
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
export async function save(file, want, env = process.env, dir = '') {
  if (want.reach === 'net' && dir && !hasSysop(dir)) throw new Fail('This board has no sysop yet. Open the board and choose a username and password first. Then it can be open to the Internet.');
  const old = now(env), next = {}, host = { pc: HERE, home: ALL, net: ALL }[want.reach]; if (!host && want.reach !== 'own') throw new Fail('Choose who can reach the board.');
  for (const k of Object.keys(LISTS)) { const v = String(want[k] ?? ''); if (k !== 'http' && v === 'off') { next[k] = null; continue; } if (!/^\d{1,5}$/.test(v) || Number(v) < 1 || Number(v) > 65535) throw new Fail(`The port for ${NAMES[k]} is a number from 1 to 65535.`); next[k] = { host: host || (old[k] || old.http)?.host || HERE, port: Number(v) }; }
  const seen = new Map(); for (const [k, p] of Object.entries(next)) if (p) { if (seen.has(p.port)) throw new Fail(`${NAMES[seen.get(p.port)].replace(/^t/, 'T')} and ${NAMES[k]} cannot have the same port.`); seen.set(p.port, k); }
  const mine = new Set(Object.values(old).filter(Boolean).map(p => p.port)); for (const p of Object.values(next)) if (p && !mine.has(p.port)) await freePort(p.host, p.port);
  const set = {}, line = p => p ? `${p.host}:${p.port}` : 'off'; for (const k of Object.keys(LISTS)) if (line(old[k]) !== line(next[k])) set[nameOf(k)] = line(next[k]); if (['on', 'off'].includes(want.daily) && (want.daily === 'on') !== dailyOn(env)) set.LONGLINE_DAILY_BACKUP = want.daily;
  if ((want.reach === 'net') !== /^(1|yes|on)$/i.test(env.LONGLINE_OPEN || '') && want.reach !== 'own') set.LONGLINE_OPEN = want.reach === 'net' ? 'on' : 'off';
  if (!Object.keys(set).length) return 'same'; const t = `${file}.new`; try { writeFileSync(t, rewrite(existsSync(file) ? readFileSync(file, 'utf8') : '', set)); renameSync(t, file); } catch (e) { rmSync(t, { force: true }); throw new Fail(`longline.conf could not be saved: ${e.message}`); } return 'restart';
}
export function backups(dir, into) {
  let l = []; try { l = readdirSync(into).filter(f => /\.tar\.gz$/i.test(f)); } catch { /* none yet */ }
  return l.flatMap(f => { const p = path.join(into, f); try { const s = statSync(p); return s.isFile() ? [{ at: Math.round(s.mtimeMs / 1000), size: s.size, what: /-database-/.test(f) ? 'database' : 'all', file: p }] : []; } catch { return []; } }).sort((a, b) => b.at - a.at);
}
export async function look(dir, file) { if (!file || !existsSync(file) || !statSync(file).isFile()) throw new Fail('There is no such file.'); if (!await isBackup(file)) throw new Fail(`${path.basename(file)} is not a Longline backup.`); return madeHere(dir, file) ? 'mine' : 'other'; }

// The addresses this PC has on the network at home. Those of virtual machines and tunnels lead nowhere for the others.
export function atHome(nets = os.networkInterfaces()) { return Object.entries(nets).filter(([n]) => !/virtual|vethernet|vmware|vbox|wsl|docker|loopback|tailscale|zerotier|vpn|tun|bluetooth/i.test(n)).flatMap(([, l]) => l || []).filter(a => a.family === 'IPv4' && !a.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)).map(a => a.address).slice(0, 3); }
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
const CALLED = { http: 'Browser', ssh: 'SSH', telnet: 'Telnet' };
export async function internet({ env = process.env, lan = atHome()[0] || '', open = openUp, ask = askOutside } = {}) {
  if (!isOpen(env)) return ['.', 'The board is not open to the Internet. You can change that under Settings: choose Everybody on the Internet.'].join('\n');
  const want = portsOf(env), nums = Object.values(want), r = await open(nums, lan), rows = [], tips = []; let out = null, no = ''; try { out = await ask(want); } catch (e) { no = e.message; }
  const wan = out?.ip || (kindOf(r.wan) === 'public' ? r.wan : ''), shut = nums.filter(p => r.ports[p]), good = out && Object.values(out.ports).some(x => x === 'open'), all = out && Object.keys(want).every(k => out.ports[k] === 'open'), page = r.gw ? `http://${r.gw}` : 'the address on its label';
  rows.push(['Router', !lan ? 'This PC is on no home network' : !r.way ? (all ? 'Set up by hand' : 'Does not open ports by itself') : shut.length ? shut.some(p => r.ports[p] === 'taken') ? 'A port is given to another computer' : 'It refused' : 'Opened the ports by itself']);
  rows.push(['Address outside', wan || (r.wan ? `${r.wan}, which is not a real one` : 'Not known')]); for (const k of Object.keys(want)) rows.push([`${CALLED[k]}, port ${want[k]}`, !out ? 'Not checked' : { open: 'People can get in', other: 'Another program answers', closed: 'Nobody gets in' }[out.ports[k]]]);
  if (all) tips.push(`The Internet can reach this board. Its address for now:\n\n${want.http ? `  http://${out.ip}:${want.http}\n` : ''}${want.telnet ? `  Telnet: ${out.ip}, port ${want.telnet}\n` : ''}\nYour provider may change it at any time. The browser and Telnet are not encrypted yet, so use this for a short test.`);
  else {
    if (!lan) tips.push('Longline found no home network on this PC. Is it connected to your router, by cable or Wi-Fi?');
    const shared = kindOf(r.wan) === 'shared' || (out && r.wan && r.wan !== out.ip), byHand = () => tips.push(`Your router has to let people in. Open its page in your browser: ${page}\nSign in with the password on its label, and look for Port forwarding (also called Virtual server, NAT or Applications). Add ${nums.length === 1 ? 'this' : 'one for each of these'}:\n\n${Object.entries(want).map(([k, p]) => `  ${CALLED[k].padEnd(8)}  outside port ${p}, TCP, to ${lan || 'this PC'}, port ${p}`).join('\n')}\n\nMany routers also have a switch called UPnP. With that on, Longline does this by itself.`);
    if (kindOf(r.wan) === 'home') tips.push(`There is a second router in front of yours: yours has the address ${r.wan}, which is not on the Internet. The one from your provider has to pass people on too. Often it can be set to bridge mode; ask your provider.`); else if (shared) tips.push('Your provider shares one address among many homes. Nobody can reach a board there, whatever your router does. Ask the provider for an address of your own (a public IPv4 address), or run the board on a rented server.');
    else if (good) tips.push('Some ways in work and others do not. Look at the list above. Often a port was typed wrongly in the router.'); if (!shared && kindOf(r.wan) !== 'home' && (!r.way || shut.length)) byHand(); else if (!shared && kindOf(r.wan) !== 'home' && out && !good) tips.push('The router says that it let people in, but nobody gets through. Look at the firewall of a virus scanner, if there is one, and whether the board runs. Some providers also block ports.');
    if (!out) tips.push(`${no === 'off' || no === 'no answer' ? 'The check from outside is not available now.' : `The check from outside said: ${no}`} You can try it yourself: turn off Wi-Fi on your phone, and open ${wan ? `http://${wan}:${want.http}` : 'the address of your board'} in its browser.`);
  }
  return [...rows.map(x => x.join('\t')), '.', ...tips.join('\n\n').split('\n')].join('\n');
}

export async function panel(what, args, { conf, dir, into }) {
  const show = o => Object.entries(o).map(([k, v]) => `${k}=${v}`).join('\n');
  if (what === 'settings') return show(settings()); if (what === 'save') return save(conf, Object.fromEntries(args.map(a => a.split(/=(.*)/s).slice(0, 2))), process.env, dir); if (what === 'internet') return internet(); if (what === 'look') return look(dir, args[0]);
  if (what === 'doors') return [`${dosbox()}\t${giveDoors(dir)}`, ...doors(dir).map(d => d.join('\t'))].join('\n'); if (what === 'dosbox') return fetchDosbox(ownFolder()); if (what === 'dos') return openDos(args[0]);
  if (what === 'backups') return backups(dir, into).map(b => [b.at, b.size, b.what, b.file].join('\t')).join('\n'); throw new Fail('The control panel asked for something that this version does not know.');
}
