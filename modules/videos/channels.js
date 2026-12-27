// Channels and playlists. Everyone who adds videos has a channel; anybody can follow it, and hears when there is a new video.
import { all, fresh, get, run, tx } from '../../lib/db.js';
import { audit, bus, hasKey, int, isGuest, limit, need, now, str, tell, text, userById, userByName } from '../../lib/core.js';
import { allowed } from '../../lib/modules.js';
import * as uploads from '../../lib/uploads.js';
import { card, COLS, isMod, mayEnter, openVideo, takePicture } from './service.js';

const LIVE = `v.status='ready' AND v.approved=1`, member = l => { mayEnter(l); need(!isGuest(l.user), 'Create an account first.', 403); return l.user.id; };
const followers = uid => get(`SELECT COUNT(*) n FROM video_follows f JOIN users u ON u.id=f.uid WHERE f.channel=? AND u.status='active'`, uid).n, following = (l, uid) => !!get('SELECT 1 FROM video_follows WHERE uid=? AND channel=?', l.user.id, uid);
const face = u => { const c = get('SELECT * FROM video_channels WHERE uid=?', u.id); return { uid: u.id, who: u.name, name: c?.name || u.name, descr: c?.descr || '', pic: c?.pic || 0 }; };
const person = who => { const u = userByName(who); need(u && !isGuest(u) && u.status !== 'pending', 'There is no member by that name.', 404); return u; };
export const brief = (l, uid) => { const u = userById(uid); return u ? { ...face(u), descr: undefined, followers: followers(uid), following: following(l, uid) } : null; };
export function channel(l, { who }) {
  mayEnter(l); const u = person(who), t = get(`SELECT COUNT(*) n, COALESCE(SUM(v.views),0) views FROM videos v WHERE v.uid=? AND ${LIVE}`, u.id); l.at('Videos'); return { ...face(u), mine: u.id === l.user.id, mod: isMod(l), videos: t.n, views: t.views, followers: followers(u.id), following: following(l, u.id), lists: lists(l, { who: u.name }) };
}
export function channels(l, { page = 0 } = {}) {
  mayEnter(l); l.at('Videos'); const rows = all(`SELECT v.uid, COUNT(*) n, MAX(v.at) at, (SELECT COUNT(*) FROM video_follows f WHERE f.channel=v.uid) fans FROM videos v JOIN users u ON u.id=v.uid WHERE ${LIVE} AND u.status='active' GROUP BY v.uid ORDER BY fans DESC, n DESC, at DESC LIMIT 41 OFFSET ?`, Math.max(0, int(page)) * 40);
  return { rows: rows.slice(0, 40).map(r => ({ ...face(userById(r.uid)), videos: r.n, followers: r.fans, at: r.at, following: following(l, r.uid) })), more: rows.length > 40 };
}
export function saveChannel(l, a) {
  const uid = member(l); need(l.can('UPLOAD'), 'You need the UPLOAD key to have a channel.', 403); limit('channel:' + uid, 20, 3600000); const name = str(a.name, 60).replace(/\s+/g, ' '), descr = text(a.descr, 2000), old = get('SELECT * FROM video_channels WHERE uid=?', uid);
  // A channel may have a title of its own, but not the name of somebody else here.
  const other = name && userByName(name); need(!other || other.id === uid, 'That is the name of another member. Choose another.'); const pic = a.pic ? takePicture(l, a.pic, 'cpic', uid) : a.nopic ? (uploads.drop('cpic', uid), 0) : old?.pic || 0;
  run('INSERT INTO video_channels(uid,name,descr,pic) VALUES(?,?,?,?) ON CONFLICT(uid) DO UPDATE SET name=excluded.name, descr=excluded.descr, pic=excluded.pic', uid, name === l.user.name ? '' : name, descr, pic); audit(l.user.name, 'Changed their video channel');
}
// An operator can put a channel back to plain when somebody misuses it.
export function plainChannel(l, { who }) { need(isMod(l), 'Only operators can do that.', 403); const u = person(who); uploads.drop('cpic', u.id); run('DELETE FROM video_channels WHERE uid=?', u.id); audit(l.user.name, `Cleared the video channel of ${u.name}`); }
export function follow(l, { who, on }) { const uid = member(l), u = person(who); need(u.id !== uid, 'That is your own channel.'); if (on) run('INSERT OR IGNORE INTO video_follows(uid,channel,at) VALUES(?,?,?)', uid, u.id, now()); else run('DELETE FROM video_follows WHERE uid=? AND channel=?', uid, u.id); return { following: !!on, followers: followers(u.id) }; }
export function picture(l, id) { mayEnter(l); const u = uploads.row(get('SELECT pic FROM video_channels WHERE uid=?', int(id))?.pic || 0); need(u, 'No picture.', 404); return { path: uploads.full(u.path), name: 'channel.jpg', type: 'image/jpeg' }; }
const mayWatch = u => allowed({ user: u, can: k => hasKey(u, k) }, 'videos');
// A new video: everyone who follows the channel hears of it.
export function announce(v) { for (const { uid } of all('SELECT uid FROM video_follows WHERE channel=?', v.uid)) { const u = userById(uid); if (!u || u.status !== 'active' || !mayWatch(u) || (u.settings.ignore || []).some(x => x.toLowerCase() === v.who.toLowerCase())) continue; tell(uid, 'video-new', { id: v.id, who: v.who, title: v.title }); bus.emit('wrote', uid, { kind: 'video', ref: v.id, who: v.who, subject: v.title }); } }
export const waiting = (uid, id) => { const u = userById(uid), v = get(`SELECT v.uid FROM videos v WHERE v.id=? AND ${LIVE}`, id); return !!u && !!v && mayWatch(u) && !!get('SELECT 1 FROM video_follows WHERE uid=? AND channel=?', uid, v.uid) && !get('SELECT 1 FROM video_seen WHERE uid=? AND video=?', uid, id); };

