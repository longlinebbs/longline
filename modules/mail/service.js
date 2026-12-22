// Private mail, with attachments, read receipts, class-wide mail for the sysop, and an Internet gateway.
import { all, get, run, tx } from '../../lib/db.js';
import { bus, classExists, count, int, isGuest, limit, need, now, str, tell, text, token, userById, userByName } from '../../lib/core.js';
import * as uploads from '../../lib/uploads.js';
import { setting } from '../../lib/modules.js';
const cfg = k => setting('mail', k);

export const waiting = (uid, id) => !!get('SELECT 1 FROM mail WHERE id=? AND to_id=? AND read_at=0 AND del_to=0', id, uid);
export const unread = uid => get('SELECT COUNT(*) n FROM mail WHERE to_id=? AND del_to=0 AND read_at=0', uid).n;
const INET = /^[^\s@<>"]{1,64}@[^\s@<>"]+\.[a-z0-9-]{2,}$/i;

export function list(l, { box = 'in', before = 0, q = '', only = '' } = {}) {
  const me = l.user.id, b = int(before) || Number.MAX_SAFE_INTEGER, like = `%${str(q, 60).replace(/[\\%_]/g, '\\$&')}%`;
  const rows = box === 'out'
    ? all(`SELECT MIN(id) id, batch, subject, at, MIN(read_at) read_at, GROUP_CONCAT(to_name, ', ') to_name, from_name FROM mail WHERE from_id=? AND del_from=0 AND (subject LIKE ? ESCAPE '\\' OR to_name LIKE ? ESCAPE '\\') GROUP BY batch HAVING MIN(id)<? ORDER BY id DESC LIMIT 50`, me, like, like, b)
    : all(`SELECT id, batch, subject, at, read_at, from_name, to_name FROM mail WHERE to_id=? AND del_to=0 ${only === 'new' ? 'AND read_at=0' : only === 'old' ? 'AND read_at>0' : ''} AND (subject LIKE ? ESCAPE '\\' OR from_name LIKE ? ESCAPE '\\') AND id<? ORDER BY id DESC LIMIT 50`, me, like, like, b);
  for (const r of rows) r.att = uploads.count('mail', r.batch);
  return { rows, unread: unread(me), more: rows.length === 50 };
}
// A letter to yourself is both received and sent, and those are two copies. `box` says which one is meant: 'in' or 'out'. Without it, the one received.
const mine = (m, me, box) => m && (box !== 'out' && m.to_id === me && !m.del_to ? 'in' : box !== 'in' && m.from_id === me && !m.del_from ? 'out' : '');
export function read(l, { id, box }) {
  const m = get('SELECT * FROM mail WHERE id=?', int(id)), me = l.user.id, copy = mine(m, me, box);
  need(copy, 'That message is gone.', 404);
  if (copy === 'in' && !m.read_at) {
    m.read_at = now(); run('UPDATE mail SET read_at=? WHERE id=?', m.read_at, m.id);
    if (m.receipt && m.from_id && m.from_id !== me) tell(m.from_id, 'notice', { text: `${l.user.name} opened your mail “${m.subject}”.` });
    tell(me, 'mail', { unread: unread(me) });
  }
  return { id: m.id, batch: m.batch, from: m.from_name, to: m.from_id === me ? all('SELECT to_name,read_at FROM mail WHERE batch=?', m.batch) : [{ to_name: m.to_name }], subject: m.subject, body: m.body, at: m.at, mine: copy === 'out', receipt: m.receipt, files: uploads.listFor('mail', m.batch) };
}
export function resolve(l, to) {
  const out = new Map(), ext = [];
  for (let n of String(to || '').split(/[,;]/).map(s => s.trim()).filter(Boolean)) {
    if (/^(everyone|class:)/i.test(n)) {
      need(l.can('SYSOP'), 'Only the sysop can mail everyone or a whole class.', 403); const c = n.slice(6).trim();
      if (!/^everyone$/i.test(n)) need(classExists(c), `There is no class called ${c}.`);
      for (const u of /^everyone$/i.test(n) ? all(`SELECT id,name FROM users WHERE status='active'`) : all(`SELECT id,name FROM users WHERE status='active' AND class=? COLLATE NOCASE`, c)) out.set(u.id, u.name);
    } else if (n.includes('@')) {
      const [box, dom] = n.split('@'); const local = cfg('domain') && dom.toLowerCase() === cfg('domain').toLowerCase();
      if (local) { const u = byAddress(box); need(u, `No member has the address ${n}.`); out.set(u.id, u.name); continue; }
      need(cfg('domain'), 'Internet mail is not turned on for this board.'); need(l.can('NETMAIL'), 'You need the NETMAIL key to send Internet mail.', 403); need(INET.test(n), `${n} is not a mail address.`); ext.push(n);
    } else {
      if (/^sysop$/i.test(n)) { const s = all(`SELECT id,name FROM users WHERE status='active' AND (keys LIKE '%SYSOP%' OR class IN (SELECT name FROM classes WHERE ' '||REPLACE(UPPER(keys),',',' ')||' ' LIKE '% SYSOP %'))`); if (s.length) { s.forEach(u => out.set(u.id, u.name)); continue; } }
      const u = userByName(n); need(u, `There is no member called ${n}.`); need(!isGuest(u), `${u.name} is a guest, and guests have no mailbox.`); out.set(u.id, u.name);
    }
  }
  need(out.size + ext.length, 'Say who it is for.'); need(ext.length <= 10 && (out.size <= cfg('most') || l.can('SYSOP')), 'That is too many people for one message.');
  return { local: [...out], ext };
}
// "Mary Ann" <-> mary.ann@domain
export const address = u => `${u.name.toLowerCase().replace(/ /g, '.').replace(/[^\p{L}\p{N}._-]/gu, '')}@${cfg('domain')}`;
export function byAddress(box) { box = box.toLowerCase(); return userByName(box) || userByName(box.replace(/\./g, ' ')) || all(`SELECT id,name FROM users WHERE status='active'`).map(u => ({ ...u, a: address(u).split('@')[0] })).find(u => u.a === box); }

