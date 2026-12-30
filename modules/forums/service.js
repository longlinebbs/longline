// Forums: groups, threads, "new since you last read", search, moderation.
import { all, get, run, tx, ftsQuery } from '../../lib/db.js';
import { broadcast, count, hasKey, int, limit, userById, need, now, str, text, written, tell, audit, bus, FORMER, isGuest, mentioned } from '../../lib/core.js';
import * as uploads from '../../lib/uploads.js';
import { setting } from '../../lib/modules.js';
const cfg = k => setting('forums', k);

const forum = (l, id) => { const f = get('SELECT * FROM forums WHERE id=?', int(id)); need(f && l.can(f.read_lock), 'That forum is not open to you.', 404); return f; };
// Replies that were written away from the board come all at once, so for those only the limit for a day holds.
const slow = (l, away) => { if (!away) limit('post:' + l.user.id, cfg('rate'), 300000, 'You have posted a lot. Wait a few minutes.'); if (!l.can('OPERATOR')) limit('post-day:' + l.user.id, cfg('per_day'), 864e5, 'You have posted all you can today. Come back tomorrow.'); };
// A forum that is shared with other boards. Each module for a kind of network says which are its own, and what holds there: { id, has(f), net(f, l), may(l, f), wrote(post), check(v, old) }.
const wires = new Map(), wire = f => [...wires.values()].find(w => w.has(f)); export const setWire = w => { wires.set(w.id, w); };
// Which of the networks like FidoNet a forum is on. The Console asks only when there is more than one to choose from.
export function networks() { const used = new Set(all(`SELECT DISTINCT ftn FROM forums WHERE echo<>''`).map(x => x.ftn)), l = [...wires.values()].filter(w => w.label && (w.id === 'ftnet' || w.open() || used.has(w.id))); return l.length < 2 ? [] : [['ftn', 'Network of that name', `select:${l.map(w => `${w.id}=${w.label().replace(/[,:=]/g, ' ')}`).join(',')}`, 'Which network the name above belongs to.']]; }
 const shared = (l, f) => wire(f)?.net(f, l) || undefined, abroad = (l, f) => { wire(f)?.may(l, f); };
// Which post a new one answers: the one it quotes, or else the last one before it that somebody else wrote.
export function answers(id, thread, body) {
  const uid = get('SELECT uid FROM posts WHERE id=?', id)?.uid, before = all('SELECT id,uid,who,body FROM posts WHERE thread=? AND id<? AND deleted=0 ORDER BY id DESC LIMIT 60', thread, id), q = body.split('\n').find(x => /^>+\s*\S{2}/.test(x))?.replace(/^>+\s*/, '').trim(); return q && before.find(x => x.body.split('\n').some(y => y.trim() === q)) || before.find(x => x.uid !== uid && !mine(uid, x)) || (before[0] && { ...before[0], own: true });
}
// Whether a post from another board is by the sysop who writes now. Anybody else who writes to that name means the sysop.
const mine = (uid, p) => !p.uid && hasKey(userById(uid), 'SYSOP') && String(setting('forums', 'also')).split('\n').some(n => n.trim() && n.trim().toLowerCase() === p.who.toLowerCase());
const isMod = (l, f) => l.can('OPERATOR') || (!!f.mod_lock && l.can(f.mod_lock));
// Somebody who follows a link into the middle of a thread has read that page, and not the ones before it. `upto` says how far they have read without a gap, and
// what they read beyond that is kept as stretches of its own until the gap is closed.
const AHEAD = (post, uid) => `EXISTS (SELECT 1 FROM read_ahead h WHERE h.uid=${uid} AND h.thread=${post}.thread AND ${post}.id BETWEEN h.a AND h.b)`;
const NEW = `(SELECT COUNT(*) FROM posts p LEFT JOIN read_thread r ON r.uid=?1 AND r.thread=p.thread WHERE p.forum=f.id AND p.deleted=0 AND p.uid<>?1 AND p.id>COALESCE((SELECT upto FROM read_forum WHERE uid=?1 AND forum=f.id),0) AND p.id>COALESCE(r.upto,0) AND NOT ${AHEAD('p', '?1')})`;

