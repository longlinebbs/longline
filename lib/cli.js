// longline start | setup | demo | passwd | backup | restore | offsite | update | check | config | module
import net from 'node:net';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import readline from 'node:readline/promises';
import { Writable } from 'node:stream';
import * as db from './db.js';
import * as core from './core.js';
import { seed } from './seed.js';
import { check, listen } from './check.js';
import { everyModule, loadLive, loadModules, modules, OLD, saveSettings, setting, settingsOf, unloadLive } from './modules.js';
import { askBoard, listenLocal } from './live.js';
import * as copies from './backup.js';
import { hold } from './lock.js';

const [cmd = 'help', ...rest] = process.argv.slice(2); const flags = {}, args = [];
for (let i = 0; i < rest.length; i++) { if (rest[i].startsWith('--')) { const [k, v] = rest[i].slice(2).split(/=(.*)/s); flags[k] = v ?? (rest[i + 1] && !rest[i + 1].startsWith('--') && !['trust-proxy', 'dev', 'database', 'yes', 'forget', 'restart', 'terminal', 'browser'].includes(k) ? rest[++i] : true); } else args.push(rest[i]); }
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
  longline restore FILE     Put the board back as it was in a backup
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
function where() { const h = addr(opt('http', '127.0.0.1:8023')), at = h[1].includes(':') ? `[${h[1]}]` : h[1], t = addr(opt('telnet', `${at}:2323`), '127.0.0.1:2323'), x = addr(opt('ssh', `${at}:2222`), '127.0.0.1:2222'), s = addr(opt('smtp', 'off'), '127.0.0.1:2525'); Object.assign(listen, { http: h, telnet: t, ssh: x, cert: !!opt('cert'), proxy: on(opt('trust-proxy')) }); return [h, t, s, x]; }
const ask = async (q, hide) => { if (process.env.LONGLINE_PASSWORD && hide) return process.env.LONGLINE_PASSWORD; const out = new Writable({ write(c, _, cb) { if (!this.mute) process.stdout.write(c); cb(); } }); const rl = readline.createInterface({ input: process.stdin, output: out, terminal: process.stdin.isTTY }); rl.on('SIGINT', () => { out.mute = false; process.stdout.write('\nStopped. Nothing was changed.\n'); process.exit(130); }); const p = rl.question(q); out.mute = hide; const a = await p; rl.close(); if (hide) process.stdout.write('\n'); return a; };
// Typed twice at a keyboard. A script sets LONGLINE_PASSWORD, or sends one line.
async function newPass(q) {
  const typed = process.stdin.isTTY && !process.env.LONGLINE_PASSWORD;
  for (let n = 0; ; n++) { const p = await ask(q, true); try { core.checkNewPass(p); if (typed && await ask('Type it again: ', true) !== p) throw new core.Fail('Those do not match.'); return p; } catch (e) { if (!(e instanceof core.Fail) || !typed || n > 8) throw e; console.log(e.message); } }
}
async function boot() { db.open(dir); core.loadConfig(); core.loadClasses(); seed(); }

