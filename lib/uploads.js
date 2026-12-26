// Files on disk. An upload arrives first, unattached, then a message, post or library entry claims it.
import crypto from 'node:crypto';
import { copyFileSync, createWriteStream, linkSync, readdirSync, rmSync, renameSync, mkdirSync, statfsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { all, dataDir, get, run } from './db.js';
import { cfg, Fail, hasKey, int, limit, need, now } from './core.js';

export const cleanName = n => (String(n || '').normalize('NFC').split(/[\\/]/).pop().replace(/[\x00-\x1f\x7f"<>|:*?]/g, '').replace(/^\.+/, '').trim() || 'file').slice(0, 120);
export const full = p => path.join(dataDir, 'files', p);

export const free = () => { try { const s = statfsSync(dataDir); return s.bavail * s.bsize; } catch { return Infinity; } };
export const used = uid => get(`SELECT COALESCE(SUM(size),0) n FROM uploads WHERE uid=? AND kind NOT IN ('video','vthumb','song','songpic')`, uid).n;
const MB = 1048576, FULL = 'The board is nearly out of disk space, so it cannot take files right now.', busy = new Map();
// `own`: the module that asked keeps its own count of what each member stores.
export async function receive(user, name, stream, declared, mb, own = false) {
  const quota = own || hasKey(user, 'OPERATOR') ? 0 : cfg('storage_mb'), kept = quota ? used(user.id) : 0, over = `That would take you over your ${quota.toLocaleString('en')} MB of files. Remove something first.`;
  need(!quota || kept + (declared || 0) <= quota * MB, over, 413); need(free() > (declared || 0) + cfg('reserve_mb') * MB, FULL, 507);
  need((busy.get(user.id) || 0) < 4, 'You are already sending four files. Wait for one to finish.', 429); busy.set(user.id, (busy.get(user.id) || 0) + 1);
  try { return await take(user, name, stream, declared, quota ? Math.min(mb * MB, quota * MB - kept) : Infinity, mb, over); } finally { const n = busy.get(user.id) - 1; n ? busy.set(user.id, n) : busy.delete(user.id); }
}
async function take(user, name, stream, declared, room, mb, over) {
  const max = mb * 1048576; need(!declared || declared <= max, `Files can be up to ${mb.toLocaleString('en')} MB.`, 413);
  limit('upload:' + user.id, 60, 3600000, 'You have uploaded a lot this hour. Try again later.');
  const tmp = path.join(dataDir, 'tmp', crypto.randomUUID()), h = crypto.createHash('sha256'); let size = 0, look = 0;
  const meter = new Transform({ transform(c, _, cb) { size += c.length; if (size > max) return cb(new Fail(`Files can be up to ${mb.toLocaleString('en')} MB.`, 413)); if (size > room) return cb(new Fail(over, 413)); if (size > look) { look = size + 32 * MB; if (free() < cfg('reserve_mb') * MB) return cb(new Fail(FULL, 507)); } h.update(c); cb(null, c); } });
  try { await pipeline(stream, meter, createWriteStream(tmp, { mode: 0o640 })); need(size, 'That file is empty.'); } catch (e) { rmSync(tmp, { force: true }); throw e; }
  const id = crypto.randomUUID(), rel = path.join(id.slice(0, 2), id); mkdirSync(path.dirname(full(rel)), { recursive: true }); renameSync(tmp, full(rel));
  const r = run('INSERT INTO uploads(uid,name,size,sha,path,at) VALUES(?,?,?,?,?,?)', user.id, cleanName(name), size, h.digest('hex'), rel, now());
  return { id: Number(r.lastInsertRowid), name: cleanName(name), size };
}
export const row = id => get('SELECT * FROM uploads WHERE id=?', int(id));
export function claim(l, ids, kind, ref, mb = 0) {
  ids = [].concat(ids || []).map(int).filter(Boolean); need(ids.length <= 10, 'Attach up to 10 files.');
  for (const id of ids) { const u = row(id); need(u && u.uid === l.user.id && !u.kind, 'One of those files did not finish uploading. Attach it again.'); need(!mb || u.size <= mb * 1048576, `${u.name} is too big. Files here can be up to ${mb.toLocaleString('en')} MB.`, 413); }
  for (const id of ids) run('UPDATE uploads SET kind=?, ref=? WHERE id=?', kind, String(ref), id);
  return ids;
}
// Gives files back to whoever sent them up, when what they were for did not happen.
export const release = (kind, ref) => run(`UPDATE uploads SET kind='', ref='' WHERE kind=? AND ref=?`, kind, String(ref));
// Gives a member files of their own that are the same as these, as when a letter is sent on. The words on the disk are shared where the disk allows it, and each goes by itself.
export function copy(user, rows) {
  const size = rows.reduce((n, f) => n + f.size, 0), quota = hasKey(user, 'OPERATOR') ? 0 : cfg('storage_mb'); need(!quota || used(user.id) + size <= quota * MB, `That would take you over your ${quota.toLocaleString('en')} MB of files. Remove something first.`, 413); need(free() > size + cfg('reserve_mb') * MB, FULL, 507);
  return rows.map(f => { const id = crypto.randomUUID(), rel = path.join(id.slice(0, 2), id); mkdirSync(path.dirname(full(rel)), { recursive: true }); try { linkSync(full(f.path), full(rel)); } catch { copyFileSync(full(f.path), full(rel)); } const r = run('INSERT INTO uploads(uid,name,size,sha,path,at) VALUES(?,?,?,?,?,?)', user.id, f.name, f.size, f.sha, rel, now()); return { id: Number(r.lastInsertRowid), name: f.name, size: f.size }; });
}
export const listFor = (kind, ref) => all('SELECT id,name,size FROM uploads WHERE kind=? AND ref=?', kind, String(ref));
export const count = (kind, ref) => get('SELECT COUNT(*) n FROM uploads WHERE kind=? AND ref=?', kind, String(ref)).n;
export const paths = (kind, ref) => all('SELECT name,path,size FROM uploads WHERE kind=? AND ref=?', kind, String(ref)).map(f => ({ ...f, path: full(f.path) }));
export function drop(kind, ref) { for (const f of all('SELECT * FROM uploads WHERE kind=? AND ref=?', kind, String(ref))) dropRow(f); }
// The file is gone from its place at once. Giving back the room that a very large one took can last seconds, so the system does that on the side while the board goes on.
const GONE = 'gone-'; function away(p) { const to = path.join(dataDir, 'tmp', GONE + crypto.randomUUID()); try { renameSync(p, to); } catch (e) { if (e.code !== 'ENOENT') rmSync(p, { force: true }); return; } rm(to, { force: true }).catch(e => console.error('a removed file:', e.message)); }
export function dropRow(f) { if (!f) return; away(full(f.path)); run('DELETE FROM uploads WHERE id=?', f.id); }
export function sweep() { for (const f of all(`SELECT * FROM uploads WHERE kind='' AND at<?`, now() - 864e5)) dropRow(f); for (const f of readdirSync(path.join(dataDir, 'tmp'))) if (f.startsWith(GONE)) rm(path.join(dataDir, 'tmp', f), { force: true }).catch(() => {}); /* left when the board stopped */ }