export function list(l) {
  return all(`SELECT f.*, (SELECT COUNT(*) FROM threads WHERE forum=f.id) threads, (SELECT COUNT(*) FROM posts WHERE forum=f.id AND deleted=0) posts,
    (SELECT last_at FROM threads WHERE forum=f.id ORDER BY last_at DESC, last_post DESC LIMIT 1) last_at, (SELECT last_who FROM threads WHERE forum=f.id ORDER BY last_at DESC, last_post DESC LIMIT 1) last_who, ${NEW} fresh FROM forums f ORDER BY f.sort, f.grp, f.name`, l.user.id)
    .filter(f => l.can(f.read_lock)).map(f => ({ id: f.id, grp: f.grp, name: f.name, descr: f.descr, threads: f.threads, posts: f.posts, last_at: f.last_at, last_who: f.last_who, fresh: f.fresh, write: l.can(f.write_lock) && l.can('POST'), net: shared(l, f)?.name }));
}
export const fresh = l => list(l).reduce((n, f) => n + f.fresh, 0);
export function threads(l, { forum: id, page = 0 }) {
  const f = forum(l, id); l.at(`Forums: ${f.name}`);
  const rows = all(`SELECT t.*, (SELECT COUNT(*) FROM posts p WHERE p.thread=t.id AND p.deleted=0 AND p.uid<>?1 AND p.id>MAX(COALESCE((SELECT upto FROM read_thread WHERE uid=?1 AND thread=t.id),0), COALESCE((SELECT upto FROM read_forum WHERE uid=?1 AND forum=t.forum),0)) AND NOT ${AHEAD('p', '?1')}) fresh
    FROM threads t WHERE t.forum=?2 ORDER BY t.pinned DESC, t.last_at DESC, t.last_post DESC LIMIT 41 OFFSET ?3`, l.user.id, f.id, Math.max(0, int(page)) * 40);
  return { forum: { id: f.id, name: f.name, descr: f.descr, write: l.can(f.write_lock) && l.can('POST'), mod: isMod(l, f), net: shared(l, f) }, rows: rows.slice(0, 40), more: rows.length > 40, draft: unfinished(l, f.id, 0) };
}
const uptoOf = (uid, thread, forum) => Math.max(get('SELECT upto FROM read_thread WHERE uid=? AND thread=?', uid, thread)?.upto || 0, get('SELECT upto FROM read_forum WHERE uid=? AND forum=?', uid, forum)?.upto || 0);
// Marks the posts from `a` to `b` as read. Where nothing unread stands before them, that is how far they have read, along with what they had read ahead right after it.
function readTo(uid, thread, upto, a, b) {
  const gap = (from, to) => !!get('SELECT 1 FROM posts p WHERE p.thread=? AND p.deleted=0 AND p.uid<>? AND p.id>? AND p.id<? LIMIT 1', thread, uid, from, to); if (b <= upto) return;
  tx(() => {
    for (const h of all('SELECT a,b FROM read_ahead WHERE uid=? AND thread=? ORDER BY a', uid, thread)) if (h.b >= a && h.a <= b || h.b < a && !gap(h.b, a) || h.a > b && !gap(b, h.a)) { a = Math.min(a, h.a); b = Math.max(b, h.b); run('DELETE FROM read_ahead WHERE uid=? AND thread=? AND a=?', uid, thread, h.a); }
    if (gap(upto, a)) return run('INSERT INTO read_ahead(uid,thread,a,b) VALUES(?,?,?,?)', uid, thread, a, b);
    run('INSERT INTO read_thread(uid,thread,upto) VALUES(?,?,?) ON CONFLICT(uid,thread) DO UPDATE SET upto=MAX(upto,excluded.upto)', uid, thread, b); run('DELETE FROM read_ahead WHERE uid=? AND thread=? AND b<=?', uid, thread, b);
  });
}
export function thread(l, { id, page = null, post = 0 }) {
  const t = get('SELECT * FROM threads WHERE id=?', int(id)); need(t, 'That thread is gone.', 404); const f = forum(l, t.forum), mod = isMod(l, f), PER = cfg('per_page');
  const total = get('SELECT COUNT(*) n FROM posts WHERE thread=?', t.id).n, pages = Math.max(1, Math.ceil(total / PER));
  const upto = uptoOf(l.user.id, t.id, f.id);
  if (page === null || page === undefined) page = upto ? Math.floor(Math.min(total - 1, get('SELECT COUNT(*) n FROM posts WHERE thread=? AND id<=?', t.id, upto).n) / PER) : 0;
  // A link to one post opens the page that it is on now, however many posts there are on a page.
  const aim = int(post) ? get('SELECT id FROM posts WHERE id=? AND thread=?', int(post), t.id) : null; if (aim) page = Math.floor(get('SELECT COUNT(*) n FROM posts WHERE thread=? AND id<?', t.id, aim.id).n / PER);
  page = Math.min(pages - 1, Math.max(0, int(page))); l.at(`Forums: ${f.name}`);
  const ahead = all('SELECT a,b FROM read_ahead WHERE uid=? AND thread=?', l.user.id, t.id), posts = all('SELECT * FROM posts WHERE thread=? ORDER BY id LIMIT ? OFFSET ?', t.id, PER, page * PER).map(p => ({ id: p.id, who: p.deleted ? '' : p.who, body: p.deleted ? '' : p.body, art: !p.deleted && p.art || undefined, at: p.at, edited: p.edited, deleted: p.deleted, mine: p.uid === l.user.id, fresh: p.id > upto && p.uid !== l.user.id && !ahead.some(h => p.id >= h.a && p.id <= h.b), files: p.deleted ? [] : uploads.listFor('post', p.id) }));
  if (posts.length) readTo(l.user.id, t.id, upto, posts[0].id, posts.at(-1).id);
  return { id: t.id, subject: t.subject, pinned: t.pinned, locked: t.locked, forum: { id: f.id, name: f.name, net: shared(l, f) }, posts, page, pages, mod, write: l.can(f.write_lock) && l.can('POST') && (!t.locked || mod), follow: follows(l.user.id, t.id), draft: unfinished(l, 0, t.id), ...(int(post) ? { aim: aim?.id || 0 } : {}) };
}
// A number is never used twice, even after what had it is gone, because what people have read is kept by number.
const NEXT = w => `(SELECT MAX(COALESCE((SELECT MAX(id) FROM ${w}),0), id)+1 FROM tops WHERE name='${w}')`;
// What a thread says about itself comes from the post in it that was written last, which on a network need not be the one that came last. One with none left goes.
function settle(id) {
  const p = get('SELECT at,who,(SELECT MAX(id) FROM posts WHERE thread=?1 AND deleted=0) id FROM posts WHERE thread=?1 AND deleted=0 ORDER BY at DESC, posts.id DESC LIMIT 1', id); if (!p) { run('DELETE FROM read_ahead WHERE thread=?', id); return run('DELETE FROM threads WHERE id=?', id); }
  run('UPDATE threads SET last_at=?, last_who=?, last_post=?, posts=(SELECT COUNT(*) FROM posts WHERE thread=?4 AND deleted=0) WHERE id=?4', p.at, p.who, p.id, id);
}
function addPost(l, t, body, files) {
  const r = run(`INSERT INTO posts(id,thread,forum,uid,who,body,at) VALUES(${NEXT('posts')},?,?,?,?,?,?)`, t.id, t.forum, l.user.id, l.user.name, body, now()), id = Number(r.lastInsertRowid);
  uploads.claim(l, files, 'post', id, cfg('max_mb')); run('INSERT INTO post_fts(rowid,subject,body,who) VALUES(?,?,?,?)', id, t.subject, body, l.user.name);
  run('UPDATE threads SET last_at=?, last_who=?, last_post=?, posts=posts+1 WHERE id=?', now(), l.user.name, id, t.id);
  for (const w of wires.values()) w.wrote({ id, thread: t.id, forum: t.forum, body });
  readTo(l.user.id, t.id, uptoOf(l.user.id, t.id, t.forum), id, id); return id; // their own post is read, and what came before it only if they saw it
}
// Whoever has written in a thread hears about replies, and so does anybody who pressed Follow. Pressing it again stops that.
const followers = t => all(`SELECT uid FROM (SELECT uid FROM posts WHERE thread=?1 AND deleted=0 UNION SELECT uid FROM thread_follow WHERE thread=?1 AND want=1) WHERE uid NOT IN (SELECT uid FROM thread_follow WHERE thread=?1 AND want=0)`, t.id).map(r => r.uid).filter(Boolean);
const follows = (uid, id) => { const r = get('SELECT want FROM thread_follow WHERE uid=? AND thread=?', uid, id); return r ? !!r.want : !!get('SELECT 1 FROM posts WHERE thread=? AND uid=? AND deleted=0', id, uid); };
export function follow(l, { id, on }) { const t = get('SELECT * FROM threads WHERE id=?', int(id)); need(t, 'That thread is gone.', 404); forum(l, t.forum); run('INSERT INTO thread_follow(uid,thread,want) VALUES(?,?,?) ON CONFLICT(uid,thread) DO UPDATE SET want=excluded.want', l.user.id, t.id, on ? 1 : 0); return { follow: !!on }; }
export const waiting = (uid, id, post) => { const t = get('SELECT * FROM threads WHERE id=?', id), f = t && get('SELECT * FROM forums WHERE id=?', t.forum); return !!f && hasKey(userById(uid), f.read_lock) && follows(uid, id) && !!get(`SELECT 1 FROM posts WHERE thread=?2 AND id>=?3 AND deleted=0 AND uid<>?1 AND id>MAX(COALESCE((SELECT upto FROM read_thread WHERE uid=?1 AND thread=?2),0), COALESCE((SELECT upto FROM read_forum WHERE uid=?1 AND forum=?4),0)) AND NOT ${AHEAD('posts', '?1')}`, uid, id, post, t.forum); };
// Members named with an @ in a post hear of it, if they may read the forum. Those who follow the thread hear anyway.
const callOut = (l, f, t, id, body, told = new Set()) => { for (const u of mentioned(body)) { if (u.id === l.user.id || told.has(u.id)) continue; const m = userById(u.id); if (!m || !hasKey(m, f.read_lock) || (m.settings.ignore || []).some(x => x.toLowerCase() === l.user.name.toLowerCase())) continue; tell(u.id, 'notice', { text: `${l.user.name} mentioned you in \u201c${t.subject}\u201d.`, href: `#/thread/${t.id}` }); bus.emit('wrote', u.id, { kind: 'mention', ref: t.id, post: id, who: l.user.name, subject: t.subject }); } };
export const mentionWaiting = (uid, id, post) => { const t = get('SELECT * FROM threads WHERE id=?', id), f = t && get('SELECT * FROM forums WHERE id=?', t.forum); return !!f && hasKey(userById(uid), f.read_lock) && !!get('SELECT 1 FROM posts WHERE id=? AND deleted=0', post) && !get('SELECT 1 FROM read_thread WHERE uid=? AND thread=? AND upto>=?', uid, id, post) && !get('SELECT 1 FROM read_ahead WHERE uid=? AND thread=? AND ? BETWEEN a AND b', uid, id, post); };
const announce = (f, t, id, l) => { count('posts'); broadcast('post', { forum: f.id, thread: t.id, id, who: l.user.name, subject: t.subject, name: f.name }, x => x.can(f.read_lock) && x.user.id !== l.user.id); };
export function start(l, a, away) {
  const f = forum(l, a.forum); need(l.can('POST') && l.can(f.write_lock), 'You can read this forum but not post in it.', 403);
  const subject = str(a.subject, 120), body = written(a.body, 'post'); need(subject, 'Give the thread a subject.'); need(body, 'Write something first.'); abroad(l, f); slow(l, away);
  return tx(() => { const r = run(`INSERT INTO threads(id,forum,subject,uid,who,at,last_at,last_who) VALUES(${NEXT('threads')},?,?,?,?,?,?,?)`, f.id, subject, l.user.id, l.user.name, now(), now(), l.user.name); const t = { id: Number(r.lastInsertRowid), forum: f.id, subject }; const id = addPost(l, t, body, spend(l, a)); announce(f, t, id, l); callOut(l, f, t, id, body); audit(l.user.name, `Started thread “${t.subject}” in ${f.name}`); return { thread: t.id, id }; });
}
export function reply(l, a, away) {
  const t = get('SELECT * FROM threads WHERE id=?', int(a.thread)); need(t, 'That thread is gone.', 404); const f = forum(l, t.forum); need(l.can('POST') && l.can(f.write_lock), 'You can read this forum but not post in it.', 403);
  need(!t.locked || isMod(l, f), 'This thread is locked.', 403); const body = written(a.body, 'post'); need(body, 'Write something first.'); abroad(l, f); slow(l, away);
  return tx(() => {
    const id = addPost(l, t, body, spend(l, a)); announce(f, t, id, l); audit(l.user.name, `Replied in “${t.subject}” in ${f.name}`);
    const told = new Set(); for (const uid of followers(t)) if (uid !== l.user.id && hasKey(userById(uid), f.read_lock)) { told.add(uid); tell(uid, 'reply', { thread: t.id, who: l.user.name, subject: t.subject }); bus.emit('wrote', uid, { kind: 'thread', ref: t.id, post: id, who: l.user.name, subject: t.subject }); }
    callOut(l, f, t, id, body, told);
    return { thread: t.id, id };
  });
}
// A post that came from another board. Nobody here wrote it, so it belongs to no account, and its name says which board it is from. Those who follow the thread hear of it unless it is `quiet`.
export function bring({ forum: fid, thread: tid, subject, who, body, art = '', at, quiet }) {
  let t = tid ? get('SELECT * FROM threads WHERE id=? AND forum=?', tid, fid) : null; if (!t) { const r = run(`INSERT INTO threads(id,forum,subject,uid,who,at,last_at,last_who) VALUES(${NEXT('threads')},?,?,0,?,?,?,?)`, fid, subject, who, at, at, who); t = { id: Number(r.lastInsertRowid), forum: fid, subject, last_at: 0 }; }
  const id = Number(run(`INSERT INTO posts(id,thread,forum,uid,who,body,art,at) VALUES(${NEXT('posts')},?,?,0,?,?,?,?)`, t.id, fid, who, body, art, at).lastInsertRowid); run('INSERT INTO post_fts(rowid,subject,body,who) VALUES(?,?,?,?)', id, t.subject, body, who); run('UPDATE threads SET last_who=CASE WHEN ?1>=last_at THEN ?2 ELSE last_who END, last_at=MAX(last_at,?1), last_post=?3, posts=posts+1 WHERE id=?4', at, who, id, t.id);
  if (!quiet) { const f = get('SELECT * FROM forums WHERE id=?', fid); for (const uid of followers(t)) if (hasKey(userById(uid), f.read_lock)) { tell(uid, 'reply', { thread: t.id, who, subject: t.subject }); bus.emit('wrote', uid, { kind: 'thread', ref: t.id, post: id, who, subject: t.subject }); } }
  return { id, thread: t.id };
}
// What a shared forum begins with is not news to anybody: the posts that came in after number `from`. What members wrote here meanwhile stays as new as it was.
// Somebody with nothing else to read there has read the forum up to now. For the others, only those posts are marked, run by run in each thread.
export async function settled(id, from, which = `SELECT 1 FROM netmsgs n WHERE n.post=p.id AND n.state='in'`) {
  const CAME = `EXISTS (${which}) AND p.id>${int(from)}`, behind = [];
  tx(() => {
    const top = get('SELECT COALESCE(MAX(id),0) n FROM posts').n; for (const { id: uid } of all('SELECT id FROM users')) {
      if (get(`SELECT 1 FROM posts p LEFT JOIN read_thread r ON r.uid=?1 AND r.thread=p.thread WHERE p.forum=?2 AND p.deleted=0 AND p.uid<>?1 AND p.id>COALESCE((SELECT upto FROM read_forum WHERE uid=?1 AND forum=?2),0) AND p.id>COALESCE(r.upto,0) AND NOT ${AHEAD('p', '?1')} AND NOT (${CAME}) LIMIT 1`, uid, id)) behind.push(uid);
      else run('INSERT INTO read_forum(uid,forum,upto) VALUES(?,?,?) ON CONFLICT(uid,forum) DO UPDATE SET upto=MAX(upto,excluded.upto)', uid, id, top);
    }
  }); if (!behind.length) return;
  const runs = [], open = new Map(); for (const p of all(`SELECT p.id,p.thread,(${CAME}) came FROM posts p WHERE p.forum=? AND p.deleted=0 AND p.id>? ORDER BY p.id`, id, int(from))) { let r = open.get(p.thread); if (!p.came) { open.delete(p.thread); continue; } if (!r) { r = [p.thread, p.id, p.id]; runs.push(r); open.set(p.thread, r); } r[2] = p.id; }
  const who = JSON.stringify(behind); for (let i = 0; i < runs.length; i += 20) { tx(() => { for (const [t, a, b] of runs.slice(i, i + 20)) run('INSERT INTO read_ahead(uid,thread,a,b) SELECT value,?,?,? FROM json_each(?) WHERE value IN (SELECT id FROM users) ON CONFLICT(uid,thread,a) DO UPDATE SET b=MAX(b,excluded.b)', t, a, b, who); }); await new Promise(ok => setImmediate(ok)); }
}
/* ---------- unfinished posts ---------- */
// What somebody is still writing, with its files: a new thread in a forum, or a reply in a thread. Only they can see it. It is theirs to keep when the thread has
// been locked or is gone, or when the forum has been closed to them, so nothing here asks for that.
const MOST = 100, names = s => { try { return JSON.parse(s); } catch { return []; } };
const draftOf = (l, id) => get('SELECT * FROM post_drafts WHERE id=? AND uid=?', int(id), l.user.id);
export const ownDraft = (u, ref) => !!get('SELECT 1 FROM post_drafts WHERE id=? AND uid=?', int(ref), u.id);
const whole = d => { const files = uploads.listFor('postdraft', d.id); return { id: d.id, at: d.at, subject: d.subject, body: d.body, files, lost: names(d.files).filter(f => !files.some(x => x.id === f.id)).map(f => f.name) }; };
const unfinished = (l, f, t) => { if (isGuest(l.user)) return null; const d = t ? get('SELECT * FROM post_drafts WHERE uid=? AND thread=? ORDER BY at DESC, id DESC LIMIT 1', l.user.id, t) : get('SELECT * FROM post_drafts WHERE uid=? AND forum=? AND thread=0 ORDER BY at DESC, id DESC LIMIT 1', l.user.id, f); return d ? whole(d) : null; };
export function drafts(l) {
  if (isGuest(l.user)) return []; return all('SELECT * FROM post_drafts WHERE uid=? ORDER BY at DESC, id DESC', l.user.id).map(d => {
    const t = d.thread ? get('SELECT * FROM threads WHERE id=?', d.thread) : null, f = get('SELECT * FROM forums WHERE id=?', t ? t.forum : d.thread ? 0 : d.forum), sees = !!f && l.can(f.read_lock);
    return { ...whole(d), reply: !!d.thread, place: sees ? (t ? t.subject : f.name) : '', href: sees ? (t ? `#/thread/${t.id}` : `#/forums/${f.id}`) : '', post: sees && l.can('POST') && l.can(f.write_lock) && (!t?.locked || isMod(l, f)), locked: sees && !!t?.locked };
  });
}
// `at` is when the page last saved it. If another window has saved it since, this one is kept beside it, and nothing is lost.
export function saveDraft(l, a) {
  need(!isGuest(l.user) && l.can('POST'), 'You need the POST key to write here.', 403); limit('postdraft:' + l.user.id, 240, 60000, 'That is saving too often. Wait a moment.');
  const was = a.id ? draftOf(l, a.id) : null, old = was && was.at === int(a.at) ? was : null, body = text(a.body, 200000), subject = str(a.subject, 120), want = [].concat(a.files || []).map(int).filter(Boolean); need(want.length <= 10, 'Attach up to 10 files.');
  if (!old) { need(get('SELECT COUNT(*) n FROM post_drafts WHERE uid=?', l.user.id).n < MOST, `You have ${MOST} unfinished posts. Delete some first.`); need(int(a.thread) ? get('SELECT 1 FROM threads WHERE id=?', int(a.thread)) || was : get('SELECT 1 FROM forums WHERE id=?', int(a.forum)) || was, 'That thread is gone.', 404); }
  return tx(() => {
    const at = Math.max(now(), (old?.at || 0) + 1), id = old ? old.id : Number(run('INSERT INTO post_drafts(uid,forum,thread) VALUES(?,?,?)', l.user.id, int(a.thread) ? 0 : int(a.forum), int(a.thread)).lastInsertRowid), have = uploads.listFor('postdraft', id).map(f => f.id), theirs = was && !old ? uploads.listFor('postdraft', was.id).map(f => f.id) : [];
    uploads.claim(l, [...want.filter(f => !have.includes(f) && !theirs.includes(f)), ...uploads.copy(l.user, theirs.filter(f => want.includes(f)).map(uploads.row)).map(f => f.id)], 'postdraft', id, cfg('max_mb')); for (const f of have) if (!want.includes(f)) uploads.dropRow(uploads.row(f));
    const files = uploads.listFor('postdraft', id); run('UPDATE post_drafts SET subject=?, body=?, files=?, at=? WHERE id=?', subject, body, JSON.stringify(files.map(f => ({ id: f.id, name: f.name }))), at, id); return { id, at };
  });
}
// With `at`, only the version that the page has goes.
export function dropDraft(l, { ids, at }) { let kept = 0; for (const id of [].concat(ids).slice(0, MOST)) { const d = draftOf(l, id); if (!d) continue; if (at && d.at !== int(at)) { kept++; continue; } uploads.drop('postdraft', d.id); run('DELETE FROM post_drafts WHERE id=?', d.id); } return kept ? { kept } : {}; }
// The post that a draft became takes its files, and the draft goes in the same moment. One that another window has changed since stays, and the post gets copies.
function spend(l, a) {
  const d = a.draft ? draftOf(l, a.draft) : null, ids = [].concat(a.files || []).map(int).filter(Boolean); if (!d) return ids; if (d.at === int(a.draft_at)) { uploads.release('postdraft', d.id); run('DELETE FROM post_drafts WHERE id=?', d.id); return ids; }
  const theirs = uploads.listFor('postdraft', d.id).map(f => f.id); return ids.flatMap(f => theirs.includes(f) ? uploads.copy(l.user, [uploads.row(f)]).map(x => x.id) : [f]);
}
const own = (l, id) => { const p = get('SELECT * FROM posts WHERE id=?', int(id)); need(p && !p.deleted, 'That post is gone.', 404); const f = forum(l, p.forum), mod = isMod(l, f); need(mod || p.uid === l.user.id, 'That is not your post.', 403); return { p, f, mod }; };
export function edit(l, { id, body }) { const { p, f, mod } = own(l, id), mins = cfg('edit_minutes'); need(mod || !mins || now() - p.at < mins * 60000, `Posts can be changed for ${mins} minute${mins === 1 ? '' : 's'}. That time is up.`, 403); need(mod || (l.can('POST') && l.can(f.write_lock) && !get('SELECT locked FROM threads WHERE id=?', p.thread).locked), 'This thread is locked.', 403); body = written(body, 'post'); need(body, 'Write something first.'); run("UPDATE posts SET body=?, art='', edited=? WHERE id=?", body, now(), p.id); run('UPDATE post_fts SET body=? WHERE rowid=?', body, p.id); if (p.uid !== l.user.id) audit(l.user.name, `Edited post ${p.id} by ${p.who}`); }
export function remove(l, { id }) {
  const { p, f } = own(l, id);
  tx(() => {
    run("UPDATE posts SET deleted=1, body=?, art='' WHERE id=?", '', p.id); run('DELETE FROM post_fts WHERE rowid=?', p.id); uploads.drop('post', p.id); run('UPDATE reports SET done=1 WHERE post=?', p.id); settle(p.thread);
  }); audit(l.user.name, `Removed post ${p.id} by ${p.who} in ${f.name}`);
  return { gone: !get('SELECT 1 FROM threads WHERE id=?', p.thread) };
}
export function moderate(l, a) {
  const t = get('SELECT * FROM threads WHERE id=?', int(a.id)); need(t, 'That thread is gone.', 404); const f = forum(l, t.forum); need(isMod(l, f), 'Only moderators can do that.', 403);
  if ('pinned' in a) run('UPDATE threads SET pinned=? WHERE id=?', a.pinned ? 1 : 0, t.id); if ('locked' in a) run('UPDATE threads SET locked=? WHERE id=?', a.locked ? 1 : 0, t.id);
  if (a.forum) { const to = forum(l, a.forum); need(isMod(l, to), 'You do not moderate that forum.', 403); run('UPDATE threads SET forum=? WHERE id=?', to.id, t.id); run('UPDATE posts SET forum=? WHERE thread=?', to.id, t.id); }
  audit(l.user.name, `Moderated thread ${t.id} “${t.subject}”`);
}
export function catchup(l, { forum: id }) { const top = get('SELECT COALESCE(MAX(id),0) n FROM posts').n; for (const f of id ? [forum(l, id)] : list(l)) run('INSERT INTO read_forum(uid,forum,upto) VALUES(?,?,?) ON CONFLICT(uid,forum) DO UPDATE SET upto=excluded.upto', l.user.id, f.id, top); run('DELETE FROM read_ahead WHERE uid=? AND b<=(SELECT COALESCE(MAX(upto),0) FROM read_forum WHERE uid=? AND forum=(SELECT forum FROM threads WHERE id=read_ahead.thread))', l.user.id, l.user.id); }
// Quick-scan: threads with something new, across every forum the member can read.
export function scan(l, quiet) {
  if (quiet !== true) l.at('Forums: new posts'); const ok = new Map(all('SELECT * FROM forums').filter(f => l.can(f.read_lock)).map(f => [f.id, f.name]));
  const unread = 'p.thread=t.id AND p.deleted=0 AND p.uid<>?1 AND p.id>MAX(COALESCE(r.upto,0),COALESCE(a.upto,0)) AND NOT ' + AHEAD('p', '?1');
  return all(`SELECT t.id,t.forum,t.subject,t.last_at,t.last_who,t.last_post,t.posts,(SELECT COUNT(*) FROM posts p WHERE ${unread}) fresh FROM threads t LEFT JOIN read_thread r ON r.uid=?1 AND r.thread=t.id LEFT JOIN read_forum a ON a.uid=?1 AND a.forum=t.forum
    WHERE t.last_post>MAX(COALESCE(r.upto,0),COALESCE(a.upto,0)) AND t.forum IN (SELECT value FROM json_each(?2)) AND EXISTS (SELECT 1 FROM posts p WHERE ${unread}) ORDER BY t.last_post DESC LIMIT 100`, l.user.id, JSON.stringify([...ok.keys()])).map(t => ({ ...t, name: ok.get(t.forum) }));
}
// For offline readers: the posts in these forums that somebody has not read, or all since a moment, oldest first. Each knows the post before it in its thread.
export function bundle(l, { forums: ids, since = 0, after = 0, until = 0, most = 1000 }) {
  const ok = list(l).map(f => f.id).filter(id => ids.includes(id)), rows = all(`SELECT p.id,p.thread,p.forum,p.who,p.body,p.at,t.subject,(SELECT MAX(q.id) FROM posts q WHERE q.thread=p.thread AND q.id<p.id AND q.deleted=0) ref FROM posts p JOIN threads t ON t.id=p.thread LEFT JOIN read_thread r ON r.uid=?1 AND r.thread=p.thread LEFT JOIN read_forum a ON a.uid=?1 AND a.forum=p.forum
    WHERE p.deleted=0 AND p.forum IN (SELECT value FROM json_each(?2)) AND ${since ? 'p.at>?3' : `?3=0 AND p.uid<>?1 AND p.id>MAX(COALESCE(r.upto,0),COALESCE(a.upto,0)) AND NOT ${AHEAD('p', '?1')}`} AND p.id>?5 AND (?6=0 OR p.id<=?6) ORDER BY p.id LIMIT ?4`, l.user.id, JSON.stringify(ok), since, most + 1, after, until);
  return { more: rows.length > most, rows: rows.slice(0, most).map(p => ({ ...p, to: p.ref ? get('SELECT who FROM posts WHERE id=?', p.ref)?.who || 'All' : 'All', files: uploads.listFor('post', p.id) })) };
}
export const wrote = (l, { conf, body }) => !!get('SELECT 1 FROM posts WHERE uid=? AND forum=? AND body=?', l.user.id, conf, text(body, 60000));
export const newest = () => get('SELECT COALESCE(MAX(id),0) n FROM posts').n;
// They have taken these with them: { thread: [[first, last], …] }, with every post between the two.
export function took(l, threads_) { tx(() => { for (const [id, runs] of Object.entries(threads_)) { const t = get('SELECT id,forum FROM threads WHERE id=?', int(id)); if (t) for (const [a, b] of Array.isArray(runs[0]) ? runs : [runs]) readTo(l.user.id, t.id, uptoOf(l.user.id, t.id, t.forum), int(a), int(b)); } }); }
// Where a reply from an offline reader belongs: the thread of the post it answers, if that is in the forum that it was written for, or the newest one there with that subject.
export function threadFor(l, { forum: id, post, subject }) {
  const f = forum(l, id), p = int(post) ? get('SELECT thread FROM posts WHERE id=? AND forum=?', int(post), f.id) : null; if (p && get('SELECT 1 FROM threads WHERE id=?', p.thread)) return p.thread;
  const s = str(subject, 200), plain = s.replace(/^(re: *)+/i, ''); return s === plain ? 0 : get('SELECT id FROM threads WHERE forum=? AND subject=? COLLATE NOCASE ORDER BY last_post DESC LIMIT 1', f.id, plain.slice(0, 120))?.id || 0;
}
export function search(l, { q }) {
  const m = ftsQuery(q); if (!m) return []; const ok = new Map(all('SELECT * FROM forums').filter(f => l.can(f.read_lock)).map(f => [f.id, f.name]));
  return all(`SELECT p.id,p.thread,p.forum,p.who,p.at,t.subject,snippet(post_fts,1,'','','…',18) snip FROM post_fts JOIN posts p ON p.id=post_fts.rowid JOIN threads t ON t.id=p.thread WHERE post_fts MATCH ? ORDER BY rank LIMIT 200`, m).filter(p => ok.has(p.forum)).slice(0, 40).map(p => ({ ...p, name: ok.get(p.forum) }));
}
export function report(l, { id, reason }) { const p = get('SELECT * FROM posts WHERE id=? AND deleted=0', int(id)); need(p, 'That post is gone.'); forum(l, p.forum); limit('report:' + l.user.id, 5, 3600000); run('INSERT INTO reports(post,uid,who,reason,at) VALUES(?,?,?,?,?)', p.id, l.user.id, l.user.name, str(reason, 300), now()); audit(l.user.name, `Reported a post by ${p.who}`); broadcast('notice', { text: `${l.user.name} reported a post by ${p.who}.` }, x => x.can('OPERATOR')); }
export const mayFetch = (l, ref) => { const p = get('SELECT f.read_lock FROM posts p JOIN forums f ON f.id=p.forum WHERE p.id=?', int(ref)); return !!p && l.can(p.read_lock); };
export const rpc = { 'list': l => { l.at('Forums'); return list(l); }, 'threads': threads, 'thread': thread, 'start': (l, a) => start(l, a), 'reply': (l, a) => reply(l, a), 'follow': follow, 'edit': edit, 'remove': remove, 'moderate': moderate, 'catchup': catchup, 'scan': scan, 'report': report, 'drafts': drafts, 'draft': (l, a) => unfinished(l, int(a.forum), int(a.thread)), 'draft.save': saveDraft, 'draft.drop': dropDraft };
export const limitMb = () => cfg('max_mb');
export const countBy = uid => get('SELECT COUNT(*) n FROM posts WHERE uid=? AND deleted=0', uid).n;
export const total = () => get('SELECT COUNT(*) n FROM posts WHERE deleted=0').n;
export const reports = () => all('SELECT r.id,r.who,r.reason,p.who author,p.thread,substr(p.body,1,200) body FROM reports r JOIN posts p ON p.id=r.post WHERE r.done=0 ORDER BY r.id LIMIT 50');
export function dismiss(l, { id }) { need(l.can('OPERATOR'), 'Only operators can do that.', 403); run('UPDATE reports SET done=1 WHERE id=?', int(id)); }
export function checkForum(v, old) { for (const w of wires.values()) w.check?.(v, old); if (!v.conf) return; need(!(v.echo ?? old?.echo), 'A forum can be on one network only. Clear its name on FidoNet, or set this to 0.'); need(v.conf <= 65535, 'A number on the network goes up to 65535.'); const f = get('SELECT name FROM forums WHERE conf=? AND id<>?', v.conf, old?.id || 0); need(!f, `${f?.name} has that number already.`); }
export function emptyForum(id) { for (const p of all('SELECT id FROM posts WHERE forum=?', id)) { uploads.drop('post', p.id); run('DELETE FROM post_fts WHERE rowid=?', p.id); } }
rpc.dismiss = dismiss;
// An account is closing. Its posts stay without the name, or go if the sysop says so.
bus.on('user-deleted', (id, name, wipe) => tx(() => {
  for (const d of all('SELECT id FROM post_drafts WHERE uid=?', id)) uploads.drop('postdraft', d.id); run('DELETE FROM post_drafts WHERE uid=?', id);
  if (wipe) for (const p of all('SELECT id,thread FROM posts WHERE uid=? AND deleted=0', id)) { run(`UPDATE posts SET deleted=1, body='', art='' WHERE id=?`, p.id); run('DELETE FROM post_fts WHERE rowid=?', p.id); uploads.drop('post', p.id); run('UPDATE reports SET done=1 WHERE post=?', p.id); settle(p.thread); }
  else for (const p of all('SELECT id FROM posts WHERE uid=? AND deleted=0', id)) run('UPDATE post_fts SET who=? WHERE rowid=?', FORMER, p.id);
  run('UPDATE threads SET last_who=? WHERE last_post IN (SELECT id FROM posts WHERE uid=?)', FORMER, id); run('UPDATE threads SET who=? WHERE uid=?', FORMER, id); run('UPDATE posts SET who=? WHERE uid=?', FORMER, id); run('UPDATE reports SET who=? WHERE uid=?', FORMER, id);
}));
