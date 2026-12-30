// longline start | setup | demo | passwd | backup | restore | offsite | update | check | config | module
import net from 'node:net';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline/promises';
import { Writable } from 'node:stream';
import * as db from './db.js';
import * as core from './core.js';
import { seed } from './seed.js';
import { check, listen } from './check.js';
import * as assets from './assets.js';
import { everyModule, isBuiltIn, loadLive, loadModules, modules, OLD, saveSettings, setting, settingsOf, unloadLive } from './modules.js';
import { askBoard, listenLocal } from './live.js';
import * as copies from './backup.js';
import { hold } from './lock.js';
import * as names from './names.js';
import { say as here, WIN } from './platform.js';

const [cmd = 'help', ...rest] = process.argv.slice(2); const flags = {}, args = [];
for (let i = 0; i < rest.length; i++) { if (rest[i].startsWith('--')) { const [k, v] = rest[i].slice(2).split(/=(.*)/s); flags[k] = v ?? (rest[i + 1] && !rest[i + 1].startsWith('--') && !['trust-proxy', 'dev', 'database', 'here', 'as-is', 'check', 'yes', 'forget', 'restart', 'terminal', 'browser', 'copy', 'move'].includes(k) ? rest[++i] : true); } else args.push(rest[i]); }
const opt = (k, d) => flags[k] ?? process.env['LONGLINE_' + k.toUpperCase().replace(/-/g, '_')] ?? d;
let dir = path.resolve(String(opt('data', './data')));
const HELP = `Longline BBS ${core.VERSION}

  longline start            Run the board
  longline setup            Create the sysop account
  longline demo             Try it with sample members, in a temporary folder
  longline passwd USERNAME  Set a member's password and turn off their two-step sign-in
  longline config [K [V]]   Show or change settings. A module's are module.setting, such as mail.domain
  longline backup FILE      Save everything to a .tar.gz while the board runs. Give a folder to
                            have the file named by date; --keep 14 then removes older ones, and
                            --database leaves out uploaded files and videos. With
                            "Also send backups to" set, it goes there too; --here stops that
  longline restore FILE     Put the board back as it was in a backup. For a copy of a board that goes on running
                            somewhere else, add --copy: it then stays off the networks and writes to nobody
  longline offsite DEST     Send backups to another server (user@host:/folder) or to an
                            rclone remote (name:folder), and test it. "off" stops it
  longline update           Install the newest version, after a backup. --check only says
  longline check            Say whether the board is ready to be opened to the public
  longline module           Make, try, check, add and remove modules. Alone, it says how

Options (or environment, such as LONGLINE_DATA):
  --data DIR          Where the board keeps its files      (./data)
  --http HOST:PORT    Browser address                      (127.0.0.1:8023)
                      127.0.0.1 is this machine only; 0.0.0.0 is everyone who can reach it
  --ssh HOST:PORT     SSH address, or "off"                (port 2222, wherever --http answers)
  --telnet HOST:PORT  Telnet address, or "off"             (port 2323, wherever --http answers)
  --smtp HOST:PORT    Incoming Internet mail, or "off"     (off)
  --cert, --key FILE  Serve HTTPS directly
  --trust-proxy       Believe X-Forwarded-* headers from a proxy in front`;
