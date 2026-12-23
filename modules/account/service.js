// The member's own account: settings, password, two-step sign-in, other devices.
import { all, run } from '../../lib/db.js';
import { bus, FORMER, audit, authenticate, cfg as board, checkNewPass, classOf, endOtherSessions, exempt, Fail, hashPass, int, limit, me, need, newTotp, now, refreshUser, saveUser, sha, str, text, totpOk, broadcast, linesOf, hasKey, isGuest, removeUser, userByName, whoChanged } from '../../lib/core.js';
import { allowed, setting } from '../../lib/modules.js';
import * as mail from '../mail/service.js';
const cfg = k => setting('account', k);

const SETTINGS = { theme: v => ['auto', 'light', 'dark'].includes(v) ? v : 'auto', signature: v => text(v, cfg('signature')), unlisted: Boolean, hidden: Boolean, nodoing: Boolean, nopage: Boolean, sounds: Boolean, speed: v => int(v), ignore: v => [].concat(v || []).map(x => str(x, 24)).filter(Boolean).slice(0, 100) };
export function saveSettings(l, a) { const u = l.user; for (const k of Object.keys(SETTINGS)) if (k in a) { if (k === 'hidden' && a[k]) need(l.can('HIDE'), 'You need the HIDE key to hide from the list of people online.', 403); u.settings[k] = SETTINGS[k](a[k]); } saveUser(u, ['settings']); if ('hidden' in a || 'nodoing' in a) whoChanged(); return me(u); }
const label = () => board('board_name').slice(0, 40).replace(/:/g, ' ');
const confirm = async (l, pass) => { try { await authenticate(l.user.name, pass, null, l.ip); } catch (e) { if (e.code !== 428) throw e.code === 401 ? new Fail('That is not your current password.', 401) : e; } };
export async function changePass(l, { old, pass }) { checkNewPass(pass); await confirm(l, old); run('UPDATE users SET pass=? WHERE id=?', await hashPass(pass), l.user.id); endOtherSessions(l.user.id, l); refreshUser(l.user.id); audit(l.user.name, 'Password changed'); bus.emit('pass-changed', l.user.id); }
export async function totpStart(l, { pass }) { need(cfg('totp'), 'Two-step sign-in is not offered on this board.', 403); await confirm(l, pass); l.pendingTotp = newTotp(); return { secret: l.pendingTotp, uri: `otpauth://totp/${encodeURIComponent(label() + ':' + l.user.name)}?secret=${l.pendingTotp}&issuer=${encodeURIComponent(label())}` }; }
export function totpFinish(l, { code }) { need(l.pendingTotp, 'Start again.'); limit('totp:' + l.user.id, 8, 300000); need(totpOk(l.user.id, l.pendingTotp, code), 'That code does not match. Check the clock on your phone and try the next one.'); run('UPDATE users SET totp=? WHERE id=?', l.pendingTotp, l.user.id); l.pendingTotp = null; refreshUser(l.user.id); audit(l.user.name, 'Two-step sign-in on'); }
export async function totpOff(l, { pass }) { await confirm(l, pass); run(`UPDATE users SET totp='' WHERE id=?`, l.user.id); refreshUser(l.user.id); audit(l.user.name, 'Two-step sign-in off'); }
export const account = l => { l.at('Account'); const c = classOf(l.user); return { ...me(l.user), descr: c.descr, unlimited: exempt(l.user), class_until: l.user.class_until, registry: allowed(l, 'registry'), offer_totp: cfg('totp'), signature: cfg('signature'), address: allowed(l, 'mail') && setting('mail', 'domain') ? mail.address(l.user) : '', sessions: all('SELECT created,ip,ua,hash FROM sessions WHERE uid=? AND expires>? ORDER BY created DESC LIMIT 20', l.user.id, now()).map(s => ({ created: s.created, ip: s.ip, ua: s.ua, current: !!l.session && s.hash === sha(l.session) })) }; };
const sysops = () => all(`SELECT id,keys,class FROM users WHERE status='active'`).filter(u => hasKey({ ...u, keyset: new Set(String(u.keys).toUpperCase().split(/[\s,]+/)) }, 'SYSOP'));
export async function close(l, { pass }) {
  await confirm(l, pass); const u = l.user; need(!hasKey(u, 'SYSOP') || sysops().some(x => x.id !== u.id), 'You are the only sysop. Give someone else the SYSOP key first.');
  audit(u.name, 'Closed their own account'); removeUser(u.id, 'Your account is closed. Thank you for visiting.');
}
// Everything the board holds about one member, for them to keep.
export function mydata(u) {
  limit('mydata:' + u.id, 5, 3600000, 'You have downloaded this a lot. Try again in an hour.'); const q = (sql, ...p) => all(sql + ' LIMIT 20000', ...p), when = rows => rows.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, ['at', 'created', 'expires', 'read_at', 'last_call', 'ends'].includes(k) && v ? new Date(v).toISOString() : v])));
  return { board: board('board_name'), made: new Date().toISOString(), account: when([{ username: u.name, class: u.class, credits: u.credits, created: u.created, last_call: u.last_call, calls: u.calls, minutes: u.minutes }])[0], registry: u.profile, settings: u.settings,
    email: when(q('SELECT addr address,at,digest letters_when_away FROM emails WHERE uid=?', u.id)), notices_on: when(q('SELECT label,at FROM pushes WHERE uid=?', u.id)), video_channel: q('SELECT name,descr FROM video_channels WHERE uid=?', u.id)[0] || null, channels_followed: q('SELECT u.name FROM video_follows f JOIN users u ON u.id=f.channel WHERE f.uid=?', u.id).map(r => r.name), playlists: q('SELECT id,title,descr,open FROM playlists WHERE uid=?', u.id).map(p => ({ title: p.title, descr: p.descr, everyone_sees_it: !!p.open, videos: q('SELECT v.title FROM playlist_videos x JOIN videos v ON v.id=x.video WHERE x.list=? ORDER BY x.sort', p.id).map(v => v.title) })), drawings: when(q('SELECT title,body,shared,at FROM art WHERE uid=? ORDER BY id', u.id)), threads_followed: when(q('SELECT t.subject,f.want follows FROM thread_follow f JOIN threads t ON t.id=f.thread WHERE f.uid=?', u.id)),
    signed_in: when(q('SELECT created,expires,ip,ua browser FROM sessions WHERE uid=?', u.id)), log: when(q('SELECT at,what FROM audit WHERE who=? ORDER BY id', u.name)),
    mail_sent: when(q('SELECT at,to_name "to",subject,body FROM mail WHERE from_id=? AND del_from<>1 ORDER BY id', u.id)), mail_received: when(q('SELECT at,from_name "from",subject,body,read_at FROM mail WHERE to_id=? AND del_to<>1 ORDER BY id', u.id)), calendar: when(q('SELECT title,note,at,ends,repeat FROM events WHERE uid=? ORDER BY at', u.id)), reminders: q('SELECT e.title,r.before minutes_before FROM event_reminders r JOIN events e ON e.id=r.event WHERE r.uid=?', u.id), notes: when(q('SELECT at,body FROM notes WHERE uid=? ORDER BY id', u.id)), mail_drafts: when(q('SELECT at,who "to",subject,body FROM drafts WHERE uid=? ORDER BY id', u.id)),
    posts: when(q('SELECT p.at,t.subject,p.body FROM posts p JOIN threads t ON t.id=p.thread WHERE p.uid=? AND p.deleted=0 ORDER BY p.id', u.id)), chat: when(q('SELECT at,ch channel,text FROM chatlog WHERE uid=? ORDER BY id', u.id)), files: when(q('SELECT at,name,descr,size FROM files WHERE uid=? ORDER BY id', u.id)),
    videos: when(q('SELECT at,title,descr FROM videos WHERE uid=? ORDER BY id', u.id)), comments: when(q('SELECT at,body FROM video_comments WHERE uid=? ORDER BY id', u.id)), games: all('SELECT module,k,v FROM moddata WHERE k LIKE ?', `%:${u.id}`).map(r => ({ game: r.module, record: JSON.parse(r.v) })) };
}

