// Subtitles: reads SRT, WebVTT, or plain lines that begin with a time, and keeps them as clean WebVTT that every browser shows.
import { all, get, run } from '../../lib/db.js';
import { audit, int, limit, need, now, str } from '../../lib/core.js';
import { isMod, openVideo, owns } from './service.js';

const TIME = '(?:(\\d{1,2}):)?(\\d{1,3}):(\\d{2})(?:[.,](\\d{1,3}))?', secs = m => (+m[0] || 0) * 3600 + +m[1] * 60 + +m[2] + (m[3] ? +m[3].padEnd(3, '0') / 1000 : 0);
const SPAN = new RegExp(`^\\s*${TIME}\\s*(?:-->|-|–|to)\\s*${TIME}(?:\\s+(.*))?$`), FROM = new RegExp(`^\\s*\\[?${TIME}\\]?[\\s:]+(\\S.*)$`), MOST = 5000, AMP = { amp: '&', lt: '<', gt: '>', nbsp: ' ', lrm: '', rlm: '', quot: '"', '#39': "'" };
const plain = s => s.replace(/<(?:\/?[a-z][^<>]*|[\d:.]+)>/gi, '').replace(/\{\\[^}]*\}/g, '').replace(/&(amp|lt|gt|nbsp|lrm|rlm|quot|#39);/g, (_, k) => AMP[k]).replace(/[\x00-\x08\x0b-\x1f\x7f\u2028\u2029]/g, '').replace(/[ \t]+/g, ' ').trim();
// Gives [{ a, b, t }]: from, to, words.
export function parse(raw) {
  const ls = String(raw ?? '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').split('\n'), cues = []; let cur = null, skip = /^WEBVTT/.test(ls[0]), loose = false;
  const close = () => { if (cur) { cur.t = cur.t.map(plain).filter(Boolean).slice(0, 6).join('\n').slice(0, 600); if (cur.t) cues.push(cur); cur = null; } };
  for (let i = 0; i < ls.length; i++) {
    const ln = ls[i]; let m; if (skip) { if (!ln.trim()) skip = false; continue; } if ((m = ln.match(SPAN))) { close(); loose = false; const rest = ln.includes('-->') ? '' : m[9] || ''; cur = { a: secs(m.slice(1, 5)), b: secs(m.slice(5, 9)), t: rest.split(/ \/\/ /) }; loose = !ln.includes('-->'); continue; }
    if (!ln.trim()) { if (!loose) close(); continue; } if ((m = ln.match(FROM)) && (!cur || loose)) { close(); loose = true; cur = { a: secs(m.slice(1, 5)), b: 0, t: m[5].split(/ \/\/ /) }; continue; }
    if (!cur && /^(NOTE|STYLE|REGION)\b/.test(ln)) { skip = true; continue; } if (cur && !(/^\d+$/.test(ln.trim()) && /-->/.test(ls[i + 1] || ''))) cur.t.push(ln); else if (cur) close();
  } close(); need(cues.length, 'There are no subtitles in that. Each line starts with a time, such as 0:05 Hello.'); need(cues.length <= MOST, `That is more than ${MOST.toLocaleString('en')} subtitles.`, 413); cues.sort((x, y) => x.a - y.a);
  // A line with no end stays until the next one, or as long as it takes to read.
  cues.forEach((c, i) => { if (!(c.b > c.a)) c.b = Math.min(cues.find((n, j) => j > i && n.a > c.a)?.a ?? Infinity, c.a + Math.max(2, Math.min(8, c.t.length / 13))); }); return cues;
}
const p2 = n => String(n).padStart(2, '0'), stamp = s => { const ms = Math.round(s * 1000); return `${p2(Math.floor(ms / 3600000))}:${p2(Math.floor(ms / 60000) % 60)}:${p2(Math.floor(ms / 1000) % 60)}.${String(ms % 1000).padStart(3, '0')}`; }, esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const write = cues => 'WEBVTT\n\n' + cues.map(c => `${stamp(c.a)} --> ${stamp(c.b)}\n${esc(c.t)}\n`).join('\n');
export function cleanLang(v) { v = str(v, 20); let x; try { [x] = Intl.getCanonicalLocales(v); } catch { /* below */ } need(x && /^[a-z]{2,3}(-[A-Za-z0-9]{2,8}){0,2}$/.test(x), 'Choose a language.'); return x; }

const row = id => get('SELECT * FROM subtitles WHERE id=?', int(id));
export const tracks = video => all('SELECT id,lang,at FROM subtitles WHERE video=? ORDER BY lang', video);
export function keepTrack(video, uid, lang, cues) { run('INSERT INTO subtitles(video,uid,lang,vtt,at) VALUES(?,?,?,?,?) ON CONFLICT(video,lang) DO UPDATE SET vtt=excluded.vtt, uid=excluded.uid, at=excluded.at', video, uid, lang, write(cues), now()); }
const mine = (l, id) => { const v = openVideo(l, id); need(owns(l, v) || isMod(l), 'Only the person who added a video can change its subtitles.', 403); return v; };
export function save(l, a) {
  const v = mine(l, a.id), lang = cleanLang(a.lang), raw = String(a.body ?? ''); need(raw.length <= 700000, 'That file is too large to be subtitles.', 413); limit('subtitles:' + l.user.id, 60, 3600000, 'You have changed subtitles a lot this hour. Try again later.');
  const cues = parse(raw), old = a.old && row(a.old), taken = get('SELECT id FROM subtitles WHERE video=? AND lang=?', v.id, lang); need(old || taken || tracks(v.id).length < 30, 'That video has enough subtitles.'); need(!taken || !old || taken.id === old.id, 'There are subtitles in that language already. Remove them first.');
  if (old && old.video === v.id && old.lang !== lang) run('UPDATE subtitles SET lang=? WHERE id=?', lang, old.id); keepTrack(v.id, l.user.id, lang, cues); audit(l.user.name, `${taken || old ? 'Changed' : 'Added'} ${lang} subtitles on video “${v.title}”`); return { n: cues.length, tracks: tracks(v.id) };
}
export function remove(l, { id }) { const s = row(id); need(s, 'Those subtitles are gone.', 404); const v = mine(l, s.video); run('DELETE FROM subtitles WHERE id=?', s.id); audit(l.user.name, `Removed ${s.lang} subtitles from video “${v.title}”`); return { tracks: tracks(v.id) }; }
export function read(l, { id }) { const s = row(id); need(s, 'Those subtitles are gone.', 404); openVideo(l, s.video); return { id: s.id, lang: s.lang, cues: parse(s.vtt) }; }
export function file(l, id) { const s = row(id); need(s, 'Those subtitles are gone.', 404); const v = openVideo(l, s.video); return { body: s.vtt, name: `${v.title}.${s.lang}.vtt`, type: 'text/vtt; charset=utf-8' }; }
