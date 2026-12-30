// Copies of the board on another machine, and putting a backup back.
// Another machine is either an SSH account (user@host:/folder), reached with a key of the board's own,
// or an rclone remote (name:folder), which can be Google Drive, Dropbox, S3 and many more.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { accessSync, chmodSync, closeSync, constants, copyFileSync, existsSync, fsyncSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, readSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Fail } from './core.js';
import { copyTo } from './assets.js';
import { schemaVersion } from './db.js';
import { hold, inUse } from './lock.js';
import { clear, move, WIN } from './platform.js';
import { Damaged, first, firstNow, pack, tops as topsOf, unpack } from './tarfile.js';

const OWN = WIN || process.env.LONGLINE_TAR === 'own'; // without the tar program

// What a backup holds, besides board.db. A database-only backup leaves out files.
export const PARTS = ['board.db', 'assets.db', 'files', 'modules', 'ashreach', 'ssh', 'dos', 'doors'];
// A backup says itself what it covers, in a line among the settings of its own copy of the database, where versions from before this do not mind it. So a
// folder that is not in it was empty then, or was left out on purpose, and restoring can tell which.
const COVER = { full: PARTS.slice(1), database: PARTS.slice(1).filter(p => p !== 'files' && p !== 'assets.db') }, MARK = '_backup';
const mark = (file, what) => { const d = new DatabaseSync(file); try { if (!d.prepare(`SELECT 1 FROM sqlite_master WHERE type='table' AND name='config'`).get()) return; d.prepare('DELETE FROM config WHERE k=?').run(MARK); if (what) d.prepare('INSERT INTO config(k,v) VALUES(?,?)').run(MARK, JSON.stringify({ format: 1, what, covers: COVER[what] })); } finally { d.close(); } };
export const marked = file => { let d; try { d = new DatabaseSync(file, { readOnly: true }); const m = JSON.parse(d.prepare('SELECT v FROM config WHERE k=?').get(MARK).v); return m.format === 1 && COVER[m.what] && Array.isArray(m.covers) ? { what: m.what, covers: m.covers.filter(p => PARTS.includes(p) && p !== 'board.db') } : null; } catch { return null; } finally { d?.close(); } };
const folder = dir => path.join(dir, 'offsite'), key = dir => path.join(folder(dir), 'id_ed25519');

// user@host:/folder, user@host:2222:/folder, or remote:folder. null when blank.
export function where(dest) {
  const s = String(dest ?? '').trim(); if (!s) return null;
  let m = s.match(/^([^\s@:/]+@[^\s:/]+):(?:(\d{1,5}):)?(\S*)$/); if (m) return { kind: 'ssh', host: m[1], port: m[2] || '', folder: m[3], text: s };
  m = s.match(/^([\w.-]+):(\S*)$/); if (m) return { kind: 'rclone', remote: m[1], folder: m[2], text: s };
  throw new Fail('Write it as user@host:/folder for another server, or remote:folder for an rclone remote.');
}
const sshOpts = (dir, port, scp) => ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=20', '-o', 'StrictHostKeyChecking=accept-new', '-o', `UserKnownHostsFile=${path.join(folder(dir), 'known_hosts')}`,
  ...(existsSync(key(dir)) ? ['-i', key(dir), '-o', 'IdentitiesOnly=yes'] : []), ...(port ? [scp ? '-P' : '-p', port] : [])];
const rcloneEnv = dir => { const c = path.join(folder(dir), 'rclone.conf'); return { ...process.env, ...(existsSync(c) ? { RCLONE_CONFIG: c } : {}) }; };
const lastLine = r => { const ls = String(r.stderr || r.stdout || r.error?.message || '').trim().split('\n').map(x => x.trim()).filter(Boolean); return (ls.find(x => /denied|refused|no such|not found|timed out|resolve|host key|failed to/i.test(x)) || ls.pop() || `it stopped with code ${r.status}`).slice(0, 300); };

