// Modules. Everything a member can open is one: chat, mail and forums as much as the games.
// Each folder in modules/ (or <data>/modules/) holds an index.js that describes itself; see docs/MODULES.md.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import * as assets from './assets.js';
import { game } from './games.js';
import { all, dataDir, get, run, tx } from './db.js';
import { audit, award, broadcast, bus, charge, classExists, Fail, isGuest, lines, linesOf, need, now, str, tell, text, userByName } from './core.js';

export const modules = new Map();
// The module api's number. It goes up when docs/MODULES.md gains or changes something; OLDEST goes up only when something a module relied on is taken away.
// A module says which number it was written for, as `api: 1`. test/kit.test.js holds a list of what they promise.
export const API = 8, OLDEST = 1;
export const extras = []; // folders of single modules to load as well, for `longline module try` and `check`
const built = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'modules'), values = new Map(); // module id -> { setting: value }
const own = (o, k) => !!o && Object.hasOwn(o, k);
const isModule = dir => existsSync(path.join(dir, 'index.js')) || existsSync(path.join(dir, 'game.json')); // the second is a game that runs in the browser only
export const isBuiltIn = id => existsSync(path.join(built, id, 'index.js'));
export const reserved = id => ['admin', 'module', 'shell'].includes(id);

/* ---------- settings ---------- */
// A module lists its settings as  name: [default, label, { hint, min, max, type, options, check }].
// The type follows from the default: a number, yes or no, or a line of text. Others are lines, select, lock, class and secret.
// A secret is never sent back to a browser. Leaving it blank keeps the one that is saved.
const typeOf = ([d, , o = {}]) => o.type || (typeof d === 'number' ? 'int' : typeof d === 'boolean' ? 'bool' : o.options ? 'select' : 'text');
const choices = o => (typeof o === 'function' ? o() : o || []).map(x => Array.isArray(x) ? x : [x, String(x)]);
const readValues = id => Object.fromEntries(all('SELECT k,v FROM modconf WHERE module=?', id).map(r => [r.k, JSON.parse(r.v)]));
export function setting(id, k) { const v = values.get(id); if (own(v, k)) return v[k]; const s = modules.get(id)?.config; need(own(s, k), `${id} has no setting called ${k}.`); return s[k][0]; }
export function settingsOf(id) { const m = modules.get(id); return Object.entries(m.config).map(([k, d]) => ({ k, label: d[1], hint: d[2]?.hint || '', t: typeOf(d), min: d[2]?.min ?? 0, max: d[2]?.max, options: typeOf(d) === 'select' ? choices(d[2].options) : undefined, v: typeOf(d) === 'secret' ? '' : setting(id, k), saved: typeOf(d) === 'secret' ? !!setting(id, k) : undefined, def: d[0] })); }
export function cleanSetting(m, k, v) {
  need(own(m.config, k), `${m.name} has no setting called ${str(k, 40)}.`); const d = m.config[k], [, label, o = {}] = d;
  switch (typeOf(d)) {
    case 'int': { const n = v === '' || v === null ? NaN : Number(v), lo = o.min ?? 0; need(Number.isInteger(n) && n >= lo && (o.max === undefined || n <= o.max), `${label}: use a whole number${o.max === undefined ? `, ${lo} or more` : ` from ${lo} to ${o.max}`}.`); v = n; break; }
    case 'bool': v = !(v === false || v === 0 || /^(0|no|off|false|)$/i.test(String(v ?? ''))); break;
    case 'select': { const c = choices(o.options).find(x => String(x[0]) === String(v)); need(c, `${label}: pick one of the choices.`); v = c[0]; break; }
    case 'lines': v = text(v, 8000); break; case 'lock': v = str(v, 100).toUpperCase(); break; case 'class': need(classExists(v), `There is no class called ${str(v, 30)}.`); v = str(v, 40); break; default: v = str(v, 500);
  }
  const why = o.check?.(v); need(!why, why); return v;
}
export function saveSettings(id, vals) {
  const m = modules.get(id); need(m, 'No such module.'); const next = Object.entries(vals || {}).map(([k, v]) => [k, cleanSetting(m, k, v)]);
  tx(() => { for (const [k, v] of next) run('INSERT INTO modconf(module,k,v) VALUES(?,?,?) ON CONFLICT(module,k) DO UPDATE SET v=excluded.v', id, k, JSON.stringify(v)); }); values.set(id, readValues(id)); changed(m);
}
export function resetSettings(id) { const m = modules.get(id); need(m, 'No such module.'); run('DELETE FROM modconf WHERE module=?', id); values.set(id, {}); changed(m); }
const changed = m => { try { m.x?.changed?.(); } catch (e) { console.error(`module ${m.id}:`, e); } };
// Names these settings had before version 2, still understood by `longline config`.
export const OLD = { chat_history: 'chat.history', actions: 'chat.actions', mail_domain: 'mail.domain', smtp_relay: 'mail.relay', max_video_mb: 'videos.max_mb', video_quota_mb: 'videos.quota_mb', video_approve: 'videos.approve', login_page: 'pages.login', bulletin_page: 'pages.bulletin', max_upload_mb: 'libs.max_mb' };

