// The big files of modules, such as the pictures, the sounds and the program of a game. They are the files in a module's folder `assets`.
// They live in a database of their own, assets.db, so that board.db stays small. A file is kept in pieces, because SQLite here can only read a whole value.
// The files of one version of a module are a pack. A pack is never changed: an update writes a new one and then takes it in use in one go.
import { chmodSync, closeSync, createReadStream, existsSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import path from 'node:path';
import { Readable } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
import { createGzip } from 'node:zlib';
import { dataDir } from './db.js';

const PIECE = 262144, HOUR = 3600000, WRITING = 0, USED = 1, OLD = 2, SQUEEZES = /\.(wasm|m?js|json|txt|css|svg|html|xml|csv|gltf|obj|glsl)$/i;
let db = null, at = '', q = new Map();
const file = () => path.join(dataDir, 'assets.db'), on = sql => { let s = q.get(sql); if (!s) q.set(sql, s = db.prepare(sql)); return s; };
// Most boards have no such files, and then there is no such database either.
function open(make) {
  if (db && at === file()) return true; close(); if (!make && !existsSync(file())) return false; at = file(); db = new DatabaseSync(at); try { chmodSync(at, 0o640); } catch { /* not the owner */ }
  db.exec(`PRAGMA busy_timeout=15000; PRAGMA auto_vacuum=INCREMENTAL; PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA journal_size_limit=16777216;
    CREATE TABLE IF NOT EXISTS packs(key TEXT PRIMARY KEY, module TEXT NOT NULL, version TEXT DEFAULT '', state INTEGER NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS files(id INTEGER PRIMARY KEY, pack TEXT NOT NULL, name TEXT NOT NULL, size INTEGER, sha TEXT, packed INTEGER DEFAULT 0, UNIQUE(pack, name));
    CREATE TABLE IF NOT EXISTS pieces(file INTEGER, kind INTEGER, n INTEGER, body BLOB, PRIMARY KEY(file, kind, n)) WITHOUT ROWID;`); return true;
}
export function close() { q = new Map(); db?.close(); db = null; }
const tx = fn => { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } }, wait = ms => new Promise(r => setTimeout(r, ms));

/* ---------- putting them in ---------- */
export function listed(dir) { const out = []; if (existsSync(dir)) (function walk(d, p) { for (const n of readdirSync(d).sort()) { if (n.startsWith('.')) continue; const f = path.join(d, n), s = lstatSync(f); if (s.isDirectory()) walk(f, p + n + '/'); else if (s.isFile()) out.push([p + n, f, s.size]); } })(dir, ''); return out; }
// Writes a folder as a new pack. Nothing uses it until `use` is called with its key. A little at a time, so that the board can read in between.
export async function write(id, version, dir) {
  open(true); const key = randomBytes(8).toString('hex'); on('INSERT INTO packs(key,module,version,state,at) VALUES(?,?,?,?,?)').run(key, id, version, WRITING, Date.now()); let held = [], many = 0;
  const flush = () => { if (held.length) tx(() => { for (const r of held) on('INSERT INTO pieces(file,kind,n,body) VALUES(?,?,?,?)').run(...r); }); held = []; }, put = (...r) => { held.push(r); if (++many % 32 === 0) flush(); };
  for (const [name, f, size] of listed(dir)) {
    const n = Number(on('INSERT INTO files(pack,name,size) VALUES(?,?,?)').run(key, name, size).lastInsertRowid), sum = createHash('sha256'), fd = openSync(f, 'r'); let i = 0, total = 0;
    try { for (;;) { const b = Buffer.allocUnsafe(PIECE); let got = 0, r; while (got < PIECE && (r = readSync(fd, b, got, PIECE - got, null))) got += r; if (!got) break; const x = b.subarray(0, got); sum.update(x); total += got; put(n, 0, i++, x); } } finally { closeSync(fd); } if (total !== size) throw new Error(`${name} changed while it was being read.`);
    // A second copy, as browsers like to get it over the line. Only for what gets a good deal smaller.
    let z = 0; if (SQUEEZES.test(name) && size > 1024) { let k = 0, rest = Buffer.alloc(0); for await (const c of createReadStream(f, { highWaterMark: PIECE }).pipe(createGzip({ level: 8 }))) { z += c.length; rest = Buffer.concat([rest, c]); while (rest.length >= PIECE) { put(n, 1, k++, Buffer.from(rest.subarray(0, PIECE))); rest = rest.subarray(PIECE); } } if (rest.length) put(n, 1, k, rest); flush(); if (z > size * .9) { on('DELETE FROM pieces WHERE file=? AND kind=1').run(n); z = 0; } }
    flush(); on('UPDATE files SET sha=?, packed=? WHERE id=?').run(sum.digest('hex'), z, n);
  } return key;
}
// From now on the module has this pack, or none. The one before it goes a while later, because somebody may still be playing with it.
export function use(id, key) { if (!open(!!key)) return; tx(() => { on('UPDATE packs SET state=?, at=? WHERE module=? AND state=?').run(OLD, Date.now(), id, USED); if (key) on('UPDATE packs SET state=?, at=? WHERE key=?').run(USED, Date.now(), key); }); db.exec('PRAGMA wal_checkpoint(PASSIVE)'); }