const addr = (s, d) => { if (s === 'off' || s === false) return null; const m = String(s === true ? d : s).match(/^(?:(.*):)?(\d+)$/); if (!m) { console.error(`Not an address: ${s}`); process.exit(2); } return [Number(m[2]), (m[1] || '127.0.0.1').replace(/^\[|\]$/g, '')]; };
const on = v => ![undefined, '', '0', 'no', 'off'].includes(v);
function where() { const h = addr(opt('http', '127.0.0.1:8023')), at = h[1].includes(':') ? `[${h[1]}]` : h[1], t = addr(opt('telnet', `${at}:2323`), '127.0.0.1:2323'), x = addr(opt('ssh', `${at}:2222`), '127.0.0.1:2222'), s = addr(opt('smtp', 'off'), '127.0.0.1:2525'); Object.assign(listen, { http: h, telnet: t, ssh: x, cert: !!opt('cert') || !!(process.env.LONGLINE_NAME && process.env.LONGLINE_TLS && names.state(process.env.LONGLINE_TLS, process.env.LONGLINE_NAME)), proxy: on(opt('trust-proxy')) }); return [h, t, s, x]; }
const ask = async (q, hide) => { if (process.env.LONGLINE_PASSWORD && hide) return process.env.LONGLINE_PASSWORD; const out = new Writable({ write(c, _, cb) { if (!this.mute) process.stdout.write(c); cb(); } }); const rl = readline.createInterface({ input: process.stdin, output: out, terminal: process.stdin.isTTY }); rl.on('SIGINT', () => { out.mute = false; process.stdout.write('\nStopped. Nothing was changed.\n'); process.exit(130); }); const p = rl.question(q); out.mute = hide; const a = await p; rl.close(); if (hide) process.stdout.write('\n'); return a; };
// Typed twice at a keyboard. A script sets LONGLINE_PASSWORD, or sends one line.
async function newPass(q) {
  const typed = process.stdin.isTTY && !process.env.LONGLINE_PASSWORD;
  for (let n = 0; ; n++) { const p = await ask(q, true); try { core.checkNewPass(p); if (typed && await ask('Type it again: ', true) !== p) throw new core.Fail('Those do not match.'); return p; } catch (e) { if (!(e instanceof core.Fail) || !typed || n > 8) throw e; console.log(e.message); } }
}
// On Windows people double-click a file instead of typing a command, so what is missing is asked for.
const backups = () => process.env.LONGLINE_BACKUPS || path.join(dir, '..', 'backups');
async function pickBackup(given) {
  const real = p => { p = String(p).trim().replace(/^& /, '').replace(/^(["'])(.*)\1$/, '$2'); return p && path.resolve(p); }; if (given || !process.stdin.isTTY) return given && real(given);
  let l = []; try { l = readdirSync(backups()).filter(f => /\.tar\.gz$/i.test(f) && copies.scope(dir, path.join(backups(), f))).map(f => ({ f: path.join(backups(), f), at: statSync(path.join(backups(), f)).mtimeMs })).sort((a, b) => b.at - a.at).slice(0, 9); } catch { /* none yet */ }
  console.log(`\n  Which backup?\n${l.map((x, i) => `\n   ${i + 1}  ${path.basename(x.f)}   ${new Date(x.at).toLocaleString()}${{ database: '   database only, without uploaded files', unknown: '   unknown: made by an older version, which did not record what it covers' }[copies.scope(dir, x.f)] || ''}`).join('')}\n\n  ${l.length ? 'Type its number. Or, for' : 'For'} a backup from another computer, drag its file into this window\n  and press Enter. To stop, press Enter alone.\n`);
  for (;;) { const a = (await ask('  > ')).trim(); if (!a) return ''; const f = /^\d$/.test(a) ? l[a - 1]?.f : real(a); if (f && existsSync(f) && statSync(f).isFile()) return f; console.log('  There is no such file. Try again, or press Enter to stop.'); }
}
async function copyOrMove() {
  if (!process.stdin.isTTY) throw new core.Fail('This backup was made by another board. Add --copy if that board goes on running, or --move if it is this one from now on.');
  console.log('\n  This backup comes from another computer. What is it for?\n\n   1  A copy to try things out. The other board goes on running.\n      This one then stays off the message networks and writes to nobody.\n   2  Move the board to this PC. The other one is off, and stays off.\n');
  for (;;) { const a = (await ask('  1 or 2 > ')).trim(); if (a === '1') { flags.copy = true; return; } if (a === '2') { flags.move = true; return; } if (!a) throw new core.Fail('Nothing was changed.'); }
}
async function boot() { db.open(dir); core.loadConfig(); core.loadClasses(); seed(); }

// `trying` is for `longline module try`: no lines about addresses, and pages connect again by themselves after a restart.
async function start(first, trying) {
  const say = trying ? () => {} : console.log;
  mkdirSync(dir, { recursive: true }); let free; // held until the program ends
  try { free = await hold(dir, Number(process.env.LONGLINE_LOCK_WAIT) || 15000); } catch (e) { console.error(`The data folder cannot be locked (${e.message}). The board runs, but "longline restore" will refuse to work here.`); }
  if (free === null) throw new core.Fail(`Another board, or a restore, is already using ${dir}.`);
  await boot(); await loadModules(); await first?.(); const http = await import('./http.js'), { listenHttp, requireSetup } = http, setupCode = () => http.setupCode; const { listenTelnet } = await import('./term/telnet.js'); const { sweep } = await import('./uploads.js');
  const [h, t, s, x] = where(), srv = []; listen.busy = [];
  // Waits until a server answers. A port another program has is no reason to stop the board: it goes on without SSH, Telnet or mail,
  // and the Checkup says why. Without its pages there is nothing to run, so then it waits a while, and stops for good with code 78,
  // which the service does not restart, so that it does not go round and round.
  const up = (what, x, a, needed) => new Promise(ok => {
    let n = 0; const yes = () => { x.off('error', no); x.on('error', e => console.error(`${what}: ${e.message}`)); srv.push(x); ok(null); };
    const no = e => { if (needed && e.code === 'EADDRINUSE' && ++n < 16) { if (n === 1) console.error(`${what}: port ${a[0]} is in use. Waiting up to 30 seconds for it to come free.`); return void setTimeout(() => x.listen(a[0], a[1]), 2000); } x.off('listening', yes); if (needed) { console.error(`${what}: ${e.code === 'EADDRINUSE' ? `port ${a[0]} is in use by another program` : e.code === 'EACCES' && WIN ? `Windows keeps port ${a[0]} for itself` : e.message}. The board cannot start without it. ${here('Choose another port in /etc/longline.conf, or stop the other program.')}`); process.exit(78); } ok(e); };
    if (x.listening) return yes(); x.on('error', no); x.once('listening', yes);
  });
  const add = (what, x, a) => up(what, x, a, true);
  await add('HTTP', listenHttp(h[0], h[1], { cert: opt('cert'), key: opt('key'), trustProxy: listen.proxy, dev: !!flags.dev }), h); say(`Browser  ${opt('cert') ? 'https' : 'http'}://${h[1] === '0.0.0.0' ? 'localhost' : h[1].includes(':') ? `[${h[1]}]` : h[1]}:${h[0]}`);
  if (!core.isLocal(h[1]) && !listen.cert && !listen.proxy) say('         Anyone on the network can reach this address, and nothing is encrypted.\n         Fine at home. For the Internet, see docs/PUBLIC.md first.');
  const v6 = [t, x].some(a => a?.[1] === '::') && await new Promise(ok => { const s = net.createServer().once('error', () => ok(false)).listen(0, '::', () => s.close(() => ok(true))); });
  for (const [what, k, a, go] of [['SSH', 'ssh', x, (await import('./term/ssh.js')).listenSsh], ['Telnet', 'telnet', t, listenTelnet]]) {
    if (!a) continue; if (a[1] === '::' && !v6) a[1] = '0.0.0.0'; // no IPv6 here, so answer IPv4 alone
    const e = await up(what, go(...a), a, false); if (e) { listen[k] = null; const why = e.code === 'EADDRINUSE' ? `port ${a[0]} is already in use` : e.message; if (opt(k) !== undefined) { listen.busy.push([what, k, a[0], why]); console.error(`${what}: off, because ${why}. Everything else is running.`); } else say(`${what.padEnd(9)}off, because ${why}`); continue; } // a second board on one machine should still start
    say(`${what.padEnd(9)}${a[1].includes(':') ? `[${a[1]}]` : a[1]}:${a[0]}`);
  }
  // On a board at home with a name of its own (the Windows version): HTTPS beside the page for home, and port 80, which sends people on to it.
  let safe = null; listen.cert = !!opt('cert'); const NAME = process.env.LONGLINE_NAME, TLS = process.env.LONGLINE_TLS, tls = TLS && names.files(TLS), secured = async () => {
    if (!NAME || !tls) return; if (safe) { try { safe.setSecureContext({ cert: readFileSync(tls.cert), key: readFileSync(tls.key) }); console.log('The new certificate is in use.'); } catch (e) { console.error(`The new certificate cannot be used: ${e.message}`); } return; }
    const a = addr(opt('https', '443'), '443'), host = String(opt('https', '443')).includes(':') ? a[1] : h[1]; http.setNamed({ name: NAME, port: a[0], proof: tls.proof, on: false }); if (!names.state(TLS, NAME)) return;
    let x; try { x = listenHttp(a[0], host, { cert: tls.cert, key: tls.key, second: true }); } catch (e) { return void console.error(`HTTPS: off, because the certificate cannot be used: ${e.message}`); } const e = await up('HTTPS', x, [a[0], host], false); if (e) { const why = e.code === 'EADDRINUSE' ? `port ${a[0]} is already in use` : e.message; listen.busy.push(['HTTPS', 'https', a[0], why]); return void console.error(`HTTPS: off, because ${why}.`); }
    safe = x; listen.cert = true; http.setNamed({ name: NAME, port: a[0], proof: tls.proof, on: true }); say(`HTTPS    https://${NAME}${a[0] === 443 ? '' : `:${a[0]}`}`); const at = core.cfg('public_url'), to = `https://${NAME}${a[0] === 443 ? '' : `:${a[0]}`}`; if (at !== to && /^https?:\/\/(localhost|127\.|[^/]*\.duckdns\.org)/i.test(at)) core.setConfig('public_url', to);
  };
  if (NAME && tls && !trying) { await secured(); const a = addr(opt('plain', '80'), '80'), host = String(opt('plain', '80')).includes(':') ? a[1] : h[1], e = await up('HTTP', http.listenPlain(a[0], host), [a[0], host], false); if (e) say(`Port ${a[0]}  off, because ${e.code === 'EADDRINUSE' ? 'another program uses it' : e.message}. People then have to type https in front of the name.`); }
  if (s) { const e = await up('SMTP', modules.get('mail').x.listenSmtp(...s), s, false); if (e) { const why = e.code === 'EADDRINUSE' ? `port ${s[0]} is already in use` : e.message; listen.busy.push(['Mail in', 'smtp', s[0], why]); console.error(`SMTP: off, because ${why}. Everything else is running.`); } else say(`Mail in  ${s[1]}:${s[0]}`); }
  const local = trying ? null : listenLocal(dir, { load: loadLive, unload: unloadLive, ping: () => true, modules: () => [...modules.values()].filter(m => !isBuiltIn(m.id)).map(m => ({ id: m.id, name: m.name, version: m.version, enabled: !!m.enabled, error: m.error || '' })), doors: () => { modules.get('doors')?.x.lists.doors.changed(); }, reload: () => { core.loadConfig(); } }); if (local) srv.push(local);
  if (!core.hasSysop()) say(`\nNo sysop yet. Open the board in a browser and enter this setup code:  ${requireSetup()}\n`);
  const tick = setInterval(() => { try { core.minute(); } catch (e) { console.error('clock:', e); } }, 60000), hk = setInterval(() => { try { core.housekeeping(); everyModule('hourly'); sweep(); assets.sweep(); if (!trying) alerts.look(); } catch (e) { console.error('housekeeping:', e); } }, 3600000); core.housekeeping(); everyModule('hourly'); assets.sweep();
  const alerts = await import('./alerts.js'); if (!trying) { alerts.started(); setTimeout(() => { try { alerts.look(); } catch (e) { console.error('alerts:', e); } }, 120000).unref(); }
  let going = false; const stop = () => { if (going) return; going = true; if (!trying) { try { alerts.transfer(); } catch { /* only a count */ } alerts.stopped(); } everyModule('stop'); clearInterval(tick); clearInterval(hk); if (!trying) for (const l of [...core.lines.values()]) l.hangup('The board is restarting. Come back in a minute.'); for (const x of srv) x.close(); setTimeout(() => { try { assets.close(); db.close(); } catch { /* closing */ } process.exit(0); }, trying ? 50 : 400); };
  process.on('SIGTERM', stop); process.on('SIGINT', stop); if (WIN && !trying) { process.on('SIGHUP', stop); process.on('SIGBREAK', stop); } /* closing its window */ if (process.env.LONGLINE_WATCHED && process.send) { process.on('message', m => { if (m?.do === 'stop') stop(); if (m?.do === 'cert') void secured().then(() => { if (safe) process.send({ safe: safe.address()?.port }); }); }); process.on('disconnect', stop); process.send({ up: true, safe: safe?.address()?.port, http: h, ssh: listen.ssh, telnet: listen.telnet, name: core.cfg('board_name'), setup: core.hasSysop() ? '' : setupCode() }); /* for the control panel: who is on, told again only when it changes */ let last = ''; const on = () => { try { const rows = [...core.lines.values()].filter(l => l.user).sort((a, b) => a.num - b.num).map(l => ({ name: l.user.name, kind: l.kind, where: l.where, since: l.since })), name = core.cfg('board_name'), s = JSON.stringify([rows, name]); if (s !== last) { last = s; process.send({ on: rows, name }); } } catch { /* only for show */ } }; on(); setInterval(on, 2000).unref(); } process.on('unhandledRejection', e => console.error('unhandled:', e)); process.on('uncaughtException', e => console.error('uncaught:', e));
}
const commands = {
  start: () => start(),
  portfree: () => new Promise(ok => { const s = net.createServer().once('error', () => { process.exitCode = 1; ok(); }).listen(Number(args[0]), () => s.close(ok)); }), // for install.sh
  async hassysop() { if (!existsSync(path.join(dir, 'board.db'))) process.exit(1); await boot(); const names = db.all(`SELECT name,keys,class FROM users WHERE status='active' ORDER BY id`).filter(u => core.hasKey({ ...u, keyset: new Set(core.splitKeys(u.keys)) }, 'SYSOP')).map(u => u.name); if (names.length) console.log(names.join(', ')); process.exitCode = names.length ? 0 : 1; db.close(); }, // for install.sh: who the sysop is
  async setup() { await boot(); const name = args[0] || await ask('Sysop username: '), pass = await newPass('Password (8 or more characters; nothing shows as you type): '), u = await core.createUser({ name, pass, cls: 'SYSOP' }, true); console.log(`${u.name} is the sysop.`); db.close(); },
  async passwd() { await boot(); const u = core.userByName(args[0]); if (!u) throw new core.Fail(`There is no member called ${args[0]}.`); const p = await newPass('New password (nothing shows as you type): '); db.run(`UPDATE users SET pass=?, totp='' WHERE id=?`, await core.hashPass(p), u.id); for (const x of ['sessions', 'tickets', 'pushes']) db.run(`DELETE FROM ${x} WHERE uid=?`, u.id); console.log('Password set.'); db.close(); },
  async config() {
    await boot(); await loadModules({ init: false }); let [k, ...v] = args; k = OLD[k] || k; const value = v.join(' '), [id, name] = (k || '').split(/\.(.*)/s), show = x => JSON.stringify(x);
    if (!k) { for (const x of Object.keys(core.CONFIG)) console.log(`${x} = ${show(core.cfg(x))}`); for (const m of [...modules.values()].sort((a, b) => a.id.localeCompare(b.id))) for (const x of settingsOf(m.id)) console.log(`${m.id}.${x.k} = ${show(x.v)}`); }
    else if (name) { if (!modules.has(id)) throw new core.Fail(`There is no module called ${id}.`); if (v.length) { saveSettings(id, { [name]: value }); console.log(`${k} = ${settingsOf(id).find(x => x.k === name)?.t === 'secret' ? '(saved)' : show(setting(id, name))}  (restart the board, or change it in the Console instead)`); } else console.log(settingsOf(id).find(x => x.k === name)?.t === 'secret' ? (setting(id, name) ? '(set, and not shown)' : '') : setting(id, name)); }
    else if (!v.length) { if (!(k in core.CONFIG)) throw new core.Fail(`No setting called ${k}.`); console.log(core.cfg(k)); } else { core.setConfig(k, value); console.log(`${k} = ${core.cfg(k)}  (restart the board, or change it in the Console instead)`); } db.close();
  },
  async check() { if (!existsSync(path.join(dir, 'board.db'))) throw new core.Fail(`No board found in ${dir}.`); await boot(); await loadModules({ init: false }); where(); const r = check(), color = process.stdout.isTTY && !process.env.NO_COLOR, paint = (text, code) => color ? `\x1b[${code}m${text}\x1b[0m` : text, mark = { bad: paint('FIX ', 31), warn: paint('WARN', 33), ok: paint('OK  ', 32) }; for (const x of r) console.log(`${mark[x.level]}  ${x.what}${x.fix && x.level !== 'ok' ? `\n      ${x.fix}` : ''}`); const bad = r.filter(x => x.level === 'bad').length; console.log(`\n${bad ? `Not ready for the public: ${bad} thing${bad > 1 ? 's' : ''} to fix.` : 'Ready for the public.'}`); db.close(); process.exitCode = bad ? 1 : 0; },
  async backup() {
    if (!args[0] && WIN) { args[0] = backups(); mkdirSync(args[0], { recursive: true }); console.log('Making a backup. With many files this can take a while.'); } if (!args[0] && existsSync('/var/backups/longline')) args[0] = '/var/backups/longline'; /* where the installer keeps them */ if (!args[0]) throw new core.Fail('Say where to put it: longline backup /path/board.tar.gz'); if (!existsSync(path.join(dir, 'board.db'))) throw new core.Fail(`No board found in ${dir}.`); const keep = flags.keep === undefined ? 0 : Math.trunc(Number(flags.keep)); if (flags.keep !== undefined && !(keep > 0)) throw new core.Fail('Say how many to keep, such as --keep 14.'); if (flags['as-is']) db.openAsIs(dir); else db.open(dir); // --as-is is for install.sh
    try { const out = await copies.make(dir, db, args[0], { database: !!flags.database, keep }), to = db.get(`SELECT v FROM config WHERE k='backup_to'`)?.v; if (to && !flags.here && !WIN) { copies.send(dir, out, to); console.log(`Sent a copy to ${to}`); } } finally { db.close(); }
  },
  async restore() {
    if (WIN) { if (!process.env.LONGLINE_SERVICE && await askBoard(dir, { do: 'ping' }).catch(() => true) !== null) throw new core.Fail('The board is running. Close the Longline window first.'); args[0] = await pickBackup(args[0]); if (!args[0]) return console.log('Nothing was changed.'); if (!existsSync(args[0])) throw new core.Fail(`There is no file ${args[0]}.`); if (!await copies.isBackup(args[0])) throw new core.Fail(`${path.basename(args[0])} is not a Longline backup.`); if (!flags.copy && !flags.move && !copies.madeHere(dir, args[0])) await copyOrMove(); mkdirSync(dir, { recursive: true }); }
    if (!args[0]) throw new core.Fail('Say which backup: longline restore /var/backups/longline/longline-bbs-board-2026-12-21.tar.gz'); const none = !existsSync(path.join(dir, 'board.db')); if (none && !WIN) throw new core.Fail(`No board found in ${dir}.`);
    if (!none && !flags.yes && process.stdin.isTTY && !/^y/i.test(await ask(`Put the board back as it was in ${path.basename(args[0])}? It restores the database, and can roll back modules, games, DOS doors and SSH settings. What is replaced is kept in a folder beside it. (yes/no) `))) return console.log('Nothing was changed.');
    await copies.restore(dir, args[0], { quiet: !!flags.copy, running: async () => { try { return await askBoard(dir, { do: 'ping' }) !== null; } catch { return true; } } });
    if (flags.copy) console.log('\nThis is a copy to try things out. The message networks, LongNet, e-mail and notices, and the co-sysop are turned off in it, so that it does not get in the way of the board it came from.'); if (WIN) console.log(`${flags.copy || flags.move ? '\nUsernames, passwords, posts and files came along, and DOS doors in the folder dos. For those, get DOSBox-X in the control panel, under Doors. Doors that are Linux programs do not run on Windows.' : ''}\n${process.env.LONGLINE_SERVICE ? 'Double-click the Longline icon beside the clock' : 'Double-click “Start Longline”'} to open the board.`);
  },
  async offsite() {
    if (!existsSync(path.join(dir, 'board.db'))) throw new core.Fail(`No board found in ${dir}.`); await boot();
    if (args[0] === 'off') { core.setConfig('backup_to', ''); await askBoard(dir, { do: 'reload' }).catch(() => {}); db.close(); return console.log('Backups stay on this server only.'); }
    const dest = args[0] || core.cfg('backup_to'); if (!dest) throw new core.Fail('Say where: longline offsite user@host:/folder, or longline offsite remote:folder for rclone.');
    const tell = () => askBoard(dir, { do: 'reload' }).catch(() => {}); // so the Console and Checkup see it at once
    try { await copies.setUp(dir, dest, ask); core.setConfig('backup_to', dest); await tell(); console.log(`From now on, each backup is also sent to ${dest}.
The nightly one holds the database: accounts, posts, mail and settings. For uploaded files and videos as well,
run now and then: sudo longline backup /var/backups/longline`); } finally { db.close(); }
  },
  async update() {
    const { update, SOURCE } = await import('./update.js');
    await update({ dir, check: !!flags.check, source: opt('update-url', SOURCE), yes: async q => flags.yes || (process.stdin.isTTY && /^y/i.test(await ask(q))) });
  },
  async demo() {
    dir = path.join(os.tmpdir(), `longline-demo-${process.getuid?.() ?? 0}`); rmSync(dir, { recursive: true, force: true });
    // Everyone knows the sample passwords, so the demo only answers this machine unless told otherwise.
    flags.http ??= '127.0.0.1:8023';
    console.log(`Sample board. Sign in as Sysop, Vera Lund, Mossback, Kit Arroyo, Dov or Ines P.\nEvery password is demo-pass\n`); const { demo } = await import('./demo.js'); await start(demo);
  },
  async module() { await (await import('./kit.js')).command(args, flags, { dir, ask, start }); },
  help() { console.log(HELP); },
};
// Not in the version for Windows yet, and said plainly instead of failing halfway.
if (WIN && ['offsite', 'update'].includes(cmd)) { console.error(`"longline ${cmd}" does not work on Windows yet. ${cmd === 'update' ? 'Get the newest test version by hand.' : 'Copy the folder "backups" to another disk now and then.'}`); process.exit(1); }
try { if (!commands[cmd]) { console.error(`There is no command ${cmd}.\n\n${HELP}`); process.exit(2); } await commands[cmd](); } catch (e) { if (e instanceof core.Fail) { console.error(here(e.message)); process.exit(1); } if (e.newer) { console.error(e.message); process.exit(cmd === 'start' ? 78 : 3); } throw e; } // 78: the service does not try again. 3: install.sh knows what it means
