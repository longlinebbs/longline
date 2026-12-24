// What a homepage borrows from the board: who the members are, what they said in the Registry, and their drawings. The board's database is opened
// so that nothing in it can be changed. If a later Longline keeps something elsewhere, that part of a page stays empty and the rest goes on.
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
const J = s => { try { return JSON.parse(s); } catch { return null; } }, FIELDS = 'location=Location\noccupation=Occupation\ninterests=Interests\nsoftware=Computer and software\nwebsite=Website\nabout+=About me';
export function reader(dataDir) {
  let db = null; const told = new Set(), ask = (k, fn, none) => { try { db ??= new DatabaseSync(path.join(dataDir, 'board.db'), { readOnly: true, timeout: 2000 }); return fn(db); } catch (e) { if (!/locked|busy/i.test(e.message) && !told.has(k)) { told.add(k); console.error(`homepages: this Longline does not say about ${k}: ${e.message}`); } return none; } };
  const who = r => { const s = J(r.settings) || {}; return { id: Number(r.id), name: r.name, unlisted: !!s.unlisted }; };
  return {
    close() { try { db?.close(); } catch { /* it is closed */ } db = null; },
    members: () => ask('members', d => d.prepare("SELECT id, name, settings FROM users WHERE status='active'").all().map(who), []), member: id => ask('members', d => { const r = d.prepare("SELECT id, name, settings FROM users WHERE status='active' AND id=?").get(id); return r ? who(r) : null; }, null), named: n => ask('members', d => { const r = d.prepare("SELECT id, name, settings FROM users WHERE status='active' AND name=? COLLATE NOCASE").get(String(n ?? '').trim()); return r ? who(r) : null; }, null),
    registry(uid) { return ask('the Registry', d => { const u = d.prepare('SELECT profile, settings FROM users WHERE id=?').get(uid), p = J(u?.profile) || {}, c = d.prepare("SELECT v FROM modconf WHERE module='registry' AND k='fields'").get(); if (J(u?.settings)?.unlisted) return []; return String((c && J(c.v)) || FIELDS).split('\n').map(x => /^\s*([a-z][a-z0-9_]*)\+?\s*=\s*(.+?)\s*$/.exec(x)).filter(m => m && typeof p[m[1]] === 'string' && p[m[1]].trim()).map(m => [m[2], p[m[1]].trim()]); }, []); },
    drawings: uid => ask('drawings', d => d.prepare('SELECT id, title, cols, rows FROM art WHERE uid=? AND shared=1 ORDER BY at DESC LIMIT 100').all(uid).map(r => ({ id: Number(r.id), title: r.title, cols: Number(r.cols), rows: Number(r.rows) })), []),
    drawing: (uid, id) => ask('drawings', d => { const r = d.prepare('SELECT id, title, body, cols, rows FROM art WHERE id=? AND uid=? AND shared=1').get(id, uid); return r ? { id: Number(r.id), title: r.title, cols: Number(r.cols), rows: Number(r.rows), body: r.body.replace(/\{[a-z_]+(?::(\d+)[lrc]?)?\}/gi, (m, n) => ' '.repeat(Math.min(80, Number(n) || 0))) } : null; }, null),
  };
}
