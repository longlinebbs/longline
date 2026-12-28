import { cell, num, oops, pad, roomy, safe, when, wrap } from '../../lib/term/ui.js';
import { isGuest } from '../../lib/core.js';
import * as polls from './service.js';

export async function pollMenu(l, t) {
  for (;;) {
    const ps = polls.polls(l); t.say(); t.rule('Polls'); if (!ps.length) { t.say('|07No polls right now.'); return t.pause(); } await t.page(ps.map((p, i) => `|14${pad(i + 1, 3, true)} |15${cell(p.title, roomy(t, 48))} |07${p.done ? 'voted' : p.open ? '|10open' : 'closed'}  |08${p.votes === null ? '' : `${p.votes} votes`}`)); t.say(); const s = (await t.line('|03Poll number, |14X|03 to leave: ')).trim().toUpperCase(); if (s === 'X' || !s) return; const x = ps[num(s) - 1]; if (!x) continue;
    try {
      let p = polls.pollGet(l, { id: x.id }); t.say(); t.rule(safe(p.title)); if (p.descr) await t.page(wrap(safe(p.descr), 78)); if (p.open && p.closes) t.say(`|08Voting closes on ${when(p.closes)}, by the clock of the board.`);
      if (p.open && !p.mine && isGuest(l.user)) { for (const q of p.questions) { t.say(); t.say(`|11${safe(q.text)}`); for (const o of q.options) t.say(`  |07${safe(o)}`); } t.say(); t.say('|07Create an account to vote.'); }
      else if (p.open && !p.mine) { const ans = []; for (const q of p.questions) { t.say(); t.say(`|11${safe(q.text)}`); q.options.forEach((o, i) => t.say(`  |14${i + 1} |07${safe(o)}`)); if (q.kind === 'text') ans.push(await t.line('|03Your answer: ', { max: 500, whole: true })); else { let a; do { a = (await t.line(q.kind === 'multi' ? '|03Your choices, such as 1 3: ' : '|03Your choice: ')).split(/[ ,]+/).filter(Boolean).map(n => n - 1); } while (!a.length || a.some(n => !q.options[n])); ans.push(q.kind === 'multi' ? a : a[0]); } } p = polls.vote(l, { id: x.id, answers: ans, asked: p.questions }); t.say('|10Vote counted.'); }
      if (p.results) p.questions.forEach((q, i) => { t.say(); t.say(`|11${safe(q.text)}`); if (q.kind === 'text') return t.say(`|08${p.results.q[i].n} written replies`); const c = p.results.q[i].counts, m = Math.max(1, p.results.votes); q.options.forEach((o, j) => t.say(`|07${pad(safe(o), 30)} |10${'█'.repeat(Math.round(c[j] / m * 30))}|08 ${c[j]}`)); }); await t.pause();
    } catch (e) { oops(t, e); }
  }
}