/* ---------- playlists ---------- */
const MOST = 100, LONGEST = 500, list = (l, id) => { mayEnter(l); const p = get('SELECT * FROM playlists WHERE id=?', int(id)); need(p && (p.open || p.uid === l.user.id || isMod(l)), 'That playlist is gone.', 404); return p; }, own = (l, id) => { const p = list(l, id); need(p.uid === l.user.id || isMod(l), 'That is not your playlist.', 403); return p; };
// Only what this member may see: a video somebody has taken away, or that is not approved, is left out.
const inside = (l, id) => all(`SELECT ${COLS}, p.sort FROM playlist_videos p JOIN videos v ON v.id=p.video WHERE p.list=?2 AND ${LIVE} ORDER BY p.sort, v.id`, l.user.id, id);
const show = (l, p, vs = inside(l, p.id)) => ({ id: p.id, title: p.title, descr: p.descr, who: p.who, open: !!p.open, mine: p.uid === l.user.id, mod: isMod(l), n: vs.length, dur: vs.reduce((n, v) => n + v.dur, 0), first: vs[0] ? { id: vs[0].id, thumb: vs[0].thumb } : null, at: p.at });
// One member's playlists all come at once, because nobody has more than a hundred. Those of everybody come sixty at a time, and `paged` says whether there are more. `others` leaves out your own.
export function lists(l, { who = '', page = 0, paged = false, others = false } = {}) {
  mayEnter(l); const u = who ? person(who) : null, mine = u?.id === l.user.id, at = Math.max(0, int(page)) * 60, has = `EXISTS(SELECT 1 FROM playlist_videos p JOIN videos v ON v.id=p.video WHERE p.list=x.id AND ${LIVE})`;
  const ps = u ? all(`SELECT * FROM playlists x WHERE uid=?1 AND (?2 OR open=1 AND ${has}) ORDER BY at DESC, id DESC`, u.id, mine ? 1 : 0) : all(`SELECT * FROM playlists x WHERE open=1 AND ${has} AND (?2=0 OR uid<>?1) ORDER BY at DESC, id DESC LIMIT 61 OFFSET ?3`, l.user.id, others ? 1 : 0, at), rows = (u ? ps : ps.slice(0, 60)).map(p => show(l, p)); return paged ? { rows, more: !u && ps.length > 60 } : rows;
}
export function getList(l, { id }) { const p = list(l, id); l.at('Videos'); const vs = inside(l, p.id); return { ...show(l, p, vs), rows: vs.map(card) }; }
export function saveList(l, a) {
  const uid = member(l), title = str(a.title, 100); need(title, 'Give the playlist a name.'); limit('playlist:' + uid, 60, 3600000, 'You have made a lot of playlists this hour. Try again later.'); if (a.id) { const p = own(l, a.id); run('UPDATE playlists SET title=?, descr=?, open=? WHERE id=?', title, text(a.descr, 2000), a.open ? 1 : 0, p.id); return { id: p.id }; }
  need(get('SELECT COUNT(*) n FROM playlists WHERE uid=?', uid).n < MOST, `You can have ${MOST} playlists. Remove one first.`); return tx(() => { const id = Number(run('INSERT INTO playlists(id,uid,who,title,descr,open,at) VALUES(?,?,?,?,?,?,?)', fresh('playlists'), uid, l.user.name, title, text(a.descr, 2000), a.open ? 1 : 0, now()).lastInsertRowid); if (a.video) putIn(l, { id, video: a.video, on: true }); return { id }; }); // all of it, or nothing
}
export function removeList(l, { id }) { const p = own(l, id); run('DELETE FROM playlist_videos WHERE list=?', p.id); run('DELETE FROM playlists WHERE id=?', p.id); if (p.uid !== l.user.id) audit(l.user.name, `Removed the playlist “${p.title}” by ${p.who}`); }
export function putIn(l, { id, video, on }) {
  member(l); const p = own(l, id); if (!on) return void run('DELETE FROM playlist_videos WHERE list=? AND video=?', p.id, int(video)); const v = openVideo(l, video), n = get('SELECT COUNT(*) n, COALESCE(MAX(sort),0) top FROM playlist_videos WHERE list=?', p.id); need(n.n < LONGEST, `A playlist can hold ${LONGEST} videos.`); run('INSERT OR IGNORE INTO playlist_videos(list,video,sort) VALUES(?,?,?)', p.id, v.id, n.top + 1); run('UPDATE playlists SET at=? WHERE id=?', now(), p.id);
}
export function moveIn(l, { id, video, to }) { member(l); const p = own(l, id), ids = inside(l, p.id).map(v => v.id), from = ids.indexOf(int(video)); need(from >= 0, 'That video is not in this playlist.'); ids.splice(Math.max(0, Math.min(ids.length - 1, int(to))), 0, ...ids.splice(from, 1)); tx(() => ids.forEach((v, i) => run('UPDATE playlist_videos SET sort=? WHERE list=? AND video=?', i + 1, p.id, v))); return getList(l, { id: p.id }); }
// Your playlists, each saying whether it holds this video.
export const mineFor = (l, { video }) => all('SELECT id,title,open,(SELECT 1 FROM playlist_videos WHERE list=p.id AND video=?) has FROM playlists p WHERE uid=? ORDER BY at DESC, id DESC', int(video), member(l)).map(p => ({ ...p, open: !!p.open, has: !!p.has }));
bus.on('user-deleted', id => { uploads.drop('cpic', id); run('DELETE FROM playlist_videos WHERE list IN (SELECT id FROM playlists WHERE uid=?)', id); run('DELETE FROM playlists WHERE uid=?', id); run('DELETE FROM video_follows WHERE uid=? OR channel=?', id, id); run('DELETE FROM video_channels WHERE uid=?', id); });
