// The video library: upload, convert, approve, watch, like and comment.
// With ffmpeg on the machine, anything a phone or camera makes is turned into a file every browser plays.
// Without it, MP4 and WebM files are served just as they arrived.
import { spawnSync } from 'node:child_process';
import { gently } from '../../lib/platform.js';
import crypto from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { all, dataDir, fresh, ftsQuery, get, run, tx } from '../../lib/db.js';
import { audit, broadcast, cfg as board, count, Fail, int, isGuest, limit, need, now, str, tell, text, bus } from '../../lib/core.js';
import * as uploads from '../../lib/uploads.js';
import { allowed, modules, setting } from '../../lib/modules.js';
import { cutShort, MB, missing, spare, stopAt, tooLarge } from '../../lib/media.js';
import * as chans from './channels.js';
import * as subs from './subtitles.js';
const cfg = k => setting('videos', k);

const FF = process.env.LONGLINE_FFMPEG === 'off' ? null : process.env.LONGLINE_FFMPEG || 'ffmpeg', PROBE = FF && FF.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1'); let tools = null;
export const canConvert = () => tools ??= !!FF && [FF, PROBE].every(x => spawnSync(x, ['-version'], { stdio: 'ignore' }).status === 0);
export const free = uploads.free;
export const isMod = l => l.can('OPERATOR'), mayEnter = l => need(allowed(l, 'videos'), 'The video library is not open to you.', 403), owns = (l, v) => v.uid === l.user.id;
// Members add videos if their class has the key and the sysop lets them. Operators always can.
export const mayAdd = l => l.can('UPLOAD') && (isMod(l) || !!cfg('members')), addable = l => { mayEnter(l); need(isMod(l) || cfg('members'), 'Only operators add videos on this board.', 403); need(l.can('UPLOAD'), 'You need the UPLOAD key to add videos.', 403); };
const row = id => get('SELECT * FROM videos WHERE id=?', int(id));
const live = `status='ready' AND approved=1`;
// A private video has approved=0, so whatever shows only approved videos leaves it out. hidden is 1 when nobody else has seen it yet, and 2 when it was in the library before.
const open = (l, id) => { mayEnter(l); const v = row(id); need(v && ((v.status === 'ready' && v.approved) || owns(l, v) || (isMod(l) && !v.hidden)), 'That video is gone.', 404); return v; };
export const openVideo = open;
export const card = v => ({ id: v.id, title: v.title, who: v.who, at: v.at, dur: v.dur, views: v.views, likes: v.likes, status: v.status, approved: v.approved, hidden: !!v.hidden, pct: working?.id === v.id ? working.pct : 0, thumb: v.thumb, pos: v.pos || 0 });
export const COLS = `v.*, (SELECT COUNT(*) FROM video_likes WHERE video=v.id) likes, (SELECT pos FROM video_seen WHERE video=v.id AND uid=?1) pos`;
const cleanTags = t => [...new Set(String(t || '').toLowerCase().split(/[,#]+/).map(x => str(x, 24).replace(/[|%_]/g, '').trim()).filter(Boolean))].slice(0, 6);

/* ---------- what a file really is, whatever it is called ---------- */
export function sniff(file) {
  const b = Buffer.alloc(16), fd = openSync(file, 'r'); try { readSync(fd, b, 0, 16, 0); } finally { closeSync(fd); } const a = b.toString('latin1');
  if (a.slice(4, 8) === 'ftyp' || ['moov', 'mdat', 'wide'].includes(a.slice(4, 8))) return 'mov'; if (b.readUInt32BE(0) === 0x1a45dfa3) return 'matroska'; if (a.startsWith('RIFF') && a.slice(8, 11) === 'AVI') return 'avi'; if (a.startsWith('OggS')) return 'ogg'; if (a.startsWith('FLV')) return 'flv'; if (b.readUInt32BE(0) === 0x000001ba) return 'mpeg'; if (b.readUInt32BE(0) === 0x3026b275) return 'asf'; if (b[0] === 0x47) return 'mpegts'; return null;
}
const isJpeg = file => { const b = readFileSync(file); return b.length < 600000 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff; };

/* ---------- adding ---------- */
const mayKeep = (l, size) => need(size <= spare(l.user.id, 'video', '', cfg('quota_mb')), `That would take you over your ${cfg('quota_mb').toLocaleString('en')} MB of video. Remove one first.`, 413), room = v => Math.min(cfg('max_mb') * MB, spare(v.uid, 'video', v.id, cfg('quota_mb')));
export function mayUpload(l, size) {
  addable(l); mayKeep(l, size);
  need(free() > size * (canConvert() ? 2 : 1) + board('reserve_mb') * 1048576, 'The board is nearly out of disk space, so it cannot take a video right now.', 507);
}
export const takePicture = (l, id, kind, ref) => { const t = uploads.row(id); if (!t) return 0; need(t.uid === l.user.id && !t.kind && isJpeg(uploads.full(t.path)), 'That picture will not work. Use a JPEG of up to 600 KB.'); uploads.drop(kind, ref); uploads.claim(l, [t.id], kind, ref); return t.id; }, takeThumb = (l, id, v) => takePicture(l, id, 'vthumb', v);
const free4all = l => isMod(l) || !cfg('approve');
export function add(l, a) {
  addable(l); const title = str(a.title, 100); need(title, 'Give the video a title.'); const up = uploads.row(a.upload); need(up && up.uid === l.user.id && !up.kind, 'That video did not finish uploading. Add it again.');
  const type = sniff(uploads.full(up.path)), conv = canConvert(); need(type, 'That file is not a video this board knows.'); need(conv || ['mov', 'matroska'].includes(type), 'This board can only take MP4 and WebM videos.'); mayKeep(l, up.size); limit('video:' + l.user.id, 20, 3600000, 'You have added a lot of videos this hour. Try again later.');
  const id = tx(() => { const r = run('INSERT INTO videos(id,title,descr,tags,uid,who,at,dur,w,h,size,type,status,approved,hidden) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', fresh('videos'), title, text(a.descr, 5000), cleanTags(a.tags).map(t => `|${t}|`).join(''), l.user.id, l.user.name, now(), Math.min(864000, Math.max(0, Number(a.dur) || 0)), Math.min(20000, Math.max(0, int(a.w))), Math.min(20000, Math.max(0, int(a.h))), up.size, type, conv ? 'queued' : 'ready', !a.private && free4all(l) ? 1 : 0, a.private ? 1 : 0), v = Number(r.lastInsertRowid); uploads.claim(l, [up.id], 'video', v); if (a.thumb) run('UPDATE videos SET thumb=? WHERE id=?', takeThumb(l, a.thumb, v), v); return v; });
  count('uploads'); if (conv) setImmediate(work); else ready(id); const v = row(id); audit(l.user.name, v.hidden ? 'Added a private video' : `Uploaded video “${v.title}”${v.approved ? '' : ', waiting for approval'}`); return { id, status: v.status, approved: v.approved };
}
function ready(id) {
  run(`UPDATE videos SET status='ready' WHERE id=?`, id); const v = row(id); if (v.approved) publish(v); else if (!v.hidden) asks(v);
  tell(v.uid, 'video', { id, status: 'ready', approved: v.approved }); tell(v.uid, 'notice', { text: v.hidden ? `“${v.title}” is ready. Only you can see it.` : v.approved ? `“${v.title}” is ready to watch.` : `“${v.title}” is ready, and waiting for an operator to approve it.` });
}
const asks = v => broadcast('notice', { text: `${v.who} added the video “${v.title}”. It is waiting for approval.` }, x => x.can('OPERATOR')), moved = v => broadcast('videos', { id: v.id }, l => allowed(l, 'videos'));
function index(v) { run('DELETE FROM video_fts WHERE rowid=?', v.id); run('INSERT INTO video_fts(rowid,title,descr,who,tags) VALUES(?,?,?,?,?)', v.id, v.title, v.descr, v.who, v.tags.replaceAll('|', ' ')); }
function publish(v) { run('UPDATE videos SET approved=1, at=? WHERE id=?', now(), v.id); index(v); moved(v); chans.announce(v); }
// Only the member who added a video can make it private, or show it to others again. While it is private, operators do not see it either.
export function hide(l, { id, on }) {
  const v = open(l, id); need(owns(l, v), 'That is not your video.', 403); if (!!v.hidden === !!on) return; const ready = v.status === 'ready';
  if (on) { need(!get('SELECT 1 FROM video_reports WHERE video=?', v.id), 'The operators still have to look at this video, so it cannot be made private now.'); tx(() => { run('UPDATE videos SET hidden=?, approved=0 WHERE id=?', v.approved && ready ? 2 : 1, v.id); run('DELETE FROM video_fts WHERE rowid=?', v.id); }); audit(l.user.name, `Made the video “${v.title}” private`); if (v.approved && ready) moved(v); return; }
  addable(l); const ok = v.hidden === 2 || free4all(l); run('UPDATE videos SET hidden=0, approved=? WHERE id=?', ok ? 1 : 0, v.id); audit(l.user.name, `Took the video “${v.title}” out of private${ok ? '' : ', waiting for approval'}`); if (!ready) return;
  if (v.hidden === 2) { index(v); moved(v); } else if (ok) publish(row(v.id)); else asks(v);
}

/* ---------- conversion, one at a time ---------- */
let working = null;
export function resume() { for (const f of readdirSync(path.join(dataDir, 'tmp'))) if (f.startsWith('vid-')) rmSync(path.join(dataDir, 'tmp', f), { force: true }); if (canConvert()) { run(`UPDATE videos SET status='queued' WHERE status='working'`); setImmediate(work); } }
export const stopWork = () => { working?.child?.kill('SIGKILL'); };
// Only local files may be opened, and only as the kind of file they turned out to be. Playlists that point elsewhere are never followed.
const input = (type, file) => ['-protocol_whitelist', 'file', '-f', type, '-i', file];
function tool(bin, args, ms, onLine) {
  return new Promise((ok, no) => { const p = gently(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] }); if (working) working.child = p; let out = '', err = ''; const t = setTimeout(() => p.kill('SIGKILL'), ms); p.stdout.on('data', d => { if (onLine) String(d).split('\n').forEach(onLine); else if (out.length < 1e6) out += d; }); p.stderr.on('data', d => { err = (err + d).slice(-2000); }); p.on('error', e => { clearTimeout(t); no(e); }); p.on('close', c => { clearTimeout(t); c === 0 ? ok(out) : no(new Error(err.trim() || `stopped (${c})`)); }); });
}
async function work() {
  if (working) return; const v = get(`SELECT * FROM videos WHERE status='queued' ORDER BY id LIMIT 1`); if (!v) return; working = { id: v.id, pct: 0 }; const tmp = path.join(dataDir, 'tmp', `vid-${v.id}`);
  try {
    run(`UPDATE videos SET status='working' WHERE id=?`, v.id); tell(v.uid, 'video', { id: v.id, status: 'working', pct: 0 }); const up = get(`SELECT * FROM uploads WHERE kind='video' AND ref=?`, String(v.id)), src = uploads.full(up.path);
    let info; try { info = JSON.parse(await tool(PROBE, ['-v', 'error', ...input(v.type, src), '-show_streams', '-show_format', '-of', 'json'], 60000)); } catch { throw new Fail('The file is damaged, or is not really a video.'); }
    const vs = info.streams.find(s => s.codec_type === 'video' && !s.disposition?.attached_pic), as = info.streams.find(s => s.codec_type === 'audio'); if (!vs) throw new Fail('There is no picture in that file.'); const dur = Number(info.format?.duration) || Number(vs.duration) || v.dur || 0, short = Math.min(vs.width, vs.height), rate = Number(info.format?.bit_rate) || 0;
    // Subtitles inside the file are taken out and kept beside it, if they are words and not pictures of words.
    for (const s of info.streams.filter(s => s.codec_type === 'subtitle' && ['subrip', 'srt', 'ass', 'ssa', 'mov_text', 'webvtt', 'text'].includes(s.codec_name)).slice(0, 8)) try { const vtt = `${tmp}.vtt`; await tool(FF, ['-v', 'error', '-y', '-nostdin', ...input(v.type, src), '-map', `0:${s.index}`, '-f', 'webvtt', vtt], 300000); if (statSync(vtt).size < 1e6) { const lang = subs.cleanLang(s.tags?.language || 'und'); if (row(v.id) && !subs.tracks(v.id).some(t => t.lang === lang)) subs.keepTrack(v.id, v.uid, lang, subs.parse(readFileSync(vtt, 'utf8'))); } } catch (e) { if (stopping) throw e; /* a video is still worth having without them */ }
    // Already something every browser plays? Then only the wrapping changes, which takes a moment and loses nothing.
    const mp4ok = vs.codec_name === 'h264' && vs.pix_fmt === 'yuv420p' && short <= 1080 && rate < 9e6 && (!as || ['aac', 'mp3'].includes(as.codec_name)), webmok = ['vp8', 'vp9', 'av1'].includes(vs.codec_name) && vs.pix_fmt === 'yuv420p' && short <= 1080 && rate < 9e6 && (!as || ['opus', 'vorbis'].includes(as.codec_name)), ext = webmok && !mp4ok ? 'webm' : 'mp4', out = `${tmp}.${ext}`;
    const copy = mp4ok || webmok, how = copy ? ['-c', 'copy'] : ['-vf', `scale=w='min(1280,iw)':h='min(1280,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-maxrate', '3500k', '-bufsize', '7000k', '-fpsmax', '60', '-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-threads', String(Math.max(1, os.cpus().length - 1))];
    let said = 0; const make = how => tool(FF, ['-v', 'error', '-y', '-nostdin', ...input(v.type, src), '-map', '0:v:0', '-map', '0:a:0?', '-map_metadata', '-1', '-map_chapters', '-1', '-sn', '-dn', ...how, ...(ext === 'mp4' ? ['-movflags', '+faststart'] : []), ...(copy ? [] : stopAt(room(v))), '-progress', 'pipe:1', '-nostats', out], Math.max(1200000, dur * 20000), ln => { const m = ln.match(/^out_time_us=(\d+)/); if (!m || !dur) return; working.pct = Math.min(99, Math.round(m[1] / 1e4 / dur)); if (now() - said > 1000) { said = now(); tell(v.uid, 'video', { id: v.id, status: 'working', pct: working.pct }); } }), size_ = () => statSync(out).size, no = () => new Fail(tooLarge(cfg('max_mb'), room(v), 'video', 'video')); await make(how); if (!row(v.id)) return;
    if (size_() > room(v)) { // At the usual quality it does not fit. Then at the best that does, but not at one that nobody would want to watch.
      const k = dur && Math.floor(room(v) * 8 * .94 / dur / 1000) - 128; if (copy || !(k >= 350)) throw no(); const at = how.indexOf('-crf'); await make([...how.slice(0, at), '-b:v', `${Math.min(k, 3000)}k`, '-maxrate', `${Math.min(k, 3000)}k`, '-bufsize', `${Math.min(k, 3000) * 2}k`, ...how.slice(how.indexOf('-fpsmax'))]); if (!row(v.id)) return; if (size_() > room(v)) throw no();
    }
    const done = JSON.parse(await tool(PROBE, ['-v', 'error', '-protocol_whitelist', 'file', '-show_streams', '-show_format', '-of', 'json', out], 60000)), o = done.streams.find(s => s.codec_type === 'video'), turned = Math.abs(o.side_data_list?.find(x => x.rotation !== undefined)?.rotation || 0) % 180 === 90, length = Number(done.format.duration) || dur, was = ['mov', 'matroska'].includes(v.type) ? Math.max(Number(vs.duration) || 0, Number(as?.duration) || 0) || (info.streams.every(s => s === vs || s === as) ? Number(info.format?.duration) || 0 : 0) : 0; if (cutShort(was, length)) throw new Fail(missing(was, length));
    if (!v.thumb) { const jpg = `${tmp}.jpg`; await tool(FF, ['-v', 'error', '-y', '-nostdin', '-protocol_whitelist', 'file', '-ss', String(Math.min(length * .15, 30)), '-i', out, '-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '4', '-f', 'mjpeg', jpg], 60000).catch(() => {}); if (existsSync(jpg) && statSync(jpg).size) run('UPDATE videos SET thumb=? WHERE id=?', keep(jpg, v, 'vthumb', 'thumb.jpg'), v.id); }
    const size = statSync(out).size, id = keep(out, v, 'video', `video.${ext}`); for (const old of all(`SELECT * FROM uploads WHERE kind='video' AND ref=? AND id<>?`, String(v.id), id)) uploads.dropRow(old); run('UPDATE videos SET type=?, dur=?, w=?, h=?, size=? WHERE id=?', ext === 'webm' ? 'matroska' : 'mov', length, turned ? o.height : o.width, turned ? o.width : o.height, size, v.id); ready(v.id);
  } catch (e) {
    if (row(v.id) && !stopping) { const why = e instanceof Fail ? e.message : 'It could not be converted.'; if (!(e instanceof Fail)) console.error(`video ${v.id}: ${String(e.message).split('\n').slice(-3).join(' | ')}`); uploads.drop('video', v.id); run(`UPDATE videos SET status='failed', note=? WHERE id=?`, why, v.id); tell(v.uid, 'video', { id: v.id, status: 'failed' }); tell(v.uid, 'notice', { text: `“${v.title}” could not be added. ${why}` }); }
  } finally { for (const x of ['mp4', 'webm', 'jpg', 'vtt']) rmSync(`${tmp}.${x}`, { force: true }); working = null; if (!stopping) setImmediate(work); }
}
let stopping = false; export const shutdown = () => { stopping = true; stopWork(); };
function keep(file, v, kind, name) { const id = crypto.randomUUID(), rel = path.join(id.slice(0, 2), id), size = statSync(file).size; mkdirSync(path.dirname(uploads.full(rel)), { recursive: true }); renameSync(file, uploads.full(rel)); return Number(run('INSERT INTO uploads(uid,name,size,sha,path,at,kind,ref) VALUES(?,?,?,?,?,?,?,?)', v.uid, name, size, '', rel, now(), kind, String(v.id)).lastInsertRowid); }

/* ---------- finding ---------- */
const PAGE = 24;
export function list(l, { sort = 'new', q = '', tag = '', who = '', page = 0, following = false } = {}) {
  mayEnter(l); l.at('Videos'); const order = `${{ new: 'v.at DESC', top: 'v.views DESC, v.at DESC', liked: 'likes DESC, v.views DESC, v.at DESC' }[sort] || 'v.at DESC'}, v.id DESC`, m = q ? ftsQuery(q) : '', off = Math.max(0, int(page)) * PAGE; if (q && !m) return { rows: [], more: false, tags: [] };
  const mine = who && who.toLowerCase() === l.user.name.toLowerCase(), rows = all(`SELECT ${COLS} FROM videos v WHERE ${mine ? 'v.uid=?1' : live.replace(/status|approved/g, 'v.$&')} AND (?2='' OR v.id IN (SELECT rowid FROM video_fts WHERE video_fts MATCH ?2)) AND (?3='' OR v.tags LIKE '%|'||?3||'|%') AND (?4='' OR v.who=?4 COLLATE NOCASE) AND (?6=0 OR v.uid IN (SELECT channel FROM video_follows WHERE uid=?1)) ORDER BY ${order} LIMIT ${PAGE + 1} OFFSET ?5`, l.user.id, m, cleanTags(tag)[0] || '', str(who, 40), off, following ? 1 : 0);
  return { rows: rows.slice(0, PAGE).map(card), more: rows.length > PAGE, tags: popular(), upload: mayAdd(l), waiting: isMod(l) ? get(`SELECT COUNT(*) n FROM videos WHERE status='ready' AND approved=0 AND hidden=0`).n : 0 };
}
const popular = () => { const n = new Map(); for (const r of all(`SELECT tags FROM videos WHERE ${live} ORDER BY id DESC LIMIT 500`)) for (const t of r.tags.split('|').filter(Boolean)) n.set(t, (n.get(t) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1]).slice(0, 12).map(x => x[0]); };
export const waiting = () => all(`SELECT id,title,who,at,dur,size,thumb FROM videos WHERE status='ready' AND approved=0 AND hidden=0 ORDER BY at LIMIT 50`);
export const newest = (l, n = 4) => allowed(l, 'videos') ? all(`SELECT ${COLS} FROM videos v WHERE v.status='ready' AND v.approved=1 ORDER BY v.at DESC LIMIT ${int(n)}`, l.user.id).map(card) : [];
export function search(l, { q }) { const m = ftsQuery(q); return m && allowed(l, 'videos') ? all(`SELECT ${COLS} FROM video_fts JOIN videos v ON v.id=video_fts.rowid WHERE video_fts MATCH ?2 AND v.status='ready' AND v.approved=1 ORDER BY rank LIMIT 20`, l.user.id, m).map(card) : []; }
export const countBy = uid => get(`SELECT COUNT(*) n FROM videos WHERE uid=? AND ${live}`, uid).n;

/* ---------- watching ---------- */
export function watch(l, { id, list: pl = 0 }) {
  const v = open(l, id); l.at(v.approved && v.status === 'ready' ? `Watching: ${v.title}` : 'Videos'); const tags = v.tags.split('|').filter(Boolean), others = all(`SELECT ${COLS} FROM videos v WHERE v.status='ready' AND v.approved=1 AND v.id<>?2 ORDER BY v.at DESC LIMIT 300`, l.user.id, v.id).map(x => ({ x, s: tags.filter(t => x.tags.includes(`|${t}|`)).length * 3 + (x.uid === v.uid ? 2 : 0) + (x.pos ? 0 : 1) })).sort((a, b) => b.s - a.s || b.x.at - a.x.at).slice(0, 12).map(o => card(o.x));
  return { ...card({ ...v, likes: get('SELECT COUNT(*) n FROM video_likes WHERE video=?', v.id).n, pos: get('SELECT pos FROM video_seen WHERE uid=? AND video=?', l.user.id, v.id)?.pos }), descr: v.descr, tags, w: v.w, h: v.h, size: v.size, note: v.note, mine: owns(l, v), mod: isMod(l), liked: !!get('SELECT 1 FROM video_likes WHERE video=? AND uid=?', v.id, l.user.id), talk: l.can('POST') && cfg('comments'), closed: !cfg('comments'), comments: cfg('comments') ? comments(v.id, l) : [], next: others, channel: chans.brief(l, v.uid), tracks: subs.tracks(v.id), list: pl ? chans.getList(l, { id: pl }) : null, guest: isGuest(l.user) };
}
const comments = (id, l) => all('SELECT id,uid,who,body,at FROM video_comments WHERE video=? ORDER BY id DESC LIMIT 300', id).map(c => ({ id: c.id, who: c.who, body: c.body, at: c.at, mine: c.uid === l.user.id }));
export function seen(l, { id, pos, watched }) {
  const v = open(l, id); if (v.status !== 'ready') return; pos = Math.max(0, Math.min(v.dur || 864000, Number(pos) || 0)); const old = get('SELECT * FROM video_seen WHERE uid=? AND video=?', l.user.id, v.id), due = !old?.counted || now() - old.counted > 6 * 3600000, counts = due && Number(watched) >= Math.min(10, (v.dur || 20) / 2);
  run('INSERT INTO video_seen(uid,video,pos,counted) VALUES(?,?,?,?) ON CONFLICT(uid,video) DO UPDATE SET pos=excluded.pos, counted=excluded.counted', l.user.id, v.id, v.dur && pos > v.dur * .95 ? 0 : pos, counts ? now() : old?.counted || 0); if (counts) run('UPDATE videos SET views=views+1 WHERE id=?', v.id);
}
export function like(l, { id, on }) { const v = open(l, id); if (on) run('INSERT OR IGNORE INTO video_likes(video,uid) VALUES(?,?)', v.id, l.user.id); else run('DELETE FROM video_likes WHERE video=? AND uid=?', v.id, l.user.id); return { likes: get('SELECT COUNT(*) n FROM video_likes WHERE video=?', v.id).n, liked: !!on }; }
export function comment(l, { id, body }) {
  const v = open(l, id); need(cfg('comments'), 'Comments are turned off.', 403); need(l.can('POST'), 'You need the POST key to comment.', 403); body = text(body, 2000).trim(); need(body, 'Write something first.'); limit('vcomment:' + l.user.id, 15, 300000, 'You have commented a lot. Wait a few minutes.'); run('INSERT INTO video_comments(id,video,uid,who,body,at) VALUES(?,?,?,?,?,?)', fresh('video_comments'), v.id, l.user.id, l.user.name, body, now()); if (!v.hidden) audit(l.user.name, `Commented on video “${v.title}”`); if (v.uid !== l.user.id) tell(v.uid, 'notice', { text: `${l.user.name} commented on “${v.title}”.` }); broadcast('video-talk', { id: v.id }, x => x.where === `Watching: ${v.title}`.slice(0, 60)); return comments(v.id, l);
}
export function uncomment(l, { id }) { const c = get('SELECT * FROM video_comments WHERE id=?', int(id)); need(c, 'That comment is gone.'); const v = open(l, c.video); need(c.uid === l.user.id || isMod(l) || owns(l, v), 'That is not your comment.', 403); run('DELETE FROM video_comments WHERE id=?', c.id); if (c.uid !== l.user.id) audit(l.user.name, `Removed a comment by ${c.who} on video ${v.id}`); return comments(v.id, l); }
export const talk = (l, { id }) => comments(open(l, id).id, l);
export function edit(l, a) { const v = open(l, a.id); need(owns(l, v) || isMod(l), 'That is not your video.', 403); const title = str(a.title, 100); need(title, 'Give the video a title.'); const tags = cleanTags(a.tags).map(t => `|${t}|`).join(''), descr = text(a.descr, 5000); tx(() => { run('UPDATE videos SET title=?, descr=?, tags=? WHERE id=?', title, descr, tags, v.id); if (a.thumb) run('UPDATE videos SET thumb=? WHERE id=?', takeThumb(l, a.thumb, v.id), v.id); run('UPDATE video_fts SET title=?, descr=?, tags=? WHERE rowid=?', title, descr, tags.replaceAll('|', ' '), v.id); }); if (!owns(l, v)) audit(l.user.name, `Edited video ${v.id} by ${v.who}`); }
function erase(id) { if (working?.id === id) working.child?.kill('SIGKILL'); tx(() => { run('DELETE FROM videos WHERE id=?', id); run('DELETE FROM video_fts WHERE rowid=?', id); for (const t of ['likes', 'seen', 'comments', 'reports']) run(`DELETE FROM video_${t} WHERE video=?`, id); run('DELETE FROM subtitles WHERE video=?', id); run('DELETE FROM playlist_videos WHERE video=?', id); }); uploads.drop('video', id); uploads.drop('vthumb', id); }
export function remove(l, { id }) { const v = open(l, id); need(owns(l, v) || isMod(l), 'That is not your video.', 403); erase(v.id); audit(l.user.name, v.hidden ? 'Removed a private video' : `Removed video “${v.title}” by ${v.who}`); }
export function approve(l, { id }) { need(isMod(l), 'Only operators can approve videos.', 403); const v = open(l, id); need(!v.hidden, 'That video is private.'); need(v.status === 'ready', 'That video is not ready yet.'); if (v.approved) return; publish(v); tell(v.uid, 'notice', { text: `“${v.title}” was approved. Everyone can watch it now.` }); tell(v.uid, 'video', { id: v.id, status: 'ready', approved: 1 }); audit(l.user.name, `Approved video “${v.title}” by ${v.who}`); }
export function report(l, { id, reason }) { const v = open(l, id); limit('report:' + l.user.id, 5, 3600000); run('INSERT INTO video_reports(video,uid,who,reason,at) VALUES(?,?,?,?,?)', v.id, l.user.id, l.user.name, str(reason, 300), now()); audit(l.user.name, `Reported video “${v.title}”`); broadcast('notice', { text: `${l.user.name} reported the video “${v.title}”.` }, x => x.can('OPERATOR')); }
export const reports = () => all('SELECT r.id,r.video,r.who,r.reason,r.at,v.title,v.who author FROM video_reports r JOIN videos v ON v.id=r.video ORDER BY r.id LIMIT 50');
export function dismiss(l, { id }) { need(isMod(l), 'Only operators can do that.', 403); run('DELETE FROM video_reports WHERE id=?', int(id)); }
export const info = l => { mayEnter(l); return { may: mayAdd(l), convert: canConvert(), max: cfg('max_mb'), approve: !!cfg('approve') && !isMod(l), theater: !!modules.get('theater')?.enabled, quota: isMod(l) ? 0 : cfg('quota_mb') * 1048576, used: get(`SELECT COALESCE(SUM(size),0) n FROM uploads WHERE uid=? AND kind='video'`, l.user.id).n }; };

/* ---------- the files themselves ---------- */
export function media(l, id) { const v = open(l, id); need(v.status === 'ready', 'That video is not ready yet.', 404); const u = get(`SELECT * FROM uploads WHERE kind='video' AND ref=?`, String(v.id)); need(u, 'That video is missing from disk.', 404); return { path: uploads.full(u.path), name: `${v.title}.${v.type === 'matroska' ? 'webm' : 'mp4'}`, type: v.type === 'matroska' ? 'video/webm' : 'video/mp4' }; }
export function thumb(l, id) { const v = open(l, id), u = v.thumb && uploads.row(v.thumb); need(u, 'No picture.', 404); return { path: uploads.full(u.path), name: 'thumb.jpg', type: 'image/jpeg' }; }
export const rpc = { 'list': list, 'watch': watch, 'seen': seen, 'like': like, 'comment': comment, 'uncomment': uncomment, 'talk': talk, 'add': add, 'edit': edit, 'remove': remove, 'approve': approve, 'private': hide, 'report': report, 'dismiss': dismiss, 'info': info, 'channel': chans.channel, 'channels': chans.channels, 'channel.save': chans.saveChannel, 'channel.clear': chans.plainChannel, 'follow': chans.follow,
  'lists': chans.lists, 'list.get': chans.getList, 'list.save': chans.saveList, 'list.remove': chans.removeList, 'list.put': chans.putIn, 'list.move': chans.moveIn, 'list.mine': chans.mineFor, 'sub.save': subs.save, 'sub.remove': subs.remove, 'sub.read': subs.read };
export const limitMb = () => cfg('max_mb'), homeCount = () => cfg('home');
bus.on('user-deleted', id => {
  for (const v of all('SELECT id FROM videos WHERE uid=?', id)) erase(v.id);
  tx(() => { for (const t of ['likes', 'seen']) for (const r of all(`SELECT video FROM video_${t} WHERE uid=?`, id)) run(`DELETE FROM video_${t} WHERE uid=? AND video=?`, id, r.video); for (const t of ['comments', 'reports']) run(`DELETE FROM video_${t} WHERE uid=?`, id); });
});
