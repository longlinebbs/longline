// Music: upload, convert, listen, like and comment, with albums, playlists and lyrics.
import { all } from '../../lib/db.js';
import { safe } from '../../lib/term/ui.js';
import * as music from './service.js';
import { face_, waiting } from './pages.js';
import { musicMenu } from './screen.js';
import { RIGHTS } from './web/lyrics.js';

// What waits, with one button for a whole album.
const toApprove = () => { const seen = new Set(); return music.waiting().map(s => { const k = `${s.uid}:${s.album.toLowerCase()}`, { n, last } = s.album && !seen.has(k) ? music.albumWaits(s) : { n: 0 }; seen.add(k); return { text: music.named(s), sub: `from ${s.who}${s.album ? `, on ${s.album}` : ''}. ${RIGHTS[s.rights]}${s.say ? `: ${s.say}` : ''}`, size: s.size, href: `#/song/${s.id}`, acts: [['Approve', 'music.approve', { id: s.id }, 'primary'], ...(n > 1 ? [[`Approve all ${n} from this album`, 'music.approve', { id: s.id, album: true, upto: last }]] : []), ['Remove', 'music.remove', { id: s.id }, 'danger', `Remove “${s.title}”?`, 'The song is deleted for good.']] }; }); };
export default { guest: ['list', 'song', 'heard', 'talk', 'info', 'page', 'pages', 'albums', 'album', 'lists', 'list.get'],
  name: 'Music', version: '1.1.4', kind: 'service', sort: 5.1, descr: 'Members add songs and albums to pages of their own, with covers and lyrics, and everyone can listen, like, comment and make playlists.', web: 'client.js', views: ['music', 'song'], background: true, hear: { 'song-new': d => `|10*** ${safe(d.who)} added ${d.album ? `music from “${safe(d.album)}”` : `the song “${safe(d.title)}”`}` }, waiting: { song: waiting }, rpc: music.rpc, terminal: musicMenu,
  config: { members: [true, 'Let members add music', { hint: 'When this is off, only operators can. Music that is here already stays.' }], approve: [true, 'Hold members\' music until an operator approves it'], comments: [true, 'Let members comment'], max_mb: [100, 'Largest song, in megabytes', { min: 1, max: 100000 }], quota_mb: [1024, 'Megabytes of music each member may keep', { max: 100000000, hint: '0 means no limit.' }], home: [4, 'New songs shown on the main menu page', { max: 12 }] },
  news: (u, since) => ({ title: 'New music', items: all(`SELECT id,title,artist,who FROM songs WHERE status='ready' AND approved=1 AND at>? ORDER BY at DESC LIMIT 8`, since).map(s => [`${music.named(s)}, from ${s.who}`, `song/${s.id}`]) }),
  init: music.resume, stop: music.shutdown, home: l => { const s = music.newest(l, music.homeCount()); return s.length ? s : null; }, search: (l, q) => music.search(l, { q }), hits: rows => ({ title: 'Music', rows: rows.map(s => ({ t: s.title, by: s.artist ? `by ${s.artist}` : `from ${s.who}`, open: s.id })) }), tally: (l, u) => [music.countBy(u.id), 'song', '#/music/by/' + encodeURIComponent(u.name)],
  intake: { song: (l, len) => { music.mayUpload(l, len); return music.limitMb(); } }, serve: { song: music.media, songpic: music.picture, mpic: face_ },
  todo: l => l.can('OPERATOR') ? [
    { title: `Music to approve${music.waitingN() > 50 ? ` (the first 50 of ${music.waitingN()})` : ''}`, rows: toApprove() },
    { title: 'Reported music', rows: music.reports().map(r => ({ text: `${r.title}, from ${r.author}`, sub: `${r.who} says: ${r.reason || 'no reason given'}`, href: `#/song/${r.song}`, acts: [['Dismiss', 'music.dismiss', { id: r.id }]] })) }] : null,
};
