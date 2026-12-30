// Games that run in the player's browser and nowhere else. Such a module has a game.json that describes it and a folder `assets`, and no code for the server:
// what runs here for it is this file. The browser shows it in a frame that is shut off from the board, so it does not matter who wrote it.
// See docs/GAMES.md.
import { get } from './db.js';
import { cfg, Fail, int, isGuest, need } from './core.js';

const KEY = /^[\w.-]{1,60}$/, KINDS = ['points', 'time', 'done'], KNOWN = ['api', 'name', 'version', 'descr', 'author', 'author-url', 'license', 'page', 'css', 'poster', 'icon', 'size', 'stats', 'net', 'key'], KEEPS = 262144;
// A time is kept in thousandths of a second, and shown as 1:05.30.
export const shown = (s, v) => { if (s.type !== 'time') return Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 }); const c = Math.round(v / 10), h = Math.floor(c / 360000), m = Math.floor(c / 6000) % 60, two = n => String(n).padStart(2, '0'); return `${h ? `${h}:${two(m)}` : m}:${two(Math.floor(c / 100) % 60)}.${two(c % 100)}`; };
const line = (v, n) => typeof v === 'string' ? v.replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, n) : '';
// Reads a game.json, and says plainly what is wrong with one. `look` hears of what is only odd.
export function described(raw, look = () => {}) {
  let j; try { j = JSON.parse(String(raw).replace(/^\ufeff/, '')); } catch (e) { throw new Fail(`game.json cannot be read: ${e.message}`); } need(j && typeof j === 'object' && !Array.isArray(j), 'game.json has to be one object, in { and }.');
  for (const k of Object.keys(j)) if (!KNOWN.includes(k)) look(`The board does not look at "${k}" in game.json.`); const name = line(j.name, 60); need(name, 'game.json has no "name".');
  const rawAuthorUrl = j['author-url'], authorUrl = rawAuthorUrl == null ? '' : line(rawAuthorUrl, 300), authorUrlOmitted = rawAuthorUrl == null || typeof rawAuthorUrl === 'string' && !rawAuthorUrl.trim(); let authorLink = false; if (authorUrl) try { const u = new URL(authorUrl); authorLink = u.protocol === 'https:' && !u.username && !u.password; } catch { /* the validation below reports an invalid URL */ } need(authorUrlOmitted || authorLink, '"author-url" in game.json has to be an HTTPS address.');
  const page = j.page === undefined ? 'index.html' : line(j.page, 200); need(/^[^/\\][^\\]*\.html?$/i.test(page) && !page.split('/').some(x => !x || x.startsWith('.')), '"page" in game.json has to be the name of an .html file in the assets folder.');
  const css = j.css === undefined ? '' : line(j.css, 200); need(!css || (/^[^/\\][^\\]*\.css$/i.test(css) && !css.split('/').some(x => !x || x.startsWith('.'))), '"css" in game.json has to be the name of a .css file in the assets folder.');
  const poster = j.poster === undefined ? '' : line(j.poster, 200); need(!poster || (/^[^/\\][^\\]*\.(png|jpe?g|webp|gif|avif)$/i.test(poster) && !poster.split('/').some(x => !x || x.startsWith('.'))), '"poster" in game.json has to be the name of an image file in the assets folder.');
  const gameIcon = j.icon === undefined ? '' : line(j.icon, 200); need(!gameIcon || (/^[^/\\][^\\]*\.(png|jpe?g|webp|gif|avif)$/i.test(gameIcon) && !gameIcon.split('/').some(x => !x || x.startsWith('.'))), '"icon" in game.json has to be the name of an image file in the assets folder.');
  const size = j.size === undefined ? [1280, 720] : j.size; need(Array.isArray(size) && size.length === 2 && size.every(n => Number.isInteger(n) && n >= 100 && n <= 10000), '"size" in game.json has to be two whole numbers, such as [1280, 720].');
  const stats = (j.stats ?? []); need(Array.isArray(stats) && stats.length <= 60, '"stats" in game.json has to be a list, of 60 at most.'); const seen = new Set();
  const list = stats.map(s => { need(s && typeof s === 'object' && typeof s.key === 'string' && KEY.test(s.key), 'Each of the "stats" needs a "key" of letters, numbers, dots and dashes.'); need(!seen.has(s.key), `Two of the "stats" have the key ${s.key}.`); seen.add(s.key); const type = s.type ?? 'points'; need(KINDS.includes(type), `The stat ${s.key} has the type ${JSON.stringify(type)}. Use "points", "time" or "done".`); need(s.best === undefined || ['high', 'low'].includes(s.best), `The stat ${s.key}: "best" is "high" or "low".`); return { key: s.key, label: line(s.label, 60) || s.key, type, best: s.best ?? (type === 'time' ? 'low' : 'high') }; });
  const net = j.net ?? []; need(Array.isArray(net) && net.length <= 10 && net.every(u => typeof u === 'string' && /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:\d{1,5})?(\/[\w.~%-]+)*\/?$/i.test(u)), '"net" in game.json has to be a list of addresses such as "https://files.example.org/mygame/", of 10 at most.');
  return { api: j.api, name, version: line(String(j.version ?? ''), 30), descr: line(j.descr, 200), author: line(j.author, 80), authorUrl, page, css, poster, gameIcon, size, stats: list, net, key: /^[A-Z0-9]$/i.test(j.key || '') ? j.key.toUpperCase() : '' };
}