// The account of the AI assistant that helps the sysop, if there is one. Games leave it out of their rankings.
export const assistant = () => modules.get('cosysop')?.x.uid?.() || null;

/* ---------- what a module is handed ---------- */
const personal = new Map(), goneUsers = new Set(); bus.on('user-deleted', uid => goneUsers.add(String(uid)));
// What a module has going through its api: timers, and ears for what happens on the board. They end with it.
const going = new Map(), hold = (id, undo) => { if (!going.has(id)) going.set(id, []); going.get(id).push(undo); }, hears = (id, ev, fn) => { bus.on(ev, fn); hold(id, () => bus.off(ev, fn)); };
const forgotten = new WeakSet(), hands = new Map(); // a module taken off for good may still be finishing somebody's visit, and saves nothing more
function api(id) {
  const me = {}; hands.set(id, me); return {
    id, version: API, cfg: k => setting(id, k),
    store: {
      get: (k, d = null) => { const r = get('SELECT v FROM moddata WHERE module=? AND k=?', id, String(k)); return r ? JSON.parse(r.v) : d; },
      set: (k, v) => forgotten.has(me) || (personal.get(id) || []).some(p => String(k).startsWith(p) && goneUsers.has(String(k).slice(p.length))) ? undefined : run('INSERT INTO moddata(module,k,v) VALUES(?,?,?) ON CONFLICT(module,k) DO UPDATE SET v=excluded.v', id, String(k), JSON.stringify(v)),
      del: k => run('DELETE FROM moddata WHERE module=? AND k=?', id, String(k)),
      list: (prefix = '') => all('SELECT k,v FROM moddata WHERE module=? AND substr(k,1,?)=? ORDER BY k', id, prefix.length, prefix).map(r => [r.k, JSON.parse(r.v)]),
    },
    tell: (uid, d) => tell(uid, 'module', { id, d }),
    broadcast: d => broadcast('module', { id, d }),
    notify: (uid, text) => tell(uid, 'notice', { text }),
    isOnline: uid => linesOf(uid).length > 0,
    assistant,
    userByName, charge, award: (uid, n, why) => award(uid, n, why || modules.get(id)?.name || id), need, now, str,
    onOffline: fn => hears(id, 'offline', fn),
    onRemoved: fn => hears(id, 'user-deleted', fn), // an account is being deleted: fn(userId, name)
    // Says which stored keys belong to one person, as 'score:' for score:12. They go when the account does, and cannot come back.
    personal: (...prefixes) => { personal.set(id, prefixes); hears(id, 'user-deleted', uid => { for (const p of prefixes) run('DELETE FROM moddata WHERE module=? AND k=?', id, p + uid); }); },
    dir: path.join(dataDir, id), // a folder for files the sysop gives this module. It may not exist.
    // Puts the module on the menu the first time it is seen. If the sysop later removes or moves the item, it stays that way.
    menuItem: ({ keys, label, descr, main }) => {
      const target = 'module:' + id; if (get('SELECT 1 FROM moddata WHERE module=? AND k=?', id, '_menu')) return; run('INSERT INTO moddata(module,k,v) VALUES(?,?,?)', id, '_menu', 'true'); if (get('SELECT 1 FROM menu WHERE target=?', target)) return;
      const parent = main ? 0 : get(`SELECT id FROM menu WHERE target='menu' AND label LIKE '%game%' ORDER BY id`)?.id || 0, used = new Set(all('SELECT hotkey FROM menu WHERE parent=?', parent).map(r => r.hotkey.toUpperCase()).concat('X')), key = [...keys, ...'ABCDEFGHIJKLMNOPQRSTUVWYZ0123456789'].find(k => !used.has(k.toUpperCase())); if (!key) return;
      run('INSERT INTO menu(parent,hotkey,label,descr,target,sort) VALUES(?,?,?,?,?,?)', parent, key, label, descr, target, get('SELECT COALESCE(MAX(sort),0)+1 n FROM menu WHERE parent=?', parent).n);
    },
    every: (ms, fn) => { const t = setInterval(() => { if (modules.get(id)?.enabled) try { fn(); } catch (e) { console.error(`module ${id}:`, e); } }, ms).unref(); hold(id, () => clearInterval(t)); return t; },
  };
}
// What to tell the sysop when a module and this board were made for different versions of each other. Empty if all is well.
const mismatch = n => n === undefined ? '' : !Number.isInteger(n) || n < 1 ? 'It does not say properly which module api it was written for.'
  : n > API ? `It was written for a newer Longline BBS (module api ${n}; this board has ${API}). Parts of it may not work until you upgrade the board.`
  : n < OLDEST ? `It was written for an older Longline BBS (module api ${n}; this board needs ${OLDEST} or newer). Parts of it may no longer work.` : '';
