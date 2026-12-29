// The Console: the one part of the board that is not a module. It runs members, classes and menus itself, and draws the
// settings and records of every module from the description the module gives.
import { rpc as people } from './people.js';
import { canAsk, rpc as helping } from './helping.js';
import { isIP } from 'node:net';
import { all, fresh, get, numbered, run, tx } from './db.js';
import { audit, blocked, booked, broadcast, bus, cfg, checkName, checkNewPass, classExists, CONFIG, createUser, endOtherSessions, hashPass, hasKey, int, isGuest, isLocal, lines, linesOf, loadClasses, loadConfig, need, netOf, now, refreshUser, removeUser, setConfig, splitKeys, str, text, userById, VERSION } from './core.js';
import { check } from './check.js';
import { transfer } from './alerts.js';
import { WIN } from './platform.js';
import { ask, modules, resetSettings, saveSettings, setModule, settingsOf } from './modules.js';

const F = (k, label, t = 'text', hint = '') => ({ k, label, t, hint });
const LOCK = 'Key a member must hold. Blank means everyone. Use | for either of two keys.';
const CORE = {
  users: { title: 'Members', one: 'member', id: 'id', cols: ['name', 'class', 'status', 'credits', 'last_call'], fields: [F('name', 'Username'), F('location', 'Where they are from'), F('class', 'Class', 'class'), F('class_until', 'Class ends', 'date', 'When it ends, the member moves to the fallback class.'), F('status', 'Status', 'select:active,pending,suspended'), F('credits', 'Credits', 'int'), F('keys', 'Extra keys', 'keys'), F('newpass', 'New password', 'password', 'Nobody can look up the current one, because the board keeps only a scrambled form of it. Leave this blank to keep it.'), F('clear_totp', 'Turn off two-step sign-in', 'bool')] },
  classes: { title: 'Classes', one: 'class', id: 'name', cols: ['name', 'descr', 'keys', 'rate', 'daily_min'], fields: [F('name', 'Name'), F('descr', 'Description'), F('keys', 'Keys', 'keys', 'Built in: SYSOP OPERATOR PRIORITY UNLIMITED CHAT CHANNEL MAIL NETMAIL POST UPLOAD DOWNLOAD DOORS HIDE. Add any others you like and use them as locks.'), F('rate', 'Credits per minute', 'int'), F('daily_min', 'Minutes per day', 'int', '0 means no limit.'), F('fallback', 'Fallback class', 'class?', 'Used when credits or the class run out.')] },
  menu: { title: 'Menus', one: 'menu item', id: 'id', cols: ['parent', 'hotkey', 'label', 'target', 'lock'], order: 'parent,sort,id', fields: [F('parent', 'Inside', 'parent'), F('hotkey', 'Key to press'), F('label', 'Label'), F('descr', 'Description'), F('target', 'Opens', 'target', 'module:name, page:name, door:name, url:https://…, menu for a submenu, or admin for the Console.'), F('lock', 'Key to see it', 'lock', LOCK), F('sort', 'Order', 'int')] },
};
// Records that belong to a module come from its description. A module switched off can still be set up here.
export const entities = () => Object.assign({}, CORE, ...[...modules.values()].flatMap(m => Object.entries(m.lists).map(([k, x]) => ({ [k]: { ...x, module: m.id, fields: x.fields.map(f => Array.isArray(f) ? F(...f) : f) } }))));
const sys = l => need(l.can('SYSOP'), 'Only the sysop can do that.', 403), op = l => need(l.can('OPERATOR'), 'Only operators can do that.', 403);
const ent = e => { const all_ = entities(); need(Object.hasOwn(all_, e), 'No such list.'); return all_[e]; };
const reload = (e, x) => { if (e === 'classes') { loadClasses(); for (const l of lines.values()) if (l.user) refreshUser(l.user.id); } if (x.changed) x.changed(); if (e === 'menu' || x.menu) broadcast('menu', {}); };