function copy(dir, file, w) {
  const r = w.kind === 'ssh'
    ? spawnSync('scp', ['-q', ...sshOpts(dir, w.port, true), file, `${w.host}:${w.folder ? w.folder.replace(/\/*$/, '/') : ''}`], { encoding: 'utf8', timeout: 4 * 3600000 })
    : spawnSync('rclone', ['copy', file, `${w.remote}:${w.folder}`], { encoding: 'utf8', timeout: 4 * 3600000, env: rcloneEnv(dir) });
  if (r.error?.code === 'ENOENT') return `${w.kind === 'ssh' ? 'scp' : 'rclone'} is not installed on this server`;
  if (r.status === 0) return ''; const why = lastLine(r);
  return w.kind === 'ssh' && /denied|connection closed/i.test(why) ? `${why}. Is the board's key in ~${w.host.split('@')[0]}/.ssh/authorized_keys there, and does the folder exist?` : why;
}
// Sends one backup, and notes how it went for the Checkup and the sysop's alerts.
export function send(dir, file, dest) {
  const w = where(dest), why = copy(dir, file, w);
  writeFileSync(path.join(dir, 'last-offsite'), JSON.stringify({ at: Date.now(), ok: !why, why, dest: w.text, file: path.basename(file) }));
  if (why) throw new Fail(`The copy did not reach ${w.text}: ${why}`);
}
export const lastOffsite = dir => { try { return JSON.parse(readFileSync(path.join(dir, 'last-offsite'), 'utf8')); } catch { return null; } };

/* ---------- making one ---------- */
// A program did its work only if it started, was not cut short, and ended with nothing to report.
export const fine = r => !r.error && !r.signal && r.status === 0;
// tar also ends with 1 when a file changed or went away while it was being copied, as happens on a board that people are using. The rest is whole.
const moved = r => !r.error && !r.signal && r.status === 1 && String(r.stderr).split('\n').filter(x => x.trim()).every(x => /(changed as we read it|removed before we read it)$/.test(x.trim()));
const tar = (...a) => spawnSync('tar', a, { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' }, maxBuffer: 64 * 1048576 });
// Two boards can have the same name, and one board can change its name, so a board is known by its first account and when that was made.
export const whoIs = file => { let d; try { d = new DatabaseSync(file, { readOnly: true }); const u = d.prepare(`SELECT id,created FROM users WHERE status<>'guest' AND created>0 ORDER BY id LIMIT 1`).get(); return u ? `${u.id}-${u.created}` : ''; } catch { return ''; } finally { d?.close(); } };
const isDir = f => { try { return statSync(f).isDirectory(); } catch { return false; } }, isFile = f => { try { return statSync(f).isFile(); } catch { return false; } };
// What the board knows of its backups, in backups.json: whose each one is, what it covers, and whether it was made here. That is read out of the backup
// itself, never taken from its name or its place, and read again when the file is another one: its size and the checksum at its end say so.
const notes = dir => { try { return JSON.parse(readFileSync(path.join(dir, 'backups.json'), 'utf8')) || {}; } catch { return {}; } }, saveNotes = (dir, l) => { for (const f of Object.keys(l)) if (!existsSync(f)) delete l[f]; try { writeFileSync(path.join(dir, 'backups.json'), JSON.stringify(l)); } catch { /* it is read again next time */ } };
const keyOf = f => { const s = statSync(f), b = Buffer.alloc(8), fd = openSync(f, 'r'); try { readSync(fd, b, 0, 8, Math.max(0, s.size - 8)); } finally { closeSync(fd); } return `${s.size}-${b.toString('hex')}`; };
export function facts(dir, files) {
  const l = notes(dir), out = new Map(), ask = []; for (const f of files.map(f => path.resolve(f))) try { if (firstNow(f) !== 'board.db') { out.set(f, null); continue; } const key = keyOf(f); if (l[f]?.key === key) out.set(f, l[f]); else ask.push([f, key]); } catch { out.set(f, null); }
  if (ask.length) {
    let got = {}; const r = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(import.meta.dirname, 'backup-facts.js')], { input: JSON.stringify(ask.map(x => x[0])), encoding: 'utf8', windowsHide: true, timeout: 600000, maxBuffer: 16 << 20 }); try { got = JSON.parse(r.stdout); } catch { /* then nothing is known of them */ }
    for (const [f, key] of ask) { const g = got[f] || { who: '', what: 'unknown' }, before = l[f]; l[f] = { key, ...g, made: !!before?.mine && !before.key }; out.set(f, l[f]); } // notes from before 2.50.2 say which were made here, but not what was in them
    saveNotes(dir, l);
  } return out;
}
const ours = (dir, me) => ({ add(f, what) { const l = notes(dir); l[f] = { key: keyOf(f), who: me, what, made: true }; saveNotes(dir, l); }, has: f => !!me && facts(dir, [f]).get(path.resolve(f))?.who === me });
export const failed = dir => { try { return JSON.parse(readFileSync(path.join(dir, 'backup-failed'), 'utf8')); } catch { return null; } };
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }; // the server's own date, not London's

