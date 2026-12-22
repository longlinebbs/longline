// One user of a data folder at a time. A running board holds the lock for as long as it runs, and `longline restore` while it works.
// It is a small database of its own with a transaction left open. The system lets go of it when the program ends, however it ends,
// so nothing is ever left locked by mistake. It is not one of the files a restore replaces.
import { chmodSync, chownSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const held = new Set(); // kept in sight, or the garbage collector would close one and let go of the lock
const taken = e => e?.errcode === 5 || /database is locked/i.test(e?.message || ''), sleep = ms => new Promise(r => setTimeout(r, ms));
// Returns a function that lets go, or null if somebody else still has it after `wait` milliseconds. Throws if this disk cannot lock.
export async function hold(dir, wait = 0) {
  const file = path.join(dir, 'board.lock'), until = Date.now() + wait;
  for (;;) {
    const fresh = !existsSync(file), d = new DatabaseSync(file);
    try { d.exec('PRAGMA busy_timeout=0; BEGIN EXCLUSIVE'); if (fresh) chmodSync(file, 0o600); if (fresh && process.getuid?.() === 0) { const s = statSync(dir); chownSync(file, s.uid, s.gid); } held.add(d); return () => { held.delete(d); d.close(); }; } // made by root, used by the board's own account
    catch (e) { d.close(); if (!taken(e)) throw e; if (Date.now() >= until) return null; }
    await sleep(200);
  }
}
// Whether any program has this board's database open, which finds a board from before there was a lock. SQLite refuses to leave
// write-ahead mode while somebody else is connected. A database that is damaged is not in use, and is a good reason to restore.
export function inUse(dir) {
  const file = path.join(dir, 'board.db'); if (!existsSync(file)) return false; let d;
  try { d = new DatabaseSync(file); d.exec('PRAGMA busy_timeout=0'); return d.prepare('PRAGMA journal_mode=DELETE').get().journal_mode !== 'delete'; } catch (e) { return taken(e); } finally { try { d?.close(); } catch { /* never opened */ } }
}
