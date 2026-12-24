// Rival Realms, a part of Longline BBS: a game of empires with one turn a day. realms.js has the rules, and this joins it to the board.
import { hub } from './hub.js';
import { No, realms } from './realms.js';
import { terminal } from './terminal.js';
import { until } from './web/words.js';
let api, rr; const busy = new Map(), guest = l => l.can('GUEST') && !l.can('SYSOP'), who = l => ({ id: l.user.id, name: l.user.name, guest: guest(l), mod: l.can('OPERATOR') });
const kind = fn => (l, a) => { try { return fn(who(l), a || {}, l); } catch (e) { if (e instanceof No) api.need(false, e.message); throw e; } }, slow = r => { const t = Date.now(), b = (busy.get(r.id) || []).filter(x => x > t - 10000); api.need(b.length < 40, 'Not so fast.'); b.push(t); busy.set(r.id, b); };
// Somebody who is unlisted in the Registry is not named in the newspaper of the board.
const listed = name => { const u = api.userByName(name); let s = u?.settings; if (typeof s === 'string') try { s = JSON.parse(s); } catch { s = {}; } return !!u && !s?.unlisted; };
const line = w => `Turn ${w.turn} ends in ${until(w.due)}${w.n ? `, and ${w.n === 1 ? 'an offer waits' : `${w.n} offers wait`} for you` : ''}`, brief = b => { const w = rr?.waits(b.user); if (w) b.add(`${w.title}: ${line(w)[0].toLowerCase()}${line(w).slice(1)}`, '#/realms', 'realms'); };
export default {
  api: 1, kind: 'game', sort: 24, name: 'Rival Realms', version: '1.0.1', descr: 'Rule a realm among others. One turn a day, and as much intrigue as you like.', web: 'client.js', style: 'realms.css', views: ['realms'], guest: ['look', 'chronicle', 'table', 'hall'],
  config: {
    days: [60, 'Turns in a season', { type: 'select', options: [[30, '30'], [60, '60'], [90, '90']], hint: 'One turn a day. This counts from the next season on.' }], hour: [0, 'The turn ends at this hour', { min: 0, max: 23, hint: '0 is midnight, by the board\'s clock. 20 is eight in the evening.' }], size: ['middle', 'Map', { type: 'select', options: [['small', 'Small, for up to 6'], ['middle', 'Middle, for up to 12'], ['large', 'Large, for up to 20']], hint: 'This counts from the next season on.' }],
    houses: [3, 'Realms that the board plays', { min: 0, max: 6, hint: 'So that there are neighbors on a quiet board. This counts from the next season on.' }], safe: [7, 'Turns that a new realm is protected', { min: 0, max: 21 }], early: [true, 'A season can be won before its last turn', { hint: 'By the crown, with the lighthouse or by learning, from turn 20 on.' }],
  },
  actions: [{ label: 'Start a new season', call: 'realms.restart', ask: 'Type YES to end this one', hint: 'The standings are kept, and every realm begins again on a new map. This cannot be undone.' }],
  init(a) {
    api = a; api.personal('u:'); rr = realms({ store: api.store, cfg: k => k === 'days' || k === 'hour' ? Number(api.cfg(k)) : api.cfg(k), tell: (uid, t) => { if (api.isOnline(uid)) { api.notify(uid, `Rival Realms: ${t}`); api.tell(uid, { news: true }); } }, told: e => { if (listed(e.name)) hub().emit('event', { source: 'realms', kind: 'realm', at: Date.now(), audience: 'public', href: '#/realms', ...e }); } });
    hub().on('briefing', brief); api.onRemoved((uid, name) => rr.forget(uid, name)); api.menuItem({ keys: 'RVY', label: 'Rival Realms', descr: 'Rule a realm, one turn a day' }); api.every(20000, () => { if (rr.tick()) api.broadcast({ all: true }); });
  },
  stop() { hub().off('briefing', brief); }, hourly() { busy.clear(); },
  rpc: Object.fromEntries(Object.entries({
    look: (r, a, l) => { l.at('Rival Realms'); return rr.look(r); }, chronicle: (r, { id }) => rr.chronicle(id), table: () => rr.table(), hall: (r, { before }) => rr.hall(before), do: (r, { name, args }) => { slow(r); const x = rr.act(r, name, args); return { r: x, look: rr.look(r) }; }, report: (r, { u, id }) => { slow(r); rr.report(r, u, id); return null; }, desk: r => { api.need(r.mod, 'Only operators can do that.'); return rr.reports(); }, strike: (r, { k, seen }) => { rr.settle(r, k, { strike: true, seen }); return null; }, dismiss: (r, { k }) => { rr.settle(r, k); return null; },
    restart: (r, a, l) => { api.need(l.can('SYSOP'), 'Only the sysop can do that.'); api.need(String(a?.to ?? a?.value ?? a?.text ?? Object.values(a || {})[0] ?? '').trim().toUpperCase() === 'YES', 'Type YES to start a new season.'); rr.restart(); api.broadcast({ all: true }); return { text: 'A new season has begun.' }; },
  }).map(([k, f]) => [k, kind(f)])),
  terminal: (l, t, ui) => terminal(l, t, ui, { rr, who: () => who(l), slow: () => slow(who(l)) }),
  playing: l => { const w = !guest(l) && rr.waits(l.user.id); return w ? { text: line(w), to: 'realms', now: w.new || !!w.n } : null; }, // After who and how much come two more things for a contest: what this realm was worth when it was founded, and the season.
  scores: () => ({ unit: 'points', rows: rr.ranks().map(x => [x.u, x.n, x.start, x.no]) }),
  todo: l => { if (!l.can('OPERATOR')) return null; const r = rr.reports(); return r.length ? { title: 'Reported names of realms', rows: r.map(x => ({ text: x.title === x.current ? x.title : `${x.title}, now called ${x.current}`, sub: `${x.owner}'s. Reported by ${x.by}`, href: '#/realms/ranks', acts: [[x.title === x.current ? 'Take the name away' : 'Take the new name away', 'realms.strike', { k: x.k, seen: x.current }], ['Leave it', 'realms.dismiss', { k: x.k }]] })) } : null; },
  stats: () => [['Realms with a ruler', rr.count()]],
};