// Saves the board to a file, or to a file named for the board and the day when `to` is a folder. Nothing is put in place until it is whole and has been
// opened again, so an older copy under the same name stays until there is a better one. Only then does the board count it, and remove old ones.
export async function make(dir, db, to, { database, keep, say = console.log }) {
  const kind = database ? 'database' : 'board', tmp = path.join(dir, 'tmp', `backup-${process.pid}`); let part = '', tried = !!keep; mkdirSync(tmp, { recursive: true, mode: 0o700 });
  try {
    let out = path.resolve(to); const folder = isDir(out) ? out : null; if (!folder && keep) throw new Fail(`${out} is not a folder, and --keep needs one. ${existsSync(out) ? 'It is a file, which may be a backup: move it somewhere safe first. Then make' : 'Make'} the folder: sudo install -d -o longline -g longline -m 750 ${out}`);
    const into = folder || path.dirname(out); if (!isDir(into)) throw new Fail(`There is no folder ${into}.`); if (!folder && existsSync(out)) { out = realpathSync(out); if (!isFile(out)) throw new Fail(`${out} is not a file.`); } const there = path.dirname(folder ? path.join(folder, 'x') : out);
    try { accessSync(there, constants.W_OK | constants.X_OK); } catch { throw new Fail(`The board's account may not write in ${there}.`); }
    tried = true; for (const f of readdirSync(there)) if (/^\.longline-backup-\w+\.part$/.test(f)) try { if (Date.now() - statSync(path.join(there, f)).mtimeMs > 2 * 864e5) rmSync(path.join(there, f)); } catch { /* somebody else's */ } // left by one that was cut short
    const copy = path.join(tmp, 'board.db'); db.run('VACUUM INTO ?', copy); mark(copy, database ? 'database' : 'full'); const big = !database && copyTo(dir, path.join(tmp, 'assets.db')), me = whoIs(copy), known = ours(dir, me); // the big files of modules stay out of a copy of the database, as other files do
    if (folder) { // named for the board, so that backups of two boards are told apart, and never over one that is another board's
      const board = String(db.get(`SELECT v FROM config WHERE k='board_name'`)?.v || 'Longline BBS').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'longline', base = path.join(folder, `${board}-${kind}-${today()}`);
      for (let n = 1; ; n++) { out = `${base}${n > 1 ? `-${n}` : ''}.tar.gz`; if (!existsSync(out) || await known.has(out)) break; }
    }
    part = path.join(there, `.longline-backup-${randomBytes(8).toString('hex')}.part`); closeSync(openSync(part, 'wx', 0o600)); // only the board's account may read it
    const extra = PARTS.filter(x => !x.endsWith('.db') && (x !== 'files' || !database) && existsSync(path.join(dir, x)));
    if (OWN) await pack(part, [{ base: tmp, names: ['board.db', ...(big ? ['assets.db'] : [])] }, { base: dir, names: extra }]);
    const r = OWN ? { status: 0 } : tar('-czf', part, '-C', tmp, 'board.db', ...(big ? ['assets.db'] : []), ...(extra.length ? ['-C', dir, ...extra] : []));
    if (!fine(r) && !moved(r)) throw new Fail(r.error?.code === 'ENOENT' ? 'The tar program is not installed, so there is no backup.' : `tar could not write the backup: ${r.signal ? `it was stopped by ${r.signal}` : lastLine(r)}`);
    // Opened again from the start to the end, and the database in it looked through.
    rmSync(copy); const x = OWN ? await topsOf(part).then(() => unpack(part, tmp, 'board.db')).then(() => ({ status: 0 }), () => ({ status: 1 })) : tar('-xzf', part, '-C', tmp, 'board.db'); let whole = false; if (fine(x)) try { const d = new DatabaseSync(copy, { readOnly: true }); whole = d.prepare('PRAGMA quick_check').get().quick_check === 'ok' && d.prepare('SELECT COUNT(*) n FROM users').get().n >= 0; d.close(); } catch { /* not whole */ }
    if (!whole) throw new Fail('The backup could not be read back, so it was not kept.');
    chmodSync(part, 0o600); let fd = openSync(part, WIN ? 'r+' : 'r'); fsyncSync(fd); closeSync(fd); move(part, out); part = ''; try { fd = openSync(there, 'r'); fsyncSync(fd); closeSync(fd); } catch { /* not every disk can */ }
    known.add(out, database ? 'database' : 'full'); say(`Saved ${out}`); const at = String(Date.now()); writeFileSync(path.join(dir, 'last-backup'), at); if (!database) writeFileSync(path.join(dir, 'last-full-backup'), at); rmSync(path.join(dir, 'backup-failed'), { force: true });
    if (folder && keep) { // oldest first, whatever the board was called then, and no other board's
      const named = new RegExp(`^[a-z0-9-]+-${kind}-(\\d{4}-\\d\\d-\\d\\d)(?:-\\d+)?\\.tar\\.gz$`), l = []; for (const f of readdirSync(folder).filter(f => named.test(f)).map(f => path.join(folder, f))) if (isFile(f) && await known.has(f)) l.push(f); const old = l.map(f => ({ f, day: path.basename(f).match(named)[1], at: statSync(f).mtimeMs })).sort((a, b) => a.day.localeCompare(b.day) || a.at - b.at);
      for (const { f } of old.slice(0, -keep)) rmSync(f); saveNotes(dir, notes(dir));
    }
    return out;
  } catch (e) { if (part) rmSync(part, { force: true }); if (tried) try { writeFileSync(path.join(dir, 'backup-failed'), JSON.stringify({ at: Date.now(), why: String(e.message).split('\n')[0].slice(0, 300) })); } catch { /* the message on the screen has to do */ } throw e; }
  finally { clear(tmp); }
}

