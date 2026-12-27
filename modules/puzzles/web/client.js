// The Daily Puzzle Arcade in a browser. The server keeps the answers and the score; this shows a puzzle and sends each move.
import { DRAW } from './boards.js';
import { icon } from './icons.js';

const left = ms => { const m = Math.max(0, Math.ceil(ms / 60000)); return m < 60 ? `${m} minute${m === 1 ? '' : 's'}` : `${Math.floor(m / 60)} hour${m >= 120 ? 's' : ''} ${m % 60} min`; }, days = n => `${n} day${n === 1 ? '' : 's'}`;
const WORD = { new: '', going: 'Begun', lost: 'Missed' };

export function mount(root, host) {
  const { h, toast, sound } = host, key = Math.random().toString(36).slice(2), box = h('div', { class: 'pz' }); let where = 'list', data = null, cur = null, gone = false, stop = null, tick = 0, soon = 0, off = 0, busy = Promise.resolve();
  root.append(box); const call = async (fn, a) => { try { return await host.call(fn, a); } catch (e) { if (!gone) toast(e.message, 'bad'); return null; } }, link = (t, fn, o = {}) => h('button', { class: 'link', type: 'button', onclick: fn, ...o }, t), btn = (t, fn, o = {}) => h('button', { class: 'btn', type: 'button', onclick: fn, ...o }, t);
  const fill = (...k) => { stop?.(); stop = null; box.replaceChildren(...k.flat().filter(Boolean)); }, head = (...k) => h('div', { class: 'pz-head' }, link('All puzzles', list), ...k);

  /* ---- today's shelf ---- */
  async function list() {
    const d = await call('list'); if (!d || gone) return; where = 'list'; cur = null; data = d; off = d.now - Date.now(); const done = d.games.filter(g => g.state === 'won').length, clock = h('span', {});
    fill(h('div', { class: 'pz-top' }, h('p', { class: 'pz-count' }, h('b', {}, done), ` of ${d.games.length} solved today`), d.me.streak ? h('p', {}, `${days(d.me.streak)} in a row`, d.me.best > d.me.streak ? h('small', {}, ` (best ${d.me.best})`) : null) : null, h('p', {}, 'New puzzles in ', clock), h('div', { class: 'row pz-links' }, link('Scores', () => scores()), link('Yesterday', () => scores(true)), link('Preferences', prefs), d.sysop ? link('Puzzle queue', () => queue()) : null)),
      h('ul', { class: 'pz-shelf' }, d.games.map(g => h('li', {}, h('button', { type: 'button', class: `pz-card ${g.state}`, onclick: () => open(g.id) }, icon(h, g.id), h('span', { class: 'pz-name' }, g.name), h('span', { class: 'pz-about' }, g.about), h('span', { class: 'pz-state' }, g.state === 'won' ? `Solved, ${g.points}` : WORD[g.state], h('small', {}, g.solved ? `${g.solved} ${g.solved === 1 ? 'person has' : 'people have'} solved it` : '')))))), d.guest ? h('p', { class: 'quiet' }, 'You are a guest, so your results are not ranked. Create an account to keep them.') : null, h('div', { class: 'row' }, sound?.toggle(h)));
    const show = () => { clock.textContent = left(d.closes - Date.now() - off); }; show(); clearInterval(tick); tick = setInterval(show, 20000);
  }

  /* ---- one puzzle ---- */
  async function open(id, day) { const o = await call('open', { id, day }); if (!o || gone) return; where = 'play'; cur = o; draw(''); box.querySelector('[autofocus]')?.focus(); }
  function draw(say, paid = 0) {
    const g = cur, v = g.v, note = h('p', { class: 'pz-say', role: 'status' }, say || ''), stage = h('div', { class: `pz-stage pz-s-${g.id}` });
    // Moves go one after another, so that quick typing arrives in order.
    const send = (a, quiet) => busy = busy.then(async () => { if (gone || cur !== g || g.v.end) return null; const r = await call('act', { id: g.id, day: g.day, a, key }); if (!r || gone || cur !== g) return null; const was = g.v; g.v = r.v; if (r.v.end) { sound?.play(r.v.end === 'won' ? 'win' : 'lose'); draw(r.say, r.paid); return r; } if (!quiet) sound?.play(r.say && /^(No|That is not|Not yet|A mine)/.test(r.say) ? 'no' : 'chip'); note.textContent = r.say || ''; board.update(r.v, was, r.say); return r; });
    const board = DRAW[g.id](h, v, send, { note, toast }); stage.append(board.el); if (v.end) stage.classList.add('over');
    fill(head(), h('h2', { class: 'pz-title' }, icon(h, g.id), g.name), v.end ? result(v, paid) : h('details', { class: 'pz-how', open: !v.begun }, h('summary', {}, 'How it works'), h('p', {}, g.how)), stage, note, v.end ? null : h('div', { class: 'row pz-foot' }, link('Give up and see the answer', async e => { const b = e.currentTarget; if (b.dataset.sure) return send({ k: 'giveup' }); b.dataset.sure = '1'; b.textContent = 'Sure? Press again to give up'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Give up and see the answer'; } }, 4000); })));
    stop = board.stop;
  }
  function result(v, paid) {
    const [first, ...rest] = v.share.split('\n'), next = data?.games.find(g => (g.state === 'new' || g.state === 'going') && g.id !== cur.id), id = cur.id, day = cur.day; const mine = data?.games.find(g => g.id === id); if (mine) mine.state = v.end;
    const share = btn('Show it to the others', async () => { if (await call('share', { id, day }) !== null) { share.disabled = true; share.textContent = 'It is with the results'; } }), copy = btn('Copy it', async () => { const t = await call('text', { id, day }); if (t === null) return; try { await navigator.clipboard.writeText(t); toast('Copied. It does not give the answer away.'); } catch { toast(t); } });
    return h('div', { class: `pz-result ${v.end}` }, h('p', { class: 'pz-won' }, v.end === 'won' ? h('b', {}, `Solved, for ${v.points} points`) : h('b', {}, v.points ? `${v.points} points` : 'Not this time'), paid ? ` and ${paid} credits` : ''), h('p', { class: 'pz-line' }, first), rest.length ? h('pre', { 'aria-hidden': 'true' }, rest.join('\n')) : null, h('div', { class: 'row' }, data?.guest ? null : share, copy, next ? btn(`Next: ${next.name}`, () => open(next.id), { class: 'btn primary' }) : btn('All puzzles', list, { class: 'btn primary' })));
  }

  /* ---- scores, preferences and the sysop's queue ---- */
  const table = (t, l, unit = '') => h('section', {}, h('h3', {}, t), h('ol', { class: 'pz-rank' }, l.map((x, i) => h('li', {}, h('span', { class: 'num' }, x.place ?? i + 1), h('span', { class: 'grow' }, x.n), h('span', { class: 'num' }, x.p + unit)))));
  async function scores(yesterday) {
    const s = await call('scores', { yesterday: !!yesterday }); if (!s || gone) return; where = yesterday ? 'yesterday' : 'scores'; cur = null;
    fill(head(yesterday ? link('Today', () => scores()) : link('Yesterday', () => scores(true))), h('h2', { class: 'pz-title' }, yesterday ? 'Yesterday' : 'Today so far'), s.total.length ? h('div', { class: 'pz-cols' }, table('All puzzles together', s.total), s.streaks.length ? table('Days in a row', s.streaks) : null, s.speed.web.length ? table('Fastest typing, in a browser', s.speed.web, ' wpm') : null, s.speed.terminal.length ? table('Fastest typing, in a terminal', s.speed.terminal, ' wpm') : null, s.games.map(g => table(g.name, g.top))) : h('p', { class: 'quiet' }, yesterday ? 'Nobody was ranked yesterday.' : 'Nobody has finished a puzzle yet today. You could be first.'),
      s.shared.length ? h('section', {}, h('h3', {}, 'Results people shared'), h('ul', { class: 'pz-shared' }, s.shared.map(x => { const [a, ...b] = x.t.split('\n'); return h('li', {}, h('b', {}, x.n), `, ${x.name}: ${a}`, b.length ? h('pre', { 'aria-hidden': 'true' }, b.join('\n')) : null); }))) : null,
      s.answersIn ? h('p', { class: 'quiet' }, `Yesterday's answers come in ${left(s.answersIn)}, when nobody can still be playing.`) : null, s.answers ? h('section', {}, h('h3', {}, 'The answers'), s.answers.length ? h('dl', { class: 'pz-answers' }, s.answers.flatMap(a => [h('dt', {}, a.name), h('dd', {}, a.ask ? h('span', { class: 'quiet' }, a.ask, ' ') : null, a.answer)])) : h('p', { class: 'quiet' }, 'Nobody opened a puzzle yesterday.')) : null); clearTimeout(soon); if (s.answersIn) soon = setTimeout(() => { if (where === 'yesterday') scores(true); }, s.answersIn + 500);
  }
  function prefs() { where = 'prefs'; cur = null; const m = data.me, one = (k, t, hint) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: m[k], onchange: async e => { const d = await call('prefs', { [k]: e.target.checked }); if (d) { data = d; toast('Saved.'); } } }), h('span', {}, t, h('small', {}, hint))); fill(head(), h('h2', { class: 'pz-title' }, 'Preferences'), h('div', { class: 'pz-prefs' }, one('streaks', 'Count my days in a row', ' Solving one puzzle keeps it going.'), one('listed', 'Show my name in the rankings', ' If this is off, nobody else sees your results.')), h('p', {}, `You have solved ${m.n} puzzle${m.n === 1 ? '' : 's'}, for ${m.pts} points.`)); }
  async function queue(day) {
    const q = await call('queue', { day }); if (!q || gone) return; where = 'queue'; cur = null; const go = n => { const d = new Date(q.day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); queue(d.toISOString().slice(0, 10)); };
    fill(head(), h('h2', { class: 'pz-title' }, q.day === q.today ? 'Puzzles for today' : `Puzzles for ${q.day}`), h('p', { class: 'quiet' }, 'Only the sysop sees this page. It shows the answers, so look at your own risk if you play too.'), h('div', { class: 'row' }, btn('Day before', () => go(-1), { disabled: q.day === q.today }), btn('Next day', () => go(1))),
      h('ul', { class: 'pz-queue' }, q.games.map(g => h('li', {}, h('div', { class: 'grow' }, h('b', {}, g.name), g.done ? h('small', {}, ` ${g.done} finished`) : null, g.ask ? h('p', {}, g.ask) : null, h('p', { class: 'quiet' }, g.answer)), btn('Replace', async e => { const b = e.currentTarget; if (q.day === q.today && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Everybody starts it again. Sure?'; return; } if (await call('replace', { day: q.day, id: g.id })) { toast('There is another in its place.'); queue(q.day); } })))));
  }

  const again = async () => { if (cur) { const o = await call('open', { id: cur.id, day: cur.day }); if (o && cur && o.id === cur.id) { cur = o; draw('This puzzle moved on in another window.'); } } else if (where === 'list') list(); };
  host.on(d => { if (d.changed) { if (d.key !== key && (where === 'list' || cur?.id === d.changed)) again(); } else if (d.scores && where === 'scores') scores(); else if (d.replaced && (where === 'list' || cur?.id === d.replaced)) { if (cur) toast('The sysop has replaced this puzzle.'); again(); } else if (d.day && where === 'list') list(); });
  list(); return () => { gone = true; stop?.(); clearInterval(tick); clearTimeout(soon); };
}
// What the main menu page shows.
import { h } from '/ui.js';
export const panel = d => h('section', {}, h('h2', {}, 'Today\'s puzzles'), h('p', {}, d.done === d.of ? 'You have solved them all.' : `${d.done} of ${d.of} solved.`, d.streak ? ` ${days(d.streak)} in a row.` : ''), h('p', {}, h('a', { href: '#/module/puzzles' }, d.done === d.of ? 'See the scores' : d.next?.state === 'going' ? `Go on with ${d.next.name}` : d.next ? `Next: ${d.next.name}` : 'See the puzzles')));