export function schema(l) { op(l); return { version: VERSION, entities: l.can('SYSOP') ? entities() : {}, config: l.can('SYSOP') ? Object.entries(CONFIG).filter(([k]) => !(WIN && k === 'backup_to')).map(([k, [d, label, t, options, hint]]) => ({ k, label, hint: hint || '', min: 0, t: t || (typeof d === 'number' ? 'int' : 'text'), options, v: cfg(k) })) : [], classes: all('SELECT name FROM classes ORDER BY name').map(c => c.name) }; }
export function list(l, { e, q = '', page = 0 }) {
  sys(l); const x = ent(e), like = `%${str(q, 60).replace(/[\\%_]/g, '\\$&')}%`;
  const rows = e === 'users' ? all(`SELECT u.id,name,class,class_until,status,credits,keys,last_call,created,calls,minutes,totp<>'' two,profile,e.addr,e.at confirmed,e.want FROM users u LEFT JOIN emails e ON e.uid=u.id WHERE status<>'guest' AND (name LIKE ?1 ESCAPE '\\' OR class LIKE ?1 ESCAPE '\\' OR (e.at>0 AND e.addr LIKE ?1 ESCAPE '\\') OR e.want LIKE ?1 ESCAPE '\\') ORDER BY status='pending' DESC, name COLLATE NOCASE LIMIT 101 OFFSET ?2`, like, Math.max(0, int(page)) * 100).map(({ profile, addr, confirmed, want, ...u }) => ({ ...u, location: JSON.parse(profile || '{}').location || '', email: confirmed ? addr : '', email_wait: want || '' })) : all(`SELECT * FROM ${x.table || e} ORDER BY ${x.order || x.id}`);
  if (x.also) return { rows: [...rows, ...x.also.list()].sort((a, b) => String(a.title).localeCompare(String(b.title))), more: false }; // rows kept somewhere else, shown and changed as if they were here
  return { rows: e === 'users' ? rows.slice(0, 100) : rows, more: e === 'users' && rows.length > 100 };
}
function clean(f, v, row) {
  switch (f.t.split(':')[0]) {
    case 'int': { const n = int(v); need(n >= 0 || f.k === 'sort', `${f.label} must be zero or more.`); return n; } case 'bool': return v && v !== '0' ? 1 : 0; case 'keys': return [...new Set(splitKeys(v))].join(' '); case 'lock': return str(v, 100).toUpperCase();
    case 'class': need(classExists(v), `There is no class called ${str(v, 30)}.`); return get('SELECT name FROM classes WHERE name=?', v).name; case 'class?': if (!v) return ''; need(classExists(v), `There is no class called ${str(v, 30)}.`); return v;
    case 'select': { const o = f.t.split(':')[1].split(',').map(x => x.split('=')); need(o.some(x => x[0] === v), `${f.label} must be one of ${o.map(x => x.at(-1)).join(', ')}.`); return v; } case 'lines': return text(v, 4000); case 'body': return text(v, 200000); case 'parent': { const n = int(v); need(n !== int(row.id) || !n, 'A menu cannot sit inside itself.'); if (n) need(get(`SELECT 1 FROM menu WHERE id=? AND target='menu'`, n), 'Pick a submenu to put it in.'); return n; }
    case 'target': v = str(v, 300); if (modules.has(v)) v = 'module:' + v; need(/^(admin|menu|page:[\w-]+|module:[\w-]+|door:[\w-]+|url:https?:\/\/\S+)$/.test(v), 'That target is not one the menu understands.'); return v;
    case 'date': case 'when': return v ? Math.max(0, int(v)) : 0; case 'poll': return parsePoll(v); default: return str(v, 300);
  }
}
export function parsePoll(v) {
  const qs = []; for (const ln of text(v, 8000).split('\n').map(s => s.trim()).filter(Boolean)) { if ('?*='.includes(ln[0])) qs.push({ text: ln.slice(1).trim(), kind: { '?': 'one', '*': 'multi', '=': 'text' }[ln[0]], options: [] }); else { need(qs.length, 'Start the first question with ?, * or =.'); qs.at(-1).options.push(ln); } }
  need(qs.length, 'Add at least one question.'); for (const q of qs) need(q.kind === 'text' || q.options.length > 1, `Give “${q.text}” at least two choices.`); return JSON.stringify(qs);
}
export async function save(l, { e, row, id }) {
  sys(l); const x = ent(e), isNew = id === undefined || id === null; if (e === 'users' && !isNew) id = int(id); // as a number, or the checks on your own account would miss it
  if (!isNew && x.also?.has(id)) return x.also.save(l, id, row);
  const old = isNew ? null : get(`SELECT * FROM ${x.table || e} WHERE ${x.id}=?`, id); need(isNew || old, 'That record is gone.', 404);
  const v = {}; for (const f of x.fields) if (f.k in row) v[f.k] = clean(f, row[f.k], { ...row, id });
  if (e === 'users') {
    const pass = row.newpass, from = 'location' in v ? str(v.location, 60) : null; delete v.newpass; delete v.clear_totp; delete v.location; if ('name' in v) v.name = checkName(v.name);
    if (isNew) { need(v.name, 'Give them a username.'); const u = await createUser({ name: v.name, pass, cls: v.class, status: v.status, credits: v.credits, profile: { location: from || '' } }, true); id = u.id; delete v.name; }
    else {
      if (from !== null) v.profile = JSON.stringify({ ...JSON.parse(old.profile || '{}'), location: from });
      if (v.name && v.name.toLowerCase() !== old.name.toLowerCase()) need(!get('SELECT 1 FROM users WHERE name=?', v.name), 'That username is taken.');
      const wasSys = hasKey(userById(id), 'SYSOP'); if (wasSys && id === l.user.id) { const set = splitKeys((get('SELECT keys FROM classes WHERE name=?', v.class ?? old.class)?.keys || '') + ' ' + (v.keys ?? old.keys)); need(set.includes('SYSOP') && (v.status ?? old.status) === 'active', 'You cannot take away your own sysop key.'); }
      if (pass) { checkNewPass(pass); run('UPDATE users SET pass=? WHERE id=?', await hashPass(pass), id); endOtherSessions(id, id === l.user.id ? l : null); bus.emit('pass-changed', id); } if (row.clear_totp) run(`UPDATE users SET totp='' WHERE id=?`, id);
    }
  }
  if (e === 'classes' && !isNew) { v.name = old.name; if (splitKeys(old.keys).includes('SYSOP') && !splitKeys(v.keys ?? old.keys).includes('SYSOP')) need(l.user.class.toLowerCase() !== old.name.toLowerCase(), 'You cannot take away your own sysop key.'); }
  if (['slug', 'id'].includes(x.fields[0].k)) { const s = v[x.id] ?? old?.[x.id]; need(/^[a-z0-9_-]{1,40}$/i.test(s || ''), 'A short name uses letters, numbers and dashes.'); }
  if (e !== 'users' && (x.fields[0].k === 'name' || x.fields[1]?.k === 'name')) need(v.name ?? old?.name, 'Give it a name.');
  if (isNew && e !== 'users') need(x.fields[0].k !== x.id || !get(`SELECT 1 FROM ${x.table || e} WHERE ${x.id}=?`, v[x.id]), 'That name is already in use.');
  x.check?.(v, old);
  if (x.stamp === 'always' || (x.stamp === 'new' && isNew)) v.at = now();
  const ks = Object.keys(v); if (isNew && e !== 'users') { if (numbered(x.table || e) && v.id === undefined) { v.id = fresh(x.table || e); ks.push('id'); } const r = run(`INSERT INTO ${x.table || e}(${ks}) VALUES(${ks.map(() => '?')})`, ...ks.map(k => v[k])); id = x.fields[0].k === x.id ? v[x.id] : Number(r.lastInsertRowid); }
  else if (ks.length) run(`UPDATE ${x.table || e} SET ${ks.map(k => k + '=?')} WHERE ${x.id}=?`, ...ks.map(k => v[k]), id);
  if (e === 'users' && !isNew && v.credits !== undefined) booked(id, v.credits - old.credits, 'Changed under Members', l.user.name);
  if (e === 'users') { refreshUser(id); const u = userById(id); if (u.status !== 'active') { run('DELETE FROM sessions WHERE uid=?', id); for (const n of linesOf(id)) n.hangup('Your account has been suspended.'); } }
  reload(e, x); audit(l.user.name, `${isNew ? 'Added' : 'Changed'} ${x.one} ${v.name ?? v.title ?? v.label ?? old?.name ?? old?.title ?? (e === 'users' ? userById(id).name : id)}`); return { id };
}
export function remove(l, { e, id, wipe }) {
  sys(l); if (e === 'users') id = int(id); const x = ent(e); if (x.also?.has(id)) return x.also.remove(l, id); const old = get(`SELECT * FROM ${x.table || e} WHERE ${x.id}=?`, id); need(old, 'That record is gone.', 404);
  if (e === 'users') { need(id !== l.user.id, 'You cannot delete your own account.'); removeUser(id, undefined, !!wipe); audit(l.user.name, `Deleted member ${old.name}${wipe ? ', with everything they posted' : ''}`); return; }
  if (e === 'classes') { need(!get('SELECT 1 FROM users WHERE class=?', id), 'Members still belong to that class. Move them first.'); need(cfg('new_class').toLowerCase() !== String(id).toLowerCase(), 'New members get that class. Change the setting first.'); }
  x.removing?.(id);
  if (e === 'menu') need(!get('SELECT 1 FROM menu WHERE parent=?', id), 'Empty that submenu first.');
  run(`DELETE FROM ${x.table || e} WHERE ${x.id}=?`, id); reload(e, x); audit(l.user.name, `Deleted ${x.one} ${old.name ?? old.title ?? old.label ?? id}`);
}
export const config = (l, a) => {
  sys(l); try { tx(() => { for (const [k, v] of Object.entries(a.values || {})) setConfig(k, v); need(!blocked(l.ip), 'That would block the address you are connecting from.'); }); } finally { loadConfig(); }
  for (const x of [...lines.values()]) if (blocked(x.ip)) x.hangup('Your address has been blocked.');
  audit(l.user.name, `Changed settings: ${Object.keys(a.values || {}).join(', ')}`); };