// Where in the module's own files something went wrong, if the error says.
const place = (e, dir) => { const m = (String(e?.stack || '').split(pathToFileURL(dir).href + '/')[1] ?? String(e?.stack || '').split(dir + path.sep)[1])?.match(/^([^\n:?]+)(?:\?[^\n:]*)?:(\d+)/); return m ? ` (${m[1]}, line ${m[2]})` : ''; };
// Deletes everything a module saved, and its place in the menu.
const wipe = id => tx(() => { for (const t of ['moddata', 'modconf']) run(`DELETE FROM ${t} WHERE module=?`, id); run('DELETE FROM modules WHERE id=?', id); run('DELETE FROM screens WHERE id=?', id); run('DELETE FROM menu WHERE target=?', 'module:' + id); });
// `longline module remove NAME --forget` leaves a note when no board is running, and what the module saved goes the next time one starts.
function forget(folder) { if (existsSync(folder)) for (const f of readdirSync(folder)) { const id = f.match(/^\.forget-([\w-]+)$/)?.[1]; if (!id) continue; if (!isBuiltIn(id)) wipe(id); rmSync(path.join(folder, f), { force: true }); } }

// Reads what a module says about itself. `error` is filled in if it cannot be used.
async function read(dir) {
  const id = path.basename(dir), saved = get('SELECT * FROM modules WHERE id=?', id), m = { id, dir, name: id, version: '', descr: '', note: '', enabled: saved ? !!saved.enabled : true, lock: saved?.lock || '', rpc: {}, config: {}, views: [], lists: {}, sort: 50, x: {} };
  try {
    need(!reserved(id), 'That name belongs to the board itself.'); const x = existsSync(path.join(dir, 'index.js')) ? (await import(pathToFileURL(path.join(dir, 'index.js')))).default : game(id, readFileSync(path.join(dir, 'game.json'), 'utf8')); need(x && typeof x === 'object', 'index.js has to hold an  export default { ... }  that describes the module.');
    Object.assign(m, { x, name: x.name || id, version: x.version || '', descr: x.descr || '', note: dir.startsWith(built + path.sep) ? '' : mismatch(x.api), kind: x.kind || 'game', required: !!x.required, background: !!x.background, terminal: x.terminal, rpc: x.rpc || {}, config: x.config || {}, views: x.views || [], lists: x.lists || {}, sort: x.sort ?? 50, web: x.web && existsSync(path.join(m.dir, 'web', x.web)) ? x.web : null, style: x.style && existsSync(path.join(m.dir, 'web', x.style)) ? x.style : undefined, play: x.play && !existsSync(path.join(dir, 'index.js')) ? x.play : null }); if (m.required) m.enabled = true; if (!saved) { if (x.off) m.enabled = false; if (x.lock) m.lock = x.lock; } // one that begins turned off, or closed to all but some
  } catch (e) { failed(m, e); }
  // Its big files: in the folder itself while somebody works on it, and otherwise in assets.db. It keeps the ones it started with.
  try { m.big = existsSync(path.join(dir, 'assets')) ? { dir: path.join(dir, 'assets') } : dir.startsWith(dataDir + path.sep) ? assets.current(id) : null; } catch (e) { m.big = null; console.error(`module ${id}, its big files:`, e); } return m;
}
const failed = (m, e) => { m.error = String(e?.message || e) + (e instanceof Fail ? '' : place(e, m.dir)); m.enabled = false; console.error(`Module ${m.id} did not load:`, e); };
async function begin(m, init = true) { modules.set(m.id, m); values.set(m.id, readValues(m.id)); if (!init || m.error) return; if (m.note) console.error(`Module ${m.id}: ${m.note}`); try { await m.x.init?.(api(m.id)); } catch (e) { failed(m, e); } }
// Where the copies that run live, so that a newer version of a module is read afresh and never mixed with the old one's files.
const copies = () => path.join(dataDir, 'live');
// A module that somebody added may since have become a part of the board. The board's own takes over, with all that was saved. The added copy is put aside.
function setAside(folder) { if (existsSync(folder)) for (const d of readdirSync(folder, { withFileTypes: true })) { if (!d.isDirectory() || !/^[\w-]+$/.test(d.name) || !isBuiltIn(d.name)) continue; const to = path.join(folder, '.replaced-' + d.name); rmSync(to, { recursive: true, force: true }); renameSync(path.join(folder, d.name), to); console.error(`Module ${d.name} now comes with the board, so the copy that was added is not used any more. It is in ${to}.`); } }
// init: false reads only the descriptions, which is all `longline config` needs.
export async function loadModules({ init = true } = {}) {
  const folder = path.join(dataDir, 'modules'); if (init) try { forget(folder); rmSync(copies(), { recursive: true, force: true }); setAside(folder); } catch (e) { console.error('tidying modules:', e); }
  const dirs = [built, folder].flatMap(root => existsSync(root) ? readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => path.join(root, d.name)).filter(d => root === built || !isBuiltIn(path.basename(d))) : []).concat(extras);
  for (const dir of dirs) if (/^[\w-]+$/.test(path.basename(dir)) && isModule(dir)) await begin(await read(dir), init);
}

