// Trivia night: one live quiz for everyone on the board, in the browser or over Telnet.
import crypto from 'node:crypto';
import { Trivia, builtIn, parseLine, MIXED } from './game.js';

let api, game; const where = new Set(), talk = []; let held = []; const talked = new Map();
const own = () => api.store.list('q:').map(([, q]) => q), hidden = () => new Set(api.store.get('hidden', [])); let pool = null;
const questions = () => { if (!pool) { const h = hidden(); pool = [...builtIn.filter(q => !h.has(q.id)), ...own()]; } return pool; };
const people = () => { const m = new Map(); for (const l of where) if (!l.closed && l.user) m.set(l.user.id, l.user.name); return m; };
const week = () => Math.floor((Date.now() / 864e5 + 3) / 7); // weeks begin on Monday
const hall = {
  opt: k => api.cfg(k), now: () => Date.now(), random: n => crypto.randomInt(n), here: uid => people().has(uid), people: () => [...people().keys()], pool: questions, recent: () => api.store.get('recent', []),
  remember(ids) { const set = new Set(ids); api.store.set('recent', [...this.recent().filter(x => !set.has(x)), ...ids].slice(-1000)); },
  record(list, n) { const w = week(); for (const p of list) { const s = { games: 0, wins: 0, right: 0, asked: 0, points: 0, best: 0, week: 0, weekPoints: 0, ...api.store.get('s:' + p.uid) }; if (s.week !== w) { s.week = w; s.weekPoints = 0; } s.name = p.name; s.games++; s.right += p.right; s.asked += n; s.points += p.score; s.weekPoints += p.score; s.best = Math.max(s.best, p.score); if (p.place === 1 && p.score && list.length > 1) s.wins++; api.store.set('s:' + p.uid, s); } },
};
const board = () => { const w = week(), all = api.store.list('s:').map(([, s]) => s); return { week: all.filter(s => s.week === w && s.weekPoints).sort((a, b) => b.weekPoints - a.weekPoints).slice(0, 8).map(s => ({ name: s.name, n: s.weekPoints })), ever: all.filter(s => s.games).sort((a, b) => b.wins - a.wins || b.points - a.points).slice(0, 8).map(s => ({ name: s.name, n: s.wins, right: Math.round(s.right / Math.max(1, s.asked) * 100) })) }; };
const view = uid => ({ s: game.state(uid), here: [...people().values()].sort() });
const push = () => { for (const uid of people().keys()) api.tell(uid, view(uid)); };
const speak = m => { talk.push(m); if (talk.length > 40) talk.shift(); for (const uid of people().keys()) api.tell(uid, { say: m }); };
function tick() { for (const l of where) if (l.closed) { where.delete(l); game.dirty = true; } const was = game.phase; game.tick(); if (was === 'ask' && game.phase !== 'ask') { const h = held; held = []; h.forEach(speak); } if (game.dirty) { game.dirty = false; push(); } }
const inside = l => api.need(where.has(l), 'Come back into the hall first.'), boss = l => api.need(l.can('OPERATOR'), 'Only operators can change the questions.'), play = fn => (l, a) => { inside(l); try { fn(l.user, a); } catch (e) { api.need(!e.trivia, e.message); throw e; } return view(l.user.id); };