// What blocking somebody has to cover. A device with an IPv6 address changes the second half of it every day or so, so there it is the whole connection.
const reach = ip => isIP(ip) === 6 && !isLocal(ip) ? netOf(ip) : ip;
export const liveLines = l => { op(l); return [...lines.values()].sort((a, b) => a.num - b.num).map(x => ({ num: x.num, name: x.user?.name || '', class: x.user?.class || '', kind: x.kind, ip: x.ip, net: reach(x.ip), where: x.where, on: now() - x.since, idle: now() - x.last, id: x.user?.id || 0, guest: isGuest(x.user), help: l.can('SYSOP') && x !== l && canAsk(x), credits: x.user?.credits ?? 0 })); };
export function hangup(l, { num, why }) { op(l); const x = lines.get(int(num)); need(x, 'That person has already left.'); need(!x.user || !hasKey(x.user, 'SYSOP') || l.can('SYSOP'), 'You cannot disconnect the sysop.', 403); audit(l.user.name, `Ended connection ${x.num} (${x.user?.name || 'signing in'})`); x.hangup(str(why, 200) || 'The sysop disconnected you.'); }
export function block(l, { ip }) { sys(l); ip = str(ip, 60); need(isIP(ip), 'That is not an address.'); need(!blocked(ip), 'That address is already blocked.'); const what = reach(ip); config(l, { values: { blocked: [...cfg('blocked').split('\n').filter(x => x.trim()), what].join('\n') } }); return { blocked: what }; }
export const announce = (l, { text: t }) => { op(l); t = str(t, 400); need(t, 'Write something first.'); broadcast('notice', { text: t, from: l.user.name }); audit(l.user.name, `Announced: ${t}`); };
export function overview(l) {
  op(l); const h = Math.floor(now() / 3600000);
  return { hours: all('SELECT * FROM stats WHERE hour>? ORDER BY hour', h - 24 * 14), now: h, totals: [['Members', get(`SELECT COUNT(*) n FROM users WHERE status<>'guest'`).n], ...ask(null, 'stats').flatMap(([, r]) => r), ['Files on disk, with attachments', get('SELECT COALESCE(SUM(size),0) n FROM uploads').n, 'size'], ['Memory', process.memoryUsage().rss, 'size'], ...(() => { const n = transfer(), cap = cfg('transfer_gb'); return n === null ? [] : [[cap ? `Data in and out this month, of ${cap.toLocaleString('en')} GB` : 'Data in and out this month', n, 'size']]; })()],
    pending: get(`SELECT COUNT(*) n FROM users WHERE status='pending'`).n, todo: ask(l, 'todo').flatMap(([, t]) => t).filter(t => t.rows.length), up: process.uptime(), version: VERSION, fix: l.can('SYSOP') ? check().filter(x => x.level === 'bad').length : 0 };
}
export const ready = l => { sys(l); return check(); };
export const log = (l, { before, after }) => { sys(l); return after ? all('SELECT * FROM audit WHERE id>? ORDER BY id DESC LIMIT 100', int(after)) : all('SELECT * FROM audit WHERE id<? ORDER BY id DESC LIMIT 100', int(before) || Number.MAX_SAFE_INTEGER); };

