// The arcade in a terminal.
import { BY, shift } from './arcade.js';
import { No } from './util.js';
const STATE = { new: '|08  -   ', going: '|14begun ', won: '|10', lost: '|08missed' };
const left = ms => { const m = Math.max(0, Math.ceil(ms / 60000)); return m < 60 ? `${m} minute${m === 1 ? '' : 's'}` : `${Math.floor(m / 60)} hour${m >= 120 ? 's' : ''} and ${m % 60} minutes`; };
export async function terminal(l, t, ui, { ark, act, isSysop, who, replace }) {
  const say = s => t.say(s), oops = e => { if (!(e instanceof No) && !e.code) throw e; say(`|12${ui.safe(e.message)}`); };
  async function play(id) {
    const g = BY.get(id), x = g.text; let o; try { o = ark.open(l.user.id, id); } catch (e) { return oops(e); } let v = o.v, note = ''; const day = o.day, key = Math.random().toString(36), wrap = s => x.wrap || s.length > 200 ? ui.wrap(s, 76) : [s];
    const fresh = () => { try { v = ark.open(l.user.id, id, day).v; } catch { /* the day has turned */ } }; l.onModule = ({ id: m, d }) => { if (m === 'puzzles' && d.changed === id && d.key !== key) { fresh(); t.notify('|08This puzzle has moved on in another window. Press Enter to see it.'); } };
    const show = () => { if (x.clear) t.cls(); say(); t.rule(g.name); if (!v.begun && !v.end) for (const s of ui.wrap(g.how, 76)) say(`|07${s}`); say(); if (!x.special) for (const s of x.lines(v, ui.safe)) for (const w of wrap(s)) say(w); if (note) { say(`|14${ui.safe(note)}`); note = ''; } };
    const send = a => { const r = act(l, { id, day, a, key }, 'terminal'); v = r.v; note = r.say; t.sound(v.end === 'won' ? 'win' : v.end === 'lost' ? 'lose' : 'chip'); if (r.paid) note += `${note ? ' ' : ''}${r.paid} credits.`; };
    try {
      while (!v.end) {
        show(); if (x.special) { if (await typing(send, () => v, note)) continue; return; }
        say(`|08${x.help} |08Also |07GIVE UP|08, and |07X|08 to leave it for later.`); const s = (await t.line(`|03${x.prompt}`, { max: 90 })).trim(); if (/^(x|q|exit|quit)$/i.test(s)) return; if (!s) { fresh(); continue; } if (s === '?') { for (const w of ui.wrap(g.how, 76)) say(`|07${w}`); await t.pause(); continue; }
        try { if (/^give\s*up$/i.test(s)) { if (await t.yes('Give up, and see the answer? ')) send({ k: 'giveup' }); } else { const a = x.parse(s, v); if (!a) note = x.help; else send(a); } } catch (e) { if (!(e instanceof No) && !e.code) throw e; note = e.message; }
      }
      show(); if (x.special && v.text) say(`|07${v.wpm} words a minute, ${v.right}% right.`); say(v.end === 'won' ? `|10Solved, for |15${v.points}|10 points.` : v.points ? `|07That is ${v.points} points.` : '|07No points for this one. There is another tomorrow.'); const s = v.share.split('\n'); say(`|08Your result: ${s[0]}`); for (const r of s.slice(1)) say('|15   ' + r); say();
      if (!ark.shared(day).some(y => y.g === id && y.n === l.user.name) && who(l).ranked && ark.me(l.user.id).listed && await t.yes('Show that to the others? It gives nothing away. ')) { try { ark.share(l.user, id, day); say('|07It is with the results now.'); } catch (e) { oops(e); } }
    } finally { l.onModule = null; }
  }
  async function typing(send, look) {
    say(`|07You can start |15${look().starts}|07 more time${look().starts === 1 ? '' : 's'}. Type each line under the one you see, and press Enter after it.`); if ((await t.line('|03Press Enter to begin, or |14X|03 to leave: ')).trim()) return false; try { send({ k: 'go' }); } catch (e) { oops(e); await t.pause(); return false; }
    const got = []; for (const w of ui.wrap(look().text, 70)) { say(`|15${w}`); got.push(await t.line('|11', { max: 90 })); } try { send({ k: 'done', text: got.join(' ') }); } catch (e) { oops(e); } return true;
  }
  const row = (x, u = '') => `|14${String(x.place).padStart(4)}  |15${ui.pad(ui.safe(x.n), 25)}|07${x.p}${u}`;
  async function scores(day) { const s = ark.scores(day), o = [`|15${day === ark.today() ? 'Today' : day}`, '']; if (!s.total.length) o.push('|07Nobody yet.'); for (const x of s.total) o.push(`${row(x)}|08  ${x.k} solved`); for (const g of s.games) o.push('', `|11${g.name}`, ...g.top.slice(0, 5).map(x => row(x))); for (const [k, n] of [['web', 'Fastest typing, in a browser'], ['terminal', 'Fastest typing, in a terminal']]) if (s.speed[k].length) o.push('', `|11${n}`, ...s.speed[k].map(x => row(x, ' words a minute'))); const r = ark.streaks(); if (r.length) o.push('', '|11Days in a row', ...r.map((x, i) => row({ ...x, place: i + 1 }))); const h = ark.shared(day); if (h.length) o.push('', '|11Results people shared', ...ui.spaced(h.slice(0, 20).map(x => { const [a, ...b] = x.t.split('\n'); return [`|15${ui.safe(x.n)}|07, ${x.name}: ${ui.safe(a)}`, ...b.map(y => '     ' + y)]; }))); await t.page(o); await t.pause(); }
  async function queue() {
    let day = ark.today(); for (;;) { const q = ark.queue(day); say(); t.rule(`Puzzles for ${day}`); const o = q.games.map((g, i) => [`|14${String(i + 1).padStart(3)}  |15${g.name}${g.done ? `|08, ${g.done} finished` : ''}`, ...(g.ask ? ui.wrap(ui.safe(g.ask), 70).map(s => `|07     ${s}`) : []), ...ui.wrap(ui.safe(g.answer), 70).map(s => `|08     ${s}`)]); await t.page(o);
      const s = (await t.line('|03A number to replace it, |14N|03ext day, |14B|03ack a day, |14X|03 to leave: ')).trim().toUpperCase(); try { if (s === 'X' || !s) return; if (s === 'N' || s === 'B') { const d = shift(day, s === 'N' ? 1 : -1); ark.queue(d); day = d; } else if (q.games[s - 1]) { const g = q.games[s - 1]; if (await t.yes(day === ark.today() ? `Replace today's ${g.name}? Anybody who has begun it starts again. ` : `Replace ${g.name}? `)) { replace(l, day, g.id); say('|07There is another in its place.'); } } } catch (e) { oops(e); } }
  }
  for (;;) {
    const d = ark.list(l.user.id); say(); t.rule('Daily Puzzle Arcade'); d.games.forEach((g, i) => say(`|14${String(i + 1).padStart(3)}  |15${ui.pad(g.name, 19)}${g.state === 'won' ? `|10${String(g.points).padStart(3)}   ` : STATE[g.state]}  |07${g.about}`));
    const done = d.games.filter(g => g.state === 'won').length; say(); say(`|07${done} of ${d.games.length} solved today.${d.me.streak ? ` ${d.me.streak} day${d.me.streak === 1 ? '' : 's'} in a row.` : ''} New puzzles in ${left(d.closes - d.now)}.`);
    const s = (await t.line(`|03A number to play, |14S|03cores, |14Y|03esterday, |14P|03references${isSysop(l) ? ', |14Q|03ueue' : ''}, |14X|03 to leave: `)).trim().toUpperCase();
    try {
      if (s === 'X') return; if (s === 'S') await scores(d.day); else if (s === 'Y') { const y = shift(d.day, -1), a = ark.answers(y); await t.page(!a ? [`|07Yesterday's answers come in ${left(ark.answersIn(y))}, when nobody can still be playing.`] : a.length ? ['|15Yesterday\'s answers', '', ...a.flatMap(x => [`|11${x.name}`, ...(x.ask ? ui.wrap(ui.safe(x.ask), 74).map(w => `|07  ${w}`) : []), ...ui.wrap(ui.safe(x.answer), 74).map(w => `|15  ${w}`)])] : ['|07Nobody played yesterday.']); await scores(y); }
      else if (s === 'P') { const u = ark.me(l.user.id), a = await t.yes(`Keep count of your days in a row (now ${u.streaks ? 'yes' : 'no'})? `), b = await t.yes(`Show your name in the rankings (now ${u.listed ? 'yes' : 'no'})? `); ark.prefs(l.user.id, { streaks: a, listed: b }); say('|07Saved.'); }
      else if (s === 'Q' && isSysop(l)) await queue(); else if (d.games[s - 1]) await play(d.games[s - 1].id);
    } catch (e) { oops(e); }
  }
}