// The module that the board makes of it.
export function game(id, raw) {
  const g = described(raw), kinds = new Map(g.stats.map(s => [s.key, s])); let api; const all = new Map(); // what everybody has reached: user id -> { key: [value, when] }
  const kept = uid => api.store.get('save:' + uid, {}), sysop = l => need(l.can('SYSOP'), 'Only the sysop can do that.', 403), user = uid => get("SELECT id,name FROM users WHERE id=? AND status='active'", uid);
  const keyOf = k => { need(typeof k === 'string' && KEY.test(k), 'A key has up to 60 letters, numbers, dots, dashes and underscores.'); return k; }, stat = k => { const s = kinds.get(String(k)); need(s, `game.json has no stat called ${String(k).slice(0, 60)}.`); return s; };
  const sound = (s, v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e15 && (s.type !== 'time' || v >= 0), better = (s, a, b) => s.best === 'low' ? a < b : a > b, order = s => [...all].filter(([, x]) => Object.hasOwn(x, s.key)).map(([uid, x]) => ({ uid, v: x[s.key][0], at: x[s.key][1] })).sort((a, b) => a.v === b.v ? a.at - b.at : better(s, a.v, b.v) ? -1 : 1);
  const table = (s, me, n) => { const l = order(s).map(r => ({ ...r, name: user(r.uid)?.name })).filter(r => r.name), row = (r, i) => ({ place: i + 1, name: r.name, value: r.v, at: r.at, me: r.uid === me }), i = l.findIndex(r => r.uid === me); return { rows: l.slice(0, n).map(row), count: l.length, mine: i < 0 ? null : row(l[i], i) }; };
  const write = uid => { const x = all.get(uid); if (x && Object.keys(x).length) api.store.set('stat:' + uid, x); else { all.delete(uid); api.store.del('stat:' + uid); } };
  return {
    api: g.api, name: g.name, version: g.version, descr: g.descr, kind: 'game', guest: ['hello', 'top', 'tables'], play: { page: g.page, css: g.css, poster: g.poster, gameIcon: g.gameIcon, size: g.size, stats: g.stats, net: g.net, author: g.author, authorUrl: g.authorUrl },
    init(a) {
      api = a; api.personal('save:', 'stat:'); for (const [k, v] of api.store.list('stat:')) all.set(Number(k.slice(5)), Object.fromEntries(Object.entries(v).filter(([key, x]) => !kinds.has(key) || sound(kinds.get(key), x?.[0])))); /* a time below nothing, which 2.40.0 took, must not stand in the way of real ones */ api.onRemoved(uid => all.delete(Number(uid)));
      api.menuItem({ keys: g.key + [...new Set(g.name.toUpperCase().replace(/[^A-WYZ0-9]/g, ''))].join(''), label: g.name, descr: g.descr.slice(0, 60) });
    },
    // Whoever comes by terminal cannot play it, and can still see who is best at it.
    async terminal(l, t, { safe, pad }) {
      t.say(`|07${safe(g.name)} is played in a browser: |15${cfg('public_url')}/#/module/${id}`); const out = [];
      for (const s of g.stats) { const { rows } = table(s, l.user.id, 10); if (rows.length) out.push('', `|14${safe(s.label)}`, ...rows.map(r => `|08${pad(r.place, 3, true)}  ${r.me ? '|10' : '|07'}${pad(safe(r.name), 26)}|15${s.type === 'done' ? '' : shown(s, r.value)}`)); } if (out.length) await t.page(out); await t.pause();
    },
    actions: [{ label: 'Remove a player from all leaderboards', call: `${id}.off`, ask: 'Username' }, { label: 'Clear all leaderboards', call: `${id}.empty`, ask: 'This permanently clears all scores and achievements for this game. Type yes to confirm.' }],
    rpc: {
      hello: l => ({ id: l.user.id, name: l.user.name, guest: isGuest(l.user) }),
      load: (l, { key }) => { const x = kept(l.user.id); keyOf(key); return Object.hasOwn(x, key) ? x[key] : null; }, keys: l => Object.keys(kept(l.user.id)),
      save(l, { key, value }) { keyOf(key); need(value !== undefined, 'There is nothing to save.'); const x = { ...kept(l.user.id), [key]: value }; need(Object.keys(x).length <= 200, 'A game can keep 200 things for one player.'); need(Buffer.byteLength(JSON.stringify(x)) <= KEEPS, 'A game can keep 256 KB for one player.'); api.store.set('save:' + l.user.id, x); return true; },
      remove(l, { key }) { const x = kept(l.user.id); keyOf(key); if (!Object.hasOwn(x, key)) return false; delete x[key]; if (Object.keys(x).length) api.store.set('save:' + l.user.id, x); else api.store.del('save:' + l.user.id); return true; },
      // Only the best one is kept. What a browser says cannot be checked, so it counts for this table and nothing else.
      score(l, { key, value }) {
        const s = stat(key), v = s.type === 'done' ? 1 : Number(value); need(s.type === 'done' || typeof value === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e15, 'A score is a number.'); need(sound(s, v), 'Enter a time of zero or more milliseconds.'); const x = all.get(l.user.id) || {}, was = Object.hasOwn(x, s.key) ? x[s.key][0] : null, fresh = was === null || s.type !== 'done' && better(s, v, was);
        if (fresh) { all.set(l.user.id, { ...x, [s.key]: [v, api.now()] }); write(l.user.id); api.broadcast({ stat: s.key }); } const m = table(s, l.user.id, 0); return { best: fresh ? v : was, record: fresh, place: m.mine?.place ?? null, count: m.count };
      },
      top: (l, { key, n }) => table(stat(key), l.user.id, Math.min(100, Math.max(1, int(n) || 10))),
      tables: l => Object.fromEntries(g.stats.map(s => [s.key, table(s, l.user.id, 10)])),
      off(l, { value }) { sysop(l); const u = api.userByName(String(value || '')); need(u, 'There is no member with that name.'); need(all.has(u.id), `${u.name} is not on the leaderboards of this game.`); all.delete(u.id); write(u.id); api.broadcast({ stat: '' }); return { text: `${u.name} is off all leaderboards. They come back with their next score.` }; },
      empty(l, { value }) { sysop(l); need(/^yes$/i.test(String(value || '').trim()), 'Nothing was changed.'); const n = all.size; for (const uid of [...all.keys()]) { all.delete(uid); write(uid); } api.broadcast({ stat: '' }); return { text: n ? 'All leaderboards are cleared.' : 'All leaderboards were already empty.' }; },
    },
  };
}

// How the frame is shut off. The page has an origin of its own, so the board's cookie and pages are out of its reach, and it can fetch its own files and
// the addresses in its game.json and nothing else. These are sent with the files themselves, so that it also holds for somebody who opens one by hand.
export const FRAME = 'allow-scripts allow-pointer-lock';
export function fence(base, net) {
  const own = [base, ...net].join(' '); return `sandbox ${FRAME}; default-src 'none'; script-src ${base} blob: 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval'; worker-src ${base} blob:; style-src ${base} 'unsafe-inline'; img-src ${own} data: blob:; media-src ${own} data: blob:; font-src ${base} data:; connect-src ${own} data: blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'`;
}