export function deliver({ from_id = 0, from_name, to, subject, body, receipt = 0, batch = token(9), reply_to = 0 }) {
  const ids = []; tx(() => { for (const [id, name] of to) ids.push(Number(run('INSERT INTO mail(batch,from_id,from_name,to_id,to_name,subject,body,at,receipt,reply_to) VALUES(?,?,?,?,?,?,?,?,?,?)', batch, from_id, from_name, id, name, subject, body, now(), receipt ? 1 : 0, reply_to).lastInsertRowid)); });
  to.forEach(([id], i) => id && tell(id, 'mail', { unread: unread(id), from: from_name, subject, id: ids[i] })); to.forEach(([id], i) => id && bus.emit('wrote', id, { kind: 'mail', ref: ids[i], who: from_name, subject }));
  count('mail', to.length); return batch;
}
const sending = new Set(); // letters on their way out, which have files and are not in anybody's box yet
export async function send(l, a) {
  need(l.can('MAIL'), 'You need the MAIL key to send mail.', 403); const subject = str(a.subject, 120) || '(no subject)', body = text(a.body, 60000); need(body || a.files?.length, 'Write something first.');
  const { local, ext } = resolve(l, a.to); limit('mail:' + l.user.id, 20, 300000, 'You have sent a lot of mail. Wait a few minutes.');
  if (!l.can('OPERATOR')) { const deaf = local.filter(([id]) => (userById(id)?.settings.ignore || []).some(x => x.toLowerCase() === l.user.name.toLowerCase())); need(!deaf.length, `${deaf[0]?.[1]} is not taking messages from you.`, 403); for (let n = local.length + ext.length; n--;) limit('mail-day:' + l.user.id, cfg('per_day'), 864e5, 'You have sent all the mail you can today. Come back tomorrow.'); }
  const batch = token(9); uploads.claim(l, a.files, 'mail', batch, cfg('max_mb'));
  if (ext.length) { const { sendOut } = await import('./gate.js'); sending.add(batch); try { await sendOut(l.user, ext, subject, body, uploads.paths('mail', batch)); } catch (e) { uploads.release('mail', batch); throw e; } finally { sending.delete(batch); } }
  deliver({ from_id: l.user.id, from_name: l.user.name, to: [...local, ...ext.map(e => [0, e])], subject, body, receipt: a.receipt, batch, reply_to: int(a.reply_to) });
  return { to: [...local.map(x => x[1]), ...ext] };
}
export function remove(l, { ids, box }) {
  const me = l.user.id;
  for (const id of [].concat(ids).slice(0, 200)) {
    const m = get('SELECT * FROM mail WHERE id=?', int(id)); if (!m) continue;
    const copy = mine(m, me, box); if (!copy) continue; if (copy === 'in') run('UPDATE mail SET del_to=1 WHERE id=?', m.id);
    else run('UPDATE mail SET del_from=1 WHERE batch=? AND from_id=?', m.batch, me);
    if (!get('SELECT 1 FROM mail WHERE batch=? AND NOT ((del_to=1 OR to_id=0) AND (del_from=1 OR from_id=0))', m.batch)) { run('DELETE FROM mail WHERE batch=?', m.batch); uploads.drop('mail', m.batch); }
  }
  tell(me, 'mail', { unread: unread(me) });
}
export const mayFetch = (u, batch) => !!get('SELECT 1 FROM mail WHERE batch=? AND ((to_id=? AND del_to=0) OR (from_id=? AND del_from=0))', batch, u.id, u.id);
export const rpc = { 'list': (l, a) => { l.at('Mail'); return list(l, a); }, 'read': read, 'send': send, 'remove': remove, 'unread': l => unread(l.user.id) };
bus.on('user-deleted', id => { for (const m of all('SELECT DISTINCT batch FROM mail WHERE to_id=? OR from_id=?', id, id)) { run('UPDATE mail SET del_to=1 WHERE batch=? AND to_id=?', m.batch, id); run('UPDATE mail SET del_from=1 WHERE batch=? AND from_id=?', m.batch, id); } });
// Read mail can be cleared away after a while. The copy kept by whoever sent it goes at the same age.
export function tidy() {
  // Files of a letter that was never kept, because the board stopped while it was being sent. A day old, like any upload nobody used.
  for (const u of all(`SELECT * FROM uploads WHERE kind='mail' AND at<? AND NOT EXISTS (SELECT 1 FROM mail WHERE batch=uploads.ref)`, now() - 864e5)) if (!sending.has(u.ref)) uploads.dropRow(u);
  const days = cfg('keep_days'); if (!days) return; const old = now() - days * 864e5; run('UPDATE mail SET del_to=1 WHERE del_to=0 AND read_at>0 AND read_at<?', old);
  for (const m of all('SELECT batch FROM mail GROUP BY batch HAVING SUM(NOT ((del_to=1 OR to_id=0) AND (del_from=1 OR from_id=0 OR at<?)))=0', old)) { run('DELETE FROM mail WHERE batch=?', m.batch); uploads.drop('mail', m.batch); }
}
export const limitMb = () => cfg('max_mb');
export const total = () => get('SELECT COUNT(*) n FROM mail').n;
