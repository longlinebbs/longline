// The pages of the members who add music, their albums, and playlists. Anybody can follow a page, and hears when there is new music on it.
import { all, fresh, get, run, tx } from '../../lib/db.js';
import { audit, bus, hasKey, int, isGuest, limit, need, now, str, tell, text, userById, userByName } from '../../lib/core.js';
import { allowed } from '../../lib/modules.js';
import * as uploads from '../../lib/uploads.js';
import { card, COLS, isMod, LIVE, mayEnter, named, openSong, takePicture } from './service.js';

const member = l => { mayEnter(l); need(!isGuest(l.user), 'Create an account first.', 403); return l.user.id; };
const followers = uid => get(`SELECT COUNT(*) n FROM music_follows f JOIN users u ON u.id=f.uid WHERE f.page=? AND u.status='active'`, uid).n, following = (l, uid) => !!get('SELECT 1 FROM music_follows WHERE uid=? AND page=?', l.user.id, uid);
const face = u => { const c = get('SELECT * FROM music_pages WHERE uid=?', u.id); return { uid: u.id, who: u.name, name: c?.name || u.name, descr: c?.descr || '', pic: c?.pic || 0 }; };
const person = who => { const u = userByName(who); need(u && !isGuest(u) && u.status !== 'pending', 'There is no member by that name.', 404); return u; };
export const brief = (l, uid) => { const u = userById(uid); return u ? { ...face(u), descr: undefined, followers: followers(uid), following: following(l, uid) } : null; };
export function page(l, { who }) {
  mayEnter(l); const u = person(who), t = get(`SELECT COUNT(*) n, COALESCE(SUM(s.plays),0) plays FROM songs s WHERE s.uid=? AND ${LIVE}`, u.id); l.at('Music'); return { ...face(u), mine: u.id === l.user.id, mod: isMod(l), songs: t.n, plays: t.plays, followers: followers(u.id), following: following(l, u.id), ...(a => ({ albums: a.rows, moreAlbums: a.more }))(albums(l, { who: u.name })), lists: lists(l, { who: u.name }) };
}
export function pages(l, { page: n = 0 } = {}) {
  mayEnter(l); l.at('Music'); const rows = all(`SELECT s.uid, COUNT(*) n, MAX(s.at) at, (SELECT COUNT(*) FROM music_follows f WHERE f.page=s.uid) fans FROM songs s JOIN users u ON u.id=s.uid WHERE ${LIVE} AND u.status='active' GROUP BY s.uid ORDER BY fans DESC, n DESC, at DESC LIMIT 41 OFFSET ?`, Math.max(0, int(n)) * 40);
  return { rows: rows.slice(0, 40).map(r => ({ ...face(userById(r.uid)), songs: r.n, followers: r.fans, at: r.at, following: following(l, r.uid) })), more: rows.length > 40 };
}
export function savePage(l, a) {
  const uid = member(l); need(l.can('UPLOAD'), 'You need the UPLOAD key to have a page here.', 403); limit('musicpage:' + uid, 20, 3600000); const name = str(a.name, 60).replace(/\s+/g, ' '), descr = text(a.descr, 2000), old = get('SELECT * FROM music_pages WHERE uid=?', uid);
  // A page may have the name of a band, but not that of somebody else here.
  const other = name && userByName(name); need(!other || other.id === uid, 'That is the name of another member. Choose another.'); const pic = a.pic ? takePicture(l, a.pic, 'mpic', uid) : a.nopic ? (uploads.drop('mpic', uid), 0) : old?.pic || 0;
  run('INSERT INTO music_pages(uid,name,descr,pic) VALUES(?,?,?,?) ON CONFLICT(uid) DO UPDATE SET name=excluded.name, descr=excluded.descr, pic=excluded.pic', uid, name === l.user.name ? '' : name, descr, pic); audit(l.user.name, 'Changed their music page');
}
// An operator can put a page back to plain when somebody misuses it.
export function plainPage(l, { who }) { need(isMod(l), 'Only operators can do that.', 403); const u = person(who); uploads.drop('mpic', u.id); run('DELETE FROM music_pages WHERE uid=?', u.id); audit(l.user.name, `Cleared the music page of ${u.name}`); }
export function follow(l, { who, on }) { const uid = member(l), u = person(who); need(u.id !== uid, 'That is your own page.'); if (on) run('INSERT OR IGNORE INTO music_follows(uid,page,at) VALUES(?,?,?)', uid, u.id, now()); else run('DELETE FROM music_follows WHERE uid=? AND page=?', uid, u.id); return { following: !!on, followers: followers(u.id) }; }
export function face_(l, id) { mayEnter(l); const u = uploads.row(get('SELECT pic FROM music_pages WHERE uid=?', int(id))?.pic || 0); need(u, 'No picture.', 404); return { path: uploads.full(u.path), name: 'page.jpg', type: 'image/jpeg' }; }
const mayHear = u => allowed({ user: u, can: k => hasKey(u, k) }, 'music');
// New music: everyone who follows the page hears of it.
export function announce(s) { for (const { uid } of all('SELECT uid FROM music_follows WHERE page=?', s.uid)) { const u = userById(uid); if (!u || u.status !== 'active' || !mayHear(u) || (u.settings.ignore || []).some(x => x.toLowerCase() === s.who.toLowerCase())) continue; tell(uid, 'song-new', { id: s.id, who: s.who, title: s.title, album: s.album }); bus.emit('wrote', uid, { kind: 'song', ref: s.id, who: s.who, subject: named(s) }); } }
export const waiting = (uid, id) => { const u = userById(uid), s = get(`SELECT s.uid FROM songs s WHERE s.id=? AND ${LIVE}`, id); return !!u && !!s && mayHear(u) && !!get('SELECT 1 FROM music_follows WHERE uid=? AND page=?', uid, s.uid) && !get('SELECT 1 FROM song_heard WHERE uid=? AND song=?', uid, id); };