const owner = dir => { const s = statSync(dir); return `${s.uid}:${s.gid}`; };
const giveBack = (dir, ...files) => { if (process.getuid?.() === 0 && files.length) spawnSync('chown', ['-R', owner(dir), ...files]); };

// `longline offsite DEST`: makes the board a key, says where to put it, and tries a small file.
export async function setUp(dir, dest, ask) {
  const w = where(dest); if (!w) throw new Fail('Say where: longline offsite user@host:/folder, or longline offsite remote:folder for rclone.');
  mkdirSync(folder(dir), { recursive: true, mode: 0o700 }); chmodSync(folder(dir), 0o700);
  if (w.kind === 'ssh') {
    if (spawnSync('sh', ['-c', 'command -v scp && command -v ssh-keygen'], { stdio: 'ignore' }).status) throw new Fail('This server needs the OpenSSH client first: apt install openssh-client');
    if (!existsSync(key(dir))) { const r = spawnSync('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', `longline backups from ${os.hostname()}`, '-f', key(dir)], { encoding: 'utf8' }); if (!fine(r)) throw new Fail(`ssh-keygen: ${lastLine(r)}`); }
    console.log(`\nThe board has its own key for this. On ${w.host.split('@')[1]}, add this line to the end of\n~${w.host.split('@')[0]}/.ssh/authorized_keys:\n\n${readFileSync(key(dir) + '.pub', 'utf8').trim()}\n`);
    console.log(`Make the folder too, if it is not there yet: ${w.folder || '(the home folder)'}`);
    if (process.stdin.isTTY) await ask('Press Enter when that is done. ');
  } else {
    const conf = path.join(folder(dir), 'rclone.conf'), remotes = c => { const r = spawnSync('rclone', ['listremotes'], { encoding: 'utf8', env: { ...process.env, RCLONE_CONFIG: c } }); if (r.error?.code === 'ENOENT') throw new Fail('rclone is not installed. Run: apt install rclone, then: rclone config'); return r.stdout.split('\n'); };
    if (!existsSync(conf) || !remotes(conf).includes(w.remote + ':')) {
      // rclone config writes to the account that ran it, which the board cannot read. Take a copy for the board.
      const mine = spawnSync('rclone', ['config', 'file'], { encoding: 'utf8' }).stdout?.trim().split('\n').pop();
      if (!mine || !existsSync(mine) || !remotes(mine).includes(w.remote + ':')) throw new Fail(`rclone has no remote called ${w.remote}. Make one first with: rclone config`);
      copyFileSync(mine, conf); chmodSync(conf, 0o600); console.log(`Copied the rclone settings to ${conf}, where the board can read them.`);
    }
  }
  const test = path.join(folder(dir), 'longline-test.txt'); writeFileSync(test, `A test from Longline BBS on ${os.hostname()}, ${new Date().toISOString()}. It can be deleted.\n`);
  const why = copy(dir, test, w); rmSync(test, { force: true }); giveBack(dir, folder(dir));
  if (why) throw new Fail(`A test file did not reach ${w.text}: ${why}`);
  console.log(`A test file reached ${w.text} (longline-test.txt, which can be deleted).`);
}

