// Notes: plain words that a member keeps for themselves, in the Notepad or stuck on the desktop. Nobody else can see them.
import { all, get, run } from '../../lib/db.js';
import { bus, int, isGuest, limit, need, now, text } from '../../lib/core.js';
const MOST = 200, COLORS = ['yellow', 'green', 'blue', 'pink'], own = l => { need(!isGuest(l.user), 'Create an account to keep notes.', 403); return l.user.id; };
const show = n => ({ id: n.id, body: n.body, color: n.color, pin: !!n.pin, shut: !!n.shut, at: n.at }), find = (l, id) => get('SELECT * FROM notes WHERE id=? AND uid=?', int(id), own(l));
export const list = l => all('SELECT * FROM notes WHERE uid=? ORDER BY at DESC, id DESC', own(l)).map(show);
// `at` is when the page last had it. If it has been saved since from somewhere else, nothing is written, and the page gets the other one to choose from.
export function save(l, a) {
  const uid = own(l), old = a.id ? find(l, a.id) : null; limit('note:' + uid, 240, 60000, 'That is saving too often. Wait a moment.'); need(!a.id || old, 'That note is gone.', 404); need(old || get('SELECT COUNT(*) n FROM notes WHERE uid=?', uid).n < MOST, `You can keep ${MOST} notes. Delete some first.`);
  if (old && 'body' in a && a.at && int(a.at) !== old.at && String(a.body) !== old.body) return { clash: show(old) }; const at = 'body' in a || !old ? Math.max(now(), (old?.at || 0) + 1) : old.at, body = 'body' in a ? text(a.body, 20000) : old?.body || '', color = COLORS.includes(a.color) ? a.color : old?.color || 'yellow', pin = 'pin' in a ? !!a.pin : !!old?.pin, shut = 'shut' in a ? !!a.shut : !!old?.shut;
  if (old) { run('UPDATE notes SET body=?, color=?, pin=?, shut=?, at=? WHERE id=?', body, color, pin ? 1 : 0, shut ? 1 : 0, at, old.id); return { note: show({ ...old, body, color, pin, shut, at }) }; }
  const id = Number(run('INSERT INTO notes(uid,body,color,pin,shut,at,made) VALUES(?,?,?,?,?,?,?)', uid, body, color, pin ? 1 : 0, shut ? 1 : 0, at, at).lastInsertRowid); return { note: { id, body, color, pin, shut, at } };
}
export function drop(l, { id }) { const n = find(l, id); if (n) run('DELETE FROM notes WHERE id=?', n.id); return null; }
bus.on('user-deleted', id => run('DELETE FROM notes WHERE uid=?', id));