/* ---------- while the board runs ---------- */
// Ends a module: its timers and ears, and the visit of anybody who has it open in a terminal. They go back to the menu.
function end(id, why) {
  const m = modules.get(id); if (!m) return; try { m.x.stop?.(); } catch (e) { console.error(`module ${id}, stop:`, e); } for (const undo of going.get(id)?.splice(0) || []) undo(); personal.delete(id);
  for (const l of lines.values()) if (l.inModule === id) l.term?.evict(why); modules.delete(id); if (m.dir.startsWith(copies() + path.sep)) rmSync(path.dirname(m.dir), { recursive: true, force: true });
}
const own_ = id => { need(/^[\w-]+$/.test(id) && !isBuiltIn(id) && !reserved(id), 'That is a part of the board itself.'); return id; };
export async function loadLive({ id }) {
  own_(String(id)); const from = path.join(dataDir, 'modules', id), stamp = Date.now().toString(36), to = path.join(copies(), stamp, id); need(isModule(from), `There is no module called ${id}.`); mkdirSync(path.dirname(to), { recursive: true }); cpSync(from, to, { recursive: true });
  const m = await read(to), was = modules.get(id), full = x => `${x.name}${x.version ? ` ${x.version}` : ''}`; if (m.error) { rmSync(path.dirname(to), { recursive: true, force: true }); throw new Fail(m.error); } // whatever was there goes on running
  m.stamp = stamp; end(id, 'This part of the board has just been changed. Open it again from the menu.'); await begin(m); audit('', `Module ${full(m)} ${m.error ? 'did not start' : !was ? 'added' : full(was) === full(m) ? 'replaced the same version' : `replaced ${full(was)}`}`); broadcast('menu', {}); if (m.error) throw new Fail(m.error); return { name: m.name, version: m.version, enabled: m.enabled };
}
export function unloadLive({ id, forget: all_ }) { own_(String(id)); const name = modules.get(id)?.name || id; if (all_ && hands.has(id)) forgotten.add(hands.get(id)); end(id, 'This part of the board has just been taken away.'); assets.use(id, null); assets.sweep({ id }); if (all_) { wipe(id); values.delete(id); rmSync(path.join(dataDir, 'modules', '.forget-' + id), { force: true }); } audit('', `Module ${name} removed`); broadcast('menu', {}); }
export function setModule(id, enabled, lock) {
  const m = modules.get(id); need(m, 'No such module.'); need(!enabled || !m.error, `${m.name} did not load: ${m.error}`); need(enabled || !m.required, `${m.name} cannot be turned off, because members need it to use the board.`); need(!lock || !m.required, `${m.name} has to stay open to everyone.`);
  m.enabled = !!enabled; m.lock = lock; run('INSERT INTO modules(id,enabled,lock) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET enabled=excluded.enabled, lock=excluded.lock', id, enabled ? 1 : 0, lock); changed(m);
}