// Is the board running here, and if so, can we stop it and start it again ourselves?
// On Windows, Longline.exe looks after the service, where the board was installed as one.
const SERVICE = WIN && process.env.LONGLINE_SERVICE, ask_ = what => spawnSync(SERVICE, ['/' + what], { stdio: 'ignore', timeout: 90000 }).status === 0;
const systemd = () => process.getuid?.() === 0 && existsSync('/run/systemd/system');
const active = () => SERVICE ? ask_('running') : systemd() && spawnSync('systemctl', ['is-active', '--quiet', 'longline'], { stdio: 'ignore' }).status === 0;

// `longline restore FILE`: the board as it was in the backup. What is there now goes into a folder beside it, not away.
export async function restore(dir, file, { running, say = console.log, quiet = false }) {
  file = path.resolve(String(file || '')); if (!existsSync(file)) throw new Fail(`There is no file ${file}.`);
  const list = OWN ? null : spawnSync('tar', ['-tzf', file], { encoding: 'utf8', maxBuffer: 256 * 1048576 }); if (list && !fine(list)) throw new Fail('That is not a Longline backup: tar cannot read it.');
  const tops = OWN ? await topsOf(file).catch(e => { if (e instanceof Damaged) throw new Fail(`That is not a Longline backup. ${e.message}`); throw e; }) : new Set(list.stdout.split('\n').filter(Boolean).map(x => x.replace(/^\.\//, '').split('/')[0])); if (!tops.has('board.db')) throw new Fail('That is not a Longline backup: there is no board.db in it.');
  const odd = [...tops].filter(x => !PARTS.includes(x)); if (odd.length) throw new Fail(`That is not a Longline backup: it also holds ${odd.slice(0, 3).join(', ')}.`);
  // Nothing is touched until this has the folder to itself. The board answering is one sign that it runs. Not answering proves nothing: the lock does.
  const RUNS = WIN ? 'The board is running. Close the Longline window first.' : 'The board is running. Stop it first, for example: sudo systemctl stop longline'; let odds = [], unsaid = [], covers = new Set(); let stopped = false, free = null;
  const take = async wait => { try { free = await hold(dir, wait); } catch (e) { throw new Fail(`This folder cannot be locked, so there is no way to be sure that no board is using it. Nothing was changed. (${e.message})`); } if (free && inUse(dir)) { free(); free = null; } return !!free; };
  const busy = await running() || !await take(1000); if (busy && !active()) throw new Fail(RUNS);
  const d = new Date(), day = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace(/[:T]/g, '-'), taken = n => existsSync(path.join(dir, `before-restore-${n}`)); let stamp = day; for (let n = 2; taken(stamp); n++) stamp = `${day}-${n}`; const tmp = path.join(dir, `restoring-${stamp}`), keep = path.join(dir, `before-restore-${stamp}`);
  try {
    if (busy) { say('Stopping the board.'); stopped = true; if (SERVICE) ask_('stop'); else spawnSync('systemctl', ['stop', 'longline'], { stdio: 'inherit' }); if (!await take(15000)) throw new Fail('The board did not stop. Nothing was changed.'); }
    mkdirSync(tmp, { recursive: true }); if (OWN) odds = await unpack(file, tmp); const x = OWN ? { status: 0 } : spawnSync('tar', ['-xzf', file, '--no-same-owner', '-C', tmp], { encoding: 'utf8' }); if (!fine(x)) throw new Fail(`tar could not unpack it: ${lastLine(x)}`);
    let v; try { const d = new DatabaseSync(path.join(tmp, 'board.db'), { readOnly: true }); v = d.prepare('PRAGMA user_version').get().user_version; d.prepare('SELECT COUNT(*) n FROM users').get(); d.close(); } catch { throw new Fail('The database in that backup is damaged.'); }
    if (v > schemaVersion()) throw new Fail('That backup comes from a newer version of Longline BBS. Install that version first, then restore it.');
    const says = marked(path.join(tmp, 'board.db')); covers = new Set(says?.covers); mark(path.join(tmp, 'board.db'), ''); if (quiet) hush(path.join(tmp, 'board.db')); if (!says) unsaid = PARTS.filter(p => p !== 'board.db' && p !== 'files' && p !== 'assets.db' && !tops.has(p) && existsSync(path.join(dir, p))); mkdirSync(keep, { mode: 0o750 }); const moved = [], put = [];
    try { for (const p of [...PARTS.filter(p => tops.has(p) || covers.has(p)), 'board.db-wal', 'board.db-shm', ...(tops.has('assets.db') || covers.has('assets.db') ? ['assets.db-wal', 'assets.db-shm'] : [])]) if (existsSync(path.join(dir, p))) { move(path.join(dir, p), path.join(keep, p)); moved.push(p); }
      for (const p of tops) { move(path.join(tmp, p), path.join(dir, p)); put.push(p); }
    } catch (e) { for (const p of put) rmSync(path.join(dir, p), { recursive: true, force: true }); for (const p of moved) move(path.join(keep, p), path.join(dir, p)); rmSync(keep, { recursive: true, force: true }); throw new Fail(`Nothing was changed, because ${e.message}`); }
    giveBack(dir, ...[...tops].map(p => path.join(dir, p)), keep);
  } finally { clear(tmp); free?.(); if (stopped) { say('Starting the board.'); if (SERVICE) { if (!ask_('start')) say('It did not start. Right-click the Longline icon beside the clock, and choose Start the board.'); } else spawnSync('systemctl', ['start', 'longline'], { stdio: 'inherit' }); } }
  if (!readdirSync(keep).length) { rmSync(keep, { recursive: true }); say(`The board from ${path.basename(file)} is here.`); } else say(`The board is back as it was in ${path.basename(file)}.${tops.has('files') || covers.has('files') ? '' : ' That backup holds no uploaded files or videos, so the ones here now were left as they are.'}\nThe board as it was a moment ago is in ${keep}. Check recent messages, attachments, videos, modules and games, and keep that folder until you finish these checks.`);
  if (unsaid.length) say(`That backup is from an older version of Longline, which did not write down what it covers. These are not in it, and were left as they are: ${unsaid.join(', ')}.`);
  if (odds.length) say(`${odds.length === 1 ? 'One file was' : `${odds.length} files were`} left out, because Windows cannot have ${odds.length === 1 ? 'it' : 'them'}: ${odds.slice(0, 5).join(', ')}${odds.length > 5 ? ' and more' : ''}`);
}

/* ---------- a copy of a board that goes on running somewhere else ---------- */
// Two boards that say they are the same one would take each other's mail from the networks, and write to the members twice. So a copy that is only for trying
// out leaves the networks, writes to nobody and has an address of its own. All of it can be turned on again in the Console.
const HUSHED = ['notices', 'cosysop', 'longnet', 'qwknet', 'ftnet', 'ftnet2', 'ftnet3', 'ftnet4'];
export function hush(file) {
  const d = new DatabaseSync(file); try {
    d.exec('BEGIN'); const has = t => !!d.prepare(`SELECT 1 FROM sqlite_master WHERE type='table' AND name=?`).get(t);
    if (has('modules')) for (const id of HUSHED) d.prepare('INSERT INTO modules(id,enabled) VALUES(?,0) ON CONFLICT(id) DO UPDATE SET enabled=0').run(id);
    if (has('modconf')) d.exec(`DELETE FROM modconf WHERE module='mail' AND k IN ('relay','domain')`); if (has('config')) d.exec(`DELETE FROM config WHERE k IN ('public_url','backup_to','mail_relay','mail_domain')`); for (const t of ['pushes', 'waiting']) if (has(t)) d.exec(`DELETE FROM ${t}`); d.exec('COMMIT');
  } finally { d.close(); }
}
// Whether a file looks like a backup at all, before anything is asked about it.
export const isBackup = async file => { try { return await first(file) === 'board.db'; } catch { return false; } };
// What a backup covers, by its own record: full, database, or unknown for one from before 2.50. '' is no backup.
export const scope = (dir, file) => facts(dir, [file]).get(path.resolve(file))?.what || '';
// Whether this board made that backup itself. The same people can be in a copy of the board on another computer, so whose it is does not say enough.
export const madeHere = (dir, file) => { const x = facts(dir, [file]).get(path.resolve(file)), me = whoIs(path.join(dir, 'board.db')); return !!x?.made && !!me && x.who === me; };