/* ---------- albums: the songs of one member that name the same album ---------- */
export function albums(l, { who = '', page: n = 0 } = {}) {
  mayEnter(l); const u = who ? person(who) : null, mine = u?.id === l.user.id, rows = all(`SELECT s.uid, MIN(s.album) album, COUNT(*) n, SUM(s.dur) dur, MAX(s.at) at, MIN(s.who) who, MAX(s.artist) artist, COUNT(DISTINCT LOWER(s.artist)) artists, (SELECT x.id FROM songs x WHERE x.uid=s.uid AND x.album=s.album COLLATE NOCASE AND x.pic>0 AND (x.approved=1 AND x.status='ready' OR x.uid=?1) ORDER BY x.track=0, x.track, x.id LIMIT 1) cover FROM songs s WHERE s.album<>'' AND (${LIVE} OR ?3) AND (?2=0 OR s.uid=?2) GROUP BY s.uid, s.album COLLATE NOCASE ORDER BY at DESC LIMIT 61 OFFSET ?4`, l.user.id, u?.id || 0, mine ? 1 : 0, Math.max(0, int(n)) * 60);
  return { rows: rows.slice(0, 60).map(r => ({ uid: r.uid, title: r.album, n: r.n, dur: r.dur, who: r.who, artist: r.artists > 1 ? 'Several artists' : r.artist, cover: r.cover ? { id: r.cover, pic: get('SELECT pic FROM songs WHERE id=?', r.cover).pic } : null })), more: rows.length > 60 };
}
// Two hundred songs at a time. n and dur are those of the whole album.
export function album(l, { uid, title, page: n = 0 }) {
  mayEnter(l); l.at('Music'); const rows = all(`SELECT ${COLS} FROM songs s WHERE s.uid=?2 AND s.album=?3 COLLATE NOCASE AND s.album<>'' AND (${LIVE} OR s.uid=?1) ORDER BY s.track=0, s.track, s.id`, l.user.id, int(uid), str(title, 100)), at = Math.max(0, int(n)) * 200; need(rows.length, 'That album is gone.', 404); const who = new Set(rows.map(r => r.artist.toLowerCase())); return { uid: rows[0].uid, title: rows[0].album, who: rows[0].who, artist: who.size > 1 ? 'Several artists' : rows[0].artist, mine: rows[0].uid === l.user.id, dur: rows.reduce((n, r) => n + r.dur, 0), cover: (c => c ? { id: c.id, pic: c.pic } : null)(rows.find(r => r.pic)), n: rows.length, rows: rows.slice(at, at + 200).map(card), more: rows.length > at + 200 };
}

