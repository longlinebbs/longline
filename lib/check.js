// Is this board ready for strangers? The same answers for `longline check` and the Console.
import { fingerprint } from './term/ssh.js';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { all, dataDir, get } from './db.js';
import { cfg, CONFIG, guestsOpen, hasKey, isLocal, signupQuestion, splitKeys } from './core.js';
import { modules, setting } from './modules.js';
import { free } from './uploads.js';
import { listen } from './listen.js';
import { failed, lastOffsite } from './backup.js';
import { say, WIN } from './platform.js';
import { dosbox, folderOf } from './dosbox.js';

export { listen };
const size = n => n > 1e9 ? `${(n / 1073741824).toFixed(1)} GB` : `${Math.round(n / 1048576)} MB`;
let seen = { at: 0, ok: false }, dosSeen = { at: 0, ok: false }; const ffmpeg = () => { if (Date.now() - seen.at > 6e5) seen = { at: Date.now(), ok: spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0 }; return seen.ok; };
const noted = f => { try { return Number(readFileSync(path.join(dataDir, f), 'utf8')) || 0; } catch { return 0; } };
export const lastBackup = () => noted('last-backup');

// Each answer is [level, what is so, what to do]. Levels: bad must be fixed, warn is worth a look, ok is fine.
export function check() {
  const out = [], add = (level, what, fix = '', go = '') => out.push({ level, what, fix: say(fix), go }), box = k => `“${CONFIG[k][1]}”`, at = k => '#/admin/settings/' + k, // `go` is where the Console links to
     here = listen.http, open = here && !isLocal(here[1]), url = cfg('public_url'), https = /^https:/.test(url);
  if (process.getuid?.() === 0) add('bad', 'The board is running as root.', 'Run it from its own account. install.sh sets one up.');
  const bosses = all(`SELECT name,keys,class,totp FROM users WHERE status='active'`).filter(u => hasKey({ ...u, keyset: new Set(splitKeys(u.keys)) }, 'SYSOP')); if (!bosses.length) add('bad', 'Nobody is the sysop yet.', 'Run: longline setup');
  add('ok', `The server's clock says ${new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })}. Dates in the terminal follow it.`);
  if (here) {
    if (open && !listen.cert && !listen.proxy) add(WIN && !/^(1|yes|on)$/i.test(process.env.LONGLINE_OPEN || '') ? 'warn' : 'bad', 'Passwords cross the network unencrypted.', WIN ? 'That is fine at home. For the Internet, get a name and HTTPS in the control panel, under Name.' : 'Put HTTPS in front: sudo ./install.sh --domain your.domain. See docs/PUBLIC.md.');
    else if (open && listen.proxy) add('warn', `The board also answers on ${here[1]}:${here[0]} without HTTPS.`, 'In /etc/longline.conf, set LONGLINE_HTTP=127.0.0.1:8023, unless the proxy is on another machine.');
    else if (!open && https && !listen.proxy && !listen.cert) add('bad', 'The board does not know a proxy is in front of it.', 'Set LONGLINE_TRUST_PROXY=1. Without it, every member seems to come from one address.');
    else add('ok', listen.cert || listen.proxy ? 'Connections are encrypted.' : 'Only this machine can reach the board.');
  }
  if (!https || /\/\/(localhost|127\.|\[::1)/.test(url)) add(open || listen.proxy || listen.cert ? 'warn' : 'ok', `The board's web address is set to ${url}.`, `In the Console, under Settings, fill in ${box('public_url')}.`, at('public_url')); else add('ok', `The board's web address is ${url}.`);
  for (const [what, k, port, why] of listen.busy || []) add('bad', `${what} is off, because ${why}.`, `Another program on this machine has it. Choose another port in /etc/longline.conf, such as LONGLINE_${k.toUpperCase()}=127.0.0.1:${port + 2}, then run: sudo systemctl restart longline`);
  if (listen.ssh) add('ok', `SSH answers on port ${listen.ssh[0]}${isLocal(listen.ssh[1]) ? ', on this machine only' : ', and is encrypted'}.${fingerprint() ? ` Its fingerprint is ${fingerprint()}.` : ''}`); else if (!listen.busy?.some(b => b[1] === 'ssh')) add('ok', 'SSH is off.');
  if (listen.telnet) add(isLocal(listen.telnet[1]) ? 'ok' : 'warn', isLocal(listen.telnet[1]) ? 'Telnet answers on this machine only.' : 'Telnet is on. It has no encryption, so a password typed over it can be read on the way.', isLocal(listen.telnet[1]) ? '' : 'Sign in as sysop through the browser, not over Telnet. SSH shows the same screens with encryption. If nobody uses Telnet, set LONGLINE_TELNET=off in /etc/longline.conf.'); else add('ok', 'Telnet is off.');
  const plain = bosses.filter(u => !u.totp); if (plain.length) add('warn', `${plain.map(u => u.name).join(', ')} can be signed in to with a password alone.`, 'Turn on two-step sign-in under Your account. A sysop can do anything here.', '#/account'); else if (bosses.length) add('ok', 'Every sysop uses two-step sign-in.');
  if (cfg('signup') === 'open' && !signupQuestion()) add('warn', 'Anyone may join at once, with no question asked.', `That suits many boards. If spam arrives, change ${box('signup')} or fill in ${box('signup_question')}, in the Console under Settings.`, at('signup')); else add('ok', cfg('signup') === 'closed' ? 'New members may not join.' : cfg('signup') === 'approval' ? 'You approve new members.' : 'New members answer a question.');
  try { modules.get('notices')?.enabled ? modules.get('notices').x.checkup(add) : add('ok', 'E-mail and notices are turned off.'); } catch (e) { add('bad', `E-mail and notices: ${e.message}`); }
  try { const co = modules.get('cosysop'); if (co?.enabled) co.x.checkup(add); } catch (e) { add('bad', `Co-sysop: ${e.message}`); }
  if (!cfg('contact')) add('warn', 'People who are not signed in have no way to reach you.', `In the Console, under Settings, fill in ${box('contact')}.`, at('contact')); else add('ok', 'Your contact address is shown.');
  if (modules.get('pages')?.enabled) for (const [k, n] of [['rules', 'house rules'], ['privacy', 'a privacy note']]) if (!get('SELECT 1 FROM pages WHERE slug=?', setting('pages', k))) add('warn', `New members are not shown ${n}.`, 'Choose a page in the Console, under Modules, Information.', '#/admin/modules/pages');
  if (cfg('guests') && !guestsOpen()) add('ok', 'Nobody may log in as a guest, because new members cannot join straight away.'); else if (guestsOpen()) add('ok', 'Anyone may log in as a guest. Guests cannot post, chat, vote or download.');
  if (modules.get('forums')?.enabled && get('SELECT COUNT(*) n FROM (SELECT 1 FROM threads LIMIT 3)').n < 3) add('warn', 'The forums are nearly empty.', 'Visitors stay longer when there is something to answer. First posts and a poll are written for you to change and post.', '#/admin/starter');
  const b = lastBackup(), days = Math.floor((Date.now() - b) / 864e5); if (!b) add('warn', 'This board has never been backed up.', WIN ? say('Run: sudo longline backup').replace(/^Run: (.)/, (_, c) => c.toUpperCase()) + '.' : 'Run: longline backup /some/folder/board.tar.gz'); else if (days > 8) add('warn', `The last backup is ${days} days old.`, WIN ? 'One is made every day while the board runs. The file longline.log, in the logs folder, may say why it was not.' : 'Check the backup timer: systemctl status longline-backup.timer'); else add('ok', `Last backup: ${days ? `${days} day${days > 1 ? 's' : ''} ago` : 'today'}.`);
  const bad = failed(dataDir); if (bad && bad.at > b) add('bad', `The last backup failed: ${bad.why}`, 'Mend that, then run: sudo longline backup');
  if (get(`SELECT 1 FROM uploads WHERE kind<>''`)) { const all = noted('last-full-backup'), n = Math.floor((Date.now() - all) / 864e5); if (all && n <= 31) add('ok', `Last backup with the uploaded files and videos: ${n ? `${n} day${n > 1 ? 's' : ''} ago` : 'today'}.`); else add('warn', all ? `The last backup with the uploaded files and videos is ${n} days old.` : 'No backup has the uploaded files and videos in it yet.', 'The nightly one leaves them out. Run: sudo longline backup'); }
  const o = lastOffsite(dataDir), to = cfg('backup_to'), odays = o ? Math.floor((Date.now() - o.at) / 864e5) : 0;
  if (WIN) add('ok', 'Backups are on the same PC as the board. Copy the folder “backups” to another disk or a USB stick now and then.');
  else if (!to) add('warn', 'Backups stay on this server. If it is lost, so are they.', 'Send them somewhere else too: sudo longline offsite user@host:/folder. See docs/INSTALL.md, under Backups.', at('backup_to'));
  else if (!o || o.dest !== to) add('warn', `No backup has been sent to ${to} yet.`, 'It goes with the next nightly backup. To test it now: sudo longline offsite');
  else if (!o.ok) add('bad', `The last backup did not reach ${to}: ${o.why}`, 'Test it with: sudo longline offsite');
  else if (odays > 8) add('warn', `The last backup sent to ${to} is ${odays} days old.`, 'Check the backup timer: systemctl status longline-backup.timer');
  else add('ok', `Backups are also sent to ${to}, the last ${odays ? `${odays} day${odays > 1 ? 's' : ''} ago` : 'today'}.`);
  const f = free(); if (f < cfg('reserve_mb') * 1048576) add('bad', `Only ${size(f)} of disk is free, so the board is refusing files.`, `Free some space, or lower ${box('reserve_mb')} in the Console, under Settings.`, at('reserve_mb')); else if (f < 5 * 1073741824) add('warn', `${size(f)} of disk is free.`, 'Video and music fill disks. Lower the limits under Modules, Videos and Music, or turn them off.', '#/admin/modules/videos'); else add('ok', `${size(f)} of disk is free.`);
  if (modules.get('videos')?.enabled && !ffmpeg()) add('warn', 'ffmpeg is missing, so only MP4 and WebM videos can be added.', 'Install it, or turn off Videos under Modules.');
  // Until 2.27.1, converting stopped where a file reached the largest size allowed, and what came after was lost.
  for (const [id, table, what] of [['videos', 'videos', 'video'], ['music', 'songs', 'song']]) try { const max = modules.get(id) && setting(id, 'max_mb') * 1048576, l = max ? all(`SELECT id,title,who FROM ${table} WHERE status='ready' AND size>=? AND size<? ORDER BY id LIMIT 20`, max, max * 1.02 + 65536) : []; if (l.length) add('warn', `${l.length === 1 ? `One ${what} is` : `${l.length} ${what}s are`} exactly as large as the board allows, so the end may be missing: ${l.map(x => `number ${x.id}`).join(', ')}.`, 'Look at how each one ends. If something is missing, remove it and add it again. This version keeps all of it.'); } catch { /* the board has no such table yet */ }
  if (modules.get('music')?.enabled && !ffmpeg()) add('warn', 'ffmpeg is missing, so songs are kept just as they arrive, and only MP3, M4A, OGG, FLAC and WAV can be added.', 'Install it, or turn off Music under Modules.');
  if (!WIN) try { if (statSync(dataDir).mode & 0o007) add('warn', 'Other accounts on this machine can look into the data folder.', `Run: chmod 750 ${dataDir}`); } catch { /* not ours to ask */ }
  for (const m of modules.values()) if (m.error) add('bad', `${m.name} did not load: ${m.error}`, 'See the log. Remove or mend the module.'); else if (m.note && m.enabled) add('warn', `${m.name} may not suit this version of the board.`, m.note, '#/admin/modules/' + m.id);
  if (get(`SELECT 1 FROM doors WHERE enabled=1 AND runs='DOS'`)) { if (WIN || Date.now() - dosSeen.at > 6e5) dosSeen = { at: Date.now(), ok: !!dosbox() }; if (!dosSeen.ok) add('bad', 'A DOS door is on, and DOSBox-X, which runs it, is not installed.', WIN ? 'Open the control panel of Longline, choose Doors, and choose Get DOSBox-X.' : 'Run: sudo apt install dosbox-x', '#/admin/doors'); }
  if (WIN) for (const d of all(`SELECT name FROM doors WHERE enabled=1 AND runs<>'DOS'`)) add('bad', `${d.name} is a Linux program, which does not run on Windows.`, 'Turn it off under Doors.', '#/admin/doors');
  // A door's own files are backed up only in the dos and doors folders. DOS doors always keep files; a Linux door's folder counts if the board can write there.
  for (const d of all(`SELECT name, runs, cwd FROM doors WHERE enabled=1 AND cwd<>''`)) { const f = folderOf(dataDir, d.cwd), inside = x => f === x || f.startsWith(x + path.sep), kept = inside(path.join(dataDir, 'dos')) || inside(path.join(dataDir, 'doors')); if (!kept && (d.runs === 'DOS' || inside(path.resolve(dataDir)))) add('warn', `${d.name} keeps its files in ${d.cwd}, which backups leave out.`, `Move its folder into ${path.join(dataDir, d.runs === 'DOS' ? 'dos' : 'doors')}, and change its Folder to match.`, '#/admin/doors'); }
  if (!WIN && get('SELECT 1 FROM doors WHERE enabled=1')) add(existsSync('/run/systemd/system') ? 'ok' : 'warn', 'Doors are open. They run as the board\'s own account.', existsSync('/run/systemd/system') ? '' : 'Offer only programs you trust.');
  const rank = { bad: 0, warn: 1, ok: 2 }; return out.sort((x, y) => rank[x.level] - rank[y.level]);
}
