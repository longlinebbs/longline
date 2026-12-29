// Makes and reads plain zip files in memory, for packets that programs elsewhere open and send back.
import zlib from 'node:zlib';
import { need } from './core.js';
const u16 = n => { const b = Buffer.alloc(2); b.writeUInt16LE(n & 0xffff); return b; }, u32 = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };
// files: [[name, bytes]]. The oldest programs can open what comes out.
export function zip(files, at = new Date()) {
  const time = at.getHours() << 11 | at.getMinutes() << 5 | at.getSeconds() >> 1, day = Math.max(0, at.getFullYear() - 1980) << 9 | at.getMonth() + 1 << 5 | at.getDate(), out = [], list = []; let pos = 0;
  for (const [name, body] of files) {
    const n = Buffer.from(name, 'latin1'), small = zlib.deflateRawSync(body), how = small.length < body.length ? 8 : 0, data = how ? small : body, about = Buffer.concat([u16(20), u16(0), u16(how), u16(time), u16(day), u32(zlib.crc32(body)), u32(data.length), u32(body.length), u16(n.length), u16(0)]);
    out.push(u32(0x04034b50), about, n, data); list.push(u32(0x02014b50), u16(20), about, u16(0), u16(0), u16(0), u32(0), u32(pos), n); pos += 30 + n.length + data.length;
  }
  const dir = Buffer.concat(list); return Buffer.concat([...out, dir, u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(dir.length), u32(pos), u16(0)]);
}
// Gives [[name, bytes]], without folders, or with `paths` the whole name of each. Never more than `most` bytes when unpacked, or `many` files.
export function unzip(b, { most, many = 50, paths = false }) {
  const BAD = 'That file is damaged or cut short.'; need(b.length >= 22 && b.readUInt32LE(0) === 0x04034b50, 'That is not a zip file. Set your program to pack with ZIP.'); let e = b.length - 22; while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--; need(e >= 0, BAD); const out = []; let left = most;
  try {
    for (let n = b.readUInt16LE(e + 10), i = b.readUInt32LE(e + 16); n--;) {
      need(b.readUInt32LE(i) === 0x02014b50, BAD); const flags = b.readUInt16LE(i + 8), how = b.readUInt16LE(i + 10), sum = b.readUInt32LE(i + 16), size = b.readUInt32LE(i + 20), nl = b.readUInt16LE(i + 28), at = b.readUInt32LE(i + 42), whole = b.subarray(i + 46, i + 46 + nl).toString('latin1').replaceAll('\\', '/'), name = paths && !whole.endsWith('/') ? whole : whole.split('/').pop(); i += 46 + nl + b.readUInt16LE(i + 30) + b.readUInt16LE(i + 32); if (!name) continue;
      need(!(flags & 1) && (how === 0 || how === 8), 'That zip file is locked, or packed in a way from before 1993. Set your program to use a newer zip.'); need(out.length < many, 'There are too many files in it.'); const from = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28), raw = b.subarray(from, from + size); need(raw.length === size, BAD);
      const body = how ? zlib.inflateRawSync(raw, { maxOutputLength: Math.max(1, left) }) : raw; left -= body.length; need(left >= 0, 'It is too big when it is unpacked.'); need(zlib.crc32(body) === sum, BAD); out.push([name, body]);
    }
  } catch (x) { if (x.code === 'ERR_BUFFER_TOO_LARGE') need(false, 'It is too big when it is unpacked.'); need(!(x instanceof RangeError) && !String(x.code).startsWith('Z_'), BAD); throw x; }
  return out;
}