/* ---------- when somebody misbehaves ---------- */
const ops = text => broadcast('notice', { text }, x => x.can('OPERATOR'));
export function report(l, a) {
  need(!isGuest(l.user), 'Open an account to report somebody.', 403);
  const u = userByName(a.name); need(u, 'There is no member by that name.', 404); need(u.id !== l.user.id, 'That is you.'); const reason = str(a.reason, 500); need(reason, 'Say what is wrong.'); limit('report:' + l.user.id, 5, 3600000, 'You have reported a lot. Try again in an hour.');
  // What was said is copied from the board itself, so a report cannot put words in anyone's mouth.
  let place = 'caller', quote = ''; if (a.mail) { const m = all('SELECT subject,body FROM mail WHERE id=? AND to_id=? AND from_id=?', int(a.mail), l.user.id, u.id)[0]; need(m, 'That message is gone.', 404); place = 'mail'; quote = `${m.subject}: ${m.body}`; } else { const said = all('SELECT text FROM chatlog WHERE uid=? AND at>? ORDER BY id DESC LIMIT 5', u.id, now() - 36e5).reverse(); if (said.length) { place = 'chat'; quote = said.map(x => x.text).join(' / '); } }
  run('INSERT INTO complaints(uid,who,about,about_name,place,quote,reason,at) VALUES(?,?,?,?,?,?,?,?)', l.user.id, l.user.name, u.id, u.name, place, str(quote, 600), reason, now()); audit(l.user.name, `Reported ${u.name}`); ops(`${l.user.name} reported ${u.name}. It is on the Console.`);
}
bus.on('user-deleted', id => { run('DELETE FROM complaints WHERE about=?', id); run('UPDATE complaints SET who=? WHERE uid=?', FORMER, id); });
export const complaints = () => all('SELECT * FROM complaints ORDER BY id LIMIT 50');
export function dismiss(l, { id }) { need(l.can('OPERATOR'), 'Only operators can do that.', 403); run('DELETE FROM complaints WHERE id=?', int(id)); }
// Operators can stop somebody while the sysop is away. Only the sysop can let them back in.
export function suspend(l, { name }) {
  need(l.can('OPERATOR'), 'Only operators can do that.', 403); const u = userByName(name); need(u, 'There is no member by that name.', 404); need(u.id !== l.user.id, 'That is you.'); need(!hasKey(u, 'OPERATOR') || l.can('SYSOP'), 'Only the sysop can suspend an operator.', 403); need(!hasKey(u, 'SYSOP'), 'You cannot suspend a sysop.', 403);
  run(`UPDATE users SET status='suspended' WHERE id=?`, u.id); run('DELETE FROM sessions WHERE uid=?', u.id); run('DELETE FROM complaints WHERE about=?', u.id); audit(l.user.name, `Suspended ${u.name}`); for (const x of linesOf(u.id)) x.hangup('Your account has been suspended.');
}
export const endOthers = l => endOtherSessions(l.user.id, l);
export const rpc = { get: account, settings: saveSettings, pass: changePass, 'totp.start': totpStart, 'totp.finish': totpFinish, 'totp.off': totpOff, endOthers, close, report, dismiss, suspend };
