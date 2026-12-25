// The registry: what members say about themselves.
import { all } from '../../lib/db.js';
import { int, isOnline, me, need, saveUser, str, text, userByName } from '../../lib/core.js';
import { ask, setting } from '../../lib/modules.js';
const cfg = k => setting('registry', k);

// The sysop lists the entries as name=Label, with a + after the name of one that may run to several lines.
export const parse = v => v.split('\n').map(x => x.trim().match(/^([a-z][a-z0-9_]{0,29})(\+?)\s*=\s*(.{1,60})$/)).filter(Boolean).map(m => [m[1], m[3], m[2] ? 2000 : 200]);
export const fields = () => parse(cfg('fields'));
const shown = l => cfg('last_call') || l.can('OPERATOR');
export function registry(l, { q = '', page = 0, sort = 'name' } = {}) {
  const per = cfg('per_page');   l.at('Registry'); const like = `%${str(q, 60).replace(/[\\%_]/g, '\\$&')}%`, order = { name: 'name COLLATE NOCASE', new: 'created DESC', recent: 'last_call DESC' }[sort] || 'name COLLATE NOCASE';
  const rows = all(`SELECT id,name,class,profile,settings,created,last_call,calls FROM users WHERE status='active' AND (name LIKE ?1 ESCAPE '\\' OR (profile LIKE ?1 ESCAPE '\\' AND settings NOT LIKE '%"unlisted":true%')) ORDER BY ${order}, id LIMIT ?3 OFFSET ?2`, like, Math.max(0, int(page)) * per, per + 1);
  return { rows: rows.slice(0, per).map(u => { const p = JSON.parse(u.profile), s = JSON.parse(u.settings); return { name: u.name, class: u.class, location: s.unlisted ? '' : p.location || '', interests: s.unlisted ? '' : p.interests || '', last_call: s.hidden || !shown(l) ? 0 : u.last_call, calls: u.calls, created: u.created, on: isOnline(u.id) && !s.hidden }; }), more: rows.length > per };
}
export function profile(l, { name }) {
  const u = userByName(name); need(u && u.status !== 'pending', `There is no member called ${str(name, 30)}.`, 404); const see = !u.settings.unlisted || u.id === l.user.id || l.can('SYSOP'), hid = u.settings.hidden && u.id !== l.user.id && !l.can('OPERATOR');
  return { name: u.name, class: u.class, created: u.created, calls: u.calls, last_call: hid || !shown(l) ? 0 : u.last_call, tally: ask(l, 'tally', u).map(([, t]) => t), on: isOnline(u.id) && !hid, unlisted: !see, profile: see ? u.profile : {}, fields: fields().map(([k, n]) => [k, n]) };
}
export function saveProfile(l, { profile: p }) { const u = l.user; for (const [k, , max] of fields()) if (p && typeof p === 'object' && Object.hasOwn(p, k)) u.profile[k] = max > 200 ? text(p[k], max) : str(p[k], max); if (u.profile.website && !/^https?:\/\//i.test(u.profile.website)) u.profile.website = 'https://' + u.profile.website; saveUser(u, ['profile']); return me(u); }
export const rpc = { list: registry, get: profile, mine: l => ({ fields: fields(), profile: l.user.profile }), save: saveProfile };
