// The arcade: which puzzles a day has, who has done what, points, streaks and rankings. It knows nothing of screens.
// `store` keeps values by name, `now()` tells the time, and `cfg(name)` reads a setting. Tests hand in their own.
import { GAMES } from './games/index.js';
import { need, rng, shuffle } from './util.js';

export const BY = new Map(GAMES.map(g => [g.id, g])), GRACE = 15 * 60000, AHEAD = 14, KEEP = 8;
const two = n => String(n).padStart(2, '0');
export const dayOf = t => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
const split = day => day.split('-').map(Number), number = day => { const [y, m, d] = split(day); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
export const shift = (day, n) => { const d = new Date((number(day) + n) * 864e5); return `${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())}`; };
export const begins = day => { const [y, m, d] = split(day); return new Date(y, m - 1, d).getTime(); }; // midnight by the board's clock, also where the clocks change

export function arcade({ store, now = Date.now, cfg = () => true, solved = () => {}, seed }) {
  const secret = seed ?? store.get('seed') ?? (() => { const s = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2); store.set('seed', s); return s; })();
  const today = () => dayOf(now()), games = () => GAMES.filter(g => cfg('game_' + g.id)), game = id => { const g = BY.get(String(id)); need(g, 'There is no such puzzle.'); return g; };
  const own = (k, fn) => String(cfg(k) || '').split('\n').map(x => x.split('|').map(s => s.trim())).filter(x => x.length === 2 && x[0] && x[1]).map(fn).filter(Boolean);
  const words = () => own('own_words', ([w, c]) => /^[a-z]{4,9}$/i.test(w) && { w: w.toUpperCase(), c }), riddles = () => own('own_riddles', ([q, a]) => { const l = a.split(',').map(s => s.trim()).filter(Boolean); return l.length && { q, a: l }; });

  /* ---- the puzzles of a day. One is made the first time it is wanted, and then kept, so that nothing changes it under anybody ---- */
  function puzzle(day, g) {
    const all = store.get('p:' + day, {}); if (all[g.id]) return all[g.id].p; const v = store.get('swaps', {})[`${day}:${g.id}`] || 0, n = number(day), orders = new Map();
    const c = { words: words(), riddles: riddles(), weekday: (n + 3) % 7, order: len => { if (!orders.has(len)) orders.set(len, shuffle(rng(`${secret}:${g.id}:order`), Array.from({ length: len }, (_, i) => i))); return orders.get(len); }, from: (len, step = 1) => (n * step + v * (step * 37 + 1)) % len, nth: len => c.order(len)[c.from(len)] };
    all[g.id] = { p: g.make(rng(`${secret}:${day}:${g.id}:${v}`), c) }; store.set('p:' + day, all); return all[g.id].p;
  }

  /* ---- a member ---- */
  const fresh = () => ({ name: '', n: 0, pts: 0, streak: 0, best: 0, last: '', streaks: true, listed: true, days: {}, paid: {}, got: {} }), me = uid => ({ ...fresh(), ...store.get('u:' + uid) });
  const save = (uid, u) => { for (const k of ['days', 'paid', 'got']) for (const d of Object.keys(u[k])) if (number(d) < number(today()) - 2) delete u[k][d]; store.set('u:' + uid, u); };
  // A day solved, for the count of days in a row. Just after midnight the new day may be solved before the old one is finished, so the run that
  // seemed to end is kept in `was`, and joined on again when the day between is filled in.
  function solvedOn(u, d) {
    if (u.last && shift(u.last, 1 - u.streak) <= d && d <= u.last) return; // it is part of the run already
    if (d > u.last) { if (u.last === shift(d, -1)) u.streak++; else { u.was = u.last ? { last: u.last, n: u.streak } : null; u.streak = 1; } u.last = d; }
    else if (shift(u.last, -u.streak) === d) { u.streak += 1 + (u.was?.last === shift(d, -1) ? u.was.n : 0); u.was = null; }
    u.best = Math.max(u.best, u.streak);
  }
  const runs = u => u.last === today() || u.last === shift(today(), -1) ? u.streak : 0;
  // Which day a move belongs to. Somebody who began before midnight has a quarter of an hour to finish.
  function dayFor(u, id, day) { const t = today(); if (!day || day === t) return t; need(day === shift(t, -1) && now() - begins(t) < GRACE && u.days[day]?.[id] && !u.days[day][id].end, 'That puzzle closed at midnight. There is a new one today.'); return day; }
  // How it went, in a few words, for the end of the puzzle, for copying and for the others. A puzzle can be lost by giving up, and some in no other way.
  const pts = (g, p, s) => !s.end ? 0 : s.end === 'won' || g.id === 'geography' ? g.points(p, s) : 0, gaveUp = (g, s) => s.end === 'lost' && (s.gave ?? !g.fell?.(s)), told = (g, p, s) => { if (!gaveUp(g, s)) return g.share(p, s); const n = pts(g, p, s); return n ? `gave up, with ${n} points` : 'gave up'; };
  const look = (g, p, s) => ({ ...g.view(p, s), end: s.end || '', points: pts(g, p, s), share: s.end ? told(g, p, s) : '', begun: !!s.begun });
  const state = (u, day, g, p) => u.days[day]?.[g.id] || g.start(p);

  const answersAt = day => begins(shift(day, 1)) + GRACE; // not before the last person can have finished
  const finished = (uid, id, day) => { const s = /^\d{4}-\d\d-\d\d$/.test(day) && me(uid).days[day]?.[id]; need(s?.end, 'Finish it first.'); return s; };
  // Version 1.0 did not mark the profiles of guests. What they finished says which they are.
  if (store.get('v', 1) < 2) { const g = new Map(); for (const [, r] of store.list('r:')) for (const l of Object.values(r)) for (const [id, x] of Object.entries(l)) g.set(id, !!x.guest); for (const [id, is] of g) { const u = store.get('u:' + id); if (u && is) store.set('u:' + id, { ...u, guest: true }); } store.set('v', 2); }

  const api = {
    today, puzzle, me, runs, games, closes: () => begins(shift(today(), 1)),
    list(uid) { const u = me(uid), d = today(), r = store.get('r:' + d, {}), done = u.days[d] || {}; return { day: d, closes: api.closes(), now: now(), games: games().map(g => { const s = done[g.id], p = s?.end && puzzle(d, g); return { id: g.id, name: g.name, about: g.about, state: !s ? 'new' : s.end || 'going', points: s?.end ? look(g, p, s).points : 0, solved: Object.values(r[g.id] || {}).filter(x => x.won).length }; }), me: { n: u.n, pts: u.pts, streak: u.streaks ? runs(u) : null, best: u.streaks ? u.best : null, streaks: u.streaks, listed: u.listed } }; },
    open(uid, id, day) { const g = game(id); need(games().includes(g), 'That puzzle is not on today.'); const u = me(uid), d = dayFor(u, g.id, day), p = puzzle(d, g); return { id: g.id, day: d, name: g.name, about: g.about, how: g.how, v: look(g, p, state(u, d, g, p)) }; },
    act(who, id, a, { day, how = 'web', ranked = true, pay = 0 } = {}) {
      const g = game(id), u = me(who.id); need(games().includes(g), 'That puzzle is not on today.'); const d = dayFor(u, g.id, day), p = puzzle(d, g), s = structuredClone(state(u, d, g, p)); need(!s.end, 'You have finished that one.'); let say;
      if (a?.k === 'giveup') { s.end = 'lost'; s.gave = true; say = `The answer: ${g.answer(p)}`; } else say = g.act(p, s, a && typeof a === 'object' ? a : {}, { now: now(), how }) || '';
      s.begun = true; u.name = who.name; u.guest = !ranked; (u.days[d] ??= {})[g.id] = s; let paid = 0;
      if (s.end) {
        const won_ = pts(g, p, s), old = u.got[d]?.[g.id] ?? (u.paid[d]?.includes(g.id) ? 100 : 0), first = !(u.paid[d] ??= []).includes(g.id), won = s.end === 'won', r = store.get('r:' + d, {}); (r[g.id] ??= {})[who.id] = { n: who.name, p: won_, won, ...(ranked ? {} : { guest: true }), ...(g.speed?.(p, s) || {}) }; store.set('r:' + d, r);
        if (won_ > old) { u.pts += won_ - old; (u.got[d] ??= {})[g.id] = won_; } // points count once, also where a puzzle was replaced; credits, solves and days in a row need a win
        if (won && first) { u.paid[d].push(g.id); u.n++; solvedOn(u, d); if (ranked) paid = pay; }
        save(who.id, u); if (won && first) solved({ who, game: g, day: d, points: won_, paid, streak: u.streak, all: games().every(x => u.paid[d].includes(x.id)), listed: u.listed, ranked });
      } else save(who.id, u);
      return { say, paid, v: look(g, p, s), day: d };
    },
    // Rankings. The same points share a place. Speed is ranked by itself, for browsers and terminals apart.
    scores(day) {
      const r = store.get('r:' + day, {}), hidden = new Map(), shown = (id, x) => { if (x.guest) return false; if (!hidden.has(id)) hidden.set(id, !me(id).listed); return !hidden.get(id); }, place = (l, by) => { l.sort((a, b) => b[by] - a[by] || a.n.localeCompare(b.n)); l.forEach((x, i) => { x.place = i && l[i - 1][by] === x[by] ? l[i - 1].place : i + 1; }); return l; }, total = {};
      for (const [g, l] of Object.entries(r)) if (BY.has(g)) for (const [id, x] of Object.entries(l)) if (shown(id, x) && x.p) { const t = total[id] ??= { n: x.n, p: 0, k: 0 }; t.p += x.p; if (x.won) t.k++; }
      const speed = w => place(Object.entries(r.typing || {}).filter(([id, x]) => x.where === w && x.won && shown(id, x)).map(([, x]) => ({ n: x.n, p: x.wpm })), 'p');
      return { day, total: place(Object.values(total), 'p').slice(0, 20), games: GAMES.filter(g => r[g.id]).map(g => ({ id: g.id, name: g.name, top: place(Object.entries(r[g.id]).filter(([id, x]) => x.p && shown(id, x)).map(([, x]) => ({ n: x.n, p: x.p })), 'p').slice(0, 10) })).filter(g => g.top.length), speed: { web: speed('web').slice(0, 10), terminal: speed('terminal').slice(0, 10) } };
    },
    streaks: () => store.list('u:').map(([, u]) => u).filter(u => u.streaks && u.listed && !u.guest && runs(u) > 1).map(u => ({ n: u.name, p: runs(u) })).sort((a, b) => b.p - a.p || a.n.localeCompare(b.n)).slice(0, 10),
    // Somebody who came as a guest and has created an account since is ranked from then on.
    known(uid, ranked) { const u = me(uid); if (u.guest && ranked) { u.guest = false; save(uid, u); } },
    answersIn: day => Math.max(0, answersAt(day) - now()),
    answers: day => { if (api.answersIn(day)) return null; const all = store.get('p:' + day, {}); return GAMES.filter(g => all[g.id] && g.id !== 'typing').map(g => ({ id: g.id, name: g.name, answer: g.answer(all[g.id].p), ask: all[g.id].p.q && typeof all[g.id].p.q === 'string' ? all[g.id].p.q : all[g.id].p.c && typeof all[g.id].p.c === 'string' ? all[g.id].p.c : all[g.id].p.m && typeof all[g.id].p.m === 'string' ? all[g.id].p.m : '' })); },
    prefs(uid, { streaks, listed }) { const u = me(uid); if (streaks !== undefined) u.streaks = !!streaks; if (listed !== undefined) u.listed = !!listed; save(uid, u); if (!u.listed) for (const d of [today(), shift(today(), -1)]) api.unshare(uid, d); return u; },
    shareText(uid, id, day = today()) { const g = game(id), s = finished(uid, g.id, day); return `${g.name}, ${day}: ${told(g, puzzle(day, g), s)}`; },
    share(who, id, d = today()) { const t = api.shareText(who.id, id, d), l = store.get('s:' + d, []); need(me(who.id).listed, 'You are hidden from the rankings. Turn that off first, and then share.'); need(!l.some(x => x.u === who.id && x.g === id), 'You have shared that one.'); l.push({ u: who.id, n: who.name, g: id, name: BY.get(id).name, t: t.slice(t.indexOf(': ') + 2), at: now() }); store.set('s:' + d, l.slice(-200)); return t; },
    unshare(uid, d) { const l = store.get('s:' + d, []); if (l.some(x => x.u === uid)) store.set('s:' + d, l.filter(x => x.u !== uid)); },
    shared: d => store.get('s:' + d, []).map(({ u, ...x }) => { const s = me(u).days[d]?.[x.g]; return s?.end && BY.has(x.g) ? { ...x, t: told(BY.get(x.g), puzzle(d, BY.get(x.g)), s) } : x; }).reverse(),
    forget(uid) { for (const [k, r] of store.list('r:')) { let hit = false; for (const l of Object.values(r)) if (l[uid]) { delete l[uid]; hit = true; } if (hit) store.set(k, r); } for (const [k] of store.list('s:')) api.unshare(uid, k.slice(2)); },
    /* ---- for the sysop ---- */
    queue(day) { const t = today(); need(/^\d{4}-\d\d-\d\d$/.test(day || '') && number(day) >= number(t) && number(day) <= number(t) + AHEAD, `Choose a day from today to ${AHEAD} days ahead.`); const r = store.get('r:' + day, {}); return { day, today: t, games: games().map(g => { const p = puzzle(day, g), v = look(g, p, g.start(p)); return { id: g.id, name: g.name, answer: g.answer(p), ask: g.id === 'riddle' ? p.q : g.id === 'scramble' ? `${p.m}: ${p.c}` : g.id === 'numbers' ? `${p.n.join(', ')} to make ${p.target}` : g.id === 'wordsearch' ? p.t : g.id === 'logic' ? p.clues.join(' ') : g.id === 'geography' ? p.q.map(q => q.q).join(' ') : g.id === 'crossword' ? p.words.map(e => `${e.w}: ${e.c}`).join('. ') : v.t || '', done: Object.keys(r[g.id] || {}).length }; }) }; },
    replace(day, id) {
      const g = game(id); api.queue(day); const sw = store.get('swaps', {}), k = `${day}:${g.id}`, all = store.get('p:' + day, {}), was = JSON.stringify(all[g.id]?.p); let tries = 0; do { sw[k] = (sw[k] || 0) + 1; store.set('swaps', sw); delete all[g.id]; store.set('p:' + day, all); } while (JSON.stringify(puzzle(day, g)) === was && ++tries < 20);
      const r = store.get('r:' + day, {}); if (r[g.id]) { delete r[g.id]; store.set('r:' + day, r); } const s = store.get('s:' + day, []); if (s.length) store.set('s:' + day, s.filter(x => x.g !== g.id)); for (const [key, u] of store.list('u:')) if (u.days[day]?.[g.id]) { delete u.days[day][g.id]; store.set(key, u); }
    },
    tidy() { const old = number(today()) - KEEP; for (const p of ['p:', 'r:', 's:']) for (const [k] of store.list(p)) if (number(k.slice(2)) < old) store.del(k); const sw = store.get('swaps', {}), keep = Object.fromEntries(Object.entries(sw).filter(([k]) => number(k.slice(0, 10)) >= old)); if (Object.keys(keep).length !== Object.keys(sw).length) store.set('swaps', keep); },
  };
  return api;
}
