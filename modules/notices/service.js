// E-mail for lost passwords, and notices when somebody writes to a member who is away.
import crypto from 'node:crypto';
import { all, get, run, tx } from '../../lib/db.js';
import { audit, authenticate, bus, cfg as board, checkNewPass, endOtherSessions, Fail, forgive, hashPass, hasKey, int, isGuest, limit, linesOf, need, netOf, now, refreshUser, sha, str, tell, token, userById, userByName } from '../../lib/core.js';
import { allowed, modules, setting } from '../../lib/modules.js';
import { isAddress, sendMail } from '../../lib/smtp.js';
import { checkSub, newKeys, push } from '../../lib/push.js';
const cfg = k => setting('notices', k), MIN = 60000, HOUR = 3600000, DAY = 864e5;
let store; const noted = what => audit('E-mail', what, 0); // from the mail service, and from no member
export const init = api => { store = api.store; };

/* ---------- sending e-mail ---------- */
const isOn = () => !!modules.get('notices')?.enabled, link = (...x) => board('public_url') + '/#/' + x.join('/');
export const splitServer = v => { const m = String(v).match(/^([a-z0-9.-]+|\[[0-9a-f:]+\])(?::(\d{1,5}))?$/i); return m && Number(m[2] || 587) <= 65535 && Number(m[2] || 587) > 0 ? { host: m[1].replace(/^\[|\]$/g, ''), port: Number(m[2] || 587) } : null; };
export const sender = () => cfg('from') || (isAddress(cfg('user')) ? cfg('user') : '');
export const mailReady = () => isOn() && !!cfg('server') && !!sender();
const publicUrl = () => !/^https?:\/\/(localhost|127\.|\[::1)/i.test(board('public_url'));
export const resetReady = () => mailReady() && publicUrl(); // a link to this machine helps nobody else
const service = () => ({ ...splitServer(cfg('server')), user: cfg('user'), pass: /^([a-z]{4} ){3}[a-z]{4}$/.test(cfg('pass')) ? cfg('pass').replaceAll(' ', '') : cfg('pass'), plain: cfg('tls') === 'no', hello: new URL(board('public_url')).hostname });
const write = (to, subject, body, headers) => sendMail(service(), { from: sender(), name: board('board_name'), to, subject, body: `${body}\n\n${board('board_name')}\n${board('public_url')}\n`, headers });
const note = error => store.set('last', { at: now(), error: error || '' }); export const last = () => store?.get('last');
const today = () => 'sent:' + new Date().toISOString().slice(0, 10), sent = () => store.get(today(), 0);
// Notices stop at three quarters of the day's allowance, so a busy day never leaves somebody locked out.
const room = part => sent() < cfg('per_day') * part;

// Letters somebody is waiting for: codes, links and warnings. Three tries, a few minutes apart.
let busy = Promise.resolve();
// What became of the newest code sent to each member, so that their page and the terminal can say so: 'sending', 'sent', 'again' or 'failed'.
const letters = new Map(), became = (uid, state, why = '') => { if (!uid) return; letters.set(uid, { state, why, at: now() }); if (letters.size > 2000) letters.delete(letters.keys().next().value); if (state !== 'sending') tell(uid, 'letter', { state }); };
const hide = a => a.replace(/^(.)[^@]*/, '$1…'); // enough of an address for the log
function post(to, subject, body, { uid = 0, what = 'A letter' } = {}, tries = 0) {
  busy = busy.then(async () => {
    if (!mailReady()) return became(uid, 'failed'); if (!room(1)) { note('The day\u2019s allowance of e-mail is used up.'); noted(`${what} was not sent to ${hide(to)}: the day\u2019s allowance of e-mail is used up`); return became(uid, 'failed'); }
    try { const said = await write(to, subject, body); store.set(today(), sent() + 1); note(); noted(`${what} was handed to the mail service for ${hide(to)}${said ? `. It said: ${said}` : ''}`); became(uid, 'sent'); } catch (e) {
      const again = !e.perm && tries < 2, mins = tries ? 5 : 1; note(e.message); noted(`${what} was not sent to ${hide(to)}: ${String(e.message).replace(/\.$/, '')}.${again ? ` Trying again in ${mins} minute${mins > 1 ? 's' : ''}.` : ''}`); became(uid, again ? 'again' : 'failed'); if (again) setTimeout(() => post(to, subject, body, { uid, what }, tries + 1), mins * MIN).unref();
    }
  }).catch(e => console.error('e-mail:', e));
}
export async function test(l, { value }) {
  need(l.can('SYSOP'), 'Only the sysop can do that.', 403); const to = str(value, 200); need(isAddress(to), 'Type a whole address, such as you@example.com.'); need(cfg('server'), 'Fill in the mail server and save the settings first.'); need(sender(), 'Fill in the address the board sends from, and save the settings first.'); limit('mail-test', 10, 10 * MIN);
  try { await write(to, `A test from ${board('board_name')}`, 'It works. The board can send e-mail.'); } catch (e) { note(e.message); throw e; } store.set(today(), sent() + 1); note(); return { text: `The mail service took it. Look in the inbox of ${to}, and in its spam folder.` };
}

/* ---------- a member's address ---------- */
const row = uid => get('SELECT * FROM emails WHERE uid=?', uid), confirmed = uid => { const r = row(uid); return r?.at ? r.addr : ''; };
const person = l => { need(!isGuest(l.user), 'Create an account first.', 403); return l.user.id; };
const devices = uid => all('SELECT id,label,at,session FROM pushes WHERE uid=? ORDER BY at DESC', uid);
export function mine(l) { const uid = person(l), r = row(uid), here = l.session ? sha(l.session) : '-'; return { mail: mailReady(), reset: resetReady(), addr: r?.at ? r.addr : '', want: r?.want || '', coded: !!r?.code && r.code_at > now() - HOUR, letter: r?.want && letters.get(uid) || null, digest: r ? !!r.digest : true, weekly: !!r?.weekly, offerWeekly: !!cfg('weekly'), push: cfg('push') && publicKey(), devices: devices(uid).map(({ session, ...d }) => ({ ...d, here: session === here })) }; }
async function sure(l, pass) { try { await authenticate(l.user.name, pass, null, l.ip); } catch (e) { if (e.code !== 428) throw e.code === 401 ? new Fail('That is not your current password.', 401) : e; } }
// Where the sysop wants one account to an address, only a confirmed one counts. Otherwise anybody could type a stranger's address and shut them out.
const free = (addr, uid = 0) => need(cfg('shared') || !get('SELECT 1 FROM emails WHERE addr=? COLLATE NOCASE AND at>0 AND uid<>?', addr, uid), 'Another account here already uses that e-mail address. If it is yours, sign in to that one. Otherwise use a different address.', 409);
function sendCode(u, addr) {
  free(addr, u.id);
  limit('mail-code:' + u.id, 5, HOUR, 'You have asked for a lot of codes. Try again in an hour.'); const low = addr.toLowerCase(), known = get('SELECT 1 FROM emails WHERE addr=? COLLATE NOCASE AND at>0', low); // somebody here has shown that they read it
  limit((known ? 'mail-known:' : 'mail-to:') + low, known ? 20 : 4, DAY, 'That address has been sent a lot of codes today, so the board sends it no more until tomorrow.');
  const code = String(crypto.randomInt(1e6)).padStart(6, '0'); run('UPDATE emails SET code=?, code_at=?, tries=0 WHERE uid=?', sha(`${u.id}:${code}`), now(), u.id);
  became(u.id, 'sending'); post(addr, `${code} is the code to confirm your e-mail address on ${board('board_name')}`, `Hello ${u.name},\n\nThis is to confirm the e-mail address for your account on ${board('board_name')}.${resetReady() ? ' Once it is confirmed, you can use it to choose a new password if you forget yours.' : ''}\n\nYour code is ${code}. Type it where the board asks for it, or under Your account. It works for one hour.\n\nIf you have no account there, somebody typed your address by mistake. Ignore this letter, and you will hear nothing more.`, { uid: u.id, what: `The code for ${u.name}` });
}
const want = (uid, addr) => run(`INSERT INTO emails(uid,want,off) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET want=excluded.want, code='', tries=0`, uid, addr, token(18));
export async function address(l, a) {
  const uid = person(l), addr = str(a.addr, 200); need(mailReady(), 'This board does not send e-mail yet.'); await sure(l, a.pass); const was = confirmed(uid);
  if (!addr) { run('DELETE FROM emails WHERE uid=?', uid); run('DELETE FROM tickets WHERE uid=?', uid); if (was) { audit(l.user.name, 'E-mail address removed'); warn(was, l.user.name, 'Your e-mail address was removed from your account.'); } return mine(l); }
  need(isAddress(addr), 'Type a whole address, such as you@example.com.'); need(addr.toLowerCase() !== was.toLowerCase(), 'That is already your address.'); if (!cfg('shared')) asking(l.ip); free(addr, uid); want(uid, addr); sendCode(l.user, addr); return mine(l);
}
export function code(l) { const uid = person(l), r = row(uid); need(r?.want && mailReady(), 'Type your e-mail address first.'); sendCode(l.user, r.want); return mine(l); }
export function confirm(l, a) {
  const uid = person(l), r = row(uid); need(r?.want && r.code && r.code_at > now() - HOUR, 'That code has run out. Ask for a new one.'); need(r.tries < 6, 'That was too many wrong codes. Ask for a new one.'); run('UPDATE emails SET tries=tries+1 WHERE uid=?', uid);
  need(sha(`${uid}:${String(a.code ?? '').replace(/\D/g, '')}`) === r.code, 'That is not the code. Look at the newest letter.'); free(r.want, uid); const was = r.at ? r.addr : '';
  run(`UPDATE emails SET addr=want, at=?, want='', code='', sent=0 WHERE uid=?`, now(), uid); run('DELETE FROM tickets WHERE uid=?', uid); audit(l.user.name, was ? 'E-mail address changed' : 'E-mail address confirmed'); if (was) warn(was, l.user.name, 'Your account now uses a different e-mail address.'); return mine(l);
}
export function giveUp(l) { const r = row(person(l)); if (r?.at) run(`UPDATE emails SET want='', code='' WHERE uid=?`, l.user.id); else run('DELETE FROM emails WHERE uid=?', l.user.id); return mine(l); }
export function weekly(l, { on }) { need(confirmed(person(l)), 'Add your e-mail address first.'); need(cfg('weekly'), 'The sysop has turned this off.', 403); run('UPDATE emails SET weekly=?, weekly_at=? WHERE uid=?', on ? 1 : 0, week(), l.user.id); return mine(l); }
export function digest(l, { on }) { need(confirmed(person(l)), 'Add your e-mail address first.'); run('UPDATE emails SET digest=?, sent=0 WHERE uid=?', on ? 1 : 0, l.user.id); return mine(l); }
// An address typed while joining. Nothing about it can stop the account from being opened.
export function joined(u, addr) { addr = str(addr, 200); if (!addr || !mailReady() || !isAddress(addr)) return false; try { want(u.id, addr); if (u.status === 'active') sendCode(u, addr); return true; } catch (e) { if (!(e instanceof Fail)) console.error('e-mail:', e); else { became(u.id, 'failed', e.message); noted(`No code was sent for ${u.name}: ${e.message}`); } return false; } }
const asking = ip => limit('mail-ask:' + netOf(ip), 20, HOUR, 'That is a lot of addresses. Try again in an hour.'); // so that nobody can run through a list of addresses to see who is here
export function checkJoin(addr, ip) { addr = str(addr, 200); if (!addr || !mailReady()) return; need(isAddress(addr), 'That does not look like an e-mail address. Mend it, or leave it blank.'); if (!cfg('shared')) { asking(ip); free(addr); } }
const warn = (to, name, what) => post(to, `A change to your account on ${board('board_name')}`, `Hello ${name},\n\n${what}\n\nIf that was you, there is nothing to do. If it was not, ${resetReady() ? `choose a new password at ${board('public_url')} with “Forgot your password?”, and` : 'sign in and change your password, and'} tell the sysop.`, { what: `News of a change to the account of ${name}` });

/* ---------- a forgotten password ---------- */
// The answer is the same, and as quick, whether or not there is such a member, so nobody can find out who is here by asking.
export function forgot({ name }, ip) {
  need(resetReady(), 'This board cannot send e-mail. Ask the sysop for a new password.', 404); name = str(name, 200); need(name, 'Type your username, or the e-mail address on your account.'); limit('forgot:' + netOf(ip), 6, HOUR, 'You have asked several times. Wait an hour, or ask the sysop.'); limit('forgot', 200, HOUR, 'The board is busy with this right now. Try again in an hour.');
  setImmediate(() => { try { ask(name, ip); } catch (e) { if (!(e instanceof Fail)) console.error('reset:', e); } }); return {};
}
function ask(name, ip) {
  const rows = name.includes('@') ? all(`SELECT u.id,u.name,e.addr FROM emails e JOIN users u ON u.id=e.uid WHERE e.addr=? COLLATE NOCASE AND e.at>0 AND u.status='active' ORDER BY u.last_call DESC LIMIT 5`, name) : all(`SELECT u.id,u.name,e.addr FROM emails e JOIN users u ON u.id=e.uid WHERE u.name=? AND e.at>0 AND u.status='active'`, name);
  if (!rows.length) return; const to = rows[0].addr; limit('reset-to:' + to.toLowerCase(), 6, DAY);
  const made = rows.map(r => { const t = token(); run('INSERT INTO tickets(hash,uid,addr,expires) VALUES(?,?,?,?)', sha(t), r.id, to, now() + HOUR); audit(r.name, `Asked for a new password from ${ip}`); return { name: r.name, url: link('reset', t) }; });
  post(to, `A new password for ${board('board_name')}`, `Hello${made.length === 1 ? ' ' + made[0].name : ''},\n\n${made.length === 1 ? `Open this to choose a new password:\n\n${made[0].url}` : `You have ${made.length} accounts here. Open the one whose password you want to change:\n\n${made.map(m => `${m.name}\n${m.url}`).join('\n\n')}`}\n\nIt works once, for one hour.\n\nIf you did not ask for this, ignore this letter. Your password stays as it is.`, { what: 'A letter for choosing a new password' });
}
const ticket = (t, ip) => { limit('ticket:' + netOf(ip), 30, 10 * MIN); const r = get(`SELECT t.hash,t.uid,u.name,u.totp FROM tickets t JOIN users u ON u.id=t.uid WHERE t.hash=? AND t.expires>? AND u.status='active'`, sha(String(t || '')), now()); need(r, 'This link has been used, or is more than an hour old. Ask for a new one.', 410); return r; };
export async function reset(a, ip) {
  const r = ticket(a.token, ip); if (a.pass === undefined) return { name: r.name }; checkNewPass(a.pass); const h = await hashPass(a.pass);
  tx(() => { need(run('DELETE FROM tickets WHERE hash=?', r.hash).changes, 'This link has been used. Ask for a new one.', 410); run('UPDATE users SET pass=? WHERE id=?', h, r.uid); });
  endOtherSessions(r.uid, null); refreshUser(r.uid); forgive(r.name); audit(r.name, `Chose a new password through e-mail, from ${ip}`); bus.emit('pass-changed', r.uid); return { name: r.name, done: true };
}
bus.on('pass-changed', uid => { run('DELETE FROM tickets WHERE uid=?', uid); const to = confirmed(uid); if (to && mailReady()) warn(to, userById(uid).name, 'The password of your account was changed, and other devices were signed out.'); });

/* ---------- phones and computers ---------- */
const keys = () => { let k = store.get('keys'); if (!k) store.set('keys', k = newKeys()); return k; }, publicKey = () => keys().pub;
const who = () => /^https:\/\//.test(board('public_url')) ? board('public_url') : /^[^\s@:/]+@[^\s@]+$/.test(board('contact')) ? 'mailto:' + board('contact') : 'https://longline.invalid';
export function pushOn(l, a) {
  const uid = person(l); need(cfg('push'), 'The sysop has turned this off.', 403); const s = checkSub(a.sub || {}); limit('push-on:' + uid, 20, HOUR);
  tx(() => { run('DELETE FROM pushes WHERE endpoint=?', s.endpoint); run('INSERT INTO pushes(uid,session,endpoint,p256dh,auth,label,at) VALUES(?,?,?,?,?,?,?)', uid, l.session ? sha(l.session) : '', s.endpoint, s.p256dh, s.auth, str(a.label, 40) || 'Browser', now()); run('DELETE FROM pushes WHERE uid=?1 AND id NOT IN (SELECT id FROM pushes WHERE uid=?1 ORDER BY id DESC LIMIT 8)', uid); }); return mine(l);
}
// A browser says it is still here. If somebody else has signed in on it, the notices of the last person stop.
export function pushHere(l, { endpoint }) { const uid = person(l), r = get('SELECT id,uid FROM pushes WHERE endpoint=?', str(endpoint, 1000)); if (r && r.uid === uid) { run('UPDATE pushes SET session=? WHERE id=?', l.session ? sha(l.session) : '', r.id); return { on: cfg('push') }; } if (r) run('DELETE FROM pushes WHERE id=?', r.id); return { on: false }; }
export function pushOff(l, { id, endpoint }) { run('DELETE FROM pushes WHERE uid=? AND (id=? OR endpoint=?)', person(l), int(id), str(endpoint, 1000)); return mine(l); }
async function sendTo(uid, data, topic) {
  let ok = 0, later = 0; for (const p of all('SELECT * FROM pushes WHERE uid=?', uid)) try {
    const r = await push(p, data, { keys: keys(), who: who(), topic }); if (r === 'gone') run('DELETE FROM pushes WHERE id=?', p.id); else if (r === 'ok') { ok++; if (p.fails) run('UPDATE pushes SET fails=0 WHERE id=?', p.id); } else later++;
  } catch (e) { console.error('notice:', e.message); run('UPDATE pushes SET fails=fails+1 WHERE id=?', p.id); run('DELETE FROM pushes WHERE id=? AND fails>20', p.id); } return { ok, later };
}
export async function pushTest(l) { const uid = person(l); limit('push-test:' + uid, 5, 10 * MIN); need(devices(uid).length, 'Turn notices on first.'); const r = await sendTo(uid, { title: board('board_name'), body: 'Notices work here.', url: '/#/account', tag: 'test' }); need(r.ok, 'The notice could not be delivered. Turn notices off and on again on that device.', 502); return r; }
bus.on('signed-out', hash => run('DELETE FROM pushes WHERE session=?', hash)); bus.on('others-out', (uid, keep) => run('DELETE FROM pushes WHERE uid=? AND session<>?', uid, keep));

/* ---------- something is waiting for somebody ---------- */
// w is { kind, ref, post, who, subject }. The module that sent it says later, through `waiting`, whether it is still unread.
const unread = (uid, w) => { for (const m of modules.values()) { const f = m.enabled && m.x.waiting?.[w.kind]; if (f) try { return !!f(uid, w.ref, w.post); } catch { return false; } } return false; };
const line = w => { const n = JSON.parse(w.names), by = n.length > 2 ? `${n[0]} and others` : n.join(' and '); return w.kind === 'mail' ? `${by} sent you mail` : w.kind === 'video' ? `${by} added the video “${w.subject}”` : w.kind === 'song' ? `${by} added music: ${w.subject}` : w.kind === 'cosysop' ? `${by} asks: ${w.subject}` : w.kind === 'mention' ? `${by} mentioned you in “${w.subject}”` : w.kind === 'chat' ? `${by} mentioned you in Chat: ${w.subject}` : w.kind === 'event' ? `Reminder: ${w.subject.replace(/, (now|in \d+ \w+)$/, '')}` : `${by} replied in “${w.subject}”`; };
const where = w => w.kind === 'mail' ? link('mail') : w.kind === 'mention' ? link('thread', w.ref) : w.kind === 'chat' ? link('chat') : w.kind === 'event' ? link('calendar', w.post ? `${w.ref}/${w.post}` : w.ref) : link(w.kind, w.ref);
const away = uid => !linesOf(uid).some(l => l.kind === 'web' ? l.eyes !== false : now() - l.last < MIN);
const visited = uid => { run('DELETE FROM waiting WHERE uid=?', uid); run('UPDATE emails SET sent=0 WHERE uid=? AND sent>0', uid); };
export function look(l, { on }) { l.eyes = !!on; if (on && !isGuest(l.user)) visited(l.user.id); } // the browser says whether anybody is looking at it
function wrote(uid, w) {
  if (!isOn()) return; const u = userById(uid); if (!u || u.status !== 'active') return; if ((u.settings.ignore || []).some(x => x.toLowerCase() === w.who.toLowerCase())) return;
  let had = get('SELECT * FROM waiting WHERE uid=? AND kind=? AND ref=?', uid, w.kind, w.ref); if (had && !unread(uid, had)) had = null;
  if (had) run('UPDATE waiting SET names=?, post=?, subject=?, pushed=?, n=n+1 WHERE uid=? AND kind=? AND ref=?', JSON.stringify([...new Set([...JSON.parse(had.names), w.who])].slice(0, 3)), w.kind === 'event' ? w.post || 0 : had.post, w.kind === 'event' ? w.subject : had.subject, w.kind === 'event' ? 0 : had.pushed, uid, w.kind, w.ref); /* each time of an event is news of its own */ else run('INSERT OR REPLACE INTO waiting(uid,kind,ref,post,names,n,subject,at,pushed) VALUES(?,?,?,?,?,1,?,?,0)', uid, w.kind, w.ref, w.post || 0, JSON.stringify([w.who]), w.subject, now());
  if (had?.pushed && w.kind !== 'event' || !cfg('push') || !away(uid) || !devices(uid).length) return; run('UPDATE waiting SET pushed=1 WHERE uid=? AND kind=? AND ref=?', uid, w.kind, w.ref);
  const data = w.kind === 'mail' ? { title: `Mail from ${w.who}`, body: w.subject, url: `/#/mail/read/${w.ref}`, tag: 'mail' + w.ref } : w.kind === 'video' ? { title: `${w.who} added a video`, body: w.subject, url: `/#/video/${w.ref}`, tag: 'video' + w.ref } : w.kind === 'song' ? { title: `${w.who} added music`, body: w.subject, url: `/#/song/${w.ref}`, tag: 'song' + w.ref } : w.kind === 'cosysop' ? { title: `${w.who} asks`, body: w.subject, url: '/#/cosysop', tag: 'cosysop' + w.ref } : w.kind === 'mention' ? { title: `${w.who} mentioned you`, body: w.subject, url: `/#/thread/${w.ref}`, tag: 'mention' + w.post } : w.kind === 'chat' ? { title: `${w.who} mentioned you in Chat`, body: w.subject, url: '/#/chat', tag: 'chat' + w.ref } : w.kind === 'event' ? { title: 'Reminder', body: w.subject, url: `/#/calendar/${w.ref}${w.post ? '/' + w.post : ''}`, tag: 'event' + w.ref } : { title: `${w.who} replied`, body: w.subject, url: `/#/thread/${w.ref}`, tag: 'thread' + w.ref };
  out.push([uid, w, data]); setImmediate(drain);
}
const out = []; let draining = 0;
async function drain() { if (draining >= 4) return; draining++; try { for (let x; (x = out.shift());) { const [uid, w, data] = x; const r = await sendTo(uid, data, w.kind + w.ref); run('UPDATE waiting SET pushed=? WHERE uid=? AND kind=? AND ref=?', r.ok ? 2 : 1, uid, w.kind, w.ref); } } catch (e) { console.error('notice:', e); } finally { draining--; } }
bus.on('wrote', (uid, w) => { try { wrote(uid, w); } catch (e) { console.error('notice:', e); } });
bus.on('online', u => { if (isGuest(u)) return; visited(u.id); });

// Once a minute: one letter to each member who has been away a while, and then none until they have visited again.
let rest = 0, sending = false;
export async function tick() {
  if (now() >= rest) await sendWeekly();
  if (sending || now() < rest || !resetReady() || !cfg('digest') || !room(0.75)) return; sending = true;
  try {
    const wait = now() - cfg('wait') * MIN, late = now() - DAY; // a phone that has shown it already gets a day
    const ready = all(`SELECT w.uid, e.addr, e.off FROM waiting w JOIN emails e ON e.uid=w.uid JOIN users u ON u.id=w.uid WHERE u.status='active' AND e.at>0 AND e.digest=1 AND e.sent=0 AND w.at<CASE WHEN w.pushed=2 THEN ? ELSE ? END GROUP BY w.uid ORDER BY MIN(w.at) LIMIT 500`, late, wait).filter(x => away(x.uid));
    let n = 0; for (const x of ready) {
      if (n >= 4 || !room(0.75)) break; // some mail services take only a few letters a minute
      const ws = all('SELECT * FROM waiting WHERE uid=? ORDER BY at', x.uid).filter(w => unread(x.uid, w) || void run('DELETE FROM waiting WHERE uid=? AND kind=? AND ref=?', w.uid, w.kind, w.ref)); if (!ws.length) continue; const u = userById(x.uid); n++;
      const post = ws.filter(w => w.kind === 'mail'); if (post.length > 1) { const names = [...new Set(post.flatMap(w => JSON.parse(w.names)))]; ws.splice(0, ws.length, { kind: 'mail', n: names.length, names: JSON.stringify(names.slice(0, 3)) }, ...ws.filter(w => w.kind !== 'mail')); } // ten letters make one line
      const list = ws.slice(0, 10).map(w => `${line(w)}\n${where(w)}`), stop = link('stop', x.off);
      try { await write(x.addr, ws.length === 1 ? `${line(ws[0])} on ${board('board_name')}` : `News for you on ${board('board_name')}`, `Hello ${u.name},\n\n${list.join('\n\n')}${ws.length > 10 ? `\n\nAnd ${ws.length - 10} more.` : ''}\n\nYou will get no more of these until you have visited again.\nTo stop them for good: ${stop}`, { 'List-Unsubscribe': `<${board('public_url')}/api/stop/${x.off}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' }); store.set(today(), sent() + 1); note(); run('UPDATE emails SET sent=? WHERE uid=?', now(), x.uid); }
      catch (e) { note(e.message); if (e.perm && /^The mail service said: 55[0-4]/.test(e.message)) run('UPDATE emails SET sent=? WHERE uid=?', now(), x.uid); /* this address, not the service */ else { rest = now() + 15 * MIN; break; } }
    }
  } catch (e) { console.error('e-mail notices:', e); } finally { sending = false; }
}
// A stop link ends in .w for the weekly letter, and stops only that.
export function stop(off, look) { const [tok, w] = String(off || '').split('.'); const r = tok && get('SELECT e.uid,u.name FROM emails e JOIN users u ON u.id=e.uid WHERE e.off=?', str(tok, 60)); need(r, 'That link is no longer in use.', 410); if (look) return { name: r.name, weekly: w === 'w' }; run(`UPDATE emails SET ${w === 'w' ? 'weekly' : 'digest'}=0 WHERE uid=?`, r.uid); return { name: r.name, done: true, weekly: w === 'w' }; }

/* ---------- the weekly letter: what is new, on Monday mornings, for members who asked for it ---------- */
const week = () => Math.floor(((now() - new Date(now()).getTimezoneOffset() * 60000) / DAY + 3) / 7); // weeks begin on Monday, where the board is. By the clock of the whole world, Sunday evening in America is already next week
let weeklyBusy = false;
async function sendWeekly() {
  const d = new Date(now()); if (weeklyBusy || !cfg('weekly') || !resetReady() || d.getDay() !== 1 || d.getHours() < 9 || !room(0.75)) return; weeklyBusy = true;
  try {
    const w = week(), since = now() - 7 * DAY; let n = 0;
    for (const x of all(`SELECT e.uid, e.addr, e.off FROM emails e JOIN users u ON u.id=e.uid WHERE u.status='active' AND e.at>0 AND e.weekly=1 AND e.weekly_at<? ORDER BY e.uid LIMIT 50`, w)) {
      if (n >= 4 || !room(0.75)) break; run('UPDATE emails SET weekly_at=? WHERE uid=?', w, x.uid); const u = userById(x.uid); if (!u) continue;
      const parts = []; for (const m of modules.values()) { if (!m.enabled || typeof m.x?.news !== 'function' || !allowed({ user: u, can: k => hasKey(u, k) }, m.id)) continue; try { const r = m.x.news(u, since); if (r?.items?.length) parts.push(`${r.title}\n${r.items.map(([t, p]) => `- ${t}\n  ${link(p)}`).join('\n')}`); } catch (e) { console.error(`weekly letter, ${m.id}:`, e.message); } }
      if (!parts.length) continue; n++;
      try { await write(x.addr, `This week on ${board('board_name')}`, `Hello ${u.name},\n\nThis is what is new on ${board('board_name')} since last Monday.\n\n${parts.join('\n\n')}\n\nTo stop these weekly letters: ${link('stop', x.off + '.w')}`, { 'List-Unsubscribe': `<${board('public_url')}/api/stop/${x.off}.w>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' }); store.set(today(), sent() + 1); note(); }
      catch (e) { note(e.message); if (!(e.perm && /^The mail service said: 55[0-4]/.test(e.message))) { run('UPDATE emails SET weekly_at=? WHERE uid=?', w - 1, x.uid); rest = now() + 15 * MIN; break; } }
    }
  } catch (e) { console.error('weekly letter:', e); } finally { weeklyBusy = false; }
}
export function hourly() { run('DELETE FROM thread_follow WHERE thread NOT IN (SELECT id FROM threads)'); run('DELETE FROM tickets WHERE expires<?', now()); run('DELETE FROM waiting WHERE at<?', now() - 30 * DAY); run(`UPDATE emails SET code='' WHERE code_at<?`, now() - HOUR); run(`DELETE FROM emails WHERE at=0 AND code_at<? AND uid IN (SELECT uid FROM emails WHERE code_at>0)`, now() - 30 * DAY); for (const [k] of store.list('sent:')) if (k < 'sent:' + new Date(now() - 3 * DAY).toISOString().slice(0, 10)) store.del(k); }
bus.on('user-deleted', id => { for (const t of ['emails', 'tickets', 'pushes', 'waiting', 'thread_follow']) run(`DELETE FROM ${t} WHERE uid=?`, id); });
// For the board's alerts to the sysop: a letter if they have a confirmed address, and their phones if notices are on. True when a letter went.
export function alert(uid, subject, body) {
  if (!isOn()) return false; if (cfg('push') && devices(uid).length) sendTo(uid, { title: subject, body: body.split('\n').find(x => x.startsWith('- '))?.slice(2) || subject, url: '/#/admin', tag: 'alert' }, 'alert').catch(() => {});
  const to = confirmed(uid); if (!to || !mailReady()) return false; post(to, subject, body, { uid: 0, what: 'A warning for the sysop' }); return true;
}
export const counts = () => ({ emails: get('SELECT COUNT(*) n FROM emails WHERE at>0').n, devices: get('SELECT COUNT(*) n FROM pushes').n, sent: sent() });
// For `longline check` and the Console.
export function checkup(add) {
  const go = '#/admin/modules/notices'; if (!cfg('server')) return add('warn', 'The board cannot send e-mail, so a member who forgets a password has to ask you.', 'In the Console, under Modules, E-mail and notices, fill in a mail service. docs/SYSOP.md has the steps for Gmail and others.', go);
  if (!sender()) return add('warn', 'E-mail has a mail server but no address to send from.', 'Fill it in under Modules, E-mail and notices.', go); if (!publicUrl()) return add('warn', 'Password links cannot be sent until the board knows its own web address.', 'In the Console, under Settings, fill it in.', '#/admin/settings/public_url');
  const l = get(`SELECT v FROM moddata WHERE module='notices' AND k='last'`), x = l && JSON.parse(l.v); if (x?.error) add('warn', `The last e-mail was not sent: ${x.error}`, 'Press Send a test e-mail under Modules, E-mail and notices.', go); else add('ok', x ? 'E-mail works, so members can choose a new password by themselves.' : 'E-mail is filled in but has not been used yet.');
}
export const rpc = { get: mine, look, address, code, confirm, giveUp, digest, weekly, test, 'push.on': pushOn, 'push.off': pushOff, 'push.here': pushHere, 'push.test': pushTest };
