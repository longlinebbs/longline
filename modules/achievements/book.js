// The book of who has what: badges, titles and cards. It knows nothing of screens. Everything here can be asked for twice and happens once.
import { BADGES, SEASONAL, season, seasonBadge, seasonOf } from './badges.js';
import { BY, CARDS, KIND, SETS, WEIGHT, setsOf } from './cards.js';

export class No extends Error {}
const need = (ok, why) => { if (!ok) throw new No(why); }, DEF = new Map(BADGES.map(b => [b.id, b]));
const dayNo = t => { const d = new Date(t); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
function rng(seed) { let a = 0x811c9dc5; for (const c of String(seed)) a = Math.imul(a ^ c.codePointAt(0), 0x01000193); a >>>= 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const draw = (r, l) => { let n = r() * l.reduce((a, c) => a + WEIGHT[c.r], 0); for (const c of l) if ((n -= WEIGHT[c.r]) < 0) return c; return l.at(-1); };
export const START = { title: 'See the whole board', places: ['chat', 'forums', 'polls', 'videos', 'art', 'trivia'] };

export function book({ store, facts, now = Date.now, cfg = () => 0, robot = () => null, pay = () => {}, told = () => {}, tell = () => {} }) {
  const secret = store.get('seed') ?? (() => { const s = Math.random().toString(36).slice(2); store.set('seed', s); return s; })(), since = store.get('since') ?? (() => { const t = now(); store.set('since', t); return t; })();
  const fresh = () => ({ name: '', b: {}, title: '', pins: [], cards: {}, got: {}, days: [], nd: 0, nights: 0, calls: 0, seen: 0, sc: null, sk: {}, paid: {}, past: 0, hide: false, showCards: true, news: [], gave: null }), me = uid => { const u = store.get('u:' + uid); return u ? { ...fresh(), ...u, paid: { ...Object.fromEntries(Object.entries(u.b || {}).filter(([, x]) => x.paid).map(([id, x]) => [id, x.paid])), ...u.paid } } : fresh(); }, save = (uid, u) => store.set('u:' + uid, u);
  // `paid` says which badges have been paid for, and stays when a badge is taken back, so that giving it again does not pay again.
  const others = () => store.get('others', {}), own = () => store.get('own', {}), off = () => new Set(store.get('off', [])), challenge = () => store.get('challenge') || START, asked = () => challenge().places.filter(p => facts.on(p)), paused = () => asked().length < 2; // only what is turned on now, and the rest waits
  // What a badge is, from its id: one of the board's, one of a season, or one that the sysop made.
  function def(id) { if (DEF.has(id)) return DEF.get(id); const m = /^s:(\d{4}-[1-4]):(\w+)$/.exec(id); if (m) { const s = seasonOf(m[1], cfg('south')), x = SEASONAL.find(y => y.id === m[2]); return s && x ? seasonBadge(s, x) : null; } const o = own()[id]; if (o) return { id, group: 'From the sysop', of: '', need: 1, title: o.name, ...o }; const g = others()[id]; return g ? { id, group: 'From other add-ons', of: '', need: 1, title: g.name, ...g } : null; }
  const current = () => { const s = season(now(), cfg('south')), o = off(); return [...BADGES, ...SEASONAL.map(x => seasonBadge(s, x)), ...Object.keys(others()).map(def)].filter(b => !o.has(b.id.startsWith('s:') ? 's:' + b.id.split(':')[2] : b.id) && (!b.add || facts.on(b.add)) && (b.id !== 'explorer' || !paused())); };
  const isOff = id => off().has('s:' + id.split(':')[2]);

  function visit(u, t, term) { const d = dayNo(t); if (!u.days.includes(d)) { u.days.push(d); u.nd++; if (u.days.length > 400) u.days = u.days.sort((a, b) => a - b).slice(-400); } if (new Date(t).getHours() < 5) u.nights = 1; if (term) u.calls = 1; }
  function give(uid, u, id, { quiet = false, why, got = [] } = {}) {
    const b = def(id); if (!b || u.b[id]) return false; const n = u.paid[id] ? 0 : cfg('bonus'), x = u.b[id] = { at: now(), ...(b.quiet ? { hide: 1 } : {}), ...(why ? { why } : {}) }; got.push(id); if (n) { u.paid[id] = n; pay(uid, n); }
    if (!quiet) { const f = store.get('feed', []); f.push({ u: uid, b: id, at: x.at }); store.set('feed', f.slice(-200)); told({ id: `badge:${uid}:${id}`, kind: 'badge', user: uid, name: u.name, at: x.at, title: b.name, how: b.how, audience: !x.hide && !u.hide && !u.unlisted ? 'public' : 'private' }); } return true;
  }
  function card(uid, u, day, got) { if (u.got[day]) return; const r = rng(`${secret}:${uid}:${day}`); let c = draw(r, CARDS); if (u.cards[c.id] && r() < .5) c = draw(r, CARDS); u.cards[c.id] = (u.cards[c.id] || 0) + 1; u.got[day] = c.id; for (const d of Object.keys(u.got).sort().slice(0, -10)) delete u.got[d]; got.push('card:' + c.id); } // the same day always gives the same card, and only once

  // The puzzles of a season, counted by the day each puzzle belongs to and not by when somebody looked. `sk` remembers which have been counted.
  function solves(m, u, f, s) {
    const seasonAt = d => { const [y, k, n] = d.split('-'); return season(new Date(y, k - 1, n, 12).getTime(), cfg('south')).id; }, dated = {}; for (const [d, l] of Object.entries(f.solved || {})) for (const g of l) { const id = seasonAt(d); dated[id] = (dated[id] || 0) + (u.sk[d]?.includes(g) ? 0 : 1); (u.sk[d] ??= []).includes(g) || u.sk[d].push(g); }
    if (u.sc) for (const [id, n] of Object.entries(dated)) u.sc[id] = (u.sc[id] || 0) + n;
    else {
      // Version 1.0 kept only a count: `base` when the season began, `last` when it looked last. The arcade says for the last three days which puzzles were solved on which day. If those reach back to before
      // this season, they hold all of it. Then whatever else is new since `last` belongs to the season before, such as a puzzle finished just after midnight. Otherwise nobody can tell, and the old count stands.
      u.sc = { ...dated }; const was = u.sn, now_ = dated[s.id] || 0, whole = f.puzzles >= (was?.last || 0) && (dayNo(now()) - dayNo(s.from) <= 2 || Object.keys(dated).some(id => id !== s.id)); delete u.sn;
      if (was) { const all = Math.max(f.puzzles, was.last), late = whole && was.id === season(s.from - 864e5, cfg('south')).id ? Math.max(0, all - was.last - now_) : 0; if (was.id !== s.id) u.sc[was.id] = Math.max(u.sc[was.id] || 0, was.last - was.base + late); else if (!whole) u.sc[s.id] = Math.max(now_, all - was.base); }
      else if (m.created >= s.from) u.sc[s.id] = Math.max(u.sc[s.id] || 0, f.puzzles);
    } // the first time, and coming from version 1.0
    for (const d of Object.keys(u.sk).sort().slice(0, -10)) if (!f.solved?.[d]) delete u.sk[d]; for (const id of Object.keys(u.sc).sort().slice(0, -4)) delete u.sc[id];
  }

  // Looks at everything the board knows about a member, and gives what is due.
  function check(m, { here = false, term = false } = {}) {
    if (!m || m.id === robot()) return []; const u = me(m.id), first = !store.get('u:' + m.id), quiet = first && m.created < since, got = [], t = now(), s = season(t, cfg('south')), last = season(s.from - 864e5, cfg('south')); u.name = m.name;
    const f = facts.about({ id: m.id, name: m.name, created: m.created, seen: u.seen, season: s, last, now: t }); u.unlisted = !!m.unlisted; for (const x of f.signed || []) { visit(u, x.at, x.term); u.seen = Math.max(u.seen, x.id); } if (here) visit(u, t, term); // one signed in for days is seen each day
    if (f.puzzles !== undefined) { solves(m, u, f, s); if (facts.on('puzzles')) for (const d of Object.keys(f.solved || {}).sort()) card(m.id, u, d, got); }
    const between = x => u.days.filter(d => d >= dayNo(x.from) && d < dayNo(x.to)).length, solvedIn = x => u.sc?.[x.id] || 0; Object.assign(f, { days: u.nd, nights: u.nights, calls: u.calls, seasonDays: between(s), seasonPuzzles: solvedIn(s), cards: Object.keys(u.cards).filter(c => BY.has(c)).length, sets: setsOf(u.cards).length }); const e = paused() ? [] : facts.explored({ id: m.id }, asked()); f.explored = e.length && e.every(x => x.done) ? 1 : 0;
    u.at = Object.fromEntries(['posts', 'threads', 'votes', 'files', 'art', 'videos', 'songs', 'days', 'nights', 'calls', 'years', 'explored', 'trivia', 'four', 'bounties', 'casino', 'puzzles', 'streak', 'sweep', 'cards', 'sets', 'seasonDays', 'seasonPosts', 'seasonPuzzles'].map(k => [k, f[k] || 0])); for (const b of current()) if ((f[b.of] || 0) >= b.need) give(m.id, u, b.id, { quiet, got });
    // What somebody finished in the last minutes of a season may only be seen in the next one.
    const before = { seasonDays: between(last), seasonPosts: f.lastPosts || 0, seasonPuzzles: solvedIn(last) }; for (const x of SEASONAL) { const id = `s:${last.id}:${x.id}`; if (before[x.of] >= x.need && !isOff(id) && (!x.add || facts.on(x.add))) give(m.id, u, id, { quiet, got }); }
    // Badges for what was done before the module came are there, and are not news. Their owner is told once how many there are.
    if (quiet) u.past = got.length; else u.news = [...u.news, ...got].slice(-30); save(m.id, u); if (got.length) tell(m.id, got, quiet); return got;
  }

  const shown = (u, id) => !u.hide && !!u.b[id] && !u.b[id].hide && !!def(id), titleOf = (u, open) => { const b = u.title && def(u.title); return b?.title && u.b[u.title] && (!open || shown(u, u.title)) ? b.title : ''; };
  const everyone = () => store.list('u:').map(([k, u]) => [Number(k.slice(2)), { ...fresh(), ...u }]), find = name => live().find(([, u]) => u.name.toLowerCase() === String(name ?? '').trim().toLowerCase());
  // Those who are members now, with their name and their wish not to be listed as they are at this moment.
  const live = () => { const l = facts.members?.(); if (!l) return everyone(); const m = new Map(l.map(x => [x.id, x])); return everyone().filter(([id]) => m.has(id)).map(([id, u]) => [id, { ...u, name: m.get(id).name, unlisted: !!m.get(id).unlisted }]); };
  const line = (id, x, extra) => { const b = def(id); return { id, name: b.name, how: b.how, group: b.group, tier: b.tier, icon: b.icon, title: b.title || '', at: x.at, why: x.why, ...extra }; }, order = u => (a, b) => (u.pins.includes(b) ? 1 : 0) - (u.pins.includes(a) ? 1 : 0) || u.b[b].at - u.b[a].at;
  const cardsOf = u => Object.keys(SETS).map(s => ({ id: s, name: SETS[s], cards: CARDS.filter(c => c.set === s).map(c => ({ id: c.id, n: u.cards[c.id] || 0, name: c.name, kind: KIND[c.r], r: c.r, line: u.cards[c.id] ? c.line : '' })) })), spares = u => Object.entries(u.cards).filter(([c]) => BY.has(c)).reduce((a, [, n]) => a + n - 1, 0);

  const api = {
    check, me, def, challenge, season: () => season(now(), cfg('south')),
    // Everything, for the member it belongs to.
    mine(uid) {
      const u = me(uid), held = Object.keys(u.b).filter(def).sort(order(u)), c = challenge(), all = live(), n = {}; for (const [, x] of all) for (const id of Object.keys(x.b)) if (shown(x, id)) n[id] = (n[id] || 0) + 1;
      return { name: u.name, title: u.title && titleOf(u) ? u.title : '', titleText: titleOf(u), hide: u.hide, showCards: u.showCards, badges: held.map(id => line(id, u.b[id], { hide: !!u.b[id].hide, pin: u.pins.includes(id), fresh: u.news.includes(id), others: Math.max(0, (n[id] || 0) - (shown(u, id) ? 1 : 0)) })), todo: current().filter(b => !u.b[b.id]).map(b => ({ id: b.id, name: b.name, how: b.how, group: b.group, tier: b.tier, icon: b.icon, need: b.need, have: Math.min(b.need, u.at?.[b.of] || 0) })),
        season: { name: api.season().name, ends: api.season().to }, challenge: { title: c.title, paused: paused(), places: paused() ? [] : facts.explored({ id: uid }, asked()) }, cards: { sets: cardsOf(u), have: Object.keys(u.cards).filter(x => BY.has(x)).length, of: CARDS.length, spares: spares(u), fresh: u.news.filter(x => x.startsWith('card:')).map(x => x.slice(5)), on: facts.on('puzzles') } };
    },
    fresh: uid => me(uid).news.filter(x => x.startsWith('card:') ? BY.has(x.slice(5)) : def(x)), past: uid => me(uid).past, seen(uid) { const u = me(uid); if (u.news.length || u.past) { u.news = []; u.past = 0; save(uid, u); } },
    // What the others may see.
    open(name) { const e = find(name); need(e, 'There is nobody of that name with trophies here.'); const u = e[1], l = Object.keys(u.b).filter(id => shown(u, id)).sort(order(u)); return { name: u.name, title: titleOf(u, true), hidden: u.hide, badges: l.map(id => line(id, u.b[id], { pin: u.pins.includes(id) })), cards: !u.hide && u.showCards ? { sets: cardsOf(u), have: Object.keys(u.cards).filter(x => BY.has(x)).length, of: CARDS.length } : null }; },
    count(uid) { const u = me(uid); return Object.keys(u.b).filter(id => shown(u, id)).length; }, title: uid => titleOf(me(uid), true),
    // Somebody who is not listed in the Registry is not listed here either. Their page is there for whoever knows the name.
    hall() { const all = new Map(live().filter(([, u]) => !u.unlisted)), top = [...all.values()].map(u => ({ n: u.name, title: titleOf(u, true), k: Object.keys(u.b).filter(id => shown(u, id)).length, cards: !u.hide && u.showCards ? Object.keys(u.cards).filter(x => BY.has(x)).length : null })).filter(x => x.k && x.n).sort((a, b) => b.k - a.k || a.n.localeCompare(b.n)); return { top: top.slice(0, 100), recent: store.get('feed', []).filter(x => all.has(x.u) && shown(all.get(x.u), x.b)).slice(-15).reverse().map(x => ({ n: all.get(x.u).name, ...line(x.b, all.get(x.u).b[x.b]) })) }; },
    show(uid, id, on) { const u = me(uid); need(u.b[id], 'You do not have that badge.'); if (on) delete u.b[id].hide; else u.b[id].hide = 1; save(uid, u); },
    pin(uid, id, on) { const u = me(uid); need(u.b[id], 'You do not have that badge.'); u.pins = u.pins.filter(x => x !== id && u.b[x]); if (on) { need(u.pins.length < 6, 'Six can go first. Take one of those back.'); u.pins.push(id); } save(uid, u); },
    wear(uid, id) { const u = me(uid); need(!id || u.b[id] && def(id)?.title, 'You have not earned that title.'); u.title = id || ''; save(uid, u); return { text: titleOf(u), seen: !id || shown(u, id) }; },
    prefs(uid, { hide, showCards }) { const u = me(uid); if (hide !== undefined) u.hide = !!hide; if (showCards !== undefined) u.showCards = !!showCards; save(uid, u); },
    // Three spare cards for one that is missing.
    swap(uid, ids) { const u = me(uid); need(Array.isArray(ids) && ids.length === 3, 'Choose three spare cards.'); const c = { ...u.cards }; for (const id of ids) { need(BY.has(id) && c[id] > 1, 'Those have to be spares, so that you keep one of each.'); c[id]--; } const miss = CARDS.filter(x => !c[x.id]); need(miss.length, 'You have them all.'); const x = draw(Math.random, miss); c[x.id] = 1; u.cards = c; save(uid, u); return { id: x.id, name: x.name, kind: KIND[x.r] }; },
    send(uid, id, name) { const u = me(uid), e = find(name), d = dayNo(now()); need(BY.has(id) && u.cards[id] > 1, 'You can give away a card you have two of.'); need(e, 'There is nobody of that name here.'); need(e[0] !== uid, 'That is you.'); need(u.gave?.d !== d || u.gave.n < 3, 'Three gifts a day is the most.'); const v = e[1]; u.cards[id]--; u.gave = { d, n: u.gave?.d === d ? u.gave.n + 1 : 1 }; v.cards[id] = (v.cards[id] || 0) + 1; v.news.push('card:' + id); v.news = v.news.slice(-30); save(uid, u); delete v.unlisted; save(e[0], v); return { to: e[0], name: v.name, card: BY.get(id).name }; },
    forget(uid) { store.set('feed', store.get('feed', []).filter(x => x.u !== uid)); },
    /* ---- the sysop's ---- */
    desk: () => ({ own: Object.entries(own()).map(([id, o]) => ({ id, ...o, held: everyone().filter(([, u]) => u.b[id]).map(([, u]) => u.name) })), off: [...off()], all: [...BADGES.map(b => ({ id: b.id, name: b.name, how: b.how, group: b.group })), ...SEASONAL.map(b => ({ id: 's:' + b.id, name: `Season's ${b.name}`, how: b.how, group: 'Seasons' })), ...Object.entries(others()).map(([id, b]) => ({ id, name: b.name, how: b.how, group: 'From other add-ons' }))], challenge: { ...challenge(), paused: paused(), waiting: challenge().places.filter(p => !facts.on(p)) }, blind: facts.blind() }),
    make({ id, name, how, icon, tier }) { const o = own(), clean = s => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim(); name = clean(name).slice(0, 40); how = clean(how).slice(0, 160); need(name, 'Give the badge a name.'); need(how, 'Say what it is for.'); if (id) need(Object.hasOwn(o, id), 'That badge is gone.'); else { need(Object.keys(o).length < 100, 'A hundred badges of your own is the most.'); do id = 'c:' + Math.random().toString(36).slice(2, 10); while (o[id]); } o[id] = { name, how, icon: /^[a-z]{2,8}$/.test(icon) ? icon : 'heart', tier: [1, 2, 3].includes(Number(tier)) ? Number(tier) : 1 }; store.set('own', o); return id; },
    drop(id) { const o = own(); need(Object.hasOwn(o, id), 'That badge is gone.'); delete o[id]; store.set('own', o); for (const [uid, u] of everyone()) if (u.b[id]) { delete u.b[id]; u.pins = u.pins.filter(x => x !== id); u.news = u.news.filter(x => x !== id); if (u.title === id) u.title = ''; save(uid, u); } },
    award(id, m, why) { need(Object.hasOwn(own(), id), 'Only a badge that you made can be given by hand.'); need(m, 'There is nobody of that name.'); need(m.id !== robot(), 'The assistant takes no awards.'); check(m); const u = me(m.id); u.name = m.name; need(!u.b[id], `${m.name} has that one already.`); const got = []; give(m.id, u, id, { got, why: String(why ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 160) || undefined }); u.news = [...u.news, ...got].slice(-30); save(m.id, u); tell(m.id, got); return m.name; },
    // A badge that another add-on gives. It comes with the event that the add-on tells, and may be told as often as it likes. The first telling makes the badge known, and a later one can put its words right.
    from(source, b, m) {
      const word = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n); if (!m || m.id === robot() || !/^[a-z][\w-]{0,39}$/i.test(String(source)) || !b || typeof b !== 'object' || !/^[a-z0-9][\w-]{0,39}$/i.test(String(b.id))) return false;
      const id = `m:${source}:${b.id}`, o = others(), x = { name: word(b.name, 40), how: word(b.how, 160), icon: /^[a-z]{2,8}$/.test(b.icon) ? b.icon : 'star', tier: [1, 2, 3].includes(Number(b.tier)) ? Number(b.tier) : 1, by: String(source) }; if (!x.name || !x.how) return false;
      if (JSON.stringify(o[id]) !== JSON.stringify(x)) { if (!o[id] && Object.keys(o).filter(k => k.startsWith(`m:${source}:`)).length >= 50) return false; o[id] = x; store.set('others', o); } if (off().has(id)) return false; // the sysop does not want it
      if (me(m.id).b[id]) return false; check(m); const u = me(m.id), got = []; u.name = m.name; if (!give(m.id, u, id, { got })) return false; u.news = [...u.news, ...got].slice(-30); save(m.id, u); tell(m.id, got); return true;
    },
    revoke(id, m) { need(Object.hasOwn(own(), id), 'Only a badge that you gave can be taken back.'); const u = m && me(m.id); need(u?.b[id], 'They do not have it.'); delete u.b[id]; u.pins = u.pins.filter(x => x !== id); u.news = u.news.filter(x => x !== id); if (u.title === id) u.title = ''; save(m.id, u); store.set('feed', store.get('feed', []).filter(x => x.u !== m.id || x.b !== id)); },
    turn(id, on) { need(DEF.has(id) || Object.hasOwn(others(), id) || SEASONAL.some(x => 's:' + x.id === id), 'There is no such badge.'); const o = off(); on ? o.delete(id) : o.add(id); store.set('off', [...o]); },
    setChallenge({ title, places }, known) { title = String(title ?? '').trim().slice(0, 80); places = [...new Set(Array.isArray(places) ? places.map(String) : [])].filter(p => known.includes(p)); need(title, 'Give the challenge a name.'); need(places.length > 1, 'Choose at least two parts of the board.'); places.push(...challenge().places.filter(p => !facts.on(p) && !places.includes(p))); store.set('challenge', { title, places }); },
  };
  return api;
}