// `trying` is for `longline module try`: no lines about addresses, and pages connect again by themselves after a restart.
async function start(first, trying) {
  const say = trying ? () => {} : console.log;
  mkdirSync(dir, { recursive: true }); let free; // held until the program ends
  try { free = await hold(dir, Number(process.env.LONGLINE_LOCK_WAIT) || 15000); } catch (e) { console.error(`The data folder cannot be locked (${e.message}). The board runs, but "longline restore" will refuse to work here.`); }
  if (free === null) throw new core.Fail(`Another board, or a restore, is already using ${dir}.`);
  await boot(); await loadModules(); await first?.(); const { listenHttp, requireSetup } = await import('./http.js'); const { listenTelnet } = await import('./term/telnet.js'); const { sweep } = await import('./uploads.js');
  const [h, t, s, x] = where(), srv = []; listen.busy = [];
  // Waits until a server answers. A port another program has is no reason to stop the board: it goes on without SSH, Telnet or mail,
  // and the Checkup says why. Without its pages there is nothing to run, so then it waits a while, and stops for good with code 78,
  // which the service does not restart, so that it does not go round and round.
  const up = (what, x, a, needed) => new Promise(ok => {
    let n = 0; const yes = () => { x.off('error', no); x.on('error', e => console.error(`${what}: ${e.message}`)); srv.push(x); ok(null); };
    const no = e => { if (needed && e.code === 'EADDRINUSE' && ++n < 16) { if (n === 1) console.error(`${what}: port ${a[0]} is in use. Waiting up to 30 seconds for it to come free.`); return void setTimeout(() => x.listen(a[0], a[1]), 2000); } x.off('listening', yes); if (needed) { console.error(`${what}: ${e.code === 'EADDRINUSE' ? `port ${a[0]} is in use by another program` : e.message}. The board cannot start without it. Choose another port in /etc/longline.conf, or stop the other program.`); process.exit(78); } ok(e); };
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
  if (s) { const e = await up('SMTP', modules.get('mail').x.listenSmtp(...s), s, false); if (e) { const why = e.code === 'EADDRINUSE' ? `port ${s[0]} is already in use` : e.message; listen.busy.push(['Mail in', 'smtp', s[0], why]); console.error(`SMTP: off, because ${why}. Everything else is running.`); } else say(`Mail in  ${s[1]}:${s[0]}`); }
  const local = trying ? null : listenLocal(dir, { load: loadLive, unload: unloadLive, ping: () => true, reload: () => { core.loadConfig(); } }); if (local) srv.push(local);
  if (!core.hasSysop()) say(`\nNo sysop yet. Open the board in a browser and enter this setup code:  ${requireSetup()}\n`);
  const tick = setInterval(() => { try { core.minute(); } catch (e) { console.error('clock:', e); } }, 60000), hk = setInterval(() => { try { core.housekeeping(); everyModule('hourly'); sweep(); if (!trying) alerts.look(); } catch (e) { console.error('housekeeping:', e); } }, 3600000); core.housekeeping(); everyModule('hourly');
  const alerts = await import('./alerts.js'); if (!trying) { alerts.started(); setTimeout(() => { try { alerts.look(); } catch (e) { console.error('alerts:', e); } }, 120000).unref(); }
  let going = false; const stop = () => { if (going) return; going = true; if (!trying) { try { alerts.transfer(); } catch { /* only a count */ } alerts.stopped(); } everyModule('stop'); clearInterval(tick); clearInterval(hk); if (!trying) for (const l of [...core.lines.values()]) l.hangup('The board is restarting. Come back in a minute.'); for (const x of srv) x.close(); setTimeout(() => { try { db.close(); } catch { /* closing */ } process.exit(0); }, trying ? 50 : 400); };
  process.on('SIGTERM', stop); process.on('SIGINT', stop); process.on('unhandledRejection', e => console.error('unhandled:', e)); process.on('uncaughtException', e => console.error('uncaught:', e));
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
  async check() { if (!existsSync(path.join(dir, 'board.db'))) throw new core.Fail(`No board found in ${dir}.`); await boot(); await loadModules({ init: false }); where(); const r = check(), mark = { bad: 'FIX ', warn: 'look', ok: 'ok  ' }; for (const x of r) console.log(`${mark[x.level]}  ${x.what}${x.fix && x.level !== 'ok' ? `\n      ${x.fix}` : ''}`); const bad = r.filter(x => x.level === 'bad').length; console.log(`\n${bad ? `Not ready for the public: ${bad} thing${bad > 1 ? 's' : ''} to fix.` : 'Ready for the public.'}`); db.close(); process.exitCode = bad ? 1 : 0; },
  async backup() {
    if (!args[0] && existsSync('/var/backups/longline')) args[0] = '/var/backups/longline'; /* where the installer keeps them */ if (!args[0]) throw new core.Fail('Say where to put it: longline backup /path/board.tar.gz'); if (!existsSync(path.join(dir, 'board.db'))) throw new core.Fail(`No board found in ${dir}.`); db.open(dir); const kind = flags.database ? 'database' : 'board', named = new RegExp(`^[a-z0-9-]+-${kind}-(\\d{4}-\\d\\d-\\d\\d)\\.tar\\.gz$`), board = String(db.get(`SELECT v FROM config WHERE k='board_name'`)?.v || 'Longline BBS').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'longline'; let out = path.resolve(args[0]);
    const folder = existsSync(out) && statSync(out).isDirectory() ? out : null; if (folder) out = path.join(folder, `${board}-${kind}-${((d) => new Date(d - d.getTimezoneOffset() * 60000))(new Date()).toISOString().slice(0, 10)}.tar.gz`); /* the server's own date, not London's */ /* named for the board, so backups of two boards are told apart */ const tmp = path.join(dir, 'tmp', `backup-${process.pid}`); mkdirSync(tmp, { recursive: true });
    try {
      db.run('VACUUM INTO ?', path.join(tmp, 'board.db')); const extra = ['files', 'modules', 'ashreach', 'ssh', 'dos', 'doors'].filter(x => (x !== 'files' || !flags.database) && existsSync(path.join(dir, x))), r = spawnSync('tar', ['-czf', out, '-C', tmp, 'board.db', ...(extra.length ? ['-C', dir, ...extra] : [])], { stdio: 'inherit' }); if (r.status) throw new core.Fail('tar could not write the backup.');
      console.log(`Saved ${out}`); writeFileSync(path.join(dir, 'last-backup'), String(Date.now())); const keep = Math.trunc(Number(flags.keep)); if (folder && keep > 0) for (const f of readdirSync(folder).filter(f => named.test(f)).sort((a, b) => a.match(named)[1].localeCompare(b.match(named)[1])).slice(0, -keep)) rmSync(path.join(folder, f)); /* oldest first, whatever the board was called then */
      const to = db.get(`SELECT v FROM config WHERE k='backup_to'`)?.v; if (to && !flags.here) { copies.send(dir, out, to); console.log(`Sent a copy to ${to}`); }
    } finally { rmSync(tmp, { recursive: true, force: true }); db.close(); }
  },
  async restore() {
    if (!args[0]) throw new core.Fail('Say which backup: longline restore /var/backups/longline/longline-bbs-board-2026-12-21.tar.gz'); if (!existsSync(path.join(dir, 'board.db'))) throw new core.Fail(`No board found in ${dir}.`);
    if (!flags.yes && process.stdin.isTTY && !/^y/i.test(await ask(`Put the board back as it was in ${path.basename(args[0])}? Everything since then is replaced, and the board as it is now is kept in a folder beside it. (yes/no) `))) return console.log('Nothing was changed.');
    await copies.restore(dir, args[0], { running: async () => { try { return await askBoard(dir, { do: 'ping' }) !== null; } catch { return true; } } });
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
try { if (!commands[cmd]) { console.error(`There is no command ${cmd}.\n\n${HELP}`); process.exit(2); } await commands[cmd](); } catch (e) { if (e instanceof core.Fail) { console.error(e.message); process.exit(1); } throw e; }