/* ---------- the question of the day: one for everybody, answered once, for whoever is on when nobody else is ---------- */
const today = () => new Date().toLocaleDateString('en-CA'), yesterday = () => new Date(Date.now() - 864e5).toLocaleDateString('en-CA');
function todays() {
  let d = api.store.get('daily'); if (d?.day === today() && questions().some(q => q.id === d.id)) return d;
  const qs = questions(); if (!qs.length) return null; const asked = new Set(api.store.get('daily-asked', [])), fresh = qs.filter(q => !asked.has(q.id)), from = fresh.length ? fresh : qs;
  const q = from[crypto.randomInt(from.length)], order = [0, 1, 2, 3]; for (let i = 3; i > 0; i--) { const j = crypto.randomInt(i + 1); [order[i], order[j]] = [order[j], order[i]]; } // order[i] is which answer shows i-th; 0 is the right one
  d = { day: today(), id: q.id, order }; api.store.set('daily', d); api.store.set('daily-asked', [...asked, q.id].slice(-2000)); for (const [k] of api.store.list('dt:')) if (k < 'dt:' + new Date(Date.now() - 8 * 864e5).toLocaleDateString('en-CA')) api.store.del(k); return d;
}
function daily(l) {
  const d = todays(); if (!d) return null; const q = questions().find(x => x.id === d.id), mine = api.store.get('da:' + l.user.id), done = mine?.day === d.day, t = api.store.get('dt:' + d.day, { n: 0, right: 0 });
  return { day: d.day, cat: q.cat, q: q.q, a: d.order.map(i => q.a[i]), guest: l.user.status === 'guest', ...(done ? { pick: mine.pick, right: d.order.indexOf(0), note: q.note, ok: mine.ok, streak: mine.streak || 0 } : {}), n: t.n, pct: t.n ? Math.round(100 * t.right / t.n) : 0 };
}
function answerDaily(l, { i }) {
  api.need(l.user.status !== 'guest', 'Create an account to answer.'); const d = todays(); api.need(d, 'There is no question today.'); i = Number(i); api.need(Number.isInteger(i) && i >= 0 && i < 4, 'Pick A, B, C or D.');
  const was = api.store.get('da:' + l.user.id) || {}; api.need(was.day !== d.day, 'You have answered today\'s question. Come back tomorrow.');
  const ok = d.order[i] === 0, streak = ok ? (was.ok && was.day === yesterday() ? (was.streak || 0) + 1 : 1) : 0, t = api.store.get('dt:' + d.day, { n: 0, right: 0 });
  api.store.set('da:' + l.user.id, { day: d.day, pick: i, ok, streak, best: Math.max(was.best || 0, streak), name: l.user.name }); api.store.set('dt:' + d.day, { n: t.n + 1, right: t.right + (ok ? 1 : 0) }); return daily(l);
}

const rpc = {
  daily, 'daily.answer': answerDaily,
  enter(l) { where.add(l); l.at('Trivia'); game.dirty = true; return { ...view(l.user.id), talk, board: board(), total: questions().length, boss: l.can('OPERATOR'), flags: l.can('OPERATOR') ? Object.keys(api.store.get('flags', {})).length : 0 }; },
  leave(l) { where.delete(l); game.dirty = true; return null; }, board,
  start: play(u => game.start(u)), vote: play((u, a) => game.vote(u, a.i)), answer: play((u, a) => game.answer(u, a.i, a.n)),
  say(l, { text }) { inside(l); api.need(l.can('CHAT'), 'You need the CHAT key to speak here.'); text = api.str(text, 200); if (!text) return null; const t = Date.now(), times = (talked.get(l.user.id) || []).filter(x => t - x < 10000); api.need(times.length < 6, 'Slow down a little.'); times.push(t); talked.set(l.user.id, times); const m = { name: l.user.name, text, at: t }; if (game.phase === 'ask') { held.push(m); return { held: true }; } speak(m); return null; }, // talk waits while a question is open, so nobody can give it away
  flag(l, { id, why }) { inside(l); api.need(l.can('CHAT'), 'You need the CHAT key to report a question.'); const q = questions().find(x => x.id === id); api.need(q, 'That question is gone.'); const f = api.store.get('flags', {}), list = f[id] || []; if (!list.some(x => x.who === l.user.name) && list.length < 10 && Object.keys(f).length < 200) { f[id] = [...list, { who: l.user.name, why: api.str(why, 200) }]; api.store.set('flags', f); } return null; },
  list(l, { q = '' }) { boss(l); q = api.str(q, 60).toLowerCase(); const h = hidden(), f = api.store.get('flags', {}), all = [...own().map(x => ({ ...x, own: true })), ...builtIn.map(x => ({ ...x, hidden: h.has(x.id) }))].map(x => ({ ...x, flags: f[x.id] || null })), hit = all.filter(x => !q || `${x.cat} ${x.q} ${x.a.join(' ')}`.toLowerCase().includes(q)).sort((a, b) => !!b.flags - !!a.flags || !!b.own - !!a.own); return { rows: hit.slice(0, 60), found: hit.length, total: all.length - h.size, own: own().length, cats: [...new Set(all.map(x => x.cat))].sort() }; },
  add(l, { cat, text }) {
    boss(l); cat = api.str(cat, 30); api.need(cat && cat.toLowerCase() !== MIXED.toLowerCase(), 'Give the questions a subject.'); const same = questions().find(q => q.cat.toLowerCase() === cat.toLowerCase()); if (same) cat = same.cat; const lines = String(text || '').slice(0, 200000).split(/\r?\n/).map(x => x.trim()).filter(Boolean), bad = [], have = new Set([...builtIn, ...own()].map(q => q.id)); let added = 0; api.need(lines.length, 'Type at least one question.'); api.need(own().length + lines.length <= 5000, 'The board can hold 5,000 questions of its own.');
    lines.forEach((ln, i) => { const q = parseLine(cat, ln.split('|').map(x => api.str(x, 240)).join('|')); if (!q) bad.push(`Line ${i + 1} needs a question, a right answer and three different wrong ones.`); else if (have.has(q.id)) bad.push(`Line ${i + 1} is already in the list.`); else { have.add(q.id); api.store.set('q:' + q.id, q); added++; } }); pool = null; return { added, bad: bad.slice(0, 12), more: Math.max(0, bad.length - 12) };
  },
  remove(l, { id }) { boss(l); if (api.store.get('q:' + id)) api.store.del('q:' + id); else { api.need(builtIn.some(q => q.id === id), 'That question is gone.'); api.store.set('hidden', [...hidden().add(id)]); } rpc.settle(l, { id }); pool = null; return null; },
  restore(l, { id }) { boss(l); const h = hidden(); h.delete(id); api.store.set('hidden', [...h]); pool = null; return null; },
  settle(l, { id }) { boss(l); const f = api.store.get('flags', {}); delete f[id]; api.store.set('flags', f); return null; },
};

