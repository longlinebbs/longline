// What the board already knows about a member. It is read from the board's own database, which is opened so that nothing in it can be changed.
// Longline does not promise how that database is laid out. So each question stands alone: one that a later version cannot answer is left out,
// its badges wait, and the sysop is told.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const J = s => { try { return JSON.parse(s); } catch { return null; } }, saved = (db, module, k) => { const r = db.prepare('SELECT v FROM moddata WHERE module=? AND k=?').get(module, k); return r ? J(r.v) : null; };
const n = (db, sql, ...a) => Number(db.prepare(sql).get(...a)?.n || 0);
const FACTS = {
  posts: (db, u) => ({ posts: n(db, 'SELECT COUNT(*) n FROM posts WHERE uid=? AND deleted=0', u.id), seasonPosts: n(db, 'SELECT COUNT(*) n FROM posts WHERE uid=? AND deleted=0 AND at>=?', u.id, u.season.from), lastPosts: u.last ? n(db, 'SELECT COUNT(*) n FROM posts WHERE uid=? AND deleted=0 AND at>=? AND at<?', u.id, u.last.from, u.last.to) : 0 }),
  threads: (db, u) => ({ threads: n(db, 'SELECT COUNT(*) n FROM threads t WHERE t.uid=? AND (SELECT COUNT(DISTINCT p.uid) FROM posts p WHERE p.thread=t.id AND p.deleted=0 AND p.uid<>t.uid AND p.uid>0)>=3', u.id) }),
  votes: (db, u) => ({ votes: n(db, 'SELECT COUNT(*) n FROM ballots WHERE uid=?', u.id) }),
  files: (db, u) => ({ files: n(db, 'SELECT COUNT(*) n FROM files WHERE uid=? AND approved=1', u.id) }),
  art: (db, u) => ({ art: n(db, 'SELECT COUNT(*) n FROM art WHERE uid=? AND shared=1', u.id) }),
  videos: (db, u) => ({ videos: n(db, "SELECT COUNT(*) n FROM videos WHERE uid=? AND approved=1 AND status='ready'", u.id) }),
  songs: (db, u) => ({ songs: n(db, "SELECT COUNT(*) n FROM songs WHERE uid=? AND approved=1 AND status='ready'", u.id) }),
  years: (db, u) => { const a = new Date(u.created), b = new Date(u.now); return { years: u.created ? Math.max(0, b.getFullYear() - a.getFullYear() - (b.getMonth() * 100 + b.getDate() < a.getMonth() * 100 + a.getDate() ? 1 : 0)) : 0 }; },
  bounties: (db, u) => { const l = db.prepare("SELECT game FROM bounties WHERE done=1 AND winner=? COLLATE NOCASE AND ends>=?").all(u.name, u.created || 0); return { bounties: l.length, casino: l.filter(x => x.game === 'Casino').length }; },
  trivia: (db, u) => ({ trivia: saved(db, 'trivia', 's:' + u.id)?.wins || 0 }),
  four: (db, u) => ({ four: saved(db, 'dropfour', 'r:' + u.id)?.w || 0 }),
  puzzles: (db, u) => { const p = saved(db, 'puzzles', 'u:' + u.id), days = p?.paid || {}; return { puzzles: p?.n || 0, streak: p?.best || 0, sweep: Math.max(0, ...Object.values(days).map(l => l.length)), solved: Object.fromEntries(Object.entries(days).filter(([, l]) => l.length)) }; },
  // Every sign-in since the last one looked at, for the days and hours, and for how they called.
  visits: (db, u) => { const l = db.prepare("SELECT id, at, what FROM audit WHERE id>? AND who=? COLLATE NOCASE AND at>=? AND what LIKE 'Signed in from %' ORDER BY id").all(u.seen || 0, u.name, u.created || 0); return { signed: l.map(x => ({ id: Number(x.id), at: Number(x.at), term: /\((telnet|ssh)\)\s*$/.test(x.what) })) }; },
};
// What counts as having tried a part of the board, for the Explorer challenge.
const has = sql => (db, u) => !!db.prepare(sql).get(u.id), played = (m, k) => (db, u) => !!saved(db, m, k + u.id);
export const PLACES = {
  chat: ['Chat', 'say something', has("SELECT 1 FROM chatlog WHERE uid=? LIMIT 1")], forums: ['Forums', 'write a post', has('SELECT 1 FROM posts WHERE uid=? AND deleted=0 LIMIT 1')], mail: ['Mail', 'send a letter', has('SELECT 1 FROM mail WHERE from_id=? LIMIT 1')], polls: ['Polls', 'vote', has('SELECT 1 FROM ballots WHERE uid=? LIMIT 1')], videos: ['Videos', 'watch one', has('SELECT 1 FROM video_seen WHERE uid=? LIMIT 1')], music: ['Music', 'listen to a song', has('SELECT 1 FROM song_heard WHERE uid=? LIMIT 1')], art: ['ANSI art', 'keep a drawing', has('SELECT 1 FROM art WHERE uid=? LIMIT 1')], libs: ['File libraries', 'add a file', has('SELECT 1 FROM files WHERE uid=? AND approved=1 LIMIT 1')],
  trivia: ['Trivia', 'play a round', played('trivia', 's:')], casino: ['Casino', 'buy chips', played('casino', 'w:')], dropfour: ['Drop Four', 'play a rated game', played('dropfour', 'r:')], ashreach: ['Ashreach', 'make a character', played('ashreach', 'p:')], mud: ['Candlemark', 'step into the world', played('mud', 'p:')], undertow: ['Undertow', 'go down', played('undertow', 'p:')], puzzles: ['Daily Puzzle Arcade', 'solve a puzzle', (db, u) => (saved(db, 'puzzles', 'u:' + u.id)?.n || 0) > 0],
};
const who = r => ({ id: Number(r.id), name: r.name, created: Number(r.created) || 0, unlisted: !!J(r.settings)?.unlisted });
export function facts(dataDir) {
  let db = null; const blind = new Map(), open = () => db ??= new DatabaseSync(path.join(dataDir, 'board.db'), { readOnly: true, timeout: 2000 });
  const ask = (k, fn, none) => { try { const r = fn(open()); blind.delete(k); return r; } catch (e) { if (!/locked|busy/i.test(e.message) && !blind.has(k)) { blind.set(k, e.message); console.error(`achievements: this Longline does not say about ${k}: ${e.message}`); } return none; } };
  return {
    blind: () => [...blind.keys()], close() { try { db?.close(); } catch { /* it is closed */ } db = null; },
    about: u => { const o = {}; for (const [k, fn] of Object.entries(FACTS)) Object.assign(o, ask(k, d => fn(d, u), {})); return o; },
    explored: (u, list) => list.filter(k => PLACES[k]).map(k => ({ id: k, name: PLACES[k][0], how: PLACES[k][1], done: ask('place ' + k, d => PLACES[k][2](d, u), false) })),
    members: () => ask('members', d => d.prepare("SELECT id, name, created, settings FROM users WHERE status='active' ORDER BY id").all().map(who), []), member: id => ask('members', d => { const r = d.prepare("SELECT id, name, created, settings FROM users WHERE status='active' AND id=?").get(id); return r ? who(r) : undefined; }, undefined),
    // Whether a part of the board is there and turned on.
    on: id => ask('modules', d => { const r = d.prepare('SELECT enabled FROM modules WHERE id=?').get(id); return id === 'puzzles' ? [path.join(import.meta.dirname, '..'), path.join(dataDir, 'modules')].some(d => existsSync(path.join(d, id, 'index.js'))) && r?.enabled !== 0 : r?.enabled !== 0; }, true),
  };
}
