// Polls in the browser.
import { h, $, toast, plural, prose, check, act, head, empty, crumb } from '/ui.js';
import { call, guest, joinHint } from '/app.js';

export const panel = ps => h('section', {}, h('h2', {}, guest() ? 'Polls' : 'Waiting for your vote'), h('ul', { class: 'rows' }, ps.map(p => h('li', {}, h('a', { class: 'grow', href: `#/polls/${p.id}` }, p.title), p.votes === null ? null : h('span', { class: 'quiet' }, plural(p.votes, 'vote'))))));

async function polls(c) {
  if (!c.args[0]) { const l = await call('polls.list'); return c.show(head('Polls'), l.length ? h('ul', { class: 'rows' }, l.map(p => h('li', { class: p.open && !p.done ? 'fresh' : '' }, h('a', { class: 'grow', href: `#/polls/${p.id}` }, h('b', {}, p.title), h('small', {}, p.descr)), h('span', { class: 'quiet' }, [p.open ? (p.done ? 'you voted' : 'open') : 'closed', p.votes === null ? null : plural(p.votes, 'vote')].filter(Boolean).join(', '))))) : empty('No polls right now.')); }
  const draw = p => {
    const voting = p.open && !p.mine; const f = h('form', { class: 'form', onsubmit: e => { e.preventDefault(); const a = p.questions.map((q, i) => q.kind === 'text' ? f.elements['q' + i].value : [...f.querySelectorAll(`[name=q${i}]:checked`)].map(x => +x.value)); act(() => call('polls.vote', { id: p.id, answers: a, asked: p.questions }), r => { toast('Vote counted.'); draw(r); }); } });
    p.questions.forEach((q, i) => { const r = p.results?.q[i]; f.append(h('fieldset', {}, h('legend', {}, q.text), voting ? (q.kind === 'text' ? h('textarea', { name: 'q' + i, rows: 3, 'aria-label': q.text }) : q.options.map((o, j) => h('label', { class: 'check' }, h('input', { type: q.kind === 'multi' ? 'checkbox' : 'radio', name: 'q' + i, value: j }), h('span', {}, o)))) : null, !voting && r && q.kind !== 'text' ? h('dl', { class: 'bars' }, q.options.map((o, j) => { const pct = p.results.votes ? Math.round(r.counts[j] / p.results.votes * 100) : 0, me = [].concat(p.mine?.[i] ?? []).includes(j); return [h('dt', {}, o, me ? h('span', { class: 'quiet' }, ' (your vote)') : ''), h('dd', {}, h('i', { style: { width: pct + '%' } }), h('span', {}, `${r.counts[j]} (${pct}%)`))]; })) : null, !voting && q.kind === 'text' ? [h('p', { class: 'quiet' }, r ? plural(r.n, 'written reply', 'written replies') : ''), r?.text?.length ? h('ul', {}, r.text.map(t => h('li', {}, t))) : null] : null, !voting && !r && q.kind !== 'text' ? h('p', { class: 'quiet' }, 'Results are kept private.') : null)); }); if (voting) f.append(guest() ? joinHint('to vote') : h('button', { class: 'btn primary' }, 'Cast vote'));
    c.show(crumb('#/polls', 'Polls'), head(p.title), p.descr && prose(p.descr), p.results ? h('p', { class: 'quiet' }, plural(p.results.votes, 'vote'), p.open ? '' : '. Voting has closed.') : null, f);
  }; draw(await call('polls.get', { id: +c.args[0] }));
}

export const views = { polls };
