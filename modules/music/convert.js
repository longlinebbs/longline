// What a sound file is, what it says about itself, and turning it into a file that every browser plays. One song at a time, at low priority.
import { spawnSync } from 'node:child_process';
import { gently } from '../../lib/platform.js';
import { closeSync, openSync, readFileSync, readSync, rmSync, statSync } from 'node:fs';
import { cutShort, missing, stopAt, tooLarge } from '../../lib/media.js';

const FF = process.env.LONGLINE_FFMPEG === 'off' ? null : process.env.LONGLINE_FFMPEG || 'ffmpeg', PROBE = FF && FF.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1'); let tools = null;
export const canConvert = () => tools ??= !!FF && [FF, PROBE].every(x => spawnSync(x, ['-version'], { stdio: 'ignore' }).status === 0);
// Goes by what is in the file, whatever it is called. The names are those that ffmpeg has for each kind.
export function sniff(file) {
  const b = Buffer.alloc(16), fd = openSync(file, 'r'); try { readSync(fd, b, 0, 16, 0); } finally { closeSync(fd); } const a = b.toString('latin1');
  if (a.startsWith('ID3')) return 'mp3'; if (a.startsWith('fLaC')) return 'flac'; if (a.startsWith('OggS')) return 'ogg'; if (a.slice(4, 8) === 'ftyp') return 'mov'; if (a.startsWith('RIFF') && a.slice(8, 12) === 'WAVE') return 'wav'; if (a.startsWith('FORM') && a.slice(8, 11) === 'AIF') return 'aiff'; if (b.readUInt32BE(0) === 0x1a45dfa3) return 'matroska'; if (b.readUInt32BE(0) === 0x3026b275) return 'asf'; if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return 'aac'; if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && (b[1] & 6)) return 'mp3'; return null;
}
export const PLAIN = { mp3: 'audio/mpeg', mov: 'audio/mp4', ogg: 'audio/ogg', flac: 'audio/flac', wav: 'audio/wav' }, ENDS = { mp3: 'mp3', mov: 'm4a', ogg: 'ogg', flac: 'flac', wav: 'wav' };
// Only local files may be opened, and only as the kind of file they turned out to be. Playlists that point elsewhere are never followed.
const input = (type, file) => ['-protocol_whitelist', 'file', '-f', type, '-i', file], now_ = { child: null }; export const kill = () => now_.child?.kill('SIGKILL');
function tool(bin, args, ms, { onLine, keep = true } = {}) {
  return new Promise((ok, no) => { const p = gently(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] }); if (keep) now_.child = p; let out = '', err = ''; const t = setTimeout(() => p.kill('SIGKILL'), ms), over = () => { clearTimeout(t); if (now_.child === p) now_.child = null; }; p.stdout.on('data', d => { if (onLine) String(d).split('\n').forEach(onLine); else if (out.length < 4e6) out += d; }); p.stderr.on('data', d => { err = (err + d).slice(-2000); }); p.on('error', e => { over(); no(e); }); p.on('close', c => { over(); c === 0 ? ok(out) : no(new Error(err.trim() || `stopped (${c})`)); }); });
}
const probe = async (type, file, keep) => JSON.parse(await tool(PROBE, ['-v', 'error', ...input(type, file), '-show_streams', '-show_format', '-of', 'json'], 60000, { keep }));
// What the file says about itself: title, artist, album and so on.
export async function look(type, file) {
  const d = await probe(type, file, false), a = d.streams.find(s => s.codec_type === 'audio'); if (!a) return null; const t = {}; for (const src of [a.tags, d.format?.tags]) for (const [k, v] of Object.entries(src || {})) t[k.toLowerCase()] ??= String(v);
  return { title: t.title || '', artist: t.artist || t.album_artist || '', album: t.album || '', track: parseInt(t.track || t.tracknumber, 10) || 0, genre: t.genre || '', dur: Number(d.format?.duration) || 0, pic: d.streams.some(s => s.codec_type === 'video') };
}
const BARS = 200;
// How loud the song is along its length, as 200 letters: what the player draws.
export function shape(pcm) { const n = pcm.length >> 1; if (n < BARS) return ''; const step = n / BARS, o = []; for (let i = 0; i < BARS; i++) { let top = 0, sum = 0, k = 0; for (let j = Math.floor(i * step); j < Math.floor((i + 1) * step); j++) { const v = Math.abs(pcm.readInt16LE(j * 2)); sum += v * v; k++; if (v > top) top = v; } o.push(Math.sqrt(sum / k) * .7 + top * .3); } const most = Math.max(...o, 1); return o.map(v => String.fromCharCode(48 + Math.round(v / most * 60))).join(''); }
// `room` is how many bytes the song may have. Gives the finished file, its kind and length, its shape, and the picture that was inside it. `bad` makes the error that a member reads.
export async function convert({ type, src, tmp, tags, wantPic, maxMb, room, onPct, bad }) {
  let info; try { info = await probe(type, src, true); } catch { throw bad('The file is damaged, or is not really music.'); }
  const a = info.streams.find(s => s.codec_type === 'audio'), art = info.streams.find(s => s.codec_type === 'video'); if (!a) throw bad('There is no sound in that file.'); const dur = Number(info.format?.duration) || Number(a.duration) || 0, rate = Number(a.bit_rate) || Number(info.format?.bit_rate) || 0;
  // Already something every browser plays? Then only the wrapping changes, which takes a moment and loses nothing.
  const mp3 = a.codec_name === 'mp3' && rate <= 330000, aac = a.codec_name === 'aac' && rate <= 330000, copy = mp3 || aac, kind = aac ? 'mov' : 'mp3', out = `${tmp}.${ENDS[kind]}`, channels = ['-ac', String(Math.min(2, a.channels || 2)), ...(Number(a.sample_rate) > 48000 || Number(a.sample_rate) < 16000 ? ['-ar', '44100'] : [])];
  const said = Object.entries(tags).filter(([, v]) => v).flatMap(([k, v]) => ['-metadata', `${k}=${v}`]), from = [...input(type, src), '-map', `0:${a.index}`], watch = (fn, whole) => ({ onLine: ln => { const m = ln.match(/^out_time_us=(\d+)/); if (!m) return; fn?.(m[1] / 1e6); if (whole) onPct(Math.min(99, Math.round(m[1] / 1e4 / whole))); } }), long = Math.max(1200000, dur * 5000);
  const make = how => tool(FF, ['-v', 'error', '-y', '-nostdin', ...from, '-map_metadata', '-1', '-map_chapters', '-1', '-vn', '-sn', '-dn', ...how, ...said, ...(kind === 'mov' ? ['-f', 'mp4', '-movflags', '+faststart'] : ['-id3v2_version', '3']), ...(copy ? [] : stopAt(room)), '-progress', 'pipe:1', '-nostats', out], long, watch(null, dur)), size = () => statSync(out).size, no = () => bad(tooLarge(maxMb, room, 'music', 'song'));
  await make(copy ? ['-c:a', 'copy'] : ['-c:a', 'libmp3lame', '-q:a', '2', ...channels]);
  if (size() > room) { // The best quality does not fit. Then the best that does, but nothing that sounds poor.
    if (copy) throw no(); let secs = dur; if (!secs) await tool(FF, ['-v', 'error', '-nostdin', ...from, '-f', 'null', '-progress', 'pipe:1', '-nostats', '/dev/null'], long, watch(t => { secs = t; })); const k = [160, 128, 112, 96].find(x => x * 125 * secs * 1.01 + 65536 <= room); if (!k || !secs) throw no();
    await make(['-c:a', 'libmp3lame', '-b:a', `${k}k`, ...channels]); if (size() > room) throw no();
  }
  // All of it has to be there. An MP3, WMA or bare AAC file may only guess how long it is, so its word does not count, and a film's length is not that of its sound.
  const film = info.streams.some(s => s.codec_type === 'video' && !s.disposition?.attached_pic), was = Number(a.duration) || (film ? 0 : Number(info.format?.duration) || 0), done = await probe(kind, out, true), length = Number(done.format.duration) || dur; if (!['mp3', 'aac', 'asf'].includes(type) && cutShort(was, length)) throw bad(missing(was, length)); let wave = '', pic = '';
  if (length < 14400) try { const pcm = `${tmp}.pcm`; await tool(FF, ['-v', 'error', '-y', '-nostdin', '-protocol_whitelist', 'file', '-f', kind, '-i', out, '-map', '0:a:0', '-ac', '1', '-ar', '4000', '-f', 's16le', pcm], 600000); wave = shape(readFileSync(pcm)); } catch { /* the player draws an even line then */ }
  if (wantPic && art) try { pic = `${tmp}.jpg`; await tool(FF, ['-v', 'error', '-y', '-nostdin', ...input(type, src), '-map', `0:${art.index}`, '-frames:v', '1', '-vf', 'scale=600:600:force_original_aspect_ratio=increase,crop=600:600', '-q:v', '4', '-f', 'mjpeg', pic], 60000); } catch { pic = ''; }
  return { file: out, type: kind, dur: length, wave, pic };
}
export const tidy = tmp => { for (const x of ['mp3', 'm4a', 'pcm', 'jpg']) rmSync(`${tmp}.${x}`, { force: true }); };