/* ---------- modules ---------- */
const brief = m => ({ id: m.id, name: m.name, version: m.version, descr: m.descr, kind: m.kind, required: m.required, enabled: m.enabled, lock: m.lock, error: m.error || '', note: m.note || '', settings: Object.keys(m.config).length, lists: Object.keys(m.lists), big: m.big?.size ? { n: m.big.n, size: m.big.size } : undefined, play: m.play ? { net: m.play.net, author: m.play.author } : undefined }), mod = id => { const m = modules.get(String(id)); need(m, 'No such module.', 404); return m; };
export const mods = l => { sys(l); return [...modules.values()].sort((a, b) => (b.kind === 'service') - (a.kind === 'service') || a.sort - b.sort || a.name.localeCompare(b.name)).map(brief); };
export const modGet = (l, { id }) => { sys(l); const m = mod(id); return { ...brief(m), config: settingsOf(m.id), actions: m.x.actions || [], state: m.x.state?.() || [], page: m.x.page, opens: m.views.length > 0 || !!m.terminal, screen: !['home', 'notices', 'cosysop', 'terminal', 'qwknet', 'ftnet'].includes(m.id) && !m.error, onMenu: m.id === 'doors' ? 'Doors' : get('SELECT label FROM menu WHERE target=?', 'module:' + m.id)?.label || '' }; }; // each door has its own item, under Doors
export function modSave(l, a) {
  sys(l); const m = mod(a.id), did = []; if (a.reset) { resetSettings(m.id); did.push('settings put back to normal'); } if (a.values && Object.keys(a.values).length) { saveSettings(m.id, a.values); did.push(`changed ${Object.keys(a.values).join(', ')}`); }
  const on = a.enabled === undefined ? m.enabled : !!a.enabled, lock = a.lock === undefined ? m.lock : str(a.lock, 60).toUpperCase(); if (on !== m.enabled || lock !== m.lock) { const was = m.enabled, had = m.lock; setModule(m.id, on, lock); if (on !== was) did.push(`turned ${on ? 'on' : 'off'}`); if (lock !== had) did.push(`key ${lock || 'none'}`); }
  if (did.length) { audit(l.user.name, `Module ${m.name}: ${did.join(', ')}`); broadcast('menu', {}); } return modGet(l, { id: m.id });
}
export const rpc = { ...people, ...helping, 'admin.schema': schema, 'admin.list': list, 'admin.save': save, 'admin.delete': remove, 'admin.config': config, 'admin.lines': liveLines, 'admin.hangup': hangup, 'admin.block': block, 'admin.check': ready, 'admin.announce': announce, 'admin.overview': overview, 'admin.log': log, 'admin.modules': mods, 'admin.module': modGet, 'admin.module.save': modSave };
