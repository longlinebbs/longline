// The Critter House, a part of Longline BBS: an animal for everybody, that grows over many visits. keep.js has the rules, and this joins it to the board.
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hub } from './hub.js';
import { No, keep } from './keep.js';
import { terminal } from './terminal.js';
let api, kp, db = null, told = false; const busy = new Map(), guest = l => l.can('GUEST') && !l.can('SYSOP'), who = l => ({ id: l.user.id, name: l.user.name, guest: guest(l), mod: l.can('OPERATOR') });
const kind = fn => (l, a) => { try { return fn(who(l), a || {}, l); } catch (e) { if (e instanceof No) api.need(false, e.message); throw e; } }, slow = r => { const t = Date.now(), b = (busy.get(r.id) || []).filter(x => x > t - 10000); api.need(b.length < 30, 'Not so fast.'); b.push(t); busy.set(r.id, b); };
// Who the members are, from the board's own records, which are opened so that nothing in them can be changed.
const ask = (fn, none) => { try { db ??= new DatabaseSync(path.join(path.dirname(api.dir), 'board.db'), { readOnly: true, timeout: 2000 }); return fn(db); } catch (e) { if (!told && !/locked|busy/i.test(e.message)) { told = true; console.error(`pets: this Longline does not say who its members are: ${e.message}`); } return none; } }, row = r => { let s = {}; try { s = JSON.parse(r.settings) || {}; } catch { /* nothing is set */ } return { id: Number(r.id), name: r.name, unlisted: !!s.unlisted }; };
const people = { members: () => ask(d => d.prepare("SELECT id, name, settings FROM users WHERE status='active'").all().map(row), []), named: n => ask(d => { const r = d.prepare("SELECT id, name, settings FROM users WHERE status='active' AND name=? COLLATE NOCASE").get(String(n ?? '').trim()); return r ? row(r) : null; }, null) }, listed = uid => { const u = people.members().find(m => m.id === uid); return !!u && !u.unlisted && kp.open(uid); };
const brief = b => { const w = kp?.wants(b.user); if (w && (w.now || w.asleep)) b.add(w.text, '#/pets', 'pets'); }, desk = r => { api.need(r.mod, 'Only operators can do that.'); return kp.reports(); };
export default {
  api: 1, kind: 'game', sort: 22, name: 'Critter House', version: '1.0.1', descr: 'Bring up an animal, teach it tricks, and take it to the show.', web: 'client.js', style: 'pets.css', views: ['pets'], guest: ['houses', 'visit', 'contest'],
  config: { most: [3, 'Animals each member can have at home', { min: 1, max: 8, hint: 'The second can come when the first is grown, and so on.' }] },
  init(a) {
    api = a; api.personal('u:'); kp = keep({ store: api.store, cfg: k => api.cfg(k), people, tell: (uid, t) => { if (api.isOnline(uid)) { api.notify(uid, t); api.tell(uid, { news: true }); } }, told: e => { if (listed(e.user)) hub().emit('event', { source: 'pets', at: Date.now(), audience: 'public', href: `#/pets/of/${encodeURIComponent(e.name)}`, ...e }); } });
    hub().offer('pets', { card: uid => kp.card(uid) }); hub().on('briefing', brief); api.onRemoved((uid, name) => kp.forget(uid, name)); api.menuItem({ keys: 'HKYZ', label: 'Critter House', descr: 'An animal of your own to bring up' }); api.every(60000, () => kp.tick());
  },
  stop() { hub().off('briefing', brief); hub().offer('pets', null); try { db?.close(); } catch { /* it is closed */ } db = null; }, hourly() { busy.clear(); },
  rpc: Object.fromEntries(Object.entries({
    look: (r, a, l) => { l.at('Critter House'); return kp.look(r); }, do: (r, { name, args }) => { slow(r); const x = kp.act(r, name, args); return { r: x, look: kp.look(r) }; }, houses: (r, a, l) => { l.at('Critter House'); return kp.houses(r); }, visit: (r, { name }) => kp.visit(r, name), pat: (r, { name, food }) => { slow(r); const x = kp.pat(r, name, food); return { ...x, visit: kp.visit(r, name) }; },
    contest: r => kp.contest(r), vote: (r, { u }) => { slow(r); kp.vote(r, u); return kp.contest(r); }, report: (r, { name, id, saw }) => { slow(r); kp.report(r, name, id, saw); return null; }, desk, dismiss: (r, { k }) => { kp.settle(r, k); return null; }, strike: (r, { k, seen, both }) => { kp.settle(r, k, { strike: true, seen, both: !!both }); return null; },
  }).map(([k, f]) => [k, kind(f)])),
  terminal: (l, t, ui) => terminal(l, t, ui, { kp, who: () => who(l), slow: () => slow(who(l)) }),
  playing: l => { const w = !guest(l) && kp.wants(l.user.id); return w ? { text: w.text, to: 'pets', now: w.now || w.asleep } : null; },
  tally: (l, u) => { const n = kp.open(u.id) ? kp.count(u.id) : 0; return n ? [n, 'pet', `#/pets/of/${encodeURIComponent(u.name)}`] : null; },
  todo: l => { if (!l.can('OPERATOR')) return null; const r = kp.reports(); return r.length ? { title: 'Reported names of animals', rows: r.map(x => ({ text: x.changed ? `${x.name}, now called ${x.current}` : x.name, sub: `${x.owner}'s. Reported by ${x.by}${x.at ? `, ${new Date(x.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''}${x.old ? '. The name may have changed since' : ''}`, href: `#/pets/of/${encodeURIComponent(x.owner)}`, acts: [...(x.changed ? [['Take the old name off its ribbons', 'pets.strike', { k: x.k, seen: x.current }], ['Take both names away', 'pets.strike', { k: x.k, seen: x.current, both: true }]] : [['Take the name away', 'pets.strike', { k: x.k, seen: x.current }]]), ['Leave it', 'pets.dismiss', { k: x.k }]] })) } : null; },
  stats: () => [['Animals looked after', people.members().reduce((n, m) => n + kp.count(m.id), 0)]],
};