/* ---------- who may use what ---------- */
// A module says what guests may use: `guest: true` for all of it, or a list of its calls. Saying nothing keeps them out.
const openTo = (l, m) => l.can(m.lock) && (!isGuest(l.user) || !!m.x.guest);
export const allowed = (l, id) => { const m = modules.get(id); return !!m?.enabled && openTo(l, m); };
export function moduleFor(l, id) { const m = modules.get(String(id)); need(m, 'No such module.', 404); need(m.enabled, `${m.name} is turned off.`, 404); need(openTo(l, m), `${m.name} is not open to you.`, 403); return m; }
export async function callModule(l, id, fn, args) { const m = moduleFor(l, id); need(own(m.rpc, fn), 'No such call.', 404); need(!isGuest(l.user) || m.x.guest === true || m.x.guest.includes(fn), 'Guests cannot do that.', 403); return await m.rpc[fn](l, args && typeof args === 'object' ? args : {}); }
// Asks every module this member may use for something, such as what to show on the main menu page. One that fails is skipped.
export function ask(l, hook, ...args) {
  const out = []; for (const m of [...modules.values()].filter(x => x.enabled && x.x[hook] && (!l || openTo(l, x))).sort((a, b) => a.sort - b.sort)) try { const r = m.x[hook](l, ...args); if (r !== null && r !== undefined) out.push([m, r]); } catch (e) { if (!(e instanceof Fail)) console.error(`module ${m.id}, ${hook}:`, e); } return out;
}
// What each game says this member has going. One that waits for them comes first.
export const playing = l => ask(l, 'playing').filter(([, p]) => p && typeof p.text === 'string').map(([m, p]) => ({ id: m.id, name: m.name, text: p.text.slice(0, 60), to: typeof p.to === 'string' ? '#/' + p.to.replace(/^#?\/?/, '') : m.views[0] ? '#/' + m.views[0] : '#/module/' + m.id, now: p.now === true, terminal: !!m.terminal })).sort((a, b) => b.now - a.now).slice(0, 8);
export const everyModule = (hook, ...args) => { for (const m of modules.values()) if (m.x[hook]) try { m.x[hook](...args); } catch (e) { console.error(`module ${m.id}, ${hook}:`, e); } };
export const forClient = l => [...modules.values()].filter(m => m.enabled && openTo(l, m)).map(m => ({ id: m.id, name: m.name, kind: m.kind, descr: m.descr, web: m.web, style: m.style, v: m.stamp, a: m.big?.key, play: m.play ? true : undefined, gameIcon: m.play?.gameIcon || undefined, terminal: !!m.terminal, views: m.views, background: m.background }));

export const rpc = {
  'module.call': (l, { id, fn, args }) => callModule(l, id, String(fn), args),
  'module.info': (l, { id }) => { const m = moduleFor(l, id); l.at(m.name); return { id: m.id, name: m.name, descr: m.descr, web: m.web, style: m.style, v: m.stamp, a: m.big?.key, play: m.play ? { ...m.play, bytes: m.big?.sent } : undefined, terminal: !!m.terminal && !m.play }; },
};
