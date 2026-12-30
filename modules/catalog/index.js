// The Module Catalog, a part of Longline BBS. release.js says what a release is, cat.js what is in the catalogs, shelf.js touches the files, and this joins them to the board.
// Only the sysop can use any of it.
import { realpathSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { HOME, No, address, need, shelves } from './cat.js';
import { MOST_BYTES } from './release.js';
import { fetched, shelf } from './shelf.js';
import { terminal } from './terminal.js';
import { done } from './web/words.js';
const LOCAL = process.env.CATALOG_LOCAL === '1', cli = realpathSync(process.argv[1]), BOOT = globalThis[Symbol.for('longline.catalog.boot')] ??= `${Date.now()}:${Math.random()}`; // LOCAL is for the tests, which keep a catalog on the same machine
let api, lib = null, cat, sh, why = '';
const ready = (async () => { const f = n => import(pathToFileURL(path.join(path.dirname(cli), '..', 'lib', n)).href); try { const [M, C, P, D] = await Promise.all(['modules.js', 'core.js', 'pack.js', 'db.js'].map(f)); if (!M.modules?.get || !C.VERSION || !P.readModule || !D.tx || !D.all) throw new Error('something it needs is not there'); lib = { M, C, cli, readModule: P.readModule, db: D, big: await f('assets.js').then(A => (id, most) => A.all(id, most), () => null) }; /* the big files of a module, on a Longline that keeps them apart */ } catch (e) { why = e.message; } })();
const boss = l => api.need(l.can('SYSOP'), 'The Module Catalog is for the sysop.'), host = () => ({ longline: lib.C.VERSION, api: lib.M.API ?? api.version ?? 1, oldest: lib.M.OLDEST ?? 1, node: process.versions.node, builtIn: lib.M.isBuiltIn, modules: lib.M.modules });
const wrap = fn => async (l, a) => { boss(l); await ready; api.need(cat, 'The Module Catalog does not work with this version of Longline BBS. Look for a newer one.'); try { return await fn(a && typeof a === 'object' ? a : {}, l); } catch (e) { if (e instanceof No) api.need(false, e.message); throw e; } };
// Getting a package and putting it on can take longer than a page waits for an answer. So it goes on by itself, and `last` says how it went.
let running = false; const nudge = () => api.broadcast({ at: Date.now() }), last = () => api.store.get('last'), seq = () => (last()?.n || 0);
function begin(kind, id, name, version, fn) {
  need(!running && !sh.busy() && !api.store.get('doing'), 'Wait a moment. The board is still busy with the one before.'); running = true; const n = seq() + 1; api.store.set('doing', { n, kind, id, name, version, boot: BOOT });
  const end = r => { running = false; api.store.set('last', { n, kind, id, name, version, at: Date.now(), ...r }); api.store.del('doing'); nudge(); }; fn().then(r => end({ ok: true, ...(kind === 'get' ? {} : r) }), e => { if (!(e instanceof No)) console.error('catalog:', e); end({ ok: false, why: e instanceof No ? e.message : `Something went wrong: ${e.message}` }); }); return { n };
}
const work = { get: (k, id, v) => begin('get', id, cat.find(k, id).name, v, () => sh.get(k, id, v)), install: (k, id, v, h) => begin('install', id, cat.find(k, id).name, v, () => sh.install(k, id, v, h)), back: (id, stamp, saved) => { const n = sh.kept().find(x => x.id === id && x.stamp === String(stamp)); need(n, 'That copy is not there any more.'); return begin('back', id, n.name, n.version, () => sh.goBack(id, stamp, saved)); }, remove: (id, forget) => { need(lib.M.modules.get(id), 'There is no added module of that name.'); return begin('remove', id, lib.M.modules.get(id).name, '', () => sh.remove(id, forget)); } };
const state = () => ({ busy: running || !!sh.busy() || !!api.store.get('doing'), doing: api.store.get('doing'), last: last() ? { ...last(), text: done(last()) } : null });
const here = () => { sh.settle(); const H = host(), l = [...H.modules.values()].filter(m => !H.builtIn(m.id)).map(m => { const s = cat.fromOf(m.id), x = cat.sources().map(y => { try { return cat.find(y.k, m.id); } catch { return null; } }).find(y => y && !y.other); return { id: m.id, name: m.name, version: m.version, off: !m.enabled, error: m.error, k: x?.k || '', newer: x?.state === 'newer' ? x.offer : '', pulled: x?.pulled || '', from: s ? new URL(s).host : '' }; }).sort((a, b) => a.name.localeCompare(b.name)); return { l, kept: sh.kept().map(n => ({ ...n, command: sh.commandBack(n.id, n.stamp) })), any: sh.any() }; };
const WIN = process.platform === 'win32'; // there it is the control panel that does what a command does on Linux
const info = () => ({ windows: WIN, home: HOME, sources: cat.sources().map(s => ({ ...s, allowed: sh.allowed(s.url) })), board: (({ longline, api: a, node }) => ({ longline, api: a, node }))(host()), allowFile: sh.allowFile, ...state(), updates: cat.updates().length + cat.pulled().length });
const refresh = async () => { const l = await cat.refresh(); nudge(); return l; };
export default {
  api: 1, kind: 'service', sort: 90, lock: 'SYSOP', name: 'Module Catalog', version: '1.0.2', descr: 'Modules for this board, which of them fit it, and what is newer.', web: 'client.js', style: 'catalog.css', views: ['catalog'],
  config: { sources: [HOME, 'Catalogs, one address on each line', { type: 'lines', hint: 'Each begins with https and ends in .json. The first one that has a module is the one it comes from.', check: v => { const l = v.split('\n').map(x => x.trim()).filter(Boolean), bad = l.find(x => !address(x, LOCAL)); return bad ? `${bad.slice(0, 80)} is not the address of a catalog.` : l.length > 10 ? 'Ten catalogs is the most.' : ''; } }], check: [true, 'Look for newer versions once a day', { hint: 'It only reads the catalogs. Nothing is put on the board by itself.' }] },
  init(a) {
    api = a; api.menuItem({ keys: 'JYV', label: 'Module Catalog', descr: 'More modules for this board', main: true });
    const go = () => { if (cat && api.cfg('check') && cat.due()) refresh().catch(e => console.error('catalog:', e)); if (cat) sh.settle(); };
    ready.then(() => {
      if (!lib) return console.error(`catalog: this Longline does not fit: ${why}`); cat = shelves({ store: api.store, cfg: k => api.cfg(k), host, local: LOCAL, text: async u => (await fetched(u, MOST_BYTES, 30000)).toString('utf8') });
      sh = shelf({ dir: api.dir, data: path.dirname(api.dir), store: api.store, host, cat, lib, changed: nudge, log: t => { try { lib.C.audit('-', `Module Catalog: ${t}`); } catch { /* the log of the board is a nicety here */ } } }); sh.sweep(); sh.settle();
      const own = lib.M.modules.get(api.id); if (!api.store.get('closed')) { api.store.set('closed', 1); if (own && !own.lock) lib.M.setModule(api.id, own.enabled, 'SYSOP'); } // older boards do not know `lock`, and would show members the way to a closed door
      const d = api.store.get('doing'); if (d && d.boot !== BOOT) { api.store.set('last', { ...d, at: Date.now(), ok: false, stopped: true, why: `The board was restarted in the middle of it. Look under On this board to see what is there, and do it again if need be` }); api.store.del('doing'); }
    });
    api.onRemoved(uid => { if (sh) try { sh.sweep(uid); } catch (e) { console.error('catalog:', e); } }); api.every(60000, go); const t = setTimeout(go, 15000); t.unref(); stopFirst = () => clearTimeout(t);
  },
  stop() { stopFirst(); }, changed() { if (cat) nudge(); },
  rpc: Object.fromEntries(Object.entries({
    info: (a, l) => { l.at?.('Module Catalog'); return info(); }, list: a => ({ ...cat.list(a), ...info() }), one: ({ k, id }) => { const x = cat.find(String(k), String(id)); return { ...x, all: x.all.map(r => ({ ...r, here: sh.isReady(r) })), allowed: sh.allowed(x.src), ...state() }; }, here: () => ({ ...here(), ...info() }), state,
    refresh: async () => { await refresh(); return info(); }, skip: ({ id, version }) => { cat.skip(String(id), String(version || '')); nudge(); return null; }, look: ({ k, id, version }) => ({ ...sh.look(String(k), String(id), String(version)), windows: WIN }),
    get: ({ k, id, version }) => work.get(String(k), String(id), String(version)), install: ({ k, id, version, sha256, yes }) => { need(yes === true, 'Say first that you trust whoever wrote it.'); return work.install(String(k), String(id), String(version), String(sha256)); }, back: ({ id, stamp, saved, yes }) => { need(yes === true, 'Say yes to it first.'); return work.back(String(id), String(stamp), !!saved); }, remove: ({ id, forget, yes }) => { need(yes === true, 'Say yes to it first.'); return work.remove(String(id), !!forget); },
  }).map(([k, f]) => [k, wrap(f)])),
  terminal: async (l, t, ui) => { boss(l); await ready; if (!cat) { t.say('|07The Module Catalog does not work with this version of Longline BBS.'); return t.pause(); } return terminal(l, t, ui, { cat, sh, work, state, here, info, refresh, last }); },
  badge: l => cat && l.can('SYSOP') ? cat.updates().length + cat.pulled().length : 0,
  greet: l => { if (!cat || !l.can('SYSOP')) return null; const n = cat.updates().length; return n ? `|10There ${n === 1 ? 'is a newer version of a module' : `are newer versions of ${n} modules`}. Look in the Module Catalog.` : null; },
  todo: l => { if (!cat || !l.can('SYSOP')) return null; const P = cat.pulled(), bad = new Set(P.map(x => x.id)), rows = [...P.map(x => ({ text: `${x.name} ${x.has} has been withdrawn`, sub: `${x.why}${x.version ? ` Version ${x.version} takes its place.` : ''}`, href: `#/catalog/of/${x.k}/${x.id}`, acts: [] })), ...cat.updates().filter(x => !bad.has(x.id)).map(x => ({ text: `${x.name} ${x.version} is out`, sub: `This board has ${x.has}.${x.news[0] ? ` ${x.news[0]}` : ''}`, href: `#/catalog/of/${x.k}/${x.id}`, acts: [['Skip this version', 'catalog.skip', { id: x.id, version: x.version }]] }))]; return rows.length ? { title: 'Module Catalog', rows } : null; },
  stats: () => cat ? [['Modules in the catalog', cat.list().n]] : [],
};
let stopFirst = () => {};
