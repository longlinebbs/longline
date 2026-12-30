// Backups on Windows, where the tar program differs from one PC to the next: the same .tar.gz as on Linux, written and read here, so that a backup
// goes from one to the other. On Linux, tar itself does this. Files pass through in pieces, as they can be larger than the memory.
import { chmodSync, closeSync, copyFileSync, createReadStream, createWriteStream, lstatSync, mkdirSync, openSync, readdirSync, readSync, writeSync } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import zlib from 'node:zlib';
import { through } from './platform.js';

const BLOCK = 512, PIECE = 1 << 20, LINUX = process.platform !== 'win32', BAD = 'That archive is damaged or cut short.';
export class Damaged extends Error {}

/* ---------- writing ---------- */
const fill = n => Buffer.alloc((BLOCK - n % BLOCK) % BLOCK);
function header(name, size, kind, mode, mtime) {
  const h = Buffer.alloc(BLOCK), num = (n, at, len) => h.write(n.toString(8).padStart(len - 1, '0') + '\0', at, 'latin1'); h.write(name, 0, 100, 'utf8'); num(mode, 100, 8); num(0, 108, 8); num(0, 116, 8);
  if (size < 0o77777777777) num(size, 124, 12); else { h[124] = 0x80; h.writeBigUInt64BE(BigInt(size), 128); } num(Math.max(0, Math.floor(mtime / 1000)), 136, 12); h.write('        ', 148); h.write(kind, 156); h.write('ustar\0' + '00', 257, 'latin1');
  let sum = 0; for (const b of h) sum += b; h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 'latin1'); return h;
}
// A name that is long, or not plain ASCII, goes in a record of its own in front, which every tar understands.
function* entry(name, size, kind, mode, mtime) {
  if (Buffer.byteLength(name) > 99 || /[^\x20-\x7e]/.test(name)) { let n = Buffer.byteLength(name) + 8, line; do { line = `${n} path=${name}\n`; n = Buffer.byteLength(line); } while (Buffer.byteLength(`${n} path=${name}\n`) !== n); const b = Buffer.from(`${n} path=${name}\n`); yield header('PaxHeader', b.length, 'x', 0o600, mtime); yield b; yield fill(b.length); name = kind === '5' ? 'long/' : 'long'; }
  yield header(name, size, kind, mode, mtime);
}
const modeOf = (p, folder) => /^ssh(\/|$)/.test(p) ? (folder ? 0o700 : 0o600) : folder ? 0o750 : 0o640; // Windows has none of its own, and Linux asks for them when the backup goes there
function* pieces(parts) {
  function* put(base, p) {
    const f = path.join(base, ...p.split('/')); let s; try { s = lstatSync(f); } catch (e) { if (e.code === 'ENOENT') return; throw e; } // gone since the folder was read, as happens on a board that people are using
    if (s.isDirectory()) { yield* entry(p + '/', 0, '5', modeOf(p, true), s.mtimeMs); let l; try { l = readdirSync(f).sort(); } catch (e) { if (e.code === 'ENOENT') return; throw e; } for (const n of l) yield* put(base, `${p}/${n}`); return; }
    if (!s.isFile()) return; let fd; try { fd = openSync(f, 'r'); } catch (e) { if (e.code === 'ENOENT') return; throw e; }
    try { yield* entry(p, s.size, '0', modeOf(p, false), s.mtimeMs); for (let left = s.size; left;) { const b = Buffer.alloc(Math.min(PIECE, left)); for (let at = 0, n; at < b.length && (n = readSync(fd, b, at, b.length - at, null));) at += n; yield b; left -= b.length; } yield fill(s.size); } finally { closeSync(fd); } // one that became shorter is filled up, as tar does
  }
  for (const { base, names } of parts) for (const n of names) yield* put(base, n); yield Buffer.alloc(2 * BLOCK);
}
// Writes `out`, which is there already, from [{ base, names }]: files and folders of `names`, found in the folder `base`.
export const pack = (out, parts) => through(Readable.from(pieces(parts), { objectMode: true, highWaterMark: 2 }), zlib.createGzip(), createWriteStream(out, { flags: 'r+' }));

