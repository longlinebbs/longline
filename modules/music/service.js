// The music library: upload, convert, approve, listen, like and comment. Made after the video library, with what music needs besides: albums, covers and lyrics.
import crypto from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { all, dataDir, fresh, ftsQuery, get, run, tx } from '../../lib/db.js';
import { audit, broadcast, bus, cfg as board, count, Fail, int, isGuest, limit, need, now, str, tell, text } from '../../lib/core.js';
import * as uploads from '../../lib/uploads.js';
import { allowed, setting } from '../../lib/modules.js';
import { MB, spare, tooLarge } from '../../lib/media.js';
import * as conv from './convert.js';
import * as pages from './pages.js';
import { RIGHTS } from './web/lyrics.js';
const cfg = k => setting('music', k), { canConvert, sniff } = conv;

export const isMod = l => l.can('OPERATOR'), mayEnter = l => need(allowed(l, 'music'), 'The music library is not open to you.', 403), owns = (l, s) => s.uid === l.user.id;
// Members add music if their class has the key and the sysop lets them. Operators always can.
export const mayAdd = l => l.can('UPLOAD') && (isMod(l) || !!cfg('members')), addable = l => { mayEnter(l); need(isMod(l) || cfg('members'), 'Only operators add music on this board.', 403); need(l.can('UPLOAD'), 'You need the UPLOAD key to add music.', 403); };
const row = id => get('SELECT * FROM songs WHERE id=?', int(id)), free4all = l => isMod(l) || !cfg('approve');
// A private song has approved=0, so whatever shows only approved songs leaves it out. hidden is 1 when nobody else has heard it yet, and 2 when it was in the library before.
export const LIVE = `s.status='ready' AND s.approved=1`;
export const openSong = (l, id) => { mayEnter(l); const s = row(id); need(s && ((s.status === 'ready' && s.approved) || owns(l, s) || (isMod(l) && !s.hidden)), 'That song is gone.', 404); return s; };
export const COLS = `s.*, (SELECT COUNT(*) FROM song_likes WHERE song=s.id) likes, (SELECT 1 FROM song_likes WHERE song=s.id AND uid=?1) liked`;
export const card = s => ({ id: s.id, title: s.title, artist: s.artist, album: s.album, track: s.track, uid: s.uid, who: s.who, at: s.at, dur: s.dur, plays: s.plays, likes: s.likes || 0, liked: !!s.liked, status: s.status, approved: s.approved, hidden: !!s.hidden, pct: working?.id === s.id ? working.pct : 0, pic: s.pic });
const one = (l, id) => get(`SELECT ${COLS} FROM songs s WHERE s.id=?2`, l.user.id, id), cleanTags = t => [...new Set(String(t || '').toLowerCase().split(/[,#]+/).map(x => str(x, 24).replace(/[|%_]/g, '').trim()).filter(Boolean))].slice(0, 6), tidyLine = (v, n) => str(v, n).replace(/\s+/g, ' ').trim();
const isJpeg = file => { const b = readFileSync(file); return b.length < 600000 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff; };
// A song in one line.
export const named = s => s.artist ? `${s.title}, by ${s.artist}` : s.title;

/* ---------- adding ---------- */
const mayKeep = (l, size) => need(size <= spare(l.user.id, 'song', '', cfg('quota_mb')), `That would take you over your ${cfg('quota_mb').toLocaleString('en')} MB of music. Remove something first.`, 413), room = s => Math.min(cfg('max_mb') * MB, spare(s.uid, 'song', s.id, cfg('quota_mb')));
export function mayUpload(l, size) {
  addable(l); mayKeep(l, size);
  need(uploads.free() > size * (canConvert() ? 2 : 1) + board('reserve_mb') * 1048576, 'The board is nearly out of disk space, so it cannot take music right now.', 507);
}
const usedBy = uid => get(`SELECT COALESCE(SUM(size),0) n FROM uploads WHERE uid=? AND kind='song'`, uid).n, sent = (l, id) => { const up = uploads.row(id); need(up && up.uid === l.user.id && !up.kind, 'That song did not finish uploading. Add it again.'); return up; };
// Reads what an uploaded file says about itself, so that the form can be filled in.
export async function look(l, { upload: id }) { addable(l); const up = sent(l, id); limit('songlook:' + l.user.id, 200, 3600000); const type = sniff(uploads.full(up.path)); need(type, 'That file is not music this board knows.'); if (!canConvert()) return {}; const d = await conv.look(type, uploads.full(up.path)).catch(() => null); need(d, 'There is no sound in that file.'); return { ...d, title: tidyLine(d.title, 100), artist: tidyLine(d.artist, 100), album: tidyLine(d.album, 100), genre: cleanTags(d.genre)[0] || '' }; }
export const takePicture = (l, id, kind, ref) => { const t = uploads.row(id); if (!t) return 0; need(t.uid === l.user.id && !t.kind && isJpeg(uploads.full(t.path)), 'That picture will not work. Use a JPEG of up to 600 KB.'); uploads.drop(kind, ref); uploads.claim(l, [t.id], kind, ref); return t.id; };
function cover(l, a, id) {
  if (a.pic) return takePicture(l, a.pic, 'songpic', id); const like = a.like && row(a.like), pic = like && owns(l, like) && like.id !== id && uploads.row(like.pic); if (!pic) return 0; uploads.drop('songpic', id); const [c] = uploads.copy(l.user, [pic]); uploads.claim(l, [c.id], 'songpic', id); return c.id; // the songs of an album share a cover
}
const said = a => { const rights = String(a.rights || ''), say = tidyLine(a.say, 200); need(Object.hasOwn(RIGHTS, rights), 'Say why the board may share this music.'); need(say || rights !== 'allowed', 'Say who gave permission.'); need(say || rights !== 'free', 'Say which license it has.'); return { rights, say: rights === 'own' ? '' : say }; }, trackNo = v => Math.max(0, Math.min(999, int(v) || 0));
export function add(l, a) {
  addable(l); const title = tidyLine(a.title, 100); need(title, 'Give the song a title.'); const r = said(a), up = sent(l, a.upload), type = sniff(uploads.full(up.path)), can = canConvert(); need(type, 'That file is not music this board knows.'); need(can || Object.hasOwn(conv.PLAIN, type), 'This board can only take MP3, M4A, OGG, FLAC and WAV files.'); mayKeep(l, up.size); limit('song:' + l.user.id, 60, 3600000, 'You have added a lot of music this hour. Try again later.');
  const id = tx(() => { const x = run('INSERT INTO songs(id,title,artist,album,track,descr,lyrics,tags,rights,say,uid,who,at,dur,size,type,status,approved,hidden) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', fresh('songs'), title, tidyLine(a.artist, 100), tidyLine(a.album, 100), trackNo(a.track), text(a.descr, 5000), text(a.lyrics, 20000), cleanTags(a.tags).map(t => `|${t}|`).join(''), r.rights, r.say, l.user.id, l.user.name, now(), Math.min(864000, Math.max(0, Number(a.dur) || 0)), up.size, type, can ? 'queued' : 'ready', !a.private && free4all(l) ? 1 : 0, a.private ? 1 : 0), s = Number(x.lastInsertRowid); uploads.claim(l, [up.id], 'song', s); const pic = cover(l, a, s); if (pic) run('UPDATE songs SET pic=? WHERE id=?', pic, s); return s; });
  count('uploads'); if (can) setImmediate(work); else ready(id); const s = row(id); audit(l.user.name, s.hidden ? 'Added a private song' : `Uploaded the song “${s.title}”${s.approved ? '' : ', waiting for approval'}`); return { id, status: s.status, approved: s.approved };
}
// An album comes as many songs. Whoever hears about it is told once, and the member who sent it is told when all of it is done.
const batch = new Map(), told = new Map(), once = k => { const t = now(), had = told.get(k); if (told.size > 1000) told.clear(); told.set(k, t); return !had || t - had > 1800000; };
const asks = s => { if (!s.album || once(`ask:${s.uid}:${s.album.toLowerCase()}`)) broadcast('notice', { text: s.album ? `${s.who} added music from “${s.album}”. It is waiting for approval.` : `${s.who} added the song “${s.title}”. It is waiting for approval.` }, x => x.can('OPERATOR')); }, moved = s => broadcast('music', { id: s.id }, l => allowed(l, 'music'));
function ready(id) {
  run(`UPDATE songs SET status='ready' WHERE id=?`, id); const s = row(id); if (s.approved) publish(s); else if (!s.hidden) asks(s); tell(s.uid, 'song', { id, status: 'ready', approved: s.approved }); done(s, true);
}
function done(s, ok) {
  const b = batch.get(s.uid) || { n: 0 }; if (ok) { b.n++; b.last = s; } batch.set(s.uid, b); if (get(`SELECT 1 FROM songs WHERE uid=? AND status IN ('queued','working')`, s.uid)) return; batch.delete(s.uid); if (!b.n) return;
  const x = row(b.last.id) || b.last, what = b.n === 1 ? `“${x.title}” is` : `${b.n} songs are`; tell(s.uid, 'notice', { text: x.hidden ? `${what} ready. Only you can hear ${b.n === 1 ? 'it' : 'them'}.` : x.approved ? `${what} ready to play.` : `${what} ready, and waiting for an operator to approve ${b.n === 1 ? 'it' : 'them'}.` });
}
function index(s) { run('DELETE FROM song_fts WHERE rowid=?', s.id); run('INSERT INTO song_fts(rowid,title,artist,album,descr,who,tags) VALUES(?,?,?,?,?,?,?)', s.id, s.title, s.artist, s.album, s.descr, s.who, s.tags.replaceAll('|', ' ')); }
function publish(s, now_ = true) { run('UPDATE songs SET approved=1, at=? WHERE id=?', now(), s.id); index(s); if (now_) moved(s); if (!s.album || once(`new:${s.uid}:${s.album.toLowerCase()}`)) pages.announce(s); }
// Only the member who added a song can make it private, or let others hear it again. While it is private, operators do not see it either.
export function hide(l, { id, on }) {
  const s = openSong(l, id); need(owns(l, s), 'That is not your song.', 403); if (!!s.hidden === !!on) return; const is = s.status === 'ready';
  if (on) { need(!get('SELECT 1 FROM song_reports WHERE song=?', s.id), 'The operators still have to look at this song, so it cannot be made private now.'); tx(() => { run('UPDATE songs SET hidden=?, approved=0 WHERE id=?', s.approved && is ? 2 : 1, s.id); run('DELETE FROM song_fts WHERE rowid=?', s.id); }); audit(l.user.name, `Made the song “${s.title}” private`); if (s.approved && is) moved(s); return; }
  addable(l); const ok = s.hidden === 2 || free4all(l); run('UPDATE songs SET hidden=0, approved=? WHERE id=?', ok ? 1 : 0, s.id); audit(l.user.name, `Took the song “${s.title}” out of private${ok ? '' : ', waiting for approval'}`); if (!is) return;
  if (s.hidden === 2) { index(s); moved(s); } else if (ok) publish(row(s.id)); else asks(s);
}

/* ---------- conversion, one at a time ---------- */
let working = null, stopping = false; const tmpDir = () => path.join(dataDir, 'tmp');
export function resume() { stopping = false; for (const f of readdirSync(tmpDir())) if (f.startsWith('snd-')) rmSync(path.join(tmpDir(), f), { force: true }); if (canConvert()) { run(`UPDATE songs SET status='queued' WHERE status='working'`); setImmediate(work); } }
export const shutdown = () => { stopping = true; conv.kill(); };
async function work() {
  if (working || stopping) return; const s = get(`SELECT * FROM songs WHERE status='queued' ORDER BY id LIMIT 1`); if (!s) return; working = { id: s.id, pct: 0 }; const tmp = path.join(tmpDir(), `snd-${s.id}`);
  try {
    run(`UPDATE songs SET status='working' WHERE id=?`, s.id); tell(s.uid, 'song', { id: s.id, status: 'working', pct: 0 }); const up = get(`SELECT * FROM uploads WHERE kind='song' AND ref=?`, String(s.id)); need(up, 'The file is missing.'); let saidAt = 0;
    const r = await conv.convert({ type: s.type, src: uploads.full(up.path), tmp, wantPic: !s.pic, maxMb: cfg('max_mb'), room: room(s), tags: { title: s.title, artist: s.artist, album: s.album, track: s.track || '' }, bad: m => new Fail(m), onPct: p => { if (!working) return; working.pct = p; if (now() - saidAt > 1000) { saidAt = now(); tell(s.uid, 'song', { id: s.id, status: 'working', pct: p }); } } });
    const v = row(s.id), size = statSync(r.file).size; if (!v) return; if (size > room(s)) throw new Fail(tooLarge(cfg('max_mb'), room(s), 'music', 'song')); if (r.pic && !v.pic && isJpeg(r.pic)) run('UPDATE songs SET pic=? WHERE id=?', keep(r.pic, s, 'songpic', 'cover.jpg'), s.id);
    const id = keep(r.file, s, 'song', `song.${conv.ENDS[r.type]}`); for (const old of all(`SELECT * FROM uploads WHERE kind='song' AND ref=? AND id<>?`, String(s.id), id)) uploads.dropRow(old); run('UPDATE songs SET type=?, dur=?, size=?, wave=? WHERE id=?', r.type, r.dur, size, r.wave, s.id); ready(s.id);
  } catch (e) {
    if (row(s.id) && !stopping) { const why = e instanceof Fail ? e.message : 'It could not be converted.'; if (!(e instanceof Fail)) console.error(`song ${s.id}: ${String(e.message).split('\n').slice(-3).join(' | ')}`); uploads.drop('song', s.id); run(`UPDATE songs SET status='failed', note=? WHERE id=?`, why, s.id); tell(s.uid, 'song', { id: s.id, status: 'failed' }); tell(s.uid, 'notice', { text: `“${s.title}” could not be added. ${why}` }); done(s, false); }
  } finally { conv.tidy(tmp); working = null; if (!stopping) setImmediate(work); }
}
function keep(file, s, kind, name) { const id = crypto.randomUUID(), rel = path.join(id.slice(0, 2), id), size = statSync(file).size; mkdirSync(path.dirname(uploads.full(rel)), { recursive: true }); renameSync(file, uploads.full(rel)); return Number(run('INSERT INTO uploads(uid,name,size,sha,path,at,kind,ref) VALUES(?,?,?,?,?,?,?,?)', s.uid, name, size, '', rel, now(), kind, String(s.id)).lastInsertRowid); }

/* ---------- finding ---------- */
const PAGE = 24;
export function list(l, { sort = 'new', q = '', tag = '', who = '', page = 0, following = false, liked = false } = {}) {
  mayEnter(l); l.at('Music'); if (isGuest(l.user)) following = liked = false; const order = liked && sort === 'new' ? '(SELECT at FROM song_likes WHERE song=s.id AND uid=?1) DESC, s.id DESC' : { new: 's.at DESC, s.id DESC', top: 's.plays DESC, s.at DESC, s.id DESC', liked: 'likes DESC, s.plays DESC, s.at DESC, s.id DESC' }[sort] || 's.at DESC, s.id DESC', m = q ? ftsQuery(q) : '', off = Math.max(0, int(page)) * PAGE; if (q && !m) return { rows: [], more: false, tags: [], upload: mayAdd(l), waiting: 0 };
  const mine = who && String(who).toLowerCase() === l.user.name.toLowerCase() && !isGuest(l.user), rows = all(`SELECT ${COLS} FROM songs s WHERE ${mine ? 's.uid=?1' : LIVE} AND (?2='' OR s.id IN (SELECT rowid FROM song_fts WHERE song_fts MATCH ?2)) AND (?3='' OR s.tags LIKE '%|'||?3||'|%') AND (?4='' OR s.who=?4 COLLATE NOCASE) AND (?6=0 OR s.uid IN (SELECT page FROM music_follows WHERE uid=?1)) AND (?7=0 OR s.id IN (SELECT song FROM song_likes WHERE uid=?1)) ORDER BY ${order} LIMIT ${PAGE + 1} OFFSET ?5`, l.user.id, m, cleanTags(tag)[0] || '', str(who, 40), off, following ? 1 : 0, liked ? 1 : 0);
  return { rows: rows.slice(0, PAGE).map(card), more: rows.length > PAGE, tags: popular(), upload: mayAdd(l), waiting: isMod(l) ? waitingN() : 0 };
}
const popular = () => { const n = new Map(); for (const r of all(`SELECT tags FROM songs s WHERE ${LIVE} ORDER BY id DESC LIMIT 500`)) for (const t of r.tags.split('|').filter(Boolean)) n.set(t, (n.get(t) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1]).slice(0, 12).map(x => x[0]); };
export const waiting = () => all(`SELECT id,title,artist,album,uid,who,at,dur,size,rights,say FROM songs WHERE status='ready' AND approved=0 AND hidden=0 ORDER BY at, id LIMIT 50`), waitingN = () => get(`SELECT COUNT(*) n FROM songs WHERE status='ready' AND approved=0 AND hidden=0`).n;
// Everything from one album that waits: how much, and the newest of it, so that whoever approves it approves what was there to see and nothing that came since.
const WAITS = `status='ready' AND approved=0 AND hidden=0 AND uid=? AND album=? COLLATE NOCASE AND album<>''`; export const albumWaits = s => get(`SELECT COUNT(*) n, MAX(id) last FROM songs WHERE ${WAITS}`, s.uid, s.album);
export const newest = (l, n = 4) => allowed(l, 'music') ? all(`SELECT ${COLS} FROM songs s WHERE ${LIVE} ORDER BY s.at DESC, s.id DESC LIMIT ${int(n)}`, l.user.id).map(card) : [];
export function search(l, { q }) { const m = ftsQuery(q); return m && allowed(l, 'music') ? all(`SELECT ${COLS} FROM song_fts JOIN songs s ON s.id=song_fts.rowid WHERE song_fts MATCH ?2 AND ${LIVE} ORDER BY rank LIMIT 20`, l.user.id, m).map(card) : []; }
export const countBy = uid => get(`SELECT COUNT(*) n FROM songs s WHERE uid=? AND ${LIVE}`, uid).n;

/* ---------- listening ---------- */
const where = s => `Music: ${s.title}`.slice(0, 60);
export function song(l, { id }) {
  const s = openSong(l, id); l.at(s.approved && s.status === 'ready' ? where(s) : 'Music'); const tags = s.tags.split('|').filter(Boolean), album = s.album ? all(`SELECT ${COLS} FROM songs s WHERE s.uid=?2 AND s.album=?3 COLLATE NOCASE AND (${LIVE} OR s.uid=?1) ORDER BY s.track=0, s.track, s.id`, l.user.id, s.uid, s.album) : [], at = Math.max(0, Math.min(album.findIndex(x => x.id === s.id) - 100, album.length - 200)), same = album.slice(at, at + 200).map(card), had = new Set([s.id, ...same.map(x => x.id)]);
  const more = all(`SELECT ${COLS} FROM songs s WHERE ${LIVE} ORDER BY s.at DESC LIMIT 300`, l.user.id).filter(x => !had.has(x.id)).map(x => ({ x, n: tags.filter(t => x.tags.includes(`|${t}|`)).length * 3 + (x.uid === s.uid ? 2 : 0) + (s.artist && x.artist.toLowerCase() === s.artist.toLowerCase() ? 3 : 0) + (x.liked ? 1 : 0) })).sort((a, b) => b.n - a.n || b.x.at - a.x.at).slice(0, 10).map(o => card(o.x));
  return { ...card(one(l, s.id)), descr: s.descr, lyrics: s.lyrics, tags, rights: s.rights, say: s.say, size: s.size, note: s.note, wave: s.wave, mine: owns(l, s), mod: isMod(l), talk: l.can('POST') && !!cfg('comments'), comments: cfg('comments') ? comments(s.id, l) : [], same: same.length > 1 ? same : [], sameOf: album.length, more, page: pages.brief(l, s.uid), guest: isGuest(l.user) };
}
const comments = (id, l) => all('SELECT id,uid,who,body,at FROM song_comments WHERE song=? ORDER BY id DESC LIMIT 300', id).map(c => ({ id: c.id, who: c.who, body: c.body, at: c.at, mine: c.uid === l.user.id }));
// A song counts as played once somebody has heard half a minute of it, or half of a short one: once an hour for each member.
export function heard(l, { id, secs }) { const s = openSong(l, id); if (s.status !== 'ready' || !s.approved || !(Number(secs) >= Math.min(30, (s.dur || 60) / 2) - 1)) return; const old = get('SELECT at FROM song_heard WHERE uid=? AND song=?', l.user.id, s.id); if (old && now() - old.at < 3600000) return; tx(() => { run('INSERT INTO song_heard(uid,song,at) VALUES(?,?,?) ON CONFLICT(uid,song) DO UPDATE SET at=excluded.at', l.user.id, s.id, now()); run('UPDATE songs SET plays=plays+1 WHERE id=?', s.id); }); }
export function like(l, { id, on }) { const s = openSong(l, id); need(!isGuest(l.user), 'Create an account first.', 403); if (on) run('INSERT OR IGNORE INTO song_likes(song,uid,at) VALUES(?,?,?)', s.id, l.user.id, now()); else run('DELETE FROM song_likes WHERE song=? AND uid=?', s.id, l.user.id); return { likes: get('SELECT COUNT(*) n FROM song_likes WHERE song=?', s.id).n, liked: !!on }; }
export function comment(l, { id, body }) {
  const s = openSong(l, id); need(cfg('comments'), 'Comments are turned off.', 403); need(l.can('POST'), 'You need the POST key to comment.', 403); body = text(body, 2000).trim(); need(body, 'Write something first.'); limit('scomment:' + l.user.id, 15, 300000, 'You have commented a lot. Wait a few minutes.'); run('INSERT INTO song_comments(id,song,uid,who,body,at) VALUES(?,?,?,?,?,?)', fresh('song_comments'), s.id, l.user.id, l.user.name, body, now()); if (!s.hidden) audit(l.user.name, `Commented on the song “${s.title}”`); if (s.uid !== l.user.id) tell(s.uid, 'notice', { text: `${l.user.name} commented on “${s.title}”.` }); broadcast('song-talk', { id: s.id }, x => x.where === where(s)); return comments(s.id, l);
}
export function uncomment(l, { id }) { const c = get('SELECT * FROM song_comments WHERE id=?', int(id)); need(c, 'That comment is gone.'); const s = openSong(l, c.song); need(c.uid === l.user.id || isMod(l) || owns(l, s), 'That is not your comment.', 403); run('DELETE FROM song_comments WHERE id=?', c.id); if (c.uid !== l.user.id) audit(l.user.name, `Removed a comment by ${c.who} on song ${s.id}`); return comments(s.id, l); }
export const talk = (l, { id }) => comments(openSong(l, id).id, l);
export function edit(l, a) {
  const s = openSong(l, a.id); need(owns(l, s) || isMod(l), 'That is not your song.', 403); const v = { title: tidyLine(a.title, 100), artist: tidyLine(a.artist ?? s.artist, 100), album: tidyLine(a.album ?? s.album, 100), track: trackNo(a.track ?? s.track), descr: text(a.descr ?? s.descr, 5000), lyrics: text(a.lyrics ?? s.lyrics, 20000), tags: a.tags === undefined ? s.tags : cleanTags(a.tags).map(t => `|${t}|`).join(''), ...(a.rights ? said(a) : { rights: s.rights, say: s.say }) }; need(v.title, 'Give the song a title.');
  tx(() => { run(`UPDATE songs SET ${Object.keys(v).map(k => `${k}=?`).join(', ')} WHERE id=?`, ...Object.values(v), s.id); if (a.pic) run('UPDATE songs SET pic=? WHERE id=?', takePicture(l, a.pic, 'songpic', s.id), s.id); else if (a.nopic) { uploads.drop('songpic', s.id); run('UPDATE songs SET pic=0 WHERE id=?', s.id); } if (s.approved && s.status === 'ready') index(row(s.id)); }); if (!owns(l, s)) audit(l.user.name, `Edited song ${s.id} by ${s.who}`);
}
function erase(id) { if (working?.id === id) conv.kill(); tx(() => { run('DELETE FROM songs WHERE id=?', id); run('DELETE FROM song_fts WHERE rowid=?', id); for (const t of ['likes', 'heard', 'comments', 'reports']) run(`DELETE FROM song_${t} WHERE song=?`, id); run('DELETE FROM song_list_songs WHERE song=?', id); }); uploads.drop('song', id); uploads.drop('songpic', id); }
export function remove(l, { id }) { const s = openSong(l, id); need(owns(l, s) || isMod(l), 'That is not your song.', 403); erase(s.id); audit(l.user.name, s.hidden ? 'Removed a private song' : `Removed the song “${s.title}” by ${s.who}`); }
// Approves one song, or everything from the same album that waited when the operator looked. `upto` is the newest song of that.
export function approve(l, { id, album, upto }) {
  need(isMod(l), 'Only operators can approve music.', 403); const s = openSong(l, id); need(!s.hidden, 'That song is private.'); need(s.status === 'ready', 'That song is not ready yet.'); const l_ = album && s.album ? all(`SELECT * FROM songs WHERE ${WAITS} AND id<=? ORDER BY track=0, track, id`, s.uid, s.album, int(upto) || albumWaits(s).last || 0) : s.approved ? [] : [s]; if (!l_.length) return;
  for (const x of l_) { publish(x, false); tell(x.uid, 'song', { id: x.id, status: 'ready', approved: 1 }); audit(l.user.name, `Approved the song “${x.title}” by ${x.who}`); } moved(l_[0]); tell(s.uid, 'notice', { text: l_.length > 1 ? `${l_.length} songs from “${s.album}” were approved. Everyone can hear them now.` : `“${l_[0].title}” was approved. Everyone can hear it now.` });
}
export function report(l, { id, reason }) { const s = openSong(l, id); limit('report:' + l.user.id, 5, 3600000); run('INSERT INTO song_reports(song,uid,who,reason,at) VALUES(?,?,?,?,?)', s.id, l.user.id, l.user.name, str(reason, 300), now()); audit(l.user.name, `Reported the song “${s.title}”`); broadcast('notice', { text: `${l.user.name} reported the song “${s.title}”.` }, x => x.can('OPERATOR')); }
export const reports = () => all('SELECT r.id,r.song,r.who,r.reason,r.at,s.title,s.who author FROM song_reports r JOIN songs s ON s.id=r.song ORDER BY r.id LIMIT 50');
export function dismiss(l, { id }) { need(isMod(l), 'Only operators can do that.', 403); run('DELETE FROM song_reports WHERE id=?', int(id)); }
export const info = l => { mayEnter(l); return { may: mayAdd(l), convert: canConvert(), max: cfg('max_mb'), approve: !free4all(l), quota: isMod(l) ? 0 : cfg('quota_mb') * 1048576, used: usedBy(l.user.id) }; };

/* ---------- the files themselves ---------- */
export function media(l, id) { const s = openSong(l, id); need(s.status === 'ready', 'That song is not ready yet.', 404); const u = get(`SELECT * FROM uploads WHERE kind='song' AND ref=?`, String(s.id)); need(u, 'That song is missing from disk.', 404); return { path: uploads.full(u.path), name: `${s.artist ? `${s.artist} - ` : ''}${s.title}.${conv.ENDS[s.type]}`, type: conv.PLAIN[s.type] }; }
export function picture(l, id) { const s = openSong(l, id), u = s.pic && uploads.row(s.pic); need(u, 'No picture.', 404); return { path: uploads.full(u.path), name: 'cover.jpg', type: 'image/jpeg' }; }
export const limitMb = () => cfg('max_mb'), homeCount = () => cfg('home');
export const rpc = { list, song, heard, like, comment, uncomment, talk, look, add, edit, remove, approve, private: hide, report, dismiss, info, page: pages.page, pages: pages.pages, 'page.save': pages.savePage, 'page.clear': pages.plainPage, follow: pages.follow, albums: pages.albums, album: pages.album,
  lists: pages.lists, 'list.get': pages.getList, 'list.save': pages.saveList, 'list.remove': pages.removeList, 'list.put': pages.putIn, 'list.move': pages.moveIn, 'list.mine': pages.mineFor };
bus.on('user-deleted', id => {
  for (const s of all('SELECT id FROM songs WHERE uid=?', id)) erase(s.id); tx(() => { for (const t of ['likes', 'heard', 'comments', 'reports']) run(`DELETE FROM song_${t} WHERE uid=?`, id); });
});
