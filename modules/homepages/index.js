// Homepages, a part of Longline BBS: a page of their own for every member, and the street where they stand. homes.js has the rules, and this joins them to the board.
import path from 'node:path';
import { hub } from './hub.js';
import { No, homes } from './homes.js';
import { reader } from './reader.js';
import { terminal } from './terminal.js';
let api, hs, rd; const busy = new Map();
const guest = l => l.can('GUEST') && !l.can('SYSOP'), mod = l => l.can('OPERATOR'), who = l => ({ id: l.user.id, name: l.user.name, guest: guest(l), mod: mod(l), post: l.can('POST'), robot: l.user.id === api.assistant?.() });
const kind = fn => (l, a) => { try { return fn(l, a || {}); } catch (e) { if (e instanceof No) api.need(false, e.message); throw e; } };
// Nobody writes faster than this by hand.
const slow = l => { const t = Date.now(), b = (busy.get(l.user.id) || []).filter(x => x > t - 600000); api.need(b.length < 150, 'That is a lot at once. Wait a few minutes.'); b.push(t); busy.set(l.user.id, b); }, trophies = () => hub().find('achievements');
const mine = uid => { try { const m = trophies()?.mine(uid); return m ? { badges: m.badges.filter(b => !b.hide && !m.hide).length, cards: m.cards.sets.flatMap(s => s.cards).filter(c => c.n).map(c => ({ id: c.id, name: c.name })) } : null; } catch { return null; } }, has = l => (mine(l.user.id)?.cards || []).map(c => c.id);
// The shelf shows what the Achievements add-on lets others see, and nothing that is private there.
const shelf = (v, name) => { if (!v.shelf) return v; const t = trophies()?.open(name); return { ...v, trophies: t && !t.hidden ? { title: t.title, badges: t.badges.slice(0, 12), more: Math.max(0, t.badges.length - 12), cards: t.cards ? t.cards.have : 0, of: t.cards?.of || 0 } : null }; }, edit = l => ({ ...hs.edit(who(l)), trophies: mine(l.user.id) });
const tellOwner = (uid, s) => { if (api.isOnline(uid)) { api.notify(uid, s); api.tell(uid, { signed: true }); } }, op = l => api.need(mod(l), 'Only operators can do that.'), desk = l => { op(l); const v = who(l); return { reports: hs.reported(v), closed: hs.closed(v) }; };
export default {
  api: 1, kind: 'service', sort: 7.6, name: 'Homepages', version: '1.0.3', descr: 'A page of your own, and the neighborhood it stands in.', web: 'client.js', style: 'homes.css', views: ['homes'], guest: ['street', 'visit', 'entry', 'photo'],
  config: { street: ['Longline Lane\nCarrier Street\nBaud Avenue\nSignal Hill', 'Names of the streets', { type: 'lines', hint: 'One a line. Ten houses stand in each, and then the names begin again.' }], photos: [24, 'Photos each member may keep', { min: 0, max: 200, hint: '0 for none. They are kept in the board\'s database, so they are in every backup.' }], photo_kb: [250, 'Largest photo, in KB', { min: 50, max: 600, hint: 'The browser makes a photo smaller before it is sent.' }] },
  init(a) {
    api = a; api.personal('h:', 'j:', 'g:', 'f:', 'n:'); rd = reader(path.dirname(api.dir)); hs = homes({ store: api.store, people: rd, pet: uid => { try { return hub().find('pets')?.card(uid) || null; } catch { return null; } }, cfg: k => api.cfg(k), badges: uid => mine(uid)?.badges || 0, told: x => hub().emit('event', { source: 'homepages', at: Date.now(), ...x }) });
    hs.sweep(); api.onRemoved(uid => hs.forget(uid)); api.menuItem({ keys: 'UNOB', label: 'Homepages', descr: 'Members\' own pages, on their own street', main: true }); hub().offer('homepages', { has: uid => !!hs.get(uid)?.made });
  },
  stop() { hub().offer('homepages', null); rd?.close(); }, hourly() { busy.clear(); hs.sweep(); },
  rpc: Object.fromEntries(Object.entries({
    street: l => { l.at('Homepages'); return { homes: hs.street(who(l)), streets: String(api.cfg('street')).split('\n').map(s => s.trim()).filter(Boolean), guest: guest(l), mod: mod(l), mine: !guest(l) && !!hs.get(l.user.id)?.no, waiting: guest(l) ? 0 : hs.waiting(l.user.id) }; },
    visit: (l, { name, all }) => { l.at('Homepages'); return shelf(hs.visit(who(l), name, { all: !!all }), name); }, entry: (l, { name, id }) => hs.entry(who(l), name, id), photo: (l, { name, id }) => hs.photo(who(l), name, id),
    edit: l => edit(l), save: (l, d) => { slow(l); hs.save(who(l), { ...d, has: has(l) }); return edit(l); }, preview: (l, d) => shelf(hs.preview(who(l), { ...d, has: has(l) }), l.user.name), raw: (l, { id }) => hs.raw(who(l), id),
    write: (l, d) => { slow(l); return hs.write(who(l), d); }, erase: (l, { id }) => { hs.erase(who(l), id); return edit(l); }, addPhoto: (l, d) => { slow(l); hs.addPhoto(who(l), d); return edit(l); }, setPhoto: (l, { id, ...d }) => { hs.setPhoto(who(l), id, d); return edit(l); }, dropPhoto: (l, { id }) => { hs.dropPhoto(who(l), id); return edit(l); },
    sign(l, { name, text }) { slow(l); const r = hs.sign(who(l), name, text); tellOwner(r.owner, r.ok ? `${l.user.name} signed your guestbook.` : `${l.user.name} signed your guestbook. You can let it in, or not.`); return { ok: r.ok }; },
    allow: (l, { id }) => { hs.allow(who(l), id); return edit(l); }, reply: (l, { id, text }) => { slow(l); hs.reply(who(l), id, text); return edit(l); }, tear: (l, { name, id }) => { hs.tear(who(l), name, id); return guest(l) ? null : edit(l); }, friend: (l, { name, on }) => { hs.friend(who(l), name, !!on); return edit(l); }, bar: (l, { name, on }) => { hs.bar(who(l), name, !!on); return edit(l); }, leave: (l, { name }) => { hs.leave(who(l), name); return edit(l); },
    report(l, { name, kind: k, ref, reason }) { hs.report(who(l), name, k, ref, reason); return null; }, remove: l => { hs.remove(who(l)); return null; },
    desk, dismiss: (l, { id }) => { hs.dismiss(who(l), id); return desk(l); }, close: (l, { name, why }) => { const uid = hs.close(who(l), name, String(why ?? '')); if (api.isOnline(uid)) api.notify(uid, 'An operator has closed your homepage to others. Open it to see why.'); return desk(l); }, reopen: (l, { name }) => { hs.close(who(l), name, null); return desk(l); }, clear(l, { name, kind: k, ref }) { op(l); const m = rd.named(name); api.need(m, 'There is nobody of that name.'); const v = who(l); if (k === 'journal') hs.erase(v, ref, m.id); else if (k === 'photo') hs.dropPhoto(v, ref, m.id); else if (k === 'guestbook') hs.tear(v, name, ref); return desk(l); },
  }).map(([k, f]) => [k, kind(f)])),
  terminal: (l, t, ui, arg) => terminal(l, t, ui, { at: arg?.open, hs, rd, who: () => who(l), api, shelf, tellOwner, slow: () => slow(l), has: () => has(l) }),
  home: l => { if (guest(l)) return null; const n = hs.waiting(l.user.id), v = who(l), fresh = hs.street(v).filter(x => !x.mine && x.at > Date.now() - 3 * 864e5).sort((a, b) => b.at - a.at).slice(0, 4); return n || fresh.length || !hs.get(l.user.id)?.no ? { me: l.user.name, waiting: n, fresh: fresh.map(x => ({ name: x.name, title: x.title })), none: !hs.get(l.user.id)?.no } : null; },
  greet: l => { const n = guest(l) ? 0 : hs.waiting(l.user.id); return n ? `|10${n} ${n === 1 ? 'person waits' : 'people wait'} to be let into your guestbook.` : null; },
  tally: (l, u) => { const p = hs.get(u.id); if (!p?.made) return null; try { hs.visit({ ...who(l), robot: true }, u.name); } catch { return null; } return [1, 'homepage', `#/homes/of/${encodeURIComponent(u.name)}`]; },
  hits: rows => ({ title: 'Homepages', rows: rows.map(x => ({ t: x.title, by: `by ${x.name}`, s: x.status, open: x.name })) }),
  search: (l, w) => { const q = String(w || '').toLowerCase().trim(); if (!q) return []; return hs.street(who(l)).filter(x => `${x.name} ${x.title} ${x.status}`.toLowerCase().includes(q)).slice(0, 20).map(x => ({ name: x.name, title: x.title, status: x.status })); },
  news: (u, since) => ({ title: 'Homepages', items: hs.street({ id: u.id, name: u.name, guest: false }).filter(x => x.name !== u.name && x.at > since).sort((a, b) => b.at - a.at).slice(0, 8).map(x => [`${x.name}: ${x.title}`, `homes/of/${encodeURIComponent(x.name)}`]) }),
  todo: l => { if (!mod(l)) return null; const r = hs.reported(who(l)); return r.length ? { title: 'Reported homepages', rows: r.map(x => ({ text: `${x.name}, ${x.kind}: ${String(x.what).slice(0, 80)}`, sub: `${x.by} says: ${x.reason || 'no reason given'}`, href: '#/homes/desk', acts: [['Dismiss', 'homepages.dismiss', { id: x.id }]] })) } : null; },
  stats: () => [['Homepages open to others', hs.street({ id: 0, name: '', guest: false }).length]],
};
