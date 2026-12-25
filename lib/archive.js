// The note about itself that a file carried in the days of bulletin boards: FILE_ID.DIZ, inside a .zip or a .tar.gz. Only as much is read as it takes to find it,
// and nothing is ever unpacked to disk.
import { open } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createGunzip, inflateRawSync } from 'node:zlib';
import { fromCp437 } from './term/term.js';

const NOTE = /^(?:\.\/)?(?:[^/]+\/)?file_id\.diz$/i, BIG = 65536, LIST = 4e6, FAR = 64e6; // the longest note, the longest list of files in a .zip, and how far into a .tar.gz to look

// Old text files are in the letters of DOS, new ones in UTF-8. A zero byte, or many other control characters, is no text at all.
// Of a file that was read only in part, the last letter may be cut in two; `whole` says that it was not.
export function readable(b, whole = false) {
  if (b.includes(0)) return null; let odd = 0; for (const c of b) if (c < 32 && ![7, 8, 9, 10, 12, 13, 26, 27].includes(c)) odd++; if (odd > b.length / 50) return null;
  let s; for (let cut = 0; cut < (whole ? 1 : 4) && s === undefined; cut++) try { s = new TextDecoder('utf-8', { fatal: true }).decode(b.subarray(0, b.length - cut)); } catch { /* cut off in the middle of a letter, or not UTF-8 */ }
  s ??= fromCp437(b); const end = s.lastIndexOf('\x1a'); if (end >= 0 && /^\x1a(SAUCE|COMNT)/.test(s.slice(end))) s = s.slice(0, end); // the note that a drawing carries at its end
  return s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '');
}

async function fromZip(f, size) {
  const at = async (pos, n) => { const b = Buffer.alloc(n), { bytesRead } = await f.read(b, 0, n, pos); return b.subarray(0, bytesRead); };
  const tail = await at(Math.max(0, size - 65557), Math.min(size, 65557)), e = tail.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1')); if (e < 0 || e + 22 > tail.length) return null;
  const len = tail.readUInt32LE(e + 12), from = tail.readUInt32LE(e + 16); if (len > LIST || from + len > size) return null; const d = await at(from, len); let hit = null;
  for (let i = 0; i + 46 <= d.length && d.readUInt32LE(i) === 0x02014b50;) {
    const n = d.readUInt16LE(i + 28), name = d.toString('latin1', i + 46, i + 46 + n).replaceAll('\\', '/');
    if (NOTE.test(name) && !(d.readUInt16LE(i + 8) & 1) && (!hit || name.length < hit.name.length)) hit = { name, how: d.readUInt16LE(i + 10), packed: d.readUInt32LE(i + 20), at: d.readUInt32LE(i + 42) };
    i += 46 + n + d.readUInt16LE(i + 30) + d.readUInt16LE(i + 32);
  }
  if (!hit || hit.packed > BIG || ![0, 8].includes(hit.how)) return null; const h = await at(hit.at, 30); if (h.length < 30 || h.readUInt32LE(0) !== 0x04034b50) return null;
  const b = await at(hit.at + 30 + h.readUInt16LE(26) + h.readUInt16LE(28), hit.packed); return hit.how ? inflateRawSync(b, { maxOutputLength: BIG }) : b;
}
async function fromTar(path) {
  const src = createReadStream(path), un = src.pipe(createGunzip()); src.on('error', e => un.destroy(e)); let buf = Buffer.alloc(0), skip = 0, seen = 0;
  try {
    for await (const c of un) {
      seen += c.length; if (seen > FAR) return null; if (skip >= c.length) { skip -= c.length; continue; } buf = buf.length ? Buffer.concat([buf, c.subarray(skip)]) : c.subarray(skip); skip = 0;
      for (;;) {
        if (buf.length < 512) break; if (!buf[0]) return null; const word = (a, n) => buf.toString('latin1', a, a + n).replace(/\0.*$/s, ''), size = parseInt(word(124, 12).trim(), 8); if (buf.toString('latin1', 257, 262) !== 'ustar' || !(size >= 0)) return null;
        const all = Math.ceil(size / 512) * 512, name = (word(345, 155) && buf[263] === 48 ? word(345, 155) + '/' : '') + word(0, 100);
        if ((buf[156] === 48 || !buf[156]) && NOTE.test(name)) { if (size > BIG) return null; if (buf.length < 512 + size) break; return Buffer.from(buf.subarray(512, 512 + size)); }
        if (buf.length >= 512 + all) buf = buf.subarray(512 + all); else { skip = 512 + all - buf.length; buf = Buffer.alloc(0); break; }
      }
    }
  } finally { src.destroy(); un.destroy(); }
  return null;
}
// The note in the file at `path`, tidied, or '' when it has none or is not an archive that this can read.
export async function noteIn(path) {
  let f; try {
    f = await open(path); const { size } = await f.stat(), h = Buffer.alloc(4); await f.read(h, 0, 4, 0); const b = h.readUInt16BE(0) === 0x504b ? await fromZip(f, size) : h.readUInt16BE(0) === 0x1f8b ? await fromTar(path) : null, s = b && readable(b, true); if (!s) return '';
    return s.split('\n').map(x => x.trimEnd()).join('\n').replace(/^\n+/, '').replace(/\n{3,}/g, '\n\n').trimEnd().slice(0, 2000);
  } catch { return ''; } finally { await f?.close(); } // damaged, or not what it looks like
}
