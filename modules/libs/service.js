// File libraries: upload, describe, approve, download, with credit costs and rewards.
import { all, fresh, get, run, tx, ftsQuery } from '../../lib/db.js';
import { audit, award, broadcast, cfg as board, charge, count, exempt, int, limit, need, now, str, tell, text, token, userById, bus, FORMER } from '../../lib/core.js';
import { noteIn } from '../../lib/archive.js';
import * as uploads from '../../lib/uploads.js';
import { setting } from '../../lib/modules.js';
const cfg = k => setting('libs', k);

const lib = (l, id) => { const b = get('SELECT * FROM libs WHERE id=?', int(id)); need(b && l.can(b.read_lock), 'That library is not open to you.', 404); return b; };
// Versions. A file may say which other one it replaces. Once it is approved it stands in the list, and the older one is found under it. Until then the older one
// stays where it was. `old` is the test for a file that something newer has taken the place of.
const old = f => `EXISTS (SELECT 1 FROM files newer WHERE newer.replaces=${f}.id AND newer.approved=1)`;
const chain = id => all('WITH RECURSIVE c(id, n) AS (SELECT replaces, 1 FROM files WHERE id=? AND replaces>0 UNION SELECT f.replaces, n+1 FROM files f JOIN c ON f.id=c.id WHERE f.replaces>0 AND n<500) SELECT f.* FROM c JOIN files f ON f.id=c.id ORDER BY c.n', id);
const newerThan = id => get('SELECT id,name FROM files WHERE replaces=? AND approved=1', id);
const isMod = (l, b) => l.can('OPERATOR') || (!!b.mod_lock && l.can(b.mod_lock));
export function list(l) {
  return all(`SELECT b.*, (SELECT COUNT(*) FROM files WHERE lib=b.id AND approved=1 AND NOT ${old('files')}) n, (SELECT COALESCE(SUM(size),0) FROM files WHERE lib=b.id AND approved=1) bytes, (SELECT COUNT(*) FROM files WHERE lib=b.id AND approved=0) waiting FROM libs b ORDER BY sort,name`)
    .filter(b => l.can(b.read_lock)).map(b => ({ id: b.id, name: b.name, descr: b.descr, n: b.n, bytes: b.bytes, write: l.can('UPLOAD') && l.can(b.write_lock), waiting: isMod(l, b) ? b.waiting : 0 }));
}
const past = f => { if (!f.replaces) return { older: 0 }; const c = chain(f.id); return { older: c.length, after: c[0]?.name }; };
// A library has any number of files, so they come a page at a time. The number of the file settles which of two alike comes first, so that none is on two pages or on neither.
const PER = 100;
export function files(l, { lib: id, sort = 'new', q = '', page = 0, per = PER }) {
  const b = lib(l, id), mod = isMod(l, b); l.at(`File libraries: ${b.name}`);
  const order = { new: 'at DESC, id DESC', name: 'name COLLATE NOCASE, id DESC', top: 'downloads DESC, at DESC, id DESC' }[sort] || 'at DESC, id DESC', like = `%${str(q, 60).replace(/[\\%_]/g, '\\$&')}%`;
  const where = `FROM files WHERE lib=? AND NOT ${old('files')} AND (approved=1 OR ? OR uid=?) AND (name LIKE ? ESCAPE '\\' OR descr LIKE ? ESCAPE '\\')`, what = [b.id, mod ? 1 : 0, l.user.id, like, like], total = get(`SELECT COUNT(*) n ${where}`, ...what).n; per = Math.min(PER, Math.max(1, int(per) || PER)); page = Math.min(Math.max(0, int(page)), Math.max(0, Math.ceil(total / per) - 1));
  const rows = all(`SELECT id,name,descr,size,sha,who,uid,at,downloads,cost,approved,replaces ${where} ORDER BY approved, ${order} LIMIT ? OFFSET ?`, ...what, per, page * per).map(f => ({ ...f, uid: undefined, mine: f.uid === l.user.id, ...past(f) }));
  return { lib: { id: b.id, name: b.name, descr: b.descr, write: l.can('UPLOAD') && l.can(b.write_lock), mod, reward: b.reward, approve: b.approve }, rows, total, page, per, more: (page + 1) * per < total };
}
// What a file may be a newer version of: files in the same library that whoever asks may change, and that nothing newer has replaced. The likely ones come first:
// those whose name is the same up to the number of the version. `pick` is the one to suggest, if there is one.
const stem = n => String(n).toLowerCase().replace(/[\s._-]*v?\d+([._-]\d+)*.*$/, ''), numbered = n => /\d+[._]\d+/.test(String(n));
export function older(l, { lib: id, name = '', id: of = 0, q = '' }) {
  const me = of ? file(l, of) : null, b = me ? me.b : lib(l, id), mod = isMod(l, b), its = me ? new Set([me.f.id, ...later(me.f.id)]) : new Set(); name = me ? me.f.name : name;
  const like = f => stem(f.name) === stem(name) && !!stem(name), rows = all(`SELECT id,name,replaces,at FROM files WHERE lib=? AND approved=1 AND (? OR uid=?) AND NOT EXISTS (SELECT 1 FROM files n WHERE n.replaces=files.id AND n.approved=1 AND n.id<>?) AND name LIKE ? ESCAPE '\\' ORDER BY at DESC, id DESC`, b.id, mod ? 1 : 0, l.user.id, int(of), `%${str(q, 60).replace(/[\\%_]/g, '\\$&')}%`).filter(f => !its.has(f.id)).sort((x, y) => like(y) - like(x));
  // The one it replaces now is always there, first, or a page could not show what is so.
  const has = me?.f.replaces || 0, cur = has && get('SELECT id,name FROM files WHERE id=?', has), first = rows[0], list_ = [...(cur ? [cur] : []), ...rows.filter(f => f.id !== has)]; return { rows: list_.slice(0, 200).map(f => ({ id: f.id, name: f.name })), more: list_.length > 200, now: has, pick: !me && first && like(first) && numbered(name) && numbered(first.name) ? first.id : 0 };
}
const later = id => { const out = []; for (let x = [id], n = 0; x.length && n < 500; n++) { x = x.flatMap(i => all('SELECT id FROM files WHERE replaces=?', i).map(r => r.id)).filter(i => !out.includes(i)); out.push(...x); } return out; };
// Checks what a file is to replace. Nothing can come before itself, and one file has one that is newer.
function replaced(l, b, id, self = 0) {
  id = int(id); if (!id) return 0; const f = get('SELECT * FROM files WHERE id=? AND lib=?', id, b.id); need(f && f.approved && (isMod(l, b) || f.uid === l.user.id), 'The older version has to be a file of yours in this library.'); need(f.id !== self && !(self && later(self).includes(f.id)), `${f.name} is newer than this one.`);
  const n = get('SELECT name FROM files WHERE replaces=? AND approved=1 AND id<>?', f.id, self); need(!n, `${n?.name} is a newer version of ${f.name} already. Choose that one.`); return f.id;
}
// The versions before one, newest first, and the one after it.
export function versions(l, { id }) { const f = look(l, id), { b } = file(l, id), mod = isMod(l, b); l.at(`File libraries: ${b.name}`); return { rows: chain(f.id).filter(x => x.approved || mod || x.uid === l.user.id).map(x => ({ id: x.id, name: x.name, descr: x.descr, size: x.size, sha: x.sha, who: x.who, at: x.at, downloads: x.downloads, cost: x.cost, mine: x.uid === l.user.id })), newer: newerThan(f.id) || null }; }
// What a file says about itself, for the box where somebody would have to type it.
// With `after`, `follow` is true when the older version is described in its own such words, so that the new ones may take their place.
export async function note(l, { upload, after }) { limit('note:' + l.user.id, 60, 60000); const u = uploads.row(upload); need(u && u.uid === l.user.id && !u.kind, 'That file did not finish uploading. Add it again.'); const text_ = await noteIn(uploads.full(u.path)), was = text_ && int(after) ? file(l, after).f : null, up = was && uploads.row(was.upload); return { text: text_, follow: !!up && !!was.descr && await noteIn(uploads.full(up.path)) === was.descr }; }
const isNew = (id, sha) => need(!get('SELECT 1 FROM files WHERE lib=? AND sha=?', id, sha), 'This library already has that exact file.');
export function add(l, a) {
  const b = lib(l, a.lib); need(l.can('UPLOAD') && l.can(b.write_lock), 'You cannot add files to this library.', 403); const up = uploads.row(a.upload); need(up && up.uid === l.user.id && !up.kind, 'That file did not finish uploading. Add it again.');
  isNew(b.id, up.sha); const before = replaced(l, b, a.replaces), was = before ? get('SELECT cost FROM files WHERE id=?', before) : null;
  return tx(() => {
    const ok = !b.approve || isMod(l, b) ? 1 : 0, r = run('INSERT INTO files(id,lib,upload,name,descr,size,sha,uid,who,at,cost,approved,replaces) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)', fresh('files'), b.id, up.id, uploads.cleanName(a.name || up.name), text(a.descr, 2000), up.size, up.sha, l.user.id, l.user.name, now(), isMod(l, b) && a.cost !== undefined ? Math.max(0, int(a.cost)) : was?.cost || 0, ok, before), id = Number(r.lastInsertRowid);
    uploads.claim(l, [up.id], 'file', id, cfg('max_mb')); if (ok) publish(id, b); else broadcast('notice', { text: `${l.user.name} uploaded ${up.name} to ${b.name}. It is waiting for approval.` }, x => isMod(x, b)); count('uploads'); audit(l.user.name, `Uploaded ${uploads.cleanName(a.name || up.name)} to ${b.name}${ok ? '' : ', waiting for approval'}`); return { id, approved: ok };
  });
}
// The newest of the versions that have been approved, counting on from one.
const head = id => { for (let n = 0, x; n < 500 && (x = newerThan(id)); n++) id = x.id; return id; };
function publish(id, b) { const f = get('SELECT * FROM files WHERE id=?', id); run('INSERT INTO file_fts(rowid,name,descr,who) VALUES(?,?,?,?)', id, f.name, f.descr, f.who); if (b.reward) { award(f.uid, b.reward, `${f.name}, in ${b.name}`); tell(f.uid, 'notice', { text: `${f.name} earned you ${b.reward} credits.` }); } }
const file = (l, id) => { const f = get('SELECT * FROM files WHERE id=?', int(id)); need(f, 'That file is gone.', 404); const b = lib(l, f.lib); return { f, b, mod: isMod(l, b) }; };
export function look(l, id) { const { f, mod } = file(l, id); need(f.approved || mod || f.uid === l.user.id, 'That file is waiting for approval.', 403); return f; }
export function approve(l, { id }) { const { f, b, mod } = file(l, id); need(mod, 'Only this library\'s moderators can approve files.', 403); if (f.approved) return; tx(() => { run('UPDATE files SET approved=1, at=? WHERE id=?', now(), f.id); const n = f.replaces && get('SELECT id FROM files WHERE replaces=? AND approved=1 AND id<>?', f.replaces, f.id); if (n) run('UPDATE files SET replaces=? WHERE id=?', head(n.id), f.id); publish(f.id, b); }); tell(f.uid, 'notice', { text: `${f.name} is now in ${b.name}.` }); audit(l.user.name, `Approved ${f.name} in ${b.name}`); }
export function edit(l, a) { const { f, b, mod } = file(l, a.id); need(mod || f.uid === l.user.id, 'That is not your file.', 403); const descr = text(a.descr ?? f.descr, 2000), name = uploads.cleanName(a.name || f.name), before = a.replaces === undefined || int(a.replaces) === f.replaces ? f.replaces : replaced(l, b, a.replaces, f.id); run('UPDATE files SET name=?, descr=?, replaces=?, cost=? WHERE id=?', name, descr, before, mod && a.cost !== undefined ? Math.max(0, int(a.cost)) : f.cost, f.id); run('UPDATE file_fts SET name=?, descr=? WHERE rowid=?', name, descr, f.id); audit(l.user.name, `Edited file ${f.name}${name === f.name ? '' : `, now ${name}`}`); }
// When one of several versions goes, the ones on either side of it meet.
const gone = f => { run('UPDATE files SET replaces=? WHERE replaces=?', f.replaces, f.id); run('DELETE FROM files WHERE id=?', f.id); run('DELETE FROM file_fts WHERE rowid=?', f.id); uploads.drop('file', f.id); };
export function remove(l, { id }) { const { f, b, mod } = file(l, id); need(mod || f.uid === l.user.id, 'That is not your file.', 403); tx(() => gone(f)); audit(l.user.name, `Removed file ${f.name} from ${b.name}`); }
// A file charges once per member; a resumed or repeated download is free. `taken` is called when the file is really about to go out: looking at it, or asking for
// a part of it that is not there, costs nothing and counts for nothing.
// What it costs this member now. The one place that says so, for the question before and for the charge.
export const owed = (l, f) => !f.cost || f.uid === l.user.id || exempt(l.user) || get('SELECT 1 FROM paid WHERE uid=? AND file=?', l.user.id, f.id) ? 0 : f.cost;
export function openFile(l, id) {
  const { f, mod } = file(l, id); need(f.approved || mod || f.uid === l.user.id, 'That file is waiting for approval.', 403); need(l.can('DOWNLOAD'), 'You need the DOWNLOAD key.', 403);
  const taken = () => tx(() => { if (get('SELECT 1 FROM paid WHERE uid=? AND file=?', l.user.id, f.id)) return; charge(l.user, owed(l, f), f.name); run('INSERT INTO paid(uid,file,at) VALUES(?,?,?)', l.user.id, f.id, now()); run('UPDATE files SET downloads=downloads+1 WHERE id=?', f.id); count('downloads'); });
  const u = uploads.row(f.upload); need(u, 'That file is missing from disk.', 404); return { name: f.name, size: u.size, path: uploads.full(u.path), taken };
}
// Files for a member's terminal program, all at once. Each is charged for when it is really about to go, like any other download.
export function outgoing(l, ids) {
  limit('zmodem:' + l.user.id, 60, 3600000, 'You have asked for a lot of files this hour. Try again later.'); need(ids.length <= 50, 'Choose up to 50 files at once.');
  const files_ = ids.map(id => { const f = look(l, id), o = openFile(l, id); return { id: f.id, name: o.name, path: o.path, size: o.size, at: f.at, begin: o.taken, cost: owed(l, f) }; });
  return { files: files_, size: files_.reduce((n, f) => n + f.size, 0), cost: files_.reduce((n, f) => n + f.cost, 0) };
}
export const mayTransfer = () => cfg('zmodem');
// Says so before anybody has described a file that cannot be added.
export const fresh_ = (l, { lib: id, upload }) => isNew(lib(l, id).id, uploads.row(upload)?.sha || '');
// Something a member sent, and then did not put in a library after all.
export function forget(l, id) { const u = uploads.row(id); if (u && u.uid === l.user.id && !u.kind) uploads.dropRow(u); }
// Short-lived links for terminal members, who have no browser session.
const links = new Map();
export function link(l, id) { need(l.can('DOWNLOAD'), 'You need the DOWNLOAD key.', 403); const { f } = file(l, id); limit('link:' + l.user.id, 20, 60000); const t = token(9); links.set(t, { uid: l.user.id, id: f.id, exp: now() + cfg('link_minutes') * 60000 }); for (const [k, v] of links) if (v.exp < now()) links.delete(k); return `${board('public_url')}/dl/${t}`; }
export function followLink(t) { const x = links.get(t); need(x && x.exp > now(), 'That link has expired. Ask for a new one.', 410); const u = userById(x.uid); need(u?.status === 'active', 'That link has expired.', 410); return { u, id: x.id }; }
export function search(l, { q }) { const m = ftsQuery(q); if (!m) return []; const ok = new Map(all('SELECT * FROM libs').filter(b => l.can(b.read_lock)).map(b => [b.id, b.name])); return all(`SELECT f.id,f.lib,f.name,f.descr,f.size,f.at FROM file_fts JOIN files f ON f.id=file_fts.rowid WHERE file_fts MATCH ? AND f.approved=1 AND NOT ${old('f')} ORDER BY rank LIMIT 100`, m).filter(f => ok.has(f.lib)).slice(0, 30).map(f => ({ ...f, where: ok.get(f.lib) })); }
export const newest = (l, since) => all(`SELECT f.id,f.lib,f.name,f.size,f.at,b.name lname,b.read_lock FROM files f JOIN libs b ON b.id=f.lib WHERE f.approved=1 AND NOT ${old('f')} AND f.at>? ORDER BY f.at DESC LIMIT 200`, since).filter(f => l.can(f.read_lock));
export const rpc = { 'list': l => { l.at('File libraries'); return list(l); }, 'files': files, 'add': add, 'approve': approve, 'edit': edit, 'remove': remove, 'versions': versions, 'older': older, 'note': note };
export const linkMinutes = () => cfg('link_minutes'), limitMb = () => cfg('max_mb');
export const recent = (l, n) => { const f = newest(l, now() - cfg('new_days') * 864e5).slice(0, n); return f.length ? f : null; };
export const countBy = uid => get('SELECT COUNT(*) n FROM files WHERE uid=? AND approved=1', uid).n;
export const total = () => get('SELECT COUNT(*) n FROM files').n;
export const waiting = l => all('SELECT f.id,f.name,f.who,f.size,f.lib FROM files f WHERE f.approved=0 ORDER BY f.at LIMIT 50').map(f => ({ ...f, b: get('SELECT * FROM libs WHERE id=?', f.lib) })).filter(f => isMod(l, f.b));
export function emptyLib(id) { for (const f of all('SELECT id FROM files WHERE lib=?', id)) { uploads.drop('file', f.id); run('DELETE FROM file_fts WHERE rowid=?', f.id); } }
bus.on('user-deleted', (id, name, wipe) => tx(() => {
  for (const { id: n, approved } of all('SELECT id,approved FROM files WHERE uid=?', id)) if (wipe || !approved) gone(get('SELECT * FROM files WHERE id=?', n)); else run('UPDATE file_fts SET who=? WHERE rowid=?', FORMER, n);
  run('UPDATE files SET who=? WHERE uid=?', FORMER, id); for (const u of all(`SELECT * FROM uploads WHERE uid=? AND kind=''`, id)) uploads.dropRow(u);
}));
