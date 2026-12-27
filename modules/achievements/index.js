// Achievements, a part of Longline BBS: badges, titles and cards. book.js has the rules, facts.js finds out what people have done, and this joins them to the board.
import path from 'node:path';
import { ICONS } from './badges.js';
import { No, book } from './book.js';
import { BY } from './cards.js';
import { PLACES, facts } from './facts.js';
import { hub } from './hub.js';
import { terminal } from './terminal.js';
let api, bk, fx, queue = [], heard;
const guest = l => l.can('GUEST') && !l.can('SYSOP'), sysop = l => l.can('SYSOP'), member = uid => fx.member(uid), named = n => fx.members().find(m => m.name.toLowerCase() === String(n ?? '').trim().toLowerCase());
const kind = fn => (...a) => { try { return fn(...a); } catch (e) { if (e instanceof No) api.need(false, e.message); throw e; } }, boss = l => api.need(sysop(l), 'Only the sysop can do that.');
const before = n => `${n} trophies for what you did before Achievements came`.replace(/^1 trophies/, 'a trophy');
// Says what somebody has just got, all of it in one line.
function say(uid, got, past) { if (!api.isOnline(uid)) return; if (past) { api.notify(uid, `You have ${before(got.length)}.`); return api.tell(uid, { fresh: true }); } const b = got.filter(x => !x.startsWith('card:')).map(x => bk.def(x)?.name).filter(Boolean), c = got.filter(x => x.startsWith('card:')).map(x => BY.get(x.slice(5))?.name).filter(Boolean), t = []; if (b.length) t.push(b.length > 3 ? `You have ${b.length} new badges` : `New badge${b.length > 1 ? 's' : ''}: ${b.join(', ')}`); if (c.length) t.push(c.length > 2 ? `${c.length} new cards` : `${t.length ? 'and a' : 'A'} new card: ${c.join(', ')}`); if (t.length) { api.notify(uid, `${t.join(', ')}.`); api.tell(uid, { fresh: true }); } }
const news = l => { if (guest(l)) return null; const f = bk.fresh(l.user.id), past = bk.past(l.user.id); return f.length || past ? { past, badges: f.filter(x => !x.startsWith('card:')).map(x => bk.def(x)).map(b => ({ name: b.name, how: b.how, tier: b.tier, icon: b.icon })), cards: f.filter(x => x.startsWith('card:')).map(x => x.slice(5)) } : null; };
const mine = l => { api.need(!guest(l), 'Create an account to collect badges.'); if (!bk.me(l.user.id).at) bk.check(member(l.user.id), { here: true }); return { ...bk.mine(l.user.id), sysop: sysop(l) }; }, all = () => fx.members().map(m => m.id), places = () => Object.entries(PLACES).filter(([k]) => fx.on(k)).map(([id, [name, how]]) => ({ id, name, how })), desk = () => ({ ...bk.desk(), places: places(), icons: ICONS });
export default {
  api: 1, kind: 'service', sort: 7.5, name: 'Achievements', version: '1.1.2', descr: 'Badges, titles and cards for what people do here.', web: 'client.js', style: 'trophies.css', views: ['trophies'], guest: ['hall', 'open'],
  config: { bonus: [0, 'Credits for each badge', { min: 0, max: 100000, hint: 'Paid once, when it is earned. 0 gives none.' }], south: [false, 'The board is south of the equator', { hint: 'December is then in summer, in the names of the seasonal awards.' }] },
  init(a) {
    api = a; api.personal('u:'); fx = facts(path.dirname(api.dir)); queue = [];
    bk = book({ store: api.store, facts: fx, cfg: k => api.cfg(k), robot: () => api.assistant?.() ?? null, pay: (uid, n) => api.award(uid, n), told: x => hub().emit('event', { source: 'achievements', ...x }), tell: say });
    api.menuItem({ keys: 'QAHB', label: 'Achievements', descr: 'Badges, titles and cards', main: true }); api.onRemoved(uid => bk.forget(uid));
    // Whoever is here is looked at every minute. Everybody else is looked at in turn, a few each second, once an hour.
    api.every(60000, () => { for (const m of fx.members()) if (api.isOnline(m.id)) bk.check(m, { here: true }); }); api.every(1000, () => { const t = performance.now(); while (queue.length && performance.now() - t < 15) bk.check(member(queue.shift())); }); queue = all();
    heard = e => { if (e?.badge && !e.guest) setImmediate(() => { try { bk.from(e.source, e.badge, member(e.user)); } catch (x) { console.error('achievements:', x); } }); if (e?.source === 'puzzles' && !e.guest) setImmediate(() => { try { bk.check(member(e.user), { here: true }); } catch (x) { console.error('achievements:', x); } }); }; hub().on('event', heard);
    hub().offer('achievements', { open: name => { try { return bk.open(name); } catch { return null; } }, mine: uid => bk.mine(uid), title: uid => bk.title(uid), def: id => bk.def(id) }); // for the homepages and the newspaper
  },
  stop() { if (heard) hub().off('event', heard); hub().offer('achievements', null); fx?.close(); },
  hourly() { if (!queue.length) queue = all(); },
  rpc: Object.fromEntries(Object.entries({
    mine: l => { l.at('Achievements'); return mine(l); }, look: l => { bk.check(member(l.user.id), { here: true }); return mine(l); }, seen: l => { bk.seen(l.user.id); return null; }, hall: l => { l.at('Achievements'); return { ...bk.hall(), me: guest(l) ? '' : l.user.name }; }, open: (l, { name }) => bk.open(name),
    show(l, { id, on }) { bk.show(l.user.id, String(id), !!on); return mine(l); }, pin(l, { id, on }) { bk.pin(l.user.id, String(id), !!on); return mine(l); }, wear(l, { id }) { const r = bk.wear(l.user.id, id ? String(id) : ''); return { ...mine(l), worn: r }; }, prefs(l, d) { api.need(!guest(l), 'Create an account first.'); bk.prefs(l.user.id, d); return mine(l); },
    swap(l, { cards }) { const r = bk.swap(l.user.id, cards); bk.check(member(l.user.id)); return { ...mine(l), got: r }; }, send(l, { card, to }) { const r = bk.send(l.user.id, String(card), to); bk.check(member(r.to)); api.notify(r.to, `${l.user.name} gave you a card: ${r.card}.`); api.tell(r.to, { fresh: true }); return { ...mine(l), sent: r }; },
    desk(l) { boss(l); return desk(); }, make(l, d) { boss(l); bk.make(d); return desk(); }, drop(l, { id }) { boss(l); bk.drop(String(id)); return desk(); }, award(l, { id, to, why }) { boss(l); const n = bk.award(String(id), named(to), why); return { ...desk(), done: n }; }, revoke(l, { id, from }) { boss(l); bk.revoke(String(id), named(from)); return desk(); }, turn(l, { id, on }) { boss(l); bk.turn(String(id), !!on); return desk(); }, challenge(l, d) { boss(l); bk.setChallenge(d, places().map(p => p.id)); return desk(); },
  }).map(([k, f]) => [k, kind(f)])),
  terminal: (l, t, ui) => terminal(l, t, ui, { bk, guest: guest(l), mine: () => mine(l), check: (id = l.user.id) => bk.check(member(id), { here: id === l.user.id }), notify: (uid, s) => { api.notify(uid, s); api.tell(uid, { fresh: true }); } }),
  // There is no number beside the menu item: up to Longline 2.24.9, one so far along the menu makes the page too wide on a phone.
  home: news, greet: l => { if (!guest(l)) bk.check(member(l.user.id), { here: true, term: ['telnet', 'ssh'].includes(l.kind) }); const n = news(l); return n ? n.past && !n.badges.length && !n.cards.length ? `|10You have ${before(n.past)}. Look under Achievements.` : `|10You have ${[n.badges.length ? `${n.badges.length} new badge${n.badges.length > 1 ? 's' : ''}` : '', n.cards.length ? `${n.cards.length} new card${n.cards.length > 1 ? 's' : ''}` : ''].filter(Boolean).join(' and ')}. Look under Achievements.` : null; },
  tally: (l, u) => { const n = bk.count(u.id); return n ? [n, 'badge', `#/trophies/of/${encodeURIComponent(u.name)}`] : null; },
  news: (u, since) => { const h = bk.hall().recent.filter(x => x.at > since).slice(0, 8); return { title: 'New badges', items: h.map(x => [`${x.n}: ${x.name}`, `trophies/of/${encodeURIComponent(x.n)}`]) }; },
  todo: l => { const b = fx.blind(), c = bk.desk().challenge; const rows = [...(b.length ? [{ text: `This version of Longline does not say about ${b.join(', ')}`, sub: 'Those badges wait. Look for a newer version of Achievements.', href: '#/trophies/desk', acts: [] }] : []), ...(c.paused ? [{ text: 'The Explorer challenge is paused', sub: 'Fewer than two of the parts it asks for are turned on.', href: '#/trophies/desk', acts: [] }] : [])]; return sysop(l) && rows.length ? { title: 'Achievements', rows } : null; }, stats: () => { const h = bk.hall(); return [['Badges people show', h.top.reduce((a, x) => a + x.k, 0)], ['Members with a badge', h.top.length]]; },
};
