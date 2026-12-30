// Private mail, with attachments, read receipts, class-wide mail for the sysop, and an Internet gateway.
import { all, fresh, get, run, tx } from '../../lib/db.js';
import { bus, classExists, count, int, isGuest, limit, need, now, str, tell, text, written, token, userById, userByName } from '../../lib/core.js';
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
// Folders. Each copy of a letter is here (0), in the trash (2), or gone (1). A letter to yourself is two copies, so a row says which it is, and `k`
// puts them in one order that a page can go on from. Looking for something looks everywhere but the trash, or only in it.
const PART = {
  in: (del, more) => `SELECT id, id*2 k, 'in' box, batch, subject, at, read_at, from_name, to_name, star_to star, gone_to gone FROM mail WHERE to_id=$me AND del_to=${del} ${more}`,
  out: (del, more) => `SELECT MIN(id) id, MIN(id)*2+1 k, 'out' box, batch, subject, at, MIN(read_at) read_at, from_name, GROUP_CONCAT(to_name, ', ') to_name, MAX(star_from) star, MAX(gone_from) gone FROM mail WHERE from_id=$me AND del_from=${del} GROUP BY batch ${more}`,
};
const FOLDERS = { inbox: [0, ''], unread: [0, 'AND read_at=0'], sent: [0, null, ''], starred: [0, 'AND star_to=1', 'HAVING MAX(star_from)=1'], trash: [2, '', ''], all: [0, '', ''] };
export function folder(l, { folder: name = 'inbox', before = 0, q = '' } = {}) {
  l.at('Mail'); const me = l.user.id; if (name === 'drafts') return { rows: drafts(l, q), more: false, counts: counts(me) }; need(Object.hasOwn(FOLDERS, name), 'There is no folder of that name.', 404);
  const words = str(q, 60), [del, a, b] = FOLDERS[words && name !== 'trash' ? 'all' : name], like = `%${words.replace(/[\\%_]/g, '\\$&')}%`, hit = who => words ? `(subject LIKE $like ESCAPE '\\' OR body LIKE $like ESCAPE '\\' OR ${who} LIKE $like ESCAPE '\\')` : '';
  const parts = [...(a === null ? [] : [PART.in(del, a + (words ? ' AND ' + hit('from_name') : ''))]), ...(b === undefined ? [] : [PART.out(del, b + (words ? (b ? ' AND ' : 'HAVING ') + hit("GROUP_CONCAT(to_name, ', ')") : ''))])];
  const rows = all(`SELECT * FROM (${parts.join(' UNION ALL ')}) WHERE k<$k ORDER BY k DESC LIMIT 51`, { $me: me, $k: int(before) || Number.MAX_SAFE_INTEGER, ...(words ? { $like: like } : {}) }), more = rows.length > 50; if (more) rows.pop();
  for (const r of rows) { r.att = uploads.count('mail', r.batch); r.star = !!r.star; } return { rows, more, counts: counts(me), ...(name === 'trash' ? { days: cfg('trash_days') } : {}) };
}
const counts = me => ({ inbox: get('SELECT COUNT(*) n FROM mail WHERE to_id=? AND del_to=0', me).n, unread: unread(me), starred: get('SELECT (SELECT COUNT(*) FROM mail WHERE to_id=? AND del_to=0 AND star_to=1)+(SELECT COUNT(DISTINCT batch) FROM mail WHERE from_id=? AND del_from=0 AND star_from=1) n', me, me).n, drafts: get('SELECT COUNT(*) n FROM drafts WHERE uid=?', me).n, trash: get('SELECT (SELECT COUNT(*) FROM mail WHERE to_id=? AND del_to=2)+(SELECT COUNT(DISTINCT batch) FROM mail WHERE from_id=? AND del_from=2) n', me, me).n });
// A letter to yourself is both received and sent, and those are two copies. `box` says which one is meant: 'in' or 'out'. Without it, the one received.
const mine = (m, me, box, del = 0) => m && (box !== 'out' && m.to_id === me && m.del_to === del ? 'in' : box !== 'in' && m.from_id === me && m.del_from === del ? 'out' : '');
export function read(l, { id, box }) {
  const m = get('SELECT * FROM mail WHERE id=?', int(id)), me = l.user.id, here = mine(m, me, box), copy = here || mine(m, me, box, 2);
  need(copy, 'That message is gone.', 404);
  if (copy === 'in' && !m.read_at) {
    m.read_at = now(); run('UPDATE mail SET read_at=? WHERE id=?', m.read_at, m.id);
    if (m.receipt === 1 && m.from_id && m.from_id !== me) { run('UPDATE mail SET receipt=2 WHERE id=?', m.id); tell(m.from_id, 'notice', { text: `${l.user.name} opened your mail “${m.subject}”.` }); }
    tell(me, 'mail', { unread: unread(me) });
  }
  return { id: m.id, batch: m.batch, from: m.from_name, to: m.from_id === me ? all('SELECT to_name,read_at FROM mail WHERE batch=?', m.batch) : [{ to_name: m.to_name }], subject: m.subject, body: m.body, at: m.at, mine: copy === 'out', star: !!(copy === 'out' ? m.star_from : m.star_to), gone: !here, receipt: !!m.receipt, files: uploads.listFor('mail', m.batch) };
}
// A module for a network can carry letters too: { takes(name), may(l, name), check(user, names, subject, body), send(user, names, subject, body) }.
let post = null; export const setPost = p => { post = p; }; const far = n => !!post?.takes(n);
export function resolve(l, to) {
  const out = new Map(), ext = [];
  for (let n of String(to || '').split(/[,;]/).map(s => s.trim()).filter(Boolean)) {
    if (/^(everyone|class:)/i.test(n)) {
      need(l.can('SYSOP'), 'Only the sysop can mail everyone or a whole class.', 403); const c = n.slice(6).trim();
      if (!/^everyone$/i.test(n)) need(classExists(c), `There is no class called ${c}.`);
      for (const u of /^everyone$/i.test(n) ? all(`SELECT id,name FROM users WHERE status='active'`) : all(`SELECT id,name FROM users WHERE status='active' AND class=? COLLATE NOCASE`, c)) out.set(u.id, u.name);
    } else if (far(n)) { n = post.may(l, n); if (!ext.some(x => x.toLowerCase() === n.toLowerCase())) ext.push(n);
    } else if (n.includes('@')) {
      const [box, dom] = n.split('@'); const local = cfg('domain') && dom.toLowerCase() === cfg('domain').toLowerCase();
      if (local) { const u = byAddress(box); need(u, `No member has the address ${n}.`); out.set(u.id, u.name); continue; }
      need(cfg('domain'), 'Internet mail is not turned on for this board.'); need(l.can('NETMAIL'), 'You need the NETMAIL key to send Internet mail.', 403); need(INET.test(n), `${n} is not a mail address.`); if (!ext.some(x => x.toLowerCase() === n.toLowerCase())) ext.push(n);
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
  const ids = []; tx(() => { for (const [id, name] of to) ids.push(Number(run('INSERT INTO mail(id,batch,from_id,from_name,to_id,to_name,subject,body,at,receipt,reply_to) VALUES(?,?,?,?,?,?,?,?,?,?,?)', fresh('mail'), batch, from_id, from_name, id, name, subject, body, now(), receipt ? 1 : 0, reply_to).lastInsertRowid)); });
  to.forEach(([id], i) => id && tell(id, 'mail', { unread: unread(id), from: from_name, subject, id: ids[i] })); to.forEach(([id], i) => id && bus.emit('wrote', id, { kind: 'mail', ref: ids[i], who: from_name, subject }));
  count('mail', to.length); return batch;
}
const going = new Map(); // drafts whose letter is on its way out, and the letter
const sending = new Set(); // letters on their way out, which have files and are not in anybody's box yet
export async function send(l, a, away) {
  need(l.can('MAIL'), 'You need the MAIL key to send mail.', 403); const subject = str(a.subject, 120) || '(no subject)', body = written(a.body, 'letter'); need(body || a.files?.length, 'Write something first.');
  // `draft_at` is the version of the draft that the page has. If another window has saved a newer one, or sent it, nothing goes until the member has said so, and the newer one stays.
  // A page from before there was a `draft_at` cannot be asked, so its letter goes, and the draft stays unless it holds nothing that was not sent.
  const d = a.draft ? draftOf(l, a.draft) : null, theirs = d ? uploads.listFor('draft', d.id).map(f => f.id) : [], ids = [].concat(a.files || []).map(int).filter(Boolean); need(!d || !going.has(d.id), 'This letter is being sent already, from another window.', 423);
  const kept = !!a.draft && (a.draft_at ? !d || d.at !== int(a.draft_at) : !!d && !(body.startsWith(d.body.trim()) && (!d.subject || d.subject === subject) && theirs.every(f => ids.includes(f)))); need(!kept || !a.draft_at || a.anyway === true, d ? 'This letter was changed in another window after this one was opened.' : 'This letter was sent or deleted in another window.', 409);
  const { local, ext } = resolve(l, a.to), inet = ext.filter(n => !far(n)), net = ext.filter(far); need(!net.length || !a.files?.length, 'Network mail doesn’t support attachments. Remove the attachments or the recipient on the other board.'); if (net.length) post.check(l.user, net, subject, body); if (!away) limit('mail:' + l.user.id, 20, 300000, 'You have sent a lot of mail. Wait a few minutes.');
  if (!l.can('OPERATOR')) { const deaf = local.filter(([id]) => (userById(id)?.settings.ignore || []).some(x => x.toLowerCase() === l.user.name.toLowerCase())); need(!deaf.length, `${deaf[0]?.[1]} is not taking messages from you.`, 403); for (let n = local.length + ext.length; n--;) limit('mail-day:' + l.user.id, cfg('per_day'), 864e5, 'You have sent all the mail you can today. Come back tomorrow.'); }
  const batch = token(9); if (d && !kept) uploads.release('draft', d.id);
  // Files kept with a draft go with the letter. If it cannot be sent, they go back to the draft.
  const back = () => { if (d && !kept) for (const f of int_(d.files)) run(`UPDATE uploads SET kind='draft', ref=? WHERE id=? AND uid=? AND kind=''`, String(d.id), f.id, l.user.id); };
  // The newer draft keeps its files, and this letter gets its own.
  let own = []; try { if (d && kept) own = uploads.copy(l.user, ids.filter(f => theirs.includes(f)).map(uploads.row)).map(f => f.id); let n = 0; uploads.claim(l, ids.map(f => d && kept && theirs.includes(f) ? own[n++] : f), 'mail', batch, cfg('max_mb')); } catch (e) { for (const f of own) uploads.dropRow(uploads.row(f)); back(); throw e; }
  if (inet.length) { sending.add(batch); if (d && !kept) going.set(d.id, batch); try { const { sendOut } = await import('./gate.js'); await sendOut(l.user, inet, subject, body, uploads.paths('mail', batch)); } catch (e) { for (const f of own) uploads.dropRow(uploads.row(f)); uploads.release('mail', batch); back(); throw e; } finally { sending.delete(batch); if (d && !kept) going.delete(d.id); } }
  if (net.length) post.send(l.user, net, subject, body);
  deliver({ from_id: l.user.id, from_name: l.user.name, to: [...local, ...ext.map(e => [0, e])], subject, body, receipt: a.receipt, batch, reply_to: int(a.reply_to) }); if (d && !kept) { run('DELETE FROM drafts WHERE id=?', d.id); told(l); }
  return { ...(d && kept ? { kept: d.id } : {}), to: [...local.map(x => x[1]), ...ext] };
}
// What several letters are done to at once: [{ id, box }], or the older `ids` and `box`.
const picked = a => (Array.isArray(a.items) ? a.items : [].concat(a.ids ?? []).map(id => ({ id, box: a.box }))).slice(0, 200).map(x => ({ id: int(x?.id), box: x?.box === 'out' ? 'out' : x?.box === 'in' ? 'in' : undefined }));
const told = l => tell(l.user.id, 'mail', { unread: unread(l.user.id) });
const each = (l, a, del, fn) => { for (const { id, box } of picked(a)) { const m = get('SELECT * FROM mail WHERE id=?', id), copy = mine(m, l.user.id, box, del); if (copy) fn(m, copy); } told(l); return { counts: counts(l.user.id) }; };
const sweep = batch => { if (!get('SELECT 1 FROM mail WHERE batch=? AND NOT ((del_to=1 OR to_id=0) AND (del_from=1 OR from_id=0))', batch)) { run('DELETE FROM mail WHERE batch=?', batch); uploads.drop('mail', batch); } };
const put = (m, copy, me, del) => copy === 'in' ? run('UPDATE mail SET del_to=?, gone_to=? WHERE id=?', del, del === 2 ? now() : 0, m.id) : run('UPDATE mail SET del_from=?, gone_from=? WHERE batch=? AND from_id=?', del, del === 2 ? now() : 0, m.batch, me);
// Into the trash, where it can be put back until the trash is emptied. `forever` is for what is in there already, and for a board that keeps no trash.
export function remove(l, a) {
  const me = l.user.id, bin = cfg('trash_days') > 0, end = (m, copy) => { put(m, copy, me, 1); sweep(m.batch); };
  if (a.forever) { each(l, a, 2, end); return each(l, a, 0, end); } return each(l, a, 0, bin ? (m, copy) => put(m, copy, me, 2) : end);
}
const putBack = (l, a) => each(l, a, 2, (m, copy) => put(m, copy, l.user.id, 0));
const star = (l, a) => each(l, a, 0, (m, copy) => copy === 'in' ? run('UPDATE mail SET star_to=? WHERE id=?', a.on ? 1 : 0, m.id) : run('UPDATE mail SET star_from=? WHERE batch=? AND from_id=?', a.on ? 1 : 0, m.batch, l.user.id));
const seen = (l, a) => each(l, a, 0, (m, copy) => copy === 'in' && run('UPDATE mail SET read_at=? WHERE id=?', a.on ? m.read_at || now() : 0, m.id));
function empty(l) { const me = l.user.id, bs = all('SELECT DISTINCT batch FROM mail WHERE (to_id=? AND del_to=2) OR (from_id=? AND del_from=2)', me, me); run('UPDATE mail SET del_to=1 WHERE to_id=? AND del_to=2', me); run('UPDATE mail SET del_from=1 WHERE from_id=? AND del_from=2', me); for (const { batch } of bs) sweep(batch); told(l); return { counts: counts(me) }; }

/* ---------- drafts ---------- */
// A letter that is not finished, with its files. Only the one who is writing it can see it.
const MOST_DRAFTS = 100, int_ = s => { try { return JSON.parse(s); } catch { return []; } };
const draftOf = (l, id) => get('SELECT * FROM drafts WHERE id=? AND uid=?', int(id), l.user.id);
export const ownDraft = (u, ref) => !!get('SELECT 1 FROM drafts WHERE id=? AND uid=?', int(ref), u.id);
const drafts = (l, q) => { const w = str(q, 60).toLowerCase(); return all('SELECT * FROM drafts WHERE uid=? ORDER BY at DESC, id DESC', l.user.id).filter(d => !w || [d.who, d.subject, d.body].some(x => x.toLowerCase().includes(w))).map(d => ({ id: d.id, to_name: d.who, subject: d.subject, at: d.at, att: int_(d.files).length, start: d.body.replace(/\s+/g, ' ').slice(0, 80) })); };
// `lost` names files that were with it and are not on the board any more, so that it can say so.
function draft(l, { id }) { const d = draftOf(l, id); need(d, 'That draft is gone.', 404); need(!going.has(d.id), 'This letter is being sent just now, from another window.', 423); const files = uploads.listFor('draft', d.id); return { id: d.id, to: d.who, subject: d.subject, body: d.body, reply_to: d.reply_to, at: d.at, files, lost: int_(d.files).filter(f => !files.some(x => x.id === f.id)).map(f => f.name) }; }
// `at` is when the page last saved it. If somebody has saved it since, in another window perhaps, this one is kept as a draft of its own, and nothing is lost.
function saveDraft(l, a) {
  need(l.can('MAIL'), 'You need the MAIL key to send mail.', 403); limit('draft:' + l.user.id, 240, 60000, 'That is saving too often. Wait a moment.'); const was = a.id ? draftOf(l, a.id) : null, split = !!was && (going.has(was.id) || !!a.at && was.at !== int(a.at)), old = split ? null : was;
  need(old || get('SELECT COUNT(*) n FROM drafts WHERE uid=?', l.user.id).n < MOST_DRAFTS, `You have ${MOST_DRAFTS} drafts. Delete some first.`);
  const want = [].concat(a.files || []).map(int).filter(Boolean); need(want.length <= 10, 'Attach up to 10 files.'); const at = Math.max(now(), (old?.at || 0) + 1), v = [str(a.to, 300), str(a.subject, 120), text(a.body, 200000), int(a.reply_to)];
  return tx(() => {
    const id = old ? old.id : Number(run('INSERT INTO drafts(uid,at,made) VALUES(?,?,?)', l.user.id, at, at).lastInsertRowid), have = uploads.listFor('draft', id), fresh = want.filter(f => !have.some(x => x.id === f)), theirs = split ? (going.has(was.id) ? uploads.listFor('mail', going.get(was.id)) : uploads.listFor('draft', was.id)).map(f => f.id) : [];
    uploads.claim(l, [...fresh.filter(f => !theirs.includes(f)), ...(theirs.length ? uploads.copy(l.user, theirs.filter(f => want.includes(f)).map(uploads.row)).map(f => f.id) : [])], 'draft', id, cfg('max_mb')); for (const f of have) if (!want.includes(f.id)) uploads.dropRow(uploads.row(f.id));
    const files = uploads.listFor('draft', id); run('UPDATE drafts SET who=?, subject=?, body=?, reply_to=?, files=?, at=? WHERE id=?', ...v, JSON.stringify(files.map(f => ({ id: f.id, name: f.name }))), at, id); return { id, at, files, split, counts: counts(l.user.id) };
  });
}
// With `at`, only the version that the page has goes. One that was saved since from another window stays.
function dropDraft(l, { ids, at }) { let kept = 0; for (const id of [].concat(ids).slice(0, 200)) { const d = draftOf(l, id); if (!d) continue; if (going.has(d.id) || at && d.at !== int(at)) { kept++; continue; } uploads.drop('draft', d.id); run('DELETE FROM drafts WHERE id=?', d.id); } told(l); return { counts: counts(l.user.id), ...(kept ? { kept } : {}) }; }
// Files of a letter, for a letter that sends it on.
function bring(l, { id, box }) { const m = get('SELECT * FROM mail WHERE id=?', int(id)), me = l.user.id; need(mine(m, me, box) || mine(m, me, box, 2), 'That message is gone.', 404); limit('bring:' + me, 30, 600000); return uploads.copy(l.user, all(`SELECT * FROM uploads WHERE kind='mail' AND ref=?`, m.batch).filter(f => f.size <= cfg('max_mb') * 1048576)); }

// For offline readers: letters that somebody has not read, or all since a moment, oldest first.
export function bundle(l, { since = 0, after = 0, until = 0, most = 500 }) {
  const rows = all(`SELECT id,batch,from_name,to_name,subject,body,at,reply_to,read_at FROM mail WHERE to_id=?1 AND del_to=0 AND ${since ? 'at>?2' : '?2=0 AND read_at=0'} AND id>?4 AND (?5=0 OR id<=?5) ORDER BY id LIMIT ?3`, l.user.id, since, most + 1, after, until);
  return { more: rows.length > most, rows: rows.slice(0, most).map(m => ({ ...m, files: uploads.listFor('mail', m.batch) })) };
}
export const newest = l => get('SELECT COALESCE(MAX(id),0) n FROM mail WHERE to_id=?', l.user.id).n;
// Whether they have sent this letter to this person before, or this one came in before.
export const wrote = (l, { to, subject, body }) => !!get('SELECT 1 FROM mail WHERE from_id=? AND to_name=? COLLATE NOCASE AND subject=? AND body=?', l.user.id, String(to).trim(), str(subject, 120), text(body, 60000));
export const came = ({ from_name, to, subject, body }) => !!get('SELECT 1 FROM mail WHERE to_id=? AND from_name=? AND subject=? AND body=?', to, from_name, subject, body);
export const got = (l, id) => get('SELECT id,from_name FROM mail WHERE id=? AND to_id=? AND del_to<>1', int(id), l.user.id);
export const mayFetch = (u, batch) => !!get('SELECT 1 FROM mail WHERE batch=? AND ((to_id=? AND del_to<>1) OR (from_id=? AND del_from<>1))', batch, u.id, u.id);
export const rpc = { 'list': (l, a) => { l.at('Mail'); return list(l, a); }, 'read': read, 'send': (l, a) => send(l, a), 'remove': remove, 'folder': folder, 'back': putBack, 'star': star, 'seen': seen, 'empty': empty, 'draft': draft, 'draft.save': saveDraft, 'draft.drop': dropDraft, 'bring': bring, 'unread': l => unread(l.user.id) };
bus.on('user-deleted', id => { for (const d of all('SELECT id FROM drafts WHERE uid=?', id)) uploads.drop('draft', d.id); run('DELETE FROM drafts WHERE uid=?', id); for (const m of all('SELECT DISTINCT batch FROM mail WHERE to_id=? OR from_id=?', id, id)) { run('UPDATE mail SET del_to=1 WHERE batch=? AND to_id=?', m.batch, id); run('UPDATE mail SET del_from=1 WHERE batch=? AND from_id=?', m.batch, id); } });
// Read mail can be cleared away after a while. The copy kept by whoever sent it goes at the same age.
export function tidy() {
  // Files of a letter that was never kept, because the board stopped while it was being sent. A day old, like any upload nobody used.
  for (const u of all(`SELECT * FROM uploads WHERE kind='mail' AND at<? AND NOT EXISTS (SELECT 1 FROM mail WHERE batch=uploads.ref)`, now() - 864e5)) if (!sending.has(u.ref)) uploads.dropRow(u);
  // What has been in the trash long enough goes for good, each copy by itself.
  const bin = now() - cfg('trash_days') * 864e5; for (const { batch } of all('SELECT DISTINCT batch FROM mail WHERE (del_to=2 AND gone_to<?) OR (del_from=2 AND gone_from<?)', bin, bin)) { run('UPDATE mail SET del_to=1 WHERE batch=? AND del_to=2 AND gone_to<?', batch, bin); run('UPDATE mail SET del_from=1 WHERE batch=? AND del_from=2 AND gone_from<?', batch, bin); sweep(batch); }
  const days = cfg('keep_days'); if (!days) return; const old = now() - days * 864e5; run('UPDATE mail SET del_to=1 WHERE del_to<>1 AND read_at>0 AND read_at<?', old);
  for (const m of all('SELECT batch FROM mail GROUP BY batch HAVING SUM(NOT ((del_to=1 OR to_id=0) AND (del_from=1 OR from_id=0 OR at<?)))=0', old)) { run('DELETE FROM mail WHERE batch=?', m.batch); uploads.drop('mail', m.batch); }
}
export const limitMb = () => cfg('max_mb');
export const total = () => get('SELECT COUNT(*) n FROM mail').n;
