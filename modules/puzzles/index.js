// The Daily Puzzle Arcade, a part of Longline BBS. This file joins the arcade to the board; arcade.js has the rules, and games/ the puzzles.
import { arcade, shift } from './arcade.js';
import { GAMES } from './games/index.js';
import { hub } from './hub.js';
import { terminal } from './terminal.js';
import { No } from './util.js';
let api, ark;
const guest = l => l.can('GUEST') && !l.can('SYSOP'), sysop = l => l.can('SYSOP'), who = l => ({ id: l.user.id, name: l.user.name, ranked: !guest(l) && l.user.id !== api.assistant?.() });
const kind = fn => (...a) => { try { return fn(...a); } catch (e) { if (e instanceof No) api.need(false, e.message); throw e; } }; // a refused move is shown to the player, and is not a fault
function act(l, { id, day, a, key }, how) { const w = who(l), r = ark.act(w, id, a, { day, how, ranked: w.ranked, pay: api.cfg('reward') }); if (r.paid) api.award(l.user.id, r.paid); api.tell(l.user.id, { changed: id, key: key ? String(key).slice(0, 40) : undefined }); if (r.v.end) api.broadcast({ scores: true }); return r; }
const boss = l => api.need(sysop(l), 'Only the sysop can do that.'), replace = (l, day, id) => { boss(l); ark.replace(day, id); api.broadcast({ replaced: id }); };
const list = l => { ark.known(l.user.id, who(l).ranked); return listed(l); }, listed = l => ({ ...ark.list(l.user.id), sysop: sysop(l), guest: guest(l) }), summary = l => { const d = ark.list(l.user.id), done = d.games.filter(g => g.state === 'won').length; return { done, of: d.games.length, going: d.games.filter(g => g.state === 'going').length, streak: d.me.streak, next: d.games.find(g => g.state === 'going') || d.games.find(g => g.state === 'new'), games: d.games.map(g => ({ name: g.name, state: g.state })) }; };
const pairs = (what, ok) => v => { const bad = String(v).split('\n').map(s => s.trim()).filter(Boolean).find(s => !ok(s)); return bad ? `${what} This line is not right: ${bad.slice(0, 60)}` : ''; };
export default {
  api: 1, name: 'Daily Puzzle Arcade', version: '1.0.2', descr: 'Twelve small puzzles, new every day, and the same for everybody.', web: 'client.js', style: 'puzzles.css', guest: true,
  config: {
    reward: [10, 'Credits for each puzzle solved', { min: 0, max: 10000, hint: 'Once for each puzzle and day. 0 gives none. Guests get none.' }],
    ...Object.fromEntries(GAMES.map(g => ['game_' + g.id, [true, g.name, { hint: g.about }]])),
    own_words: ['', 'Words of your own', { type: 'lines', hint: 'One a line, as WORD | clue, from 4 to 9 letters. They join the ones in the crossword and the scramble, from the next day that has not been looked at.', check: pairs('Write each line as WORD | clue, with 4 to 9 letters.', s => /^[a-z]{4,9}\s*\|\s*\S/i.test(s)) }],
    own_riddles: ['', 'Riddles of your own', { type: 'lines', hint: 'One a line, as question | answer, another answer. The first answer is the one that is shown.', check: pairs('Write each line as question | answer.', s => /^[^|]+\|\s*[^|\s][^|]*$/.test(s)) }],
  },
  init(a) {
    api = a; api.personal('u:'); ark = arcade({ store: api.store, cfg: k => api.cfg(k), solved: x => { const base = { source: 'puzzles', user: x.who.id, name: x.who.name, at: Date.now(), audience: x.listed && x.ranked ? 'public' : 'private', guest: !x.ranked }; hub().emit('event', { ...base, id: `puzzles:${x.day}:${x.game.id}:${x.who.id}`, kind: 'puzzle-solved', day: x.day, game: x.game.id, title: x.game.name, points: x.points, streak: x.streak }); if (x.all) hub().emit('event', { ...base, id: `puzzles:${x.day}:all:${x.who.id}`, kind: 'puzzles-all', day: x.day, title: 'Every puzzle of the day' }); } });
    api.onRemoved(uid => ark.forget(uid)); api.menuItem({ keys: 'PZDQ', label: 'Daily Puzzle Arcade', descr: 'Twelve small puzzles, new every day' });
    let day = ark.today(); api.every(5000, () => { if (ark.today() !== day) { day = ark.today(); api.broadcast({ day }); } });
  },
  rpc: Object.fromEntries(Object.entries({
    list, open: (l, { id, day }) => ark.open(l.user.id, id, day), act: (l, d) => act(l, d, 'web'),
    scores(l, { yesterday }) { const d = yesterday ? shift(ark.today(), -1) : ark.today(); return { ...ark.scores(d), streaks: ark.streaks(), shared: ark.shared(d), answers: yesterday ? ark.answers(d) : null, answersIn: yesterday ? ark.answersIn(d) : 0 }; },
    share(l, { id, day }) { api.need(who(l).ranked, 'Create an account to show your results to others.'); const t = ark.share(l.user, String(id), day ? String(day) : undefined); api.broadcast({ scores: true }); return t; },
    text: (l, { id, day }) => ark.shareText(l.user.id, String(id), day ? String(day) : undefined),
    prefs(l, { streaks, listed }) { ark.prefs(l.user.id, { streaks, listed }); api.broadcast({ scores: true }); return list(l); },
    queue(l, { day }) { boss(l); return ark.queue(day || ark.today()); }, replace(l, { day, id }) { replace(l, day, id); return ark.queue(day); },
  }).map(([k, f]) => [k, kind(f)])),
  terminal: (l, t, ui) => (ark.known(l.user.id, who(l).ranked), terminal(l, t, ui, { ark, act, isSysop: sysop, who, replace })),
  playing: l => { const s = summary(l), u = ark.me(l.user.id); return u.name ? { text: s.done === s.of ? 'All of today\'s puzzles solved' : `${s.done} of ${s.of} solved today${s.streak ? `, ${s.streak} day${s.streak === 1 ? '' : 's'} in a row` : ''}` } : null; },
  home: l => summary(l), greet: l => { const s = summary(l); return s.done === s.of ? null : s.done ? `|07You have solved ${s.done} of today's ${s.of} puzzles.` : `|07There are ${s.of} new puzzles today.`; },
  scores: () => ({ unit: 'points', rows: api.store.list('u:').map(([k, u]) => [Number(k.slice(2)), u.pts || 0]) }),
  news: (user, since) => { const d = ark.today(), s = ark.scores(shift(d, -1)), o = []; if (s.total[0]) o.push([`${s.total[0].n} did best yesterday, with ${s.total[0].p} points`, 'module/puzzles']); o.push([`Today's ${ark.games().length} puzzles are waiting`, 'module/puzzles']); return { title: 'Daily Puzzle Arcade', items: o }; },
  stats: () => { const r = api.store.get('r:' + ark.today(), {}), l = Object.values(r).flatMap(x => Object.entries(x)); return [['Puzzles finished today', l.length], ['People who played today', new Set(l.map(x => x[0])).size]]; },
  hourly: () => ark.tidy(),
};