/* ---------- reading ---------- */
const text = b => { const i = b.indexOf(0); return b.subarray(0, i < 0 ? b.length : i).toString('utf8'); };
const number = b => { if (b[0] & 0x80) { const n = b.readBigUInt64BE(b.length - 8); if (n > BigInt(Number.MAX_SAFE_INTEGER)) throw new Damaged(BAD); return Number(n); } const s = b.toString('latin1').replace(/\0.*$/s, '').trim(); if (!/^[0-7]*$/.test(s)) throw new Damaged(BAD); return parseInt(s || '0', 8); };
const summed = h => { let n = 0; for (let i = 0; i < BLOCK; i++) n += i >= 148 && i < 156 ? 32 : h[i]; return n === number(h.subarray(148, 156)); };
// A name from an archive as a list of folders and a file, or null when it would lead out of the folder it is unpacked in.
function safe(name) { const l = name.replace(/\\/g, LINUX ? '\\' : '/').split('/').filter(x => x && x !== '.'); return name.startsWith('/') || /^[a-z]:/i.test(name) || l.includes('..') || name.includes('\0') ? null : l; }
// What Windows cannot have as the name of a file. Only a door's own files could be called that.
const odd = l => !LINUX && l.some(x => /[<>:"|?*\x00-\x1f]|[ .]$/.test(x) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(x));

// Goes through an archive. `each(names, kind, size, link)` says what to do with an entry: nothing, or a function that takes its content piece by piece and
// null at the end. Returning false stops there, which is for whoever wants one file only.
async function walk(file, each) {
  let buf = [], have = 0, left = 0, pad = 0, take = null, long = '', big = 0, meta = null, over = false, seen = 0, done = false;
  const pull = n => { const b = buf.length === 1 ? buf[0] : Buffer.concat(buf); buf = b.length > n ? [b.subarray(n)] : []; have -= n; return b.subarray(0, n); };
  const step = () => { // true as long as there was something to do
    if (left) { if (!have) return false; const b = pull(Math.min(left, buf[0].length)); left -= b.length; if (meta) meta.push(b); else take?.(b); if (left) return true; }
    if (pad) { const n = Math.min(pad, have); if (!n) return false; pull(n); pad -= n; if (pad) return false; }
    if (meta) { const b = Buffer.concat(meta), kind = meta.kind; meta = null; if (kind === 'L') long = text(b); else if (kind === 'x') for (let i = 0; i < b.length;) { const sp = b.indexOf(32, i), n = sp < 0 ? 0 : Number(b.toString('latin1', i, sp)); if (!(n > 0) || i + n > b.length) throw new Damaged(BAD); const m = b.toString('utf8', sp + 1, i + n - 1).match(/^(\w+)=(.*)$/s); if (m?.[1] === 'path') long = m[2]; if (m?.[1] === 'size') big = Number(m[2]); i += n; } }
    else if (take) { const t = take; take = null; if (t(null) === false) { done = true; return false; } }
    if (over || have < BLOCK) return false; const h = pull(BLOCK); if (h.every(x => !x)) { over = true; return false; } if (!summed(h)) throw new Damaged(BAD); seen++;
    const kind = String.fromCharCode(h[156] || 48); left = number(h.subarray(124, 136)); if ('Lxg'.includes(kind)) { if (left > 1048576) throw new Damaged(BAD); meta = []; meta.kind = kind; } else { if (big) left = big; const ustar = h.toString('latin1', 257, 263) === 'ustar\0', name = long || [ustar ? text(h.subarray(345, 500)) : '', text(h.subarray(0, 100))].filter(Boolean).join('/'); if ('12'.includes(kind)) left = 0; long = ''; big = 0; const l = safe(name); if (!l) throw new Damaged('That archive holds a file that would land outside its own folder.'); const t = l.length ? each(l, kind, left, text(h.subarray(157, 257))) : null; if (t === false) { done = true; return false; } take = t ?? null; }
    pad = (BLOCK - left % BLOCK) % BLOCK; return true;
  };
  const from = createReadStream(file, { highWaterMark: PIECE }), un = zlib.createGunzip({ chunkSize: 1 << 18 });
  try { await through(from, un, async function (src) { for await (const b of src) { buf.push(b); have += b.length; while (step()); if (done) break; if (over) { buf = []; have = 0; } } while (!done && step()); if (!done && (left || pad || meta || !over || !seen)) throw new Damaged(BAD); }); }
  catch (e) { if (done) return; throw /^Z_|ERR_STREAM_PREMATURE/.test(e.code || '') || /unexpected end|incorrect/.test(e.message) ? new Damaged(BAD) : e; }
}
// What is at the top of the archive. Reads it to the end, so one that is cut short is found out before anything is touched.
export async function tops(file) { const s = new Set(); await walk(file, l => { s.add(l[0]); }); return s; }
// Only the first name in it, which a backup of ours begins with: a quick look that does not read the rest.
export async function first(file) { let n = ''; await walk(file, l => { n = l[0]; return false; }); return n; }
// The same, from the first few kilobytes, for a list of many files. '' when it is no archive.
export function firstNow(file) {
  let fd; try { fd = openSync(file, 'r'); const b = Buffer.alloc(8192), n = readSync(fd, b, 0, b.length, 0), h = zlib.gunzipSync(b.subarray(0, n), { finishFlush: zlib.constants.Z_SYNC_FLUSH, maxOutputLength: 32 << 20 }).subarray(0, BLOCK); return h.length === BLOCK && summed(h) ? safe(text(h.subarray(0, 100)))?.[0] || '' : ''; } catch { return ''; } finally { if (fd !== undefined) closeSync(fd); }
}
// Unpacks into a folder. `only` is for one file at the top. Returns the names that this computer cannot have.
export async function unpack(file, dir, only) {
  const left = []; let open = 0;
  try {
    await walk(file, (l, kind, size, link) => {
      const p = l.join('/'); if (only && p !== only) return; const to = path.join(dir, ...l); if (kind === 'g') return; if (odd(l)) { if (kind !== '5') left.push(p); return; }
      if (kind === '5') return void mkdirSync(to, { recursive: true }); mkdirSync(path.dirname(to), { recursive: true });
      if (kind === '1') { const from = safe(link); try { copyFileSync(path.join(dir, ...from), to); } catch { left.push(p); } return; } if (kind !== '0' && kind !== '7') { left.push(p); return; } // a link is no file of the board
      const fd = open = openSync(to, 'w', modeOf(p, false)); return b => { if (b) { for (let at = 0; at < b.length;) at += writeSync(fd, b, at); return; } closeSync(fd); open = 0; if (LINUX) chmodSync(to, modeOf(p, false)); return !only; };
    });
  } finally { if (open) closeSync(open); } return left;
}
