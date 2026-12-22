// Reads a module from a folder, a .tar.gz, a .zip or a lone .js file into memory, as { name, files }.
// Nothing is unpacked to the disk by a helper program, so an archive can only ever hold plain files with plain names.
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { Fail, need } from './core.js';

const MOST = 64 * 1048576, MANY = 2000, BIG = 'That is too big for a module. The most is 64 MB, in 2,000 files.';
// A path from an archive, or null for one to leave out.
function tidy(p) { const parts = p.replace(/\\/g, '/').split('/').filter(x => x && x !== '.'); need(!p.startsWith('/') && !/^[a-z]:/i.test(p) && !parts.includes('..') && !p.includes('\0'), 'That archive holds a file that would land outside its own folder, so it was refused.'); return !parts.length || parts.some(x => x.startsWith('.') || x === '__MACOSX') ? null : parts.join('/'); }
const octal = b => { if (b[0] & 0x80) throw new Fail(BIG); return parseInt(b.toString('latin1').replace(/\0.*$/s, '').trim() || '0', 8); }, text = b => { const i = b.indexOf(0); return b.subarray(0, i < 0 ? b.length : i).toString('utf8'); };
const LINK = 'That module holds a link to another file. Put the file itself in its place.';

function tar(b) {
  const out = []; let long = '';
  for (let i = 0; i + 512 <= b.length;) {
    const h = b.subarray(i, i + 512); if (h.every(x => !x)) break; const size = octal(h.subarray(124, 136)), kind = String.fromCharCode(h[156] || 48), body = b.subarray(i + 512, i + 512 + size); need(Number.isInteger(size) && body.length === size, 'That archive is damaged or cut short.'); i += 512 + Math.ceil(size / 512) * 512;
    if (kind === 'L') { long = text(body); continue; } if (kind === 'x') { long = body.toString('utf8').match(/(?:^|\n)\d+ path=(.*)\n/)?.[1] || long; continue; } if (kind === 'g') continue;
    const name = long || [h.subarray(257, 262).toString() === 'ustar' ? text(h.subarray(345, 500)) : '', text(h.subarray(0, 100))].filter(Boolean).join('/'); long = ''; if (kind === '5') continue;
    const p = tidy(name); if (!p) continue; need(kind === '0' || kind === '7', LINK); out.push([p, body]); need(out.length <= MANY, BIG);
  } return out;
}
function zip(b) {
  let e = b.length - 22; while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--; need(e >= 0, 'That archive is damaged or cut short.'); const out = []; let left = MOST;
  for (let n = b.readUInt16LE(e + 10), i = b.readUInt32LE(e + 16); n--;) {
    need(b.readUInt32LE(i) === 0x02014b50, 'That archive is damaged or cut short.'); const flags = b.readUInt16LE(i + 8), how = b.readUInt16LE(i + 10), size = b.readUInt32LE(i + 20), nl = b.readUInt16LE(i + 28), mode = b.readUInt32LE(i + 38) >>> 16, at = b.readUInt32LE(i + 42), name = b.subarray(i + 46, i + 46 + nl).toString('utf8'); i += 46 + nl + b.readUInt16LE(i + 30) + b.readUInt16LE(i + 32);
    const p = name.endsWith('/') ? null : tidy(name); if (!p) continue; need((mode & 0xf000) !== 0xa000, LINK); need(!(flags & 1) && (how === 0 || how === 8), 'That zip file is locked or packed in an unusual way. Make a plain one.');
    const from = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28), raw = b.subarray(from, from + size), body = how ? zlib.inflateRawSync(raw, { maxOutputLength: Math.max(1, left) }) : raw; left -= body.length; need(left >= 0 && out.length < MANY, BIG); out.push([p, body]);
  } return out;
}
function folder(root) {
  const out = []; let left = MOST;
  (function walk(dir, at) { for (const n of readdirSync(dir).sort()) { if (n.startsWith('.')) continue; const f = path.join(dir, n), s = lstatSync(f), p = at + n; if (s.isDirectory()) walk(f, p + '/'); else { need(s.isFile(), LINK); left -= s.size; need(left >= 0 && out.length < MANY, BIG); out.push([p, readFileSync(f)]); } } })(root, ''); return out;
}
// A quick fingerprint of a folder, to notice that something in it was saved.
export function stamp(root) { let s = ''; (function walk(dir) { for (const n of readdirSync(dir).sort()) { if (n.startsWith('.') || s.length > 2e5) continue; const f = path.join(dir, n), x = lstatSync(f); if (x.isDirectory()) walk(f); else s += `${f}|${x.mtimeMs}|${x.size}\n`; } })(root); return s; }

// guess-1.2 (1).tar.gz -> guess
const plain = f => f.replace(/\.(tar\.gz|tgz|tar|zip|js|mjs)$/i, '').replace(/ ?\(\d+\)$/, '').replace(/[-_ ]v?\d+\.\d[\w.]*$/i, '');
export function readModule(from, name) {
  const file = path.resolve(String(from)); let s; try { s = lstatSync(file); if (s.isSymbolicLink()) throw new Fail(LINK); } catch (e) { throw e instanceof Fail ? e : new Fail(`There is nothing at ${file}.`); }
  let list, id = plain(path.basename(file));
  if (s.isDirectory()) { list = folder(file); id = path.basename(file); } else {
    need(s.size <= MOST, BIG); const b = readFileSync(file);
    try {
      if (/\.m?js$/i.test(file)) { list = [['index.js', b]]; need(name || id !== 'index', 'Give the module a name: longline module add index.js --name mygame'); }
      else if (b[0] === 0x1f && b[1] === 0x8b) list = tar(zlib.gunzipSync(b, { maxOutputLength: MOST + 4 * 1048576 })); else if (b.readUInt32LE(0) === 0x04034b50) list = zip(b); else if (b.subarray(257, 262).toString() === 'ustar') list = tar(b); else throw new Fail('A module is a folder, or a .tar.gz, .zip or .js file.');
    } catch (e) { if (e instanceof Fail) throw e; throw new Fail(e.code === 'ERR_BUFFER_TOO_LARGE' ? BIG : 'That archive is damaged or cut short.'); }
  }
  if (!list.some(([p]) => p === 'index.js')) { // an archive that holds the folder
    const inside = s.isDirectory() ? [] : list.map(([p]) => p.match(/^([^/]+)\/index\.js$/)?.[1]).filter(Boolean); need(inside.length < 2, `That archive holds ${inside.length} modules. Unpack it and add them one at a time.`); need(inside.length, s.isDirectory() ? `${file} has no index.js, so it is not a module.` : 'There is no index.js in that archive, so it is not a module.');
    id = plain(inside[0]); list = list.filter(([p]) => p.startsWith(inside[0] + '/')).map(([p, b]) => [p.slice(inside[0].length + 1), b]);
  }
  return { id: String(name || id), files: new Map(list) };
}
