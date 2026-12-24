import { CAPITALS, FACTS } from '../data/geography.js';
import { int, need, pick, shuffle } from '../util.js';
export default {
  id: 'geography', name: 'Around the World', about: 'Five questions about places.', how: 'One answer each, and no second tries. Every right answer is worth 20 points, and counts in every ranking. Three make it solved.',
  make(r, c) {
    const ask = (q, right, wrong) => { const o = shuffle(r, [right, ...wrong]); return { q, o, a: o.indexOf(right) }; }, at = c.from(FACTS.length, 2), order = c.order(FACTS.length), facts = [0, 1].map(k => FACTS[order[(at + k) % FACTS.length]]), used = new Set();
    const caps = Array.from({ length: 3 }, (_, k) => { let g; do g = pick(r, CAPITALS); while (used.has(g.where)); used.add(g.where); const l = shuffle(r, g.list).slice(0, 4), [place, cap] = l[0], state = g.where === 'the United States'; return k === 2 && int(r, 2) ? ask(`${cap} is the capital of which ${state ? 'state' : 'country'}?`, place, l.slice(1).map(x => x[0])) : ask(`What is the capital of ${place === 'Philippines' ? 'the Philippines' : place}${state ? ', the state' : ''}?`, cap, l.slice(1).map(x => x[1])); });
    return { q: shuffle(r, [...caps, ...facts.map(f => ask(f[0], f[1], f.slice(2)))]) };
  },
  start: () => ({ a: [] }), view: (p, s) => ({ q: p.q.slice(0, s.end ? 5 : s.a.length + 1).map((q, i) => ({ q: q.q, o: q.o, a: i < s.a.length || s.end ? q.a : null, me: s.a[i] ?? null })), right: p.q.filter((q, i) => s.a[i] === q.a).length }),
  act(p, s, a) { need(Number(a.q) === s.a.length, 'You have answered that one.'); const n = Number(a.o); need(Number.isInteger(n) && n >= 0 && n < 4, 'Choose one of the four.'); const q = p.q[s.a.length]; s.a.push(n); if (s.a.length === 5) s.end = p.q.filter((x, i) => s.a[i] === x.a).length >= 3 ? 'won' : 'lost'; return n === q.a ? 'Right.' : `It is ${q.o[q.a]}.`; },
  fell: s => s.a.length === 5, // lost by playing, and not by giving up
  points: (p, s) => 20 * p.q.filter((q, i) => s.a[i] === q.a).length, answer: p => p.q.map(q => q.o[q.a]).join(', '), share: (p, s) => p.q.map((q, i) => s.a[i] === q.a ? '█' : '░').join(''),
  text: { help: 'Type the letter of your answer.', prompt: 'A, B, C or D: ', lines: v => v.q.flatMap((q, i) => q.me !== null || q.a !== null ? [`|08${i + 1}. ${q.q} ${q.me === q.a ? '|10' : '|12'}${q.o[q.a]}`] : [`|15${i + 1}. ${q.q}`, ...q.o.map((o, k) => `   |14${'ABCD'[k]}|07  ${o}`)]), parse: (t, v) => /^[a-d]$/i.test(t) ? { q: v.q.findIndex(q => q.me === null), o: 'ABCD'.indexOf(t.toUpperCase()) } : null },
};
