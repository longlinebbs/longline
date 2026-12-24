// Charter Space, a part of Longline BBS: a galaxy that a whole board plays in. game.js has the rules, and this joins it to the board.
import { hub } from './hub.js';
import { No, game } from './game.js';
import { terminal } from './terminal.js';
let api, gm; const busy = new Map(), who = l => ({ id: l.user.id, name: l.user.name }), guest = l => l.can('GUEST') && !l.can('SYSOP'), boss = l => api.need(l.can('OPERATOR'), 'Only operators can do that.'), brief = b => { const w = gm?.has(b.user) && gm.waits(b.user); if (w) b.add(w.enc ? 'Pirates are alongside your ship in Charter Space' : w.turns ? `${w.turns} turns to fly in Charter Space${w.last ? `. ${w.last}` : ''}` : w.last || 'Your turns in Charter Space are used up until midnight', '#/charter', 'charter'); };
const kind = fn => (l, a) => { try { return fn(l, a || {}); } catch (e) { if (e instanceof No) api.need(false, e.message); throw e; } }, slow = l => { const t = Date.now(), b = (busy.get(l.user.id) || []).filter(x => x > t - 10000); api.need(b.length < 40, 'Not so fast.'); b.push(t); busy.set(l.user.id, b); };
// What the newspaper may print. Somebody who is unlisted in the Registry is not named in it.
const hidden = text => { for (const p of Object.values(gm.g.p)) if (text.includes(p.name)) { const u = api.userByName(p.name); let s = u?.settings; if (typeof s === 'string') try { s = JSON.parse(s); } catch { s = {}; } if (!u || s?.unlisted) return true; } return false; };
export default {
  api: 1, kind: 'game', sort: 21, name: 'Charter Space', version: '1.0.2', descr: 'Chart a galaxy, build colonies, and run a company against the others.', web: 'client.js', style: 'charter.css', views: ['charter'], guest: ['herald', 'table'],
  config: {
    turns: [120, 'Turns a day', { min: 20, max: 2000, hint: 'A jump takes 1 to 4. Two days of turns can be saved up.' }], stars: [160, 'Sectors', { type: 'select', options: [[80, '80, for a handful of pilots'], [160, '160'], [300, '300'], [500, '500, for a busy board']], hint: 'This counts from the next galaxy on.' }], days: [120, 'Days until the galaxy closes', { min: 0, max: 2000, hint: '0 never closes it.' }], pirates: [100, 'Pirates', { min: 0, max: 300, hint: '100 is usual. 0 is none.' }], raids: [true, 'Pilots can attack each other, and each other\'s colonies', { hint: 'Never in the Core, never somebody who is docked, and never in the first five days.' }], colonies: [5, 'Colonies each pilot can have', { min: 0, max: 20 }], late: [150, 'Extra credits for a new pilot, for each day the galaxy is old', { min: 0, max: 5000 }], prize: [0, 'Board credits for whoever is richest when a galaxy closes', { min: 0, max: 1000000 }],
  },
  actions: [{ label: 'Start a new galaxy', call: 'charter.restart', ask: 'Type YES to end this one', hint: 'Every pilot loses ship, money, colonies and company, and starts again. The richest are remembered. This cannot be undone.' }],
  init(a) {
    api = a; gm = game({ store: api.store, cfg: k => api.cfg(k), robot: () => api.assistant?.() ?? null, tell: (uid, t) => { if (api.isOnline(uid)) { api.notify(uid, `Charter Space: ${t}`); api.tell(uid, { news: true }); } }, prize: (uid, name) => { const n = api.cfg('prize'); if (n) api.award(uid, n); }, told: e => { if (!hidden(e.text)) hub().emit('event', { source: 'charter', at: Date.now(), audience: 'public', href: '#/charter', ...e }); } });
    hub().on('briefing', brief); api.onRemoved(uid => gm.forget(uid)); api.menuItem({ keys: 'CSJ', label: 'Charter Space', descr: 'A galaxy to chart, settle and fight over' }); api.every(60000, () => { const d = gm.g?.day; gm.tick(); if (d && d !== gm.g.day) api.broadcast({ all: true }); });
  },
  stop() { hub().off('briefing', brief); if (gm?.g) gm.save(); }, hourly() { busy.clear(); },
  rpc: Object.fromEntries(Object.entries({
    look: l => { l.at('Charter Space'); return gm.look(who(l)); }, map: l => gm.map(who(l)), way: (l, a) => gm.way(who(l), a), trades: l => gm.trades(who(l)), colonies: l => gm.colonies(who(l)), companies: l => gm.companies(who(l)),
    do: (l, { name, args }) => { slow(l); const r = gm.act(who(l), name, args); return { r, look: gm.look(who(l)) }; },
    herald: (l, { day }) => gm.herald(guest(l) ? null : who(l), day), table: l => ({ ...gm.table(), op: l.can('OPERATOR') }), desk: l => { boss(l); return gm.desk(); }, restart: (l, a) => { api.need(l.can('SYSOP'), 'Only the sysop can do that.'); api.need(String(a?.to ?? a?.value ?? a?.text ?? Object.values(a || {})[0] ?? '').trim().toUpperCase() === 'YES', 'Type YES to start a new galaxy.'); gm.fresh(); api.broadcast({ all: true }); return { text: 'A new galaxy is open.' }; }, strike: (l, { k, id }) => { boss(l); gm.strike(k, id); return gm.desk(); },
  }).map(([k, f]) => [k, kind(f)])),
  terminal: (l, t, ui) => terminal(l, t, ui, { gm, who: () => who(l), guest: guest(l), slow: () => slow(l) }),
  playing: l => { const w = !guest(l) && gm.has(l.user.id) && gm.waits(l.user.id); return w ? { text: w.enc ? 'Pirates are alongside' : `${w.turns} turns, at ${w.at}`, to: 'charter', now: w.enc || w.turns >= 40 } : null; },
  // After who and how much come two more things for a contest: what the pilot began with, and the galaxy.
  scores: () => { gm.tick(); return { unit: 'credits', rows: gm.ranks(9999).map(x => [x.u, x.n, x.start, gm.g.no]) }; },
  stats: () => [['Pilots in Charter Space', Object.keys(gm.g?.p || {}).length]],
};
