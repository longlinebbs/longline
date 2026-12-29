// Doors: run an outside program on a real pseudo-terminal, with the usual drop files.
// util-linux's `script` supplies the pty, so nothing needs compiling.
// A DOS door runs in DOSBox-X instead, with no window. Its COM1 is a cable to the board, so the door talks to the member
// as it once talked to a modem, and its drop files are on drive D:.
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { all, dataDir, get } from '../../lib/db.js';
import { audit, cfg as board, classOf, exempt, hasKey, need } from '../../lib/core.js';
import { Hangup, fromCp437 } from '../../lib/term/term.js';
import { setting } from '../../lib/modules.js';
import { clear, WIN } from '../../lib/platform.js';
import { dosbox, folderOf } from '../../lib/dosbox.js';
const cfg = k => setting('doors', k); let running = 0;

const ascii = s => String(s ?? '').normalize('NFD').replace(/[^\x20-\x7e]/g, '') || 'Member';
function dropFiles(dir, l, mins, t, com = 0) {
  const u = l.user, name = ascii(u.name), [first, ...last] = name.split(' '), loc = ascii(u.profile.location || 'Unknown'), sec = hasKey(u, 'SYSOP') ? 255 : 50, crlf = a => a.join('\r\n') + '\r\n', d = new Date(u.last_call || Date.now()), date = `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${String(d.getFullYear()).slice(2)}`, bbs = ascii(board('board_name'));
  writeFileSync(path.join(dir, 'DOOR32.SYS'), crlf([com ? 1 : 0, com, 38400, `${bbs} Longline`, u.id, name, name, sec, mins, t.colour ? 1 : 0, l.num]));
  writeFileSync(path.join(dir, 'DORINFO1.DEF'), crlf([bbs, 'Sysop', '', `COM${com}`, `${com ? 38400 : 0} BAUD,N,8,1`, 0, first, last.join(' '), loc, t.colour ? 1 : 0, sec, mins, -1]));
  writeFileSync(path.join(dir, 'DOOR.SYS'), crlf([`COM${com}:`, 38400, 8, l.num, 38400, 'Y', 'N', 'N', 'N', name, loc, '000-000-0000', '000-000-0000', 'HIDDEN', sec, u.calls, date, mins * 60, mins, t.colour ? 'GR' : 'NG', t.rows, 'N', '', '', '12/31/99', u.id, 'Z', 0, 0, 0, 0, '01/01/80', com ? 'D:\\' : dir, com ? 'D:\\' : dir, 'Sysop', name, '00:00', 'Y', 'N', 'Y', 7, 0, date, '00:00', '00:00', 32768, 0, 0, 0, '', 0, 0]));
}
const isDos = d => d.runs === 'DOS';
export async function runDoor(l, t, id) {
  const d = get('SELECT * FROM doors WHERE id=?', id); if (d) d.cwd = folderOf(dataDir, d.cwd); need(d?.enabled && l.can(d.lock), 'That door is closed.', 404); need(l.can('DOORS'), 'You need the DOORS key.', 403); need(!WIN || isDos(d), 'This door is a Linux program, and this board runs on Windows. Tell the sysop.', 503); const most = cfg('at_once'); need(!most || running < most, 'Every door is in use. Try again in a few minutes.', 503);
  if (isDos(d)) { need(dosbox(), 'This door needs DOSBox-X, which is not installed on the server. Tell the sysop.', 503); need(d.cwd && existsSync(d.cwd) && statSync(d.cwd).isDirectory(), 'This door\'s folder is missing. Tell the sysop.', 503); }
  const c = classOf(l.user); let mins = Math.min(d.minutes || 60, cfg('minutes') || Infinity); if (!exempt(l.user) && c.daily_min) mins = Math.max(1, Math.min(mins, c.daily_min - l.user.day_min));
  const dir = mkdtempSync(path.join(dataDir, 'tmp', `door${l.num}-`)); dropFiles(dir, l, mins, t, isDos(d) ? 1 : 0); l.at(d.name); if (cfg('log')) audit(l.user.name, `Opened door ${d.name}`);
  t.cls(); let timer, over = false, quit = () => {}; running++;
  try {
    await new Promise((ok, no) => { (isDos(d) ? dos : unix)(l, t, d, dir, mins, ok, no, f => { quit = f; }); timer = setTimeout(() => { over = true; quit(); }, mins * 60000); });
  } finally { running--; clearTimeout(timer); t.raw = null; quit(); clear(dir); l.at('Main menu'); }
  t.text('\x1b[0m\x1b[?25h\r\n'); if (over) t.say('|14Your time in that door is up.'); t.flush(); await t.pause();
}
function unix(l, t, d, dir, mins, ok, no, onQuit) {
  // Only numbers and our own folder are substituted into the command. The member's name travels by environment.
  const cmd = `stty cols ${t.cols | 0} rows ${t.rows | 0} 2>/dev/null; ${d.command.replaceAll('{node}', String(l.num)).replaceAll('{dir}', `'${dir}'`)}`;
  const env = { PATH: process.env.PATH, HOME: dir, LANG: d.charset === 'utf8' ? 'C.UTF-8' : 'C', TERM: t.colour ? 'ansi' : 'dumb', SHELL: '/bin/sh', LL_USER: l.user.name, LL_USER_ID: String(l.user.id), LL_LINE: String(l.num), LL_DROP: dir, LL_MINUTES: String(mins) };
  const p = spawn('script', ['-qefc', cmd, '/dev/null'], { cwd: d.cwd || dir, env, detached: true, stdio: ['pipe', 'pipe', 'pipe'] }), dec = new TextDecoder('utf-8'); onQuit(() => stop(p));
  const show = b => t.text(d.charset === 'utf8' ? dec.decode(b, { stream: true }) : fromCp437(b)); // raw text: doors draw their own escape codes
  p.stdout.on('data', show); p.stderr.on('data', show); p.stdin.on('error', () => {});
  t.raw = s => { if (s === null) return no(new Hangup()); l.last = Date.now(); p.stdin.write(d.charset === 'utf8' ? s : Buffer.from([...s].map(ch => ch.charCodeAt(0) & 255))); };
  p.on('error', () => no(new Error('The door could not start. Is the `script` program installed?'))); p.on('close', ok);
}
// DOSBox-X dials the board on a port of this machine that is open for that one call. Its screen goes nowhere: everything the member sees comes down COM1.
// After the door, SCREEN.COM copies the DOS screen to D:\SCREEN.TXT. If the door ended without a word down COM1, which is how a door says
// it is set up wrongly, the member sees what it put on its screen instead, and so does the Console log.
let flags = null; const extra = () => flags ??= WIN ? ['-nopromptfolder'] : spawnSync(dosbox(), ['--help'], { encoding: 'utf8', timeout: 10000 }).stdout?.includes('-nopromptfolder') ? ['-nopromptfolder'] : [];
const SCREEN = path.join(import.meta.dirname, 'dos', 'SCREEN.COM');
// Windows programs need to know where Windows is. Everything else that DOSBox-X keeps goes with the visit.
const around = home => WIN ? { SystemRoot: process.env.SystemRoot, SystemDrive: process.env.SystemDrive, PATH: process.env.PATH, TEMP: home, TMP: home, USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home } : { PATH: process.env.PATH, HOME: home, LANG: 'C' };
function dos(l, t, d, dir, mins, ok, no, onQuit) {
  let p = null, sock = null, said = 0, talk = ''; const srv = net.createServer(s => { srv.close(); if (sock) return s.destroy(); sock = s; s.setNoDelay(true); s.on('data', b => { said += b.length; t.text(fromCp437(b)); }); s.on('error', () => {}); });
  onQuit(() => { srv.close(); sock?.destroy(); stop(p); });
  t.raw = s => { if (s === null) return no(new Hangup()); l.last = Date.now(); sock?.write(Buffer.from([...s].map(ch => ch.charCodeAt(0) & 255))); };
  srv.on('error', e => no(e)); srv.listen(0, '127.0.0.1', () => {
    const q = x => String(x).replace(/"/g, ''), lines = d.command.split(/\r?\n/).map(x => x.trim()).filter(Boolean).map(x => x.replaceAll('{node}', String(l.num)).replaceAll('{dir}', 'D:\\')), home = path.join(dir, 'home');
    mkdirSync(home); try { copyFileSync(SCREEN, path.join(dir, 'SCREEN.COM')); } catch { /* the door still runs */ }
    writeFileSync(path.join(dir, 'dosbox.conf'), ['[sdl]', 'output=surface', '[dosbox]', 'quit warning=false', 'fastbioslogo=true', 'startbanner=false', 'memsize=16', ...(WIN ? ['[log]', `logfile=${path.join(dir, 'dosbox.log')}`] : []), '[cpu]', `cycles=fixed ${cfg('cycles')}`, '[mixer]', 'nosound=true', '[speaker]', 'pcspeaker=false', '[serial]', `serial1=nullmodem server:127.0.0.1 port:${srv.address().port} transparent:1`, 'serial2=disabled', '[autoexec]', `mount c "${q(d.cwd)}"`, `mount d "${q(dir)}"`, 'c:', ...lines, 'D:\\SCREEN.COM', 'exit', ''].join('\r\n'));
    p = spawn(dosbox(), ['-conf', path.join(dir, 'dosbox.conf'), '-silent', '-nogui', '-nomenu', '-fastlaunch', ...extra()], { cwd: dir, env: { ...around(home), SDL_VIDEODRIVER: 'dummy', SDL_AUDIODRIVER: 'dummy' }, detached: !WIN, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const hear = b => { talk = (talk + b).slice(-4000); }; p.stdout.on('data', hear); p.stderr.on('data', hear);
    p.on('error', () => no(new Error('DOSBox-X could not start.')));
    p.on('close', () => { srv.close(); setTimeout(() => { sock?.destroy(); if (said < 8) silent(l, t, d, dir, talk); ok(); }, 300); }); // what is still on its way arrives first
    setTimeout(() => { if (!sock && p.exitCode === null) { t.say('|12The door did not answer. Tell the sysop.'); stop(p); } }, 20000).unref();
  });
}
function silent(l, t, d, dir, talk) {
  let shown = []; try { shown = fromCp437(readFileSync(path.join(dir, 'SCREEN.TXT'))).split(/\r?\n/).map(x => x.trimEnd()); } catch { /* DOSBox-X itself did not get that far */ }
  shown = shown.slice(shown.findLastIndex(x => /^Z:\\>c:$/i.test(x)) + 1); // where the folders are on this computer is nobody's business
  while (shown.length && !shown.at(-1)) shown.pop(); while (shown.length && !shown[0]) shown.shift(); shown = shown.filter(x => !/^[A-Z]:\\.*>\s*(D:\\SCREEN\.COM)?$/i.test(x)).slice(-12);
  if (WIN) try { talk = readFileSync(path.join(dir, 'dosbox.log'), 'latin1').slice(-4000); } catch { /* it did not get that far */ }
  const why = shown.length ? shown.join(' / ') : `DOSBox-X said: ${talk.split('\n').map(x => x.trim()).filter(x => x && !/^LOG:/.test(x)).slice(-4).join(' / ') || 'nothing'}`;
  audit(l.user.name, `${d.name} ended without a word to the member. ${shown.length ? 'Its screen said: ' : ''}${why}`.slice(0, 900));
  t.say(''); t.say('|14The door closed without a word to you.'); if (shown.length) { t.say('|07This is what it showed on its own screen:'); for (const x of shown) t.say('|08  ' + x.replace(/\|/g, '/')); } else t.say('|07The sysop can see why in the Console log.');
}

/* ---------- scores, from a file the door writes ---------- */
// A line that names a member, as the drop files spell it, and has a number counts. The last number on the line is the score.
const plain = s => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\|[0-9]{2}|`[0-9A-Za-z]/g, '');
export function scoresOf(d) {
  if (!d.scores) return []; const f = path.isAbsolute(d.scores) && existsSync(d.scores) ? d.scores : path.join(folderOf(dataDir, d.cwd) || dataDir, path.isAbsolute(d.scores) ? path.basename(d.scores) : d.scores); let text; try { if (statSync(f).size > 2e6) return []; text = fromCp437(readFileSync(f)); } catch { return []; }
  const people = all(`SELECT id,name FROM users WHERE status='active'`).map(u => ({ id: u.id, a: ascii(u.name).toLowerCase() })).filter(u => u.a.length > 1).sort((x, y) => y.a.length - x.a.length), best = new Map();
  for (const raw of text.split(/\r?\n/)) { const ln = plain(raw), low = ln.toLowerCase(), u = people.find(p => new RegExp(`(^|[^a-z0-9])${p.a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(low)); if (!u) continue; const n = [...ln.matchAll(/-?\d[\d,]*/g)].map(m => Number(m[0].replace(/,/g, ''))).filter(Number.isFinite).pop(); if (n !== undefined && n > (best.get(u.id) ?? -Infinity)) best.set(u.id, n); }
  return [...best];
}
function stop(p) { if (!p?.pid || p.exitCode !== null || p.signalCode) return; if (WIN) return void p.kill(); try { process.kill(-p.pid, 'SIGHUP'); } catch { /* gone */ } setTimeout(() => { if (p.exitCode === null) try { process.kill(-p.pid, 'SIGKILL'); } catch { /* gone */ } }, 3000).unref(); }
