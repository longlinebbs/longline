// Copies of the board on another machine, and putting a backup back.
// Another machine is either an SSH account (user@host:/folder), reached with a key of the board's own,
// or an rclone remote (name:folder), which can be Google Drive, Dropbox, S3 and many more.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync, copyFileSync, chmodSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Fail } from './core.js';
import { schemaVersion } from './db.js';
import { hold, inUse } from './lock.js';

// What a backup holds, besides board.db. A database-only backup leaves out files.
export const PARTS = ['board.db', 'files', 'modules', 'ashreach', 'ssh', 'dos', 'doors'];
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

const owner = dir => { const s = statSync(dir); return `${s.uid}:${s.gid}`; };
const giveBack = (dir, ...files) => { if (process.getuid?.() === 0 && files.length) spawnSync('chown', ['-R', owner(dir), ...files]); };

// `longline offsite DEST`: makes the board a key, says where to put it, and tries a small file.
export async function setUp(dir, dest, ask) {
  const w = where(dest); if (!w) throw new Fail('Say where: longline offsite user@host:/folder, or longline offsite remote:folder for rclone.');
  mkdirSync(folder(dir), { recursive: true, mode: 0o700 }); chmodSync(folder(dir), 0o700);
  if (w.kind === 'ssh') {
    if (spawnSync('sh', ['-c', 'command -v scp && command -v ssh-keygen'], { stdio: 'ignore' }).status) throw new Fail('This server needs the OpenSSH client first: apt install openssh-client');
    if (!existsSync(key(dir))) { const r = spawnSync('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', `longline backups from ${os.hostname()}`, '-f', key(dir)], { encoding: 'utf8' }); if (r.status) throw new Fail(`ssh-keygen: ${lastLine(r)}`); }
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
const systemd = () => process.getuid?.() === 0 && existsSync('/run/systemd/system');
const active = () => systemd() && spawnSync('systemctl', ['is-active', '--quiet', 'longline'], { stdio: 'ignore' }).status === 0;

// `longline restore FILE`: the board as it was in the backup. What is there now goes into a folder beside it, not away.
export async function restore(dir, file, { running, say = console.log }) {
  file = path.resolve(String(file || '')); if (!existsSync(file)) throw new Fail(`There is no file ${file}.`);
  const list = spawnSync('tar', ['-tzf', file], { encoding: 'utf8', maxBuffer: 256 * 1048576 }); if (list.status) throw new Fail('That is not a Longline backup: tar cannot read it.');
  const tops = new Set(list.stdout.split('\n').filter(Boolean).map(x => x.replace(/^\.\//, '').split('/')[0])); if (!tops.has('board.db')) throw new Fail('That is not a Longline backup: there is no board.db in it.');
  const odd = [...tops].filter(x => !PARTS.includes(x)); if (odd.length) throw new Fail(`That is not a Longline backup: it also holds ${odd.slice(0, 3).join(', ')}.`);
  // Nothing is touched until this has the folder to itself. The board answering is one sign that it runs. Not answering proves nothing: the lock does.
  const RUNS = 'The board is running. Stop it first, for example: sudo systemctl stop longline'; let stopped = false, free = null;
  const take = async wait => { try { free = await hold(dir, wait); } catch (e) { throw new Fail(`This folder cannot be locked, so there is no way to be sure that no board is using it. Nothing was changed. (${e.message})`); } if (free && inUse(dir)) { free(); free = null; } return !!free; };
  const busy = await running() || !await take(1000); if (busy && !active()) throw new Fail(RUNS);
  const d = new Date(), stamp = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace(/[:T]/g, '-'), tmp = path.join(dir, `restoring-${stamp}`), keep = path.join(dir, `before-restore-${stamp}`);
  try {
    if (busy) { say('Stopping the board.'); stopped = true; spawnSync('systemctl', ['stop', 'longline'], { stdio: 'inherit' }); if (!await take(15000)) throw new Fail('The board did not stop. Nothing was changed.'); }
    mkdirSync(tmp, { recursive: true }); const x = spawnSync('tar', ['-xzf', file, '--no-same-owner', '-C', tmp], { encoding: 'utf8' }); if (x.status) throw new Fail(`tar could not unpack it: ${lastLine(x)}`);
    let v; try { const d = new DatabaseSync(path.join(tmp, 'board.db'), { readOnly: true }); v = d.prepare('PRAGMA user_version').get().user_version; d.prepare('SELECT COUNT(*) n FROM users').get(); d.close(); } catch { throw new Fail('The database in that backup is damaged.'); }
    if (v > schemaVersion()) throw new Fail('That backup comes from a newer version of Longline BBS. Install that version first, then restore it.');
    mkdirSync(keep, { mode: 0o750 }); const moved = [], put = [];
    try { for (const p of [...PARTS.filter(p => tops.has(p)), 'board.db-wal', 'board.db-shm']) if (existsSync(path.join(dir, p))) { renameSync(path.join(dir, p), path.join(keep, p)); moved.push(p); }
      for (const p of tops) { renameSync(path.join(tmp, p), path.join(dir, p)); put.push(p); }
    } catch (e) { for (const p of put) rmSync(path.join(dir, p), { recursive: true, force: true }); for (const p of moved) renameSync(path.join(keep, p), path.join(dir, p)); rmSync(keep, { recursive: true, force: true }); throw new Fail(`Nothing was changed, because ${e.message}`); }
    giveBack(dir, ...[...tops].map(p => path.join(dir, p)), keep);
  } finally { rmSync(tmp, { recursive: true, force: true }); free?.(); if (stopped) { say('Starting the board.'); spawnSync('systemctl', ['start', 'longline'], { stdio: 'inherit' }); } }
  say(`The board is back as it was in ${path.basename(file)}.${tops.has('files') ? '' : ' That backup holds no uploaded files or videos, so the ones here now were left as they are.'}\nThe board as it was a moment ago is in ${keep}. Delete that folder once you are happy.`);
}
