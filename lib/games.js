// Games that run in the player's browser and nowhere else. Such a module has a game.json that describes it and a folder `assets`, and no code for the server:
// what runs here for it is this file. The browser shows it in a frame that is shut off from the board, so it does not matter who wrote it.
// See docs/GAMES.md.
import { get } from './db.js';
import { cfg, Fail, int, isGuest, need } from './core.js';

const KEY = /^[\w.-]{1,60}$/, KINDS = ['points', 'time', 'done', 'run'], KNOWN = ['api', 'name', 'version', 'descr', 'author', 'author-url', 'license', 'page', 'css', 'poster', 'icon', 'size', 'stats', 'net', 'key'], KEEPS = 262144;
// A time is kept in thousandths of a second, and shown as 1:05.30.
export const shown = (s, v) => { if (s.type !== 'time') return Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 }); const c = Math.round(v / 10), h = Math.floor(c / 360000), m = Math.floor(c / 6000) % 60, two = n => String(n).padStart(2, '0'); return `${h ? `${h}:${two(m)}` : m}:${two(Math.floor(c / 100) % 60)}.${two(c % 100)}`; };
const line = (v, n) => typeof v === 'string' ? v.replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, n) : '';
// The columns of a run. Everything in one row was reached in one and the same round, and the table can be read by any of them.
function columns(s) {
  const l = s.columns; need(Array.isArray(l) && l.length >= 2 && l.length <= 4, `The stat ${s.key} is a run, and needs "columns": a list of two to four.`); const seen = new Set();
  return l.map(c => { need(c && typeof c === 'object' && typeof c.key === 'string' && KEY.test(c.key), `Each of the "columns" of ${s.key} needs a "key" of letters, numbers, dots and dashes.`); need(!seen.has(c.key), `Two of the "columns" of ${s.key} have the key ${c.key}.`); seen.add(c.key); const type = c.type ?? 'points'; need(['points', 'time'].includes(type), `The column ${c.key} of ${s.key} has the type ${JSON.stringify(type)}. Use "points" or "time".`); need(c.best === undefined || ['high', 'low'].includes(c.best), `The column ${c.key} of ${s.key}: "best" is "high" or "low".`); return { key: c.key, label: line(c.label, 30) || c.key, type, best: c.best ?? (type === 'time' ? 'low' : 'high') }; });
}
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
  const list = stats.map(s => { need(s && typeof s === 'object' && typeof s.key === 'string' && KEY.test(s.key), 'Each of the "stats" needs a "key" of letters, numbers, dots and dashes.'); need(!seen.has(s.key), `Two of the "stats" have the key ${s.key}.`); seen.add(s.key); const type = s.type ?? 'points'; need(KINDS.includes(type), `The stat ${s.key} has the type ${JSON.stringify(type)}. Use "points", "time", "done" or "run".`); need(type === 'run' || s.columns === undefined, `The stat ${s.key} has "columns", and only a "run" has those.`); need(s.best === undefined || ['high', 'low'].includes(s.best), `The stat ${s.key}: "best" is "high" or "low".`); return { key: s.key, label: line(s.label, 60) || s.key, type, best: s.best ?? (type === 'time' ? 'low' : 'high'), ...(type === 'run' ? { columns: columns(s) } : {}) }; });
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
  // Of a run, the best one by each column is kept whole: { column: [{ column: number }, when] }. Where two are level, the other columns decide, and then the earlier one.
  const whole = (s, v) => !!v && typeof v === 'object' && !Array.isArray(v) && s.columns.every(c => Object.hasOwn(v, c.key) && sound(c, v[c.key]));
  const ahead = (s, by, a, b) => { for (const c of [by, ...s.columns.filter(c => c !== by)]) { const x = a[c.key], y = b[c.key]; if (x === y) continue; if (x === undefined) return false; if (y === undefined) return true; return better(c, x, y); } return false; };
  const column = (s, k) => { const c = k === undefined || k === null ? s.columns[0] : s.columns.find(c => c.key === k); need(c, `The stat ${s.key} has no column called ${String(k).slice(0, 60)}.`); return c; };
  const only = (s, v) => Object.fromEntries(s.columns.filter(c => Object.hasOwn(v, c.key)).map(c => [c.key, v[c.key]]));
  const runs = (s, by, me, n) => { const l = [...all].filter(([, x]) => Object.hasOwn(x, s.key) && Object.hasOwn(x[s.key], by.key)).map(([uid, x]) => ({ uid, v: only(s, x[s.key][by.key][0]), at: x[s.key][by.key][1] })).sort((a, b) => ahead(s, by, a.v, b.v) ? -1 : ahead(s, by, b.v, a.v) ? 1 : a.at - b.at).map(r => ({ ...r, name: user(r.uid)?.name })).filter(r => r.name), row = (r, i) => ({ place: i + 1, name: r.name, value: r.v, at: r.at, me: r.uid === me }), i = l.findIndex(r => r.uid === me); return { by: by.key, rows: l.slice(0, n).map(row), count: l.length, mine: i < 0 ? null : row(l[i], i) }; };
  // What was kept under an older game.json. The rules may have changed since, so the best by each column is chosen again, from every round that is still here. A round
  // without a column that came later stays out of the table by that one. What belongs to a column that is gone stays as it is: it may come back.
  const held = (s, x) => { if (s.type !== 'run') return sound(s, x?.[0]) ? x : null; if (!x || typeof x !== 'object' || Array.isArray(x)) return null; const now_ = k => s.columns.some(c => c.key === k), rounds = Object.values(x).filter(r => Array.isArray(r) && r[0] && typeof r[0] === 'object' && Number.isFinite(r[1]) && s.columns.every(c => !Object.hasOwn(r[0], c.key) || sound(c, r[0][c.key])));
    const l = [...Object.entries(x).filter(([k]) => !now_(k)), ...s.columns.map(c => [c.key, rounds.filter(r => Object.hasOwn(r[0], c.key)).reduce((a, r) => !a || ahead(s, c, r[0], a[0]) || !ahead(s, c, a[0], r[0]) && r[1] < a[1] ? r : a, null)]).filter(([, r]) => r)]; return l.length ? Object.fromEntries(l) : null; };
  const write = uid => { const x = all.get(uid); if (x && Object.keys(x).length) api.store.set('stat:' + uid, x); else { all.delete(uid); api.store.del('stat:' + uid); } };
  const finish = (l, s, value) => {
    need(whole(s, value), `A score for ${s.key} needs a number for each of its columns: ${s.columns.map(c => c.key).join(', ')}.${s.columns.some(c => c.type === 'time') ? ' A time is zero or more milliseconds.' : ''}`);
    const v = only(s, value), x = all.get(l.user.id) || {}, was = Object.hasOwn(x, s.key) ? x[s.key] : {}, records = s.columns.filter(c => !Object.hasOwn(was, c.key) || ahead(s, c, v, was[c.key][0])).map(c => c.key);
    if (records.length) { const at = api.now(); all.set(l.user.id, { ...x, [s.key]: { ...was, ...Object.fromEntries(records.map(k => [k, [v, at]])) } }); write(l.user.id); api.broadcast({ stat: s.key }); }
    const m = runs(s, s.columns[0], l.user.id, 0), places = Object.fromEntries(s.columns.map(c => [c.key, runs(s, c, l.user.id, 0).mine?.place ?? null])); return { best: m.mine?.value ?? v, record: !!records.length, records, place: m.mine?.place ?? null, places, count: m.count };
  };
  return {
    api: g.api, name: g.name, version: g.version, descr: g.descr, kind: 'game', guest: ['hello', 'top', 'tables'], play: { page: g.page, css: g.css, poster: g.poster, gameIcon: g.gameIcon, size: g.size, stats: g.stats, net: g.net, author: g.author, authorUrl: g.authorUrl },
    init(a) {
      api = a; api.personal('save:', 'stat:'); for (const [k, v] of api.store.list('stat:')) all.set(Number(k.slice(5)), Object.fromEntries(Object.entries(v).map(([key, x]) => [key, kinds.has(key) ? held(kinds.get(key), x) : x]).filter(([, x]) => x))); /* a time below nothing, which 2.40.0 took, must not stand in the way of real ones */ api.onRemoved(uid => all.delete(Number(uid)));
      api.menuItem({ keys: g.key + [...new Set(g.name.toUpperCase().replace(/[^A-WYZ0-9]/g, ''))].join(''), label: g.name, descr: g.descr.slice(0, 60) });
    },
    // Whoever comes by terminal cannot play it, and can still see who is best at it.
    async terminal(l, t, { safe, pad }) {
      t.say(`|07${safe(g.name)} is played in a browser: |15${cfg('public_url')}/#/module/${id}`); const out = [];
      // A run is listed once for each of its columns, as nothing can be pressed here.
      for (const s of g.stats) if (s.type === 'run') for (const by of s.columns) {
        const { rows } = runs(s, by, l.user.id, 10); if (!rows.length) continue; out.push('', `|14${safe(s.label)} |07by ${safe(by.label)}`);
        // As wide as what stands in them, with two spaces between. Where that does not fit beside the names, each number has a line of its own, and none is cut short.
        const say = (r, c) => Object.hasOwn(r.value, c.key) ? shown(c, r.value[c.key]) : '-', wide = s.columns.map(c => Math.max(Math.min(c.label.length, 12), ...rows.map(r => say(r, c).length))), room = 74 - wide.reduce((n, w) => n + w + 2, 0), longest = Math.max(...rows.map(r => r.name.length)), ink = r => r.me ? '|10' : '|07';
        if (longest <= room) { const names = Math.min(room, Math.max(longest, 24)); out.push(`|08${' '.repeat(5 + names)}${s.columns.map((c, i) => '  ' + pad(safe(c.label.slice(0, wide[i])), wide[i], true)).join('')}`, ...rows.map(r => `|08${pad(r.place, 3, true)}  ${ink(r)}${pad(safe(r.name), names)}${s.columns.map((c, i) => `  ${c === by ? '|15' : '|07'}${say(r, c).padStart(wide[i])}`).join('')}`)); }
        else for (const r of rows) out.push(`|08${pad(r.place, 3, true)}  ${ink(r)}${safe(r.name)}`, ...s.columns.map(c => `|08       ${pad(safe(c.label), 30)}  ${c === by ? '|15' : '|07'}${say(r, c)}`));
      }
      else { const { rows } = table(s, l.user.id, 10); if (rows.length) out.push('', `|14${safe(s.label)}`, ...rows.map(r => `|08${pad(r.place, 3, true)}  ${r.me ? '|10' : '|07'}${pad(safe(r.name), 26)}|15${s.type === 'done' ? '' : shown(s, r.value)}`)); } if (out.length) await t.page(out); await t.pause();
    },
    actions: [{ label: 'Remove a player from all leaderboards', call: `${id}.off`, ask: 'Username' }, { label: 'Clear all leaderboards', call: `${id}.empty`, ask: 'This permanently clears all scores and achievements for this game. Type yes to confirm.' }],
    rpc: {
      hello: l => ({ id: l.user.id, name: l.user.name, guest: isGuest(l.user) }),
      load: (l, { key }) => { const x = kept(l.user.id); keyOf(key); return Object.hasOwn(x, key) ? x[key] : null; }, keys: l => Object.keys(kept(l.user.id)),
      save(l, { key, value }) { keyOf(key); need(value !== undefined, 'There is nothing to save.'); const x = { ...kept(l.user.id), [key]: value }; need(Object.keys(x).length <= 200, 'A game can keep 200 things for one player.'); need(Buffer.byteLength(JSON.stringify(x)) <= KEEPS, 'A game can keep 256 KB for one player.'); api.store.set('save:' + l.user.id, x); return true; },
      remove(l, { key }) { const x = kept(l.user.id); keyOf(key); if (!Object.hasOwn(x, key)) return false; delete x[key]; if (Object.keys(x).length) api.store.set('save:' + l.user.id, x); else api.store.del('save:' + l.user.id); return true; },
      // Only the best one is kept. What a browser says cannot be checked, so it counts for this table and nothing else.
      score(l, { key, value }) {
        const s = stat(key); if (s.type === 'run') return finish(l, s, value); const v = s.type === 'done' ? 1 : Number(value); need(s.type === 'done' || typeof value === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e15, 'A score is a number.'); need(sound(s, v), 'Enter a time of zero or more milliseconds.'); const x = all.get(l.user.id) || {}, was = Object.hasOwn(x, s.key) ? x[s.key][0] : null, fresh = was === null || s.type !== 'done' && better(s, v, was);
        if (fresh) { all.set(l.user.id, { ...x, [s.key]: [v, api.now()] }); write(l.user.id); api.broadcast({ stat: s.key }); } const m = table(s, l.user.id, 0); return { best: fresh ? v : was, record: fresh, place: m.mine?.place ?? null, count: m.count };
      },
      top: (l, { key, n, by }) => { const s = stat(key), most = Math.min(100, Math.max(1, int(n) || 10)); return s.type === 'run' ? runs(s, column(s, by), l.user.id, most) : table(s, l.user.id, most); },
      tables: l => Object.fromEntries(g.stats.map(s => [s.key, s.type === 'run' ? { by: Object.fromEntries(s.columns.map(c => [c.key, runs(s, c, l.user.id, 10)])) } : table(s, l.user.id, 10)])),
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
