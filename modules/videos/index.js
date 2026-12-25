// Videos: upload, convert, watch, like and comment.
import { all } from '../../lib/db.js';
import * as videos from './service.js';
import { safe } from '../../lib/term/ui.js';
import { videoMenu } from './screen.js';
import { picture, waiting } from './channels.js';
import { file } from './subtitles.js';

export default { guest: ['list', 'watch', 'seen', 'talk', 'info', 'channel', 'channels', 'lists', 'list.get', 'sub.read'],
  name: 'Videos', version: '2.3', kind: 'service', sort: 5, descr: 'Members add videos to channels of their own, with subtitles and playlists, and everyone can watch, like and comment.', web: 'client.js', views: ['videos', 'video'], background: true, hear: { 'video-new': d => `|10*** ${safe(d.who)} added the video “${safe(d.title)}”` }, waiting: { video: waiting }, rpc: videos.rpc, terminal: videoMenu,
  config: { members: [true, 'Let members add videos', { hint: 'When this is off, only operators can. Videos that are here already stay.' }], approve: [true, 'Hold members\' videos until an operator approves them'], comments: [true, 'Let members comment'], max_mb: [512, 'Largest video, in megabytes', { min: 1, max: 1000000 }], quota_mb: [2048, 'Megabytes of video each member may keep', { max: 100000000, hint: '0 means no limit.' }], home: [4, 'New videos shown on the main menu page', { max: 12 }] },
  news: (u, since) => ({ title: 'New videos', items: all(`SELECT id,title,who FROM videos WHERE status='ready' AND approved=1 AND at>? ORDER BY at DESC LIMIT 8`, since).map(v => [`${v.title}, from ${v.who}`, `video/${v.id}`]) }),
  init: videos.resume, stop: videos.shutdown, home: l => { const v = videos.newest(l, videos.homeCount()); return v.length ? v : null; }, search: (l, q) => videos.search(l, { q }), hits: rows => ({ title: 'Videos', rows: rows.map(v => ({ t: v.title, by: `from ${v.who}`, open: v.id })) }), tally: (l, u) => [videos.countBy(u.id), 'video', '#/videos/by/' + encodeURIComponent(u.name)],
  intake: { video: (l, len) => { videos.mayUpload(l, len); return videos.limitMb(); } }, serve: { video: videos.media, vthumb: videos.thumb, cpic: picture, vtext: file }, stats: () => [['Free disk space', videos.free(), 'size'], ['Video conversion', videos.canConvert() ? 'on' : 'off, because ffmpeg is not installed']],
  todo: l => l.can('OPERATOR') ? [
    { title: 'Videos to approve', rows: videos.waiting().map(v => ({ text: v.title, sub: `from ${v.who}`, size: v.size, href: `#/video/${v.id}`, acts: [['Approve', 'videos.approve', { id: v.id }, 'primary'], ['Remove', 'videos.remove', { id: v.id }, 'danger', `Remove “${v.title}”?`, 'The video is deleted for good.']] })) },
    { title: 'Reported videos', rows: videos.reports().map(r => ({ text: `${r.title}, from ${r.author}`, sub: `${r.who} says: ${r.reason || 'no reason given'}`, href: `#/video/${r.video}`, acts: [['Dismiss', 'videos.dismiss', { id: r.id }]] })) }] : null,
};