/* ---------- getting them out ---------- */
export function current(id) { if (!open()) return null; const p = on('SELECT key,version FROM packs WHERE module=? AND state=?').get(id, USED); if (!p) return null; const s = on('SELECT COUNT(*) n, COALESCE(SUM(size),0) size, COALESCE(SUM(CASE WHEN packed THEN packed ELSE size END),0) sent FROM files WHERE pack=?').get(p.key); return { key: p.key, version: p.version, n: s.n, size: s.size, sent: s.sent }; /* `sent` is what goes over the line */ }
export function find(id, key, name) { return open() ? on('SELECT f.id,f.size,f.sha,f.packed FROM files f JOIN packs p ON p.key=f.pack WHERE p.key=? AND p.module=? AND p.state<>? AND f.name=?').get(key, id, WRITING, name) ?? null : null; }
// The pieces from number n on, one at a time and no faster than they are taken. In between, the board does whatever else is waiting:
// without that, somebody on a fast line would keep everybody else waiting until the file is through.
const pieces = (f, kind, left, n, cut) => Readable.from((async function* () { for (; left > 0; n++) { const p = on('SELECT body FROM pieces WHERE file=? AND kind=? AND n=?').get(f.id, kind, n)?.body; if (!p) throw new Error('A piece of a file is missing.'); const b = Buffer.from(p.buffer, p.byteOffset, p.length).subarray(cut, cut + left); cut = 0; left -= b.length; yield b; await new Promise(setImmediate); } })(), { objectMode: false, highWaterMark: PIECE });
export const stream = (f, a = 0, b = f.size - 1) => pieces(f, 0, b - a + 1, Math.floor(a / PIECE), a % PIECE); // from byte a up to and including byte b
export const squeezed = f => pieces(f, 1, f.packed, 0, 0);
// All of a module's files at once, for a copy of it. null when they are more than `most` bytes together.
export function all(id, most) { const p = current(id), out = new Map(); if (!p) return out; if (p.size > most) return null; for (const f of on('SELECT id,name FROM files WHERE pack=? ORDER BY name').all(p.key)) out.set(f.name, Buffer.concat(on('SELECT body FROM pieces WHERE file=? AND kind=0 ORDER BY n').all(f.id).map(r => r.body))); return out; }

/* ---------- letting go ---------- */
// Takes away what nobody uses any more, in small steps, so that a board with people on it does not stop for it: packs that were replaced over an hour ago,
// those of a module that is gone, and what a program that was cut short left behind. With an id, only that module's, and without the hour.
let busy = null;
export const sweep = (o = {}) => busy ||= (async () => {
  if (!open()) return; const t = Date.now(), here = id => ['index.js', 'game.json'].some(f => existsSync(path.join(dataDir, 'modules', id, f)));
  if (!o.id) for (const p of on('SELECT DISTINCT module FROM packs WHERE state=?').all(USED)) if (!here(p.module)) use(p.module, null);
  const gone = on('SELECT key,module FROM packs WHERE (state=? AND at<?) OR (state=? AND at<?)').all(OLD, o.id ? t + 1 : t - HOUR, WRITING, t - 24 * HOUR).filter(p => !o.id || p.module === o.id);
  for (const { key } of gone) {
    for (const f of on('SELECT id FROM files WHERE pack=?').all(key)) { while (tx(() => on('DELETE FROM pieces WHERE (file,kind,n) IN (SELECT file,kind,n FROM pieces WHERE file=? LIMIT 24)').run(f.id).changes)) { db.exec('PRAGMA incremental_vacuum(1600)'); await wait(2); if (!db) return; } on('DELETE FROM files WHERE id=?').run(f.id); }
    on('DELETE FROM packs WHERE key=?').run(key);
  } if (gone.length) db.exec('PRAGMA incremental_vacuum; PRAGMA wal_checkpoint(TRUNCATE)');
})().catch(e => console.error('big files of modules:', e)).finally(() => { busy = null; });
// A whole copy of the database for a backup, while the board goes on.
export function copyTo(dir, to) { const f = path.join(dir, 'assets.db'); if (!existsSync(f)) return false; const d = new DatabaseSync(f); try { d.exec('PRAGMA busy_timeout=15000'); d.prepare('VACUUM INTO ?').run(to); } finally { d.close(); } return true; }
