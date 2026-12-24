// Tournaments, a part of Longline BBS: contests over several games at once, on days that the sysop sets. cup.js has the rules, and this joins it to the board.
import { realpathSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { hub } from './hub.js';
import { No, cups } from './cup.js';
import { terminal } from './terminal.js';
// Games say what each player has earned in scores(), and Doors in scoreboards(). Longline's own Bounties reads them the same way, out of the list of modules that the board keeps.
let api, cp, M = null, C = null, B = null; const ready = (async () => { try { const lib = path.join(path.dirname(realpathSync(process.argv[1])), '..', 'lib'); [M, C, B] = await Promise.all(['modules.js', 'core.js', 'db.js'].map(f => import(pathToFileURL(path.join(lib, f)).href))); if (!M.modules?.values || !C.userById || !B.tx) M = C = null; } catch (e) { M = C = null; console.error(`tourneys: this Longline does not say what its games are: ${e.message}`); } })();
const all = () => M ? [...M.modules.values()].filter(m => m.enabled && m.x && !['bounties', 'tourneys'].includes(m.id)).flatMap(m => [...(typeof m.x.scores === 'function' ? [{ key: m.id, name: m.name, scores: () => m.x.scores() }] : []), ...(typeof m.x.scoreboards === 'function' ? (() => { try { return m.x.scoreboards().filter(s => s.enabled).map(s => ({ key: `${m.id}:${s.name}`, name: s.name, scores: s.scores })); } catch { return []; } })() : [])]).sort((a, b) => a.name.localeCompare(b.name)) : [];
// Some games say with each score what that player began with. For the others, this is what a game gives to everybody.
const STAKES = { casino: () => { try { return Number(M.setting('casino', 'start')) || 1000; } catch { return 1000; } }, exchange: () => 10000, realms: () => 140, charter: () => 2500 };
const said = new Set(), scores = key => { const g = all().find(x => x.key === key); if (!g) return null; try { return { ...g.scores(), stake: STAKES[key]?.() || 0 }; } catch (e) { if (!said.has(key)) { said.add(key); console.error(`tourneys: ${key}:`, e.message); } return null; } }, robot = () => api.assistant?.() ?? null, person = u => { const x = C?.userById(Number(u)); return x && x.status === 'active' && !C.isGuest?.(x) && Number(u) !== robot() ? x : null; };
const listed = name => { const u = api.userByName(name); let s = u?.settings; if (typeof s === 'string') try { s = JSON.parse(s); } catch { s = {}; } return !!u && !s?.unlisted; }, guest = l => l.can('GUEST') && !l.can('SYSOP'), who = l => ({ id: l.user.id, op: l.can('SYSOP') }), kind = fn => (l, a) => { try { return fn(who(l), a || {}, l); } catch (e) { if (e instanceof No) api.need(false, e.message); throw e; } };
const text = x => `${x.name}: ${x.at ? `you are number ${x.at}, with ${x.p} points` : 'you have no points yet'}, and ${x.left ? `${x.left} more ${x.left === 1 ? 'day' : 'days'}` : 'this is the last day'}`, brief = b => { for (const x of cp?.mine(b.user) || []) b.add(text(x), '#/tourneys', 'tourneys'); };
export default {
  api: 1, kind: 'service', sort: 4, name: 'Tournaments', version: '1.0.2', descr: 'Contests over several games at once, with points for places.', web: 'client.js', style: 'tourneys.css', views: ['tourneys'], guest: ['list', 'past'],
  init(a) {
    api = a; cp = cups({ store: api.store, games: all, scores, member: u => person(u)?.name || '', award: (u, n) => api.award(u, n), once: (f, u) => { try { B.tx(f); } catch (e) { C.refreshUser?.(u); throw e; } }, fault: e => console.error('tourneys: a prize could not be paid, and is tried again:', e.message), tell: (u, t) => { if (api.isOnline(u)) api.notify(u, t); }, told: ({ names = [], ...e }) => { if (names.every(listed)) hub().emit('event', { source: 'tourneys', kind: 'tournament', at: Date.now(), audience: 'public', href: '#/tourneys', name: names[0], ...e }); } });
    hub().on('briefing', brief); api.onRemoved(u => cp.forget(u)); api.menuItem({ keys: 'NUO', label: 'Tournaments', descr: 'Contests over several games' }); api.every(30000, () => { if (M) cp.tick(); }); ready.then(() => { if (M) try { cp.tick(); } catch (e) { console.error('tourneys:', e); } });
  },
  stop() { hub().off('briefing', brief); },
  rpc: Object.fromEntries(Object.entries({ list: (r, a, l) => { l.at('Tournaments'); api.need(M, 'This Longline does not say what its games are, so there can be no tournaments.'); return cp.list(r); }, past: (r, { before }) => cp.past(before), open: (r, a) => { cp.open(r, a); return cp.list(r); }, stop: (r, { id, last }) => { cp.stop(r, id, !!last); return cp.list(r); } }).map(([k, f]) => [k, kind(f)])),
  terminal: (l, t, ui) => terminal(l, t, ui, { cp, who: () => who(l), ok: !!M }),
  playing: l => { const x = !guest(l) && M && cp.mine(l.user.id)[0]; return x ? { text: text(x), to: 'tourneys', now: !x.left } : null; },
};