/* ---------- playlists ---------- */
const MOST = 100, LONGEST = 500, list = (l, id) => { mayEnter(l); const p = get('SELECT * FROM song_lists WHERE id=?', int(id)); need(p && (p.open || p.uid === l.user.id || isMod(l)), 'That playlist is gone.', 404); return p; }, own = (l, id) => { const p = list(l, id); need(p.uid === l.user.id || isMod(l), 'That is not your playlist.', 403); return p; };
// Only what this member may hear: a song somebody has taken away, that is not approved, or that is private to somebody else is left out.
const inside = (l, id) => all(`SELECT ${COLS}, p.sort FROM song_list_songs p JOIN songs s ON s.id=p.song WHERE p.list=?2 AND (${LIVE} OR s.uid=?1) ORDER BY p.sort, s.id`, l.user.id, id);
const show = (l, p, ss = inside(l, p.id)) => { const c = ss.find(s => s.pic); return { id: p.id, title: p.title, descr: p.descr, who: p.who, open: !!p.open, mine: p.uid === l.user.id, mod: isMod(l), n: ss.length, dur: ss.reduce((n, s) => n + s.dur, 0), cover: c ? { id: c.id, pic: c.pic } : null, at: p.at }; };
// One member's playlists all come at once, because nobody has more than a hundred. Those of everybody come sixty at a time, and `paged` says whether there are more. `others` leaves out your own.
export function lists(l, { who = '', page: n = 0, paged = false, others = false } = {}) {
  mayEnter(l); const u = who ? person(who) : null, mine = u?.id === l.user.id, at = Math.max(0, int(n)) * 60, has = `EXISTS(SELECT 1 FROM song_list_songs p JOIN songs s ON s.id=p.song WHERE p.list=x.id AND (${LIVE} OR s.uid=?1))`;
  const ps = u ? all(`SELECT * FROM song_lists x WHERE uid=?2 AND (?3 OR open=1 AND ${has}) ORDER BY at DESC, id DESC`, l.user.id, u.id, mine ? 1 : 0) : all(`SELECT * FROM song_lists x WHERE open=1 AND ${has} AND (?2=0 OR uid<>?1) ORDER BY at DESC, id DESC LIMIT 61 OFFSET ?3`, l.user.id, others ? 1 : 0, at), rows = (u ? ps : ps.slice(0, 60)).map(p => show(l, p)); return paged ? { rows, more: !u && ps.length > 60 } : rows;
}
export function getList(l, { id }) { const p = list(l, id); l.at('Music'); const ss = inside(l, p.id); return { ...show(l, p, ss), rows: ss.map(card) }; }
export function saveList(l, a) {
  const uid = member(l), title = str(a.title, 100), songs = [...new Set([].concat(a.songs || []).map(int))]; need(title, 'Give the playlist a name.'); need(songs.length <= LONGEST, `A playlist can hold ${LONGEST} songs, and that would be ${songs.length}.`); limit('songlist:' + uid, 60, 3600000, 'You have made a lot of playlists this hour. Try again later.'); if (a.id) { const p = own(l, a.id); run('UPDATE song_lists SET title=?, descr=?, open=? WHERE id=?', title, text(a.descr, 2000), a.open ? 1 : 0, p.id); return { id: p.id }; }
  need(get('SELECT COUNT(*) n FROM song_lists WHERE uid=?', uid).n < MOST, `You can have ${MOST} playlists. Remove one first.`); return tx(() => { const id = Number(run('INSERT INTO song_lists(id,uid,who,title,descr,open,at) VALUES(?,?,?,?,?,?,?)', fresh('song_lists'), uid, l.user.name, title, text(a.descr, 2000), a.open ? 1 : 0, now()).lastInsertRowid); for (const s of songs) putIn(l, { id, song: s, on: true }); return { id }; }); // all of it, or nothing
}
export function removeList(l, { id }) { const p = own(l, id); run('DELETE FROM song_list_songs WHERE list=?', p.id); run('DELETE FROM song_lists WHERE id=?', p.id); if (p.uid !== l.user.id) audit(l.user.name, `Removed the music playlist “${p.title}” by ${p.who}`); }
export function putIn(l, { id, song, on }) {
  member(l); const p = own(l, id); if (!on) return void run('DELETE FROM song_list_songs WHERE list=? AND song=?', p.id, int(song)); const s = openSong(l, song), n = get('SELECT COUNT(*) n, COALESCE(MAX(sort),0) top FROM song_list_songs WHERE list=?', p.id); need(n.n < LONGEST, `A playlist can hold ${LONGEST} songs.`); run('INSERT OR IGNORE INTO song_list_songs(list,song,sort) VALUES(?,?,?)', p.id, s.id, n.top + 1); run('UPDATE song_lists SET at=? WHERE id=?', now(), p.id);
}
export function moveIn(l, { id, song, to }) { member(l); const p = own(l, id), ids = inside(l, p.id).map(s => s.id), from = ids.indexOf(int(song)); need(from >= 0, 'That song is not in this playlist.'); ids.splice(Math.max(0, Math.min(ids.length - 1, int(to))), 0, ...ids.splice(from, 1)); tx(() => ids.forEach((s, i) => run('UPDATE song_list_songs SET sort=? WHERE list=? AND song=?', i + 1, p.id, s))); return getList(l, { id: p.id }); }
// Your playlists, each saying whether it holds this song.
export const mineFor = (l, { song }) => all('SELECT id,title,open,(SELECT 1 FROM song_list_songs WHERE list=p.id AND song=?) has FROM song_lists p WHERE uid=? ORDER BY at DESC, id DESC', int(song), member(l)).map(p => ({ ...p, open: !!p.open, has: !!p.has }));
bus.on('user-deleted', id => { uploads.drop('mpic', id); run('DELETE FROM song_list_songs WHERE list IN (SELECT id FROM song_lists WHERE uid=?)', id); run('DELETE FROM song_lists WHERE uid=?', id); run('DELETE FROM music_follows WHERE uid=? OR page=?', id, id); run('DELETE FROM music_pages WHERE uid=?', id); });