/* ---------- over Telnet, or in the browser's terminal ---------- */
async function askDaily(l, t, ui) {
  const L = 'ABCD', show = d => { if (d.pick === undefined) return; t.say(d.ok ? `|10Right!${d.streak > 1 ? ` That is ${d.streak} days in a row.` : ''}` : `|12No. |07It was |15${ui.safe(d.a[d.right])}|07.`); if (d.note) t.say('|07' + ui.safe(d.note)); t.say(`|08${d.pct}% of ${d.n} ${d.n === 1 ? 'person' : 'people'} got it right. A new one comes tomorrow.`); };
  let d = daily(l); if (!d) return t.say('|07There is no question today.'); t.say(); t.say(`|03Question of the day  |08${ui.safe(d.cat)}`); for (const x of ui.wrap(ui.safe(d.q), Math.min(74, t.cols - 1))) t.say('|15' + x); d.a.forEach((a, i) => t.say(`  |14${L[i]} |07${ui.safe(a)}`));
  if (d.pick !== undefined) return show(d); if (d.guest) return t.say('|07Create an account to answer.');
  const k = (await t.line('|03Your answer (A to D, or Enter to skip): ')).trim().toUpperCase(); if (!L.includes(k) || !k) return; d = answerDaily(l, { i: L.indexOf(k) }); t.sound(d.ok ? 'win' : 'no'); show(d);
}
async function terminal(l, t, ui) {
  const L = 'ABCD', say = s => t.notify(s), first = rpc.enter(l); let d = first.s, key = '';
  const hear = x => {
    if (x.say) { if (x.say.name !== l.user.name) say(`|11${ui.safe(x.say.name)}|07: ${ui.safe(x.say.text)}`); return; } if (!x.s) return; d = x.s; const k = `${d.phase}${d.n}`; if (k === key) return; key = k; const me = d.players.find(p => p.me);
    if (d.phase === 'lobby') say('|07The hall is quiet. Type |14S|07 to start a game.'); if (d.phase === 'vote') { t.sound('go'); say('|11A game is starting. Vote for the subject:'); d.vote.options.forEach((o, i) => say(`  |14${i + 1} |07${ui.safe(o.name)}`)); }
    if (d.phase === 'ask') { t.sound('turn'); say(''); say(`|03Question ${d.n} of ${d.of}  |08${ui.safe(d.ask.cat)}${d.double ? '  |14Double points!' : ''}`); for (const x of ui.wrap(ui.safe(d.ask.q), Math.min(74, t.cols - 1))) say('|15' + x); d.ask.a.forEach((a, i) => say(`  |14${L[i]} |07${ui.safe(a)}`)); }
    if (d.phase === 'show') { const ok = me?.right; t.sound(ok ? 'win' : me?.right === false ? 'no' : 'push'); say(`${ok ? `|10Right! ${me.gain} points.` : me?.right === false ? '|12No.' : '|08Time.'} |07The answer was |15${ui.safe(d.ask.a[d.ask.right])}|07.${d.ask.note ? ' ' + ui.safe(d.ask.note) : ''}`); say('|08' + d.players.slice(0, 5).map((p, i) => `${i + 1}. ${ui.safe(p.name)} ${p.score}`).join('   ')); }
    if (d.phase === 'final') { const w = d.final.filter(p => p.place === 1), won = w.some(p => p.me); t.sound(won ? 'big' : 'sweep'); say(`|14${w.map(p => ui.safe(p.name)).join(' and ')} ${w.length > 1 ? 'tie' : 'wins'} with ${w[0]?.score.toLocaleString('en')} points!`); d.final.slice(0, 8).forEach(p => say(`  |14${ui.pad(p.place, 3)}|15${ui.pad(ui.safe(p.name), 25)}|07${ui.pad(p.score, 7, true)}  |08${p.right} right`)); }
  };
  l.onModule = ({ id, d: x }) => { if (id === 'trivia') hear(x); };
  try {
    t.cls(); t.rule('Trivia'); t.say(`|07${api.cfg('rounds')} questions, everyone at once. Quick right answers score more. |08(${first.total} questions on file)`); t.say('|07Type |14S|07 to start, |14A B C D|07 to answer, |14T|07 for the top scores, |14Q|07 for the question of the day, |14X|07 to leave. Anything longer is talk.'); hear({ s: d });
    for (;;) {
      const s = (await t.line('|03Trivia|08> ', { max: 200 })).trim(), k = s.toUpperCase(); if (!s) continue; try {
        if (k === 'X') return; if (k === 'Q') await askDaily(l, t, ui); else if (k === 'S') rpc.start(l); else if (k === 'T') { const b = board(); t.say('|03This week'); b.week.forEach((p, i) => t.say(`  |14${ui.pad(i + 1, 3)}|15${ui.pad(ui.safe(p.name), 25)}|07${p.n}`)); if (!b.week.length) t.say('|07  Nobody yet.'); t.say('|03Games won'); b.ever.forEach((p, i) => t.say(`  |14${ui.pad(i + 1, 3)}|15${ui.pad(ui.safe(p.name), 25)}|07${ui.pad(p.n, 5)}|08${p.right}% right`)); }
        else if (d.phase === 'vote' && /^[1-4]$/.test(k)) { rpc.vote(l, { i: k - 1 }); t.say('|07Vote counted.'); } else if (/^[A-D]$/.test(k)) { rpc.answer(l, { i: L.indexOf(k) }); t.say(`|07${k} it is.`); } else if (s.length > 1) { const r = rpc.say(l, { text: s }); t.say(r?.held ? '|08They will see that after the question.' : `|15${ui.safe(l.user.name)}|07: ${ui.safe(s)}`); } else t.say('|07Type S, A to D, T or X.');
      } catch (e) { if (!e.code) throw e; t.say(`|12${ui.safe(e.message)}`); }
    }
  } finally { rpc.leave(l); }
}
export default { clears: true, guest: true, name: 'Trivia', version: '1.0', descr: 'A live quiz for everyone who is here. Quick answers score more.', web: 'client.js', style: 'trivia.css', rpc, terminal,
  // What each player has earned altogether, for bounties.
  scores: () => ({ unit: 'points', rows: api.store.list('s:').map(([k, s]) => [Number(k.slice(2)), s.points]) }),
  home: l => api.cfg('daily') ? daily(l) : null,
  config: { daily: [true, 'Show a question of the day on the main menu page'], rounds: [10, 'Questions in a game', { min: 3, max: 50, hint: 'A subject can be voted for once it has this many questions.' }], ask: [16, 'Seconds to answer', { min: 5, max: 120 }], vote: [15, 'Seconds to vote for a subject', { min: 5, max: 120 }], show: [6, 'Seconds the answer stays up', { min: 2, max: 60 }] },
  init(a) { api = a; api.personal('s:', 'da:'); game = new Trivia(hall); api.menuItem({ keys: 'TQ', label: 'Trivia', descr: 'A live quiz for everyone who is here' }); api.every(150, tick); } };
