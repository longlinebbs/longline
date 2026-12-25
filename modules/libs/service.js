// File libraries: upload, describe, approve, download, with credit costs and rewards.
import { all, fresh, get, run, tx, ftsQuery } from '../../lib/db.js';
import { audit, award, broadcast, cfg as board, charge, count, int, limit, need, now, str, tell, text, token, userById, bus, FORMER } from '../../lib/core.js';
import * as uploads from '../../lib/uploads.js';
import { setting } from '../../lib/modules.js';
const cfg = k => setting('libs', k);

const lib = (l, id) => { const b = get('SELECT * FROM libs WHERE id=?', int(id)); need(b && l.can(b.read_lock), 'That library is not open to you.', 404); return b; };
const isMod = (l, b) => l.can('OPERATOR') || (!!b.mod_lock && l.can(b.mod_lock));
export function list(l) {
  return all(`SELECT b.*, (SELECT COUNT(*) FROM files WHERE lib=b.id AND approved=1) n, (SELECT COALESCE(SUM(size),0) FROM files WHERE lib=b.id AND approved=1) bytes, (SELECT COUNT(*) FROM files WHERE lib=b.id AND approved=0) waiting FROM libs b ORDER BY sort,name`)
    .filter(b => l.can(b.read_lock)).map(b => ({ id: b.id, name: b.name, descr: b.descr, n: b.n, bytes: b.bytes, write: l.can('UPLOAD') && l.can(b.write_lock), waiting: isMod(l, b) ? b.waiting : 0 }));
}
// A library has any number of files, so they come a page at a time. The number of the file settles which of two alike comes first, so that none is on two pages or on neither.
const PER = 100;
export function files(l, { lib: id, sort = 'new', q = '', page = 0, per = PER }) {
  const b = lib(l, id), mod = isMod(l, b); l.at(`File libraries: ${b.name}`);
  const order = { new: 'at DESC, id DESC', name: 'name COLLATE NOCASE, id DESC', top: 'downloads DESC, at DESC, id DESC' }[sort] || 'at DESC, id DESC', like = `%${str(q, 60).replace(/[\\%_]/g, '\\$&')}%`;
  const where = `FROM files WHERE lib=? AND (approved=1 OR ? OR uid=?) AND (name LIKE ? ESCAPE '\\' OR descr LIKE ? ESCAPE '\\')`, what = [b.id, mod ? 1 : 0, l.user.id, like, like], total = get(`SELECT COUNT(*) n ${where}`, ...what).n; per = Math.min(PER, Math.max(1, int(per) || PER)); page = Math.min(Math.max(0, int(page)), Math.max(0, Math.ceil(total / per) - 1));
  const rows = all(`SELECT id,name,descr,size,sha,who,uid,at,downloads,cost,approved ${where} ORDER BY approved, ${order} LIMIT ? OFFSET ?`, ...what, per, page * per).map(f => ({ ...f, uid: undefined, mine: f.uid === l.user.id }));
  return { lib: { id: b.id, name: b.name, descr: b.descr, write: l.can('UPLOAD') && l.can(b.write_lock), mod, reward: b.reward, approve: b.approve }, rows, total, page, per, more: (page + 1) * per < total };
}
export function add(l, a) {
  const b = lib(l, a.lib); need(l.can('UPLOAD') && l.can(b.write_lock), 'You cannot add files to this library.', 403); const up = uploads.row(a.upload); need(up && up.uid === l.user.id && !up.kind, 'That file did not finish uploading. Add it again.');
  need(!get('SELECT 1 FROM files WHERE lib=? AND sha=?', b.id, up.sha), 'This library already has that exact file.');
  return tx(() => {
    const ok = !b.approve || isMod(l, b) ? 1 : 0, r = run('INSERT INTO files(id,lib,upload,name,descr,size,sha,uid,who,at,cost,approved) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', fresh('files'), b.id, up.id, uploads.cleanName(a.name || up.name), text(a.descr, 2000), up.size, up.sha, l.user.id, l.user.name, now(), isMod(l, b) ? Math.max(0, int(a.cost)) : 0, ok), id = Number(r.lastInsertRowid);
    uploads.claim(l, [up.id], 'file', id, cfg('max_mb')); if (ok) publish(id, b); else broadcast('notice', { text: `${l.user.name} uploaded ${up.name} to ${b.name}. It is waiting for approval.` }, x => isMod(x, b)); count('uploads'); audit(l.user.name, `Uploaded ${uploads.cleanName(a.name || up.name)} to ${b.name}${ok ? '' : ', waiting for approval'}`); return { id, approved: ok };
  });
}
function publish(id, b) { const f = get('SELECT * FROM files WHERE id=?', id); run('INSERT INTO file_fts(rowid,name,descr,who) VALUES(?,?,?,?)', id, f.name, f.descr, f.who); if (b.reward) { award(f.uid, b.reward); tell(f.uid, 'notice', { text: `${f.name} earned you ${b.reward} credits.` }); } }
const file = (l, id) => { const f = get('SELECT * FROM files WHERE id=?', int(id)); need(f, 'That file is gone.', 404); const b = lib(l, f.lib); return { f, b, mod: isMod(l, b) }; };
export function look(l, id) { const { f, mod } = file(l, id); need(f.approved || mod || f.uid === l.user.id, 'That file is waiting for approval.', 403); return f; }
export function approve(l, { id }) { const { f, b, mod } = file(l, id); need(mod, 'Only this library\'s moderators can approve files.', 403); if (f.approved) return; tx(() => { run('UPDATE files SET approved=1, at=? WHERE id=?', now(), f.id); publish(f.id, b); }); tell(f.uid, 'notice', { text: `${f.name} is now in ${b.name}.` }); audit(l.user.name, `Approved ${f.name} in ${b.name}`); }
export function edit(l, a) { const { f, mod } = file(l, a.id); need(mod || f.uid === l.user.id, 'That is not your file.', 403); const descr = text(a.descr ?? f.descr, 2000), name = uploads.cleanName(a.name || f.name); run('UPDATE files SET name=?, descr=?, cost=? WHERE id=?', name, descr, mod && a.cost !== undefined ? Math.max(0, int(a.cost)) : f.cost, f.id); run('UPDATE file_fts SET name=?, descr=? WHERE rowid=?', name, descr, f.id); audit(l.user.name, `Edited file ${f.name}${name === f.name ? '' : `, now ${name}`}`); }
export function remove(l, { id }) { const { f, b, mod } = file(l, id); need(mod || f.uid === l.user.id, 'That is not your file.', 403); tx(() => { run('DELETE FROM files WHERE id=?', f.id); run('DELETE FROM file_fts WHERE rowid=?', f.id); uploads.drop('file', f.id); }); audit(l.user.name, `Removed file ${f.name} from ${b.name}`); }
// A file charges once per member; a resumed or repeated download is free. `taken` is called when the file is really about to go out: looking at it, or asking for
// a part of it that is not there, costs nothing and counts for nothing.
export function openFile(l, id) {
  const { f, mod } = file(l, id); need(f.approved || mod || f.uid === l.user.id, 'That file is waiting for approval.', 403); need(l.can('DOWNLOAD'), 'You need the DOWNLOAD key.', 403);
  const taken = () => tx(() => { if (get('SELECT 1 FROM paid WHERE uid=? AND file=?', l.user.id, f.id)) return; if (f.cost && f.uid !== l.user.id) charge(l.user, f.cost, f.name); run('INSERT INTO paid(uid,file,at) VALUES(?,?,?)', l.user.id, f.id, now()); run('UPDATE files SET downloads=downloads+1 WHERE id=?', f.id); count('downloads'); });
  const u = uploads.row(f.upload); need(u, 'That file is missing from disk.', 404); return { name: f.name, size: u.size, path: uploads.full(u.path), taken };
}
// Short-lived links for terminal members, who have no browser session.
const links = new Map();
export function link(l, id) { need(l.can('DOWNLOAD'), 'You need the DOWNLOAD key.', 403); const { f } = file(l, id); limit('link:' + l.user.id, 20, 60000); const t = token(9); links.set(t, { uid: l.user.id, id: f.id, exp: now() + cfg('link_minutes') * 60000 }); for (const [k, v] of links) if (v.exp < now()) links.delete(k); return `${board('public_url')}/dl/${t}`; }
export function followLink(t) { const x = links.get(t); need(x && x.exp > now(), 'That link has expired. Ask for a new one.', 410); const u = userById(x.uid); need(u?.status === 'active', 'That link has expired.', 410); return { u, id: x.id }; }
export function search(l, { q }) { const m = ftsQuery(q); if (!m) return []; const ok = new Map(all('SELECT * FROM libs').filter(b => l.can(b.read_lock)).map(b => [b.id, b.name])); return all('SELECT f.id,f.lib,f.name,f.descr,f.size,f.at FROM file_fts JOIN files f ON f.id=file_fts.rowid WHERE file_fts MATCH ? AND f.approved=1 ORDER BY rank LIMIT 100', m).filter(f => ok.has(f.lib)).slice(0, 30).map(f => ({ ...f, where: ok.get(f.lib) })); }
export const newest = (l, since) => all('SELECT f.id,f.lib,f.name,f.size,f.at,b.name lname,b.read_lock FROM files f JOIN libs b ON b.id=f.lib WHERE f.approved=1 AND f.at>? ORDER BY f.at DESC LIMIT 200', since).filter(f => l.can(f.read_lock));
export const rpc = { 'list': l => { l.at('File libraries'); return list(l); }, 'files': files, 'add': add, 'approve': approve, 'edit': edit, 'remove': remove };
export const linkMinutes = () => cfg('link_minutes'), limitMb = () => cfg('max_mb');
export const recent = (l, n) => { const f = newest(l, now() - cfg('new_days') * 864e5).slice(0, n); return f.length ? f : null; };
export const countBy = uid => get('SELECT COUNT(*) n FROM files WHERE uid=? AND approved=1', uid).n;
export const total = () => get('SELECT COUNT(*) n FROM files').n;
export const waiting = l => all('SELECT f.id,f.name,f.who,f.size,f.lib FROM files f WHERE f.approved=0 ORDER BY f.at LIMIT 50').map(f => ({ ...f, b: get('SELECT * FROM libs WHERE id=?', f.lib) })).filter(f => isMod(l, f.b));
export function emptyLib(id) { for (const f of all('SELECT id FROM files WHERE lib=?', id)) { uploads.drop('file', f.id); run('DELETE FROM file_fts WHERE rowid=?', f.id); } }
bus.on('user-deleted', (id, name, wipe) => tx(() => {
  for (const f of all('SELECT id,approved FROM files WHERE uid=?', id)) if (wipe || !f.approved) { run('DELETE FROM files WHERE id=?', f.id); run('DELETE FROM file_fts WHERE rowid=?', f.id); uploads.drop('file', f.id); } else run('UPDATE file_fts SET who=? WHERE rowid=?', FORMER, f.id);
  run('UPDATE files SET who=? WHERE uid=?', FORMER, id); for (const u of all(`SELECT * FROM uploads WHERE uid=? AND kind=''`, id)) uploads.dropRow(u);
}));
