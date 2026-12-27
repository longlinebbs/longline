// Reads a module from a folder, a .tar.gz, a .zip or a lone .js file as { id, files }.
// Nothing is unpacked to the disk by a helper program, so an archive can only ever hold plain files with plain names.
import { closeSync, createReadStream, createWriteStream, fstatSync, lstatSync, mkdtempSync, openSync, readdirSync, readFileSync, readSync, rmSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import zlib from 'node:zlib';
import { Fail, need } from './core.js';

const MOST = 64 * 1048576, MANY = 2000, BIG = 'That is too big for a module. The most is 64 MB, in 2,000 files.';
// A path from an archive, or null for one to leave out.
function tidy(p) { const parts = p.replace(/\\/g, '/').split('/').filter(x => x && x !== '.'); need(!p.startsWith('/') && !/^[a-z]:/i.test(p) && !parts.includes('..') && !p.includes('\0'), 'That archive holds a file that would land outside its own folder, so it was refused.'); return !parts.length || parts.some(x => x.startsWith('.') || x === '__MACOSX') ? null : parts.join('/'); }
const octal = b => { if (b[0] & 0x80) throw new Fail(BIG); return parseInt(b.toString('latin1').replace(/\0.*$/s, '').trim() || '0', 8); }, text = b => { const i = b.indexOf(0); return b.subarray(0, i < 0 ? b.length : i).toString('utf8'); };
const LINK = 'That module holds a link to another file. Put the file itself in its place.';

// An archive is read from memory, or from the disk when it holds big files. Either way only the part that is asked for is looked at.
const mem = b => ({ size: b.length, read: (at, n) => b.subarray(at, at + n), part: (at, n) => Readable.from([b.subarray(at, at + n)]) });
const disk = file => { const fd = openSync(file, 'r'), { size } = fstatSync(fd); return { size, read(at, n) { const b = Buffer.alloc(Math.max(0, Math.min(n, size - at))); let k = 0, r; while (k < b.length && (r = readSync(fd, b, k, b.length - k, at + k))) k += r; return b.subarray(0, k); }, part: (at, n) => n ? createReadStream(file, { start: at, end: at + n - 1 }) : Readable.from([]), close: () => closeSync(fd) }; };
// Each file as { p, size, body(), stream() }. Nothing has been unpacked yet.
function tar(src) {
  const out = []; let long = '';
  for (let i = 0; i + 512 <= src.size;) {
    const h = src.read(i, 512); if (h.every(x => !x)) break; const size = octal(h.subarray(124, 136)), kind = String.fromCharCode(h[156] || 48), at = i + 512; need(Number.isInteger(size) && at + size <= src.size, 'That archive is damaged or cut short.'); i += 512 + Math.ceil(size / 512) * 512;
    if ('Lx'.includes(kind)) { need(size < 1048576, 'That archive is damaged or cut short.'); const b = src.read(at, size); long = kind === 'L' ? text(b) : b.toString('utf8').match(/(?:^|\n)\d+ path=(.*)\n/)?.[1] || long; continue; } if (kind === 'g') continue;
    const name = long || [h.subarray(257, 262).toString() === 'ustar' ? text(h.subarray(345, 500)) : '', text(h.subarray(0, 100))].filter(Boolean).join('/'); long = ''; if (kind === '5') continue;
    const p = tidy(name); if (!p) continue; need(kind === '0' || kind === '7', LINK); out.push({ p, size, body: () => src.read(at, size), stream: () => src.part(at, size) }); need(out.length <= MANY, BIG);
  } return out;
}
function zip(src) {
  const from = Math.max(0, src.size - 65600), b = src.read(from, src.size - from); let e = b.length - 22; while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--; need(e >= 0, 'That archive is damaged or cut short.'); const out = [], dir = src.read(b.readUInt32LE(e + 16), b.readUInt32LE(e + 12));
  for (let n = b.readUInt16LE(e + 10), i = 0; n--;) {
    need(i + 46 <= dir.length && dir.readUInt32LE(i) === 0x02014b50, 'That archive is damaged or cut short.'); const flags = dir.readUInt16LE(i + 8), how = dir.readUInt16LE(i + 10), size = dir.readUInt32LE(i + 20), whole = dir.readUInt32LE(i + 24), nl = dir.readUInt16LE(i + 28), mode = dir.readUInt32LE(i + 38) >>> 16, at = dir.readUInt32LE(i + 42), name = dir.subarray(i + 46, i + 46 + nl).toString('utf8'); i += 46 + nl + dir.readUInt16LE(i + 30) + dir.readUInt16LE(i + 32);
    const p = name.endsWith('/') ? null : tidy(name); if (!p) continue; need((mode & 0xf000) !== 0xa000, LINK); need(!(flags & 1) && (how === 0 || how === 8), 'That zip file is locked or packed in an unusual way. Make a plain one.'); need(out.length < MANY, BIG);
    const h = src.read(at, 30); need(h.length === 30 && h.readUInt32LE(0) === 0x04034b50, 'That archive is damaged or cut short.'); const start = at + 30 + h.readUInt16LE(26) + h.readUInt16LE(28); need(start + size <= src.size, 'That archive is damaged or cut short.');
    // The sizes in the list are only what the archive says about itself. What comes out is held to them.
    out.push({ p, size: whole, body: () => { const raw = src.read(start, size); return how ? zlib.inflateRawSync(raw, { maxOutputLength: Math.max(1, whole) }) : raw; }, stream: () => how ? src.part(start, size).pipe(zlib.createInflateRaw()) : src.part(start, size) });
  } return out;
}
function folder(root) {
  const out = [];
  (function walk(dir, at) { for (const n of readdirSync(dir).sort()) { if (n.startsWith('.')) continue; const f = path.join(dir, n), s = lstatSync(f), p = at + n; if (s.isDirectory()) walk(f, p + '/'); else { need(s.isFile(), LINK); need(out.length < MANY, BIG); out.push({ p, size: s.size, file: f, mark: `${s.size}-${s.mtimeMs}`, body: () => readFileSync(f), stream: () => createReadStream(f) }); } } })(root, ''); return out;
}
// A quick fingerprint of a folder, to notice that something in it was saved.
export function stamp(root) { let s = ''; (function walk(dir) { for (const n of readdirSync(dir).sort()) { if (n.startsWith('.') || s.length > 2e5) continue; const f = path.join(dir, n), x = lstatSync(f); if (x.isDirectory()) walk(f); else s += `${f}|${x.mtimeMs}|${x.size}\n`; } })(root); return s; }

// guess-1.2 (1).tar.gz -> guess
const plain = f => f.replace(/\.(tar\.gz|tgz|tar|zip|js|mjs)$/i, '').replace(/ ?\(\d+\)$/, '').replace(/[-_ ]v?\d+\.\d[\w.]*$/i, '');
// Its files as a list, and the name of the module. `temp` is where an archive may be unpacked when it is not to be held in memory.
const start = from => { const file = path.resolve(String(from)); let s; try { s = lstatSync(file); if (s.isSymbolicLink()) throw new Fail(LINK); } catch (e) { throw e instanceof Fail ? e : new Fail(`There is nothing at ${file}.`); } return { file, s }; };
const broken = e => e instanceof Fail ? e : new Fail(e.code === 'ERR_BUFFER_TOO_LARGE' ? BIG : 'That archive is damaged or cut short.');
const lone = (file, name) => { need(name || plain(path.basename(file)) !== 'index', 'Give the module a name: longline module add index.js --name mygame'); return [{ p: 'index.js', size: statSync(file).size, body: () => readFileSync(file) }]; };
const kinds = src => src.read(0, 4).toString('latin1') === 'PK\x03\x04' ? zip(src) : src.read(257, 5).toString() === 'ustar' ? tar(src) : null, NOT = 'A module is a folder, or a .tar.gz, .zip or .js file.';
function settle(file, s, list, name) {
  let id = s.isDirectory() ? path.basename(file) : plain(path.basename(file));
  const says = /^(?:index\.js|game\.json)$/; if (!list.some(f => says.test(f.p))) { // an archive that holds the folder
    const inside = s.isDirectory() ? [] : [...new Set(list.map(f => f.p.match(/^([^/]+)\/(?:index\.js|game\.json)$/)?.[1]).filter(Boolean))]; need(inside.length < 2, `That archive holds ${inside.length} modules. Unpack it and add them one at a time.`); need(inside.length, s.isDirectory() ? `${file} has no index.js and no game.json, so it is not a module.` : 'There is no index.js and no game.json in that archive, so it is not a module.');
    id = plain(inside[0]); list = list.filter(f => f.p.startsWith(inside[0] + '/')).map(f => ({ ...f, p: f.p.slice(inside[0].length + 1) }));
  } need(!(list.some(f => f.p === 'index.js') && list.some(f => f.p === 'game.json')), 'It has an index.js and a game.json. A game that runs in the browser only has a game.json, and no code for the board.'); return { id: String(name || id), list };
}
const sum = l => l.reduce((n, f) => n + f.size, 0), bodies = list => { need(sum(list) <= MOST, BIG); try { return new Map(list.map(f => [f.p, f.body()])); } catch (e) { throw broken(e); } }, isAsset = f => f.p.startsWith('assets/');
// The whole module in memory. `assets: false` leaves its big files out.
export function readModule(from, name, { assets = true } = {}) {
  const { file, s } = start(from); let list;
  if (s.isDirectory()) list = folder(file); else { need(s.size <= MOST, BIG); try { if (/\.m?js$/i.test(file)) list = lone(file, name); else { let b = readFileSync(file); if (b[0] === 0x1f && b[1] === 0x8b) { b = zlib.gunzipSync(b, { maxOutputLength: MOST + 4 * 1048576 }); list = tar(mem(b)); } else list = kinds(mem(b)); need(list, NOT); } } catch (e) { throw broken(e); } }
  const m = settle(file, s, list, name); return { id: m.id, files: bodies(assets ? m.list : m.list.filter(f => !isAsset(f))) };
}
// The same, with its big files left where they are: `assets` is a list of { p, size, stream() }, and `close` lets go of the archive when they have been
// copied. They may be `most` bytes together.
export async function openModule(from, name, { most = Infinity, temp = os.tmpdir() } = {}) {
  const { file, s } = start(from), undo = [], close = () => { for (const f of undo.splice(0).reverse()) f(); }, tooBig = n => `Its big files are ${mb(n)} together, and this board takes ${mb(most)} from one module.${most ? '' : ' It takes none.'} The sysop can change that in the Console, under Settings.`;
  try {
    let list; if (s.isDirectory()) list = folder(file); else if (/\.m?js$/i.test(file)) list = lone(file, name); else {
      let src = disk(file); undo.push(src.close);
      if (src.read(0, 2).equals(Buffer.from([0x1f, 0x8b]))) { // unpacked to the disk first, as the files in it cannot be reached one by one
        const dir = mkdtempSync(path.join(temp, 'longline-unpack-')), out = path.join(dir, 'module.tar'); undo.push(() => rmSync(dir, { recursive: true, force: true })); let n = 0; const cap = most + MOST + 4 * 1048576;
        try { await pipeline(createReadStream(file), zlib.createGunzip(), async function* (x) { for await (const c of x) { n += c.length; if (n > cap) throw new Fail(most ? tooBig(n) : BIG); yield c; } }, createWriteStream(out, { mode: 0o600 })); } catch (e) { throw e.code === 'ENOSPC' ? new Fail(`There is not enough room in ${temp} to unpack that.`) : broken(e); }
        src = disk(out); undo.push(src.close); list = tar(src);
      } else try { list = kinds(src); } catch (e) { throw broken(e); } need(list, NOT);
    }
    const m = settle(file, s, list, name), assets = m.list.filter(isAsset), n = sum(assets); need(n <= most, tooBig(n)); return { id: m.id, files: bodies(m.list.filter(f => !isAsset(f))), assets, size: n, close };
  } catch (e) { close(); throw e; }
}
// One of those big files to the disk, and not a byte more than was said.
export async function save(f, to) { let n = 0; try { await pipeline(f.stream(), async function* (x) { for await (const c of x) { n += c.length; need(n <= f.size, 'That archive is damaged or cut short.'); yield c; } }, createWriteStream(to, { mode: 0o644 })); } catch (e) { throw e.code === 'ENOSPC' ? new Fail(`There is not enough room on the disk for ${f.p}.`) : broken(e); } need(n === f.size, 'That archive is damaged or cut short.'); }
export const mb = n => n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0).replace(/\.0$/, '')} MB`;
