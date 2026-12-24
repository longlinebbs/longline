import { int, need, pick, shuffle } from '../util.js';
// Works out what somebody typed, such as (25+3)*7. Every number may be used once, and every step has to come to a whole number.
export function work(text, have) {
  const t = String(text ?? '').replace(/[x×]/gi, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').match(/\d+|[-+*/()]|\S/g) || []; need(t.length, 'Type a sum, such as (25+3)*7.'); need(t.length < 60, 'That is too long.'); let i = 0; const left = [...have];
  const value = () => { const x = t[i++]; if (x === '(') { const v = sum(); need(t[i++] === ')', 'A bracket is not closed.'); return v; } need(/^\d+$/.test(x || ''), x ? `“${x}” is not expected there.` : 'The sum stops too soon.'); const n = Number(x), at = left.indexOf(n); need(at >= 0, have.includes(n) ? `You have used ${n} already.` : `${n} is not one of the numbers.`); left.splice(at, 1); return n; };
  const product = () => { let v = value(); while (t[i] === '*' || t[i] === '/') { const o = t[i++], b = value(); if (o === '*') v *= b; else { need(b && v % b === 0, `${v} does not divide by ${b} exactly.`); v /= b; } need(v < 1e9, 'That is far too big.'); } return v; };
  const sum = () => { let v = product(); while (t[i] === '+' || t[i] === '-') { const o = t[i++], b = product(); v = o === '+' ? v + b : v - b; need(v >= 0, 'Every step has to stay at zero or above.'); } return v; };
  const v = sum(); need(i === t.length, `“${t[i]}” is not expected there.`); return v;
}
const off = (p, s) => s.best ? Math.abs(s.best.v - p.target) : null, worth = d => d === null || d > 10 ? 0 : d === 0 ? 100 : d <= 5 ? 85 - 5 * d : 55 - 2 * d;
export default {
  id: 'numbers', name: 'Number Puzzle', about: 'Six numbers and a target.', how: 'Reach the target with + - * / and brackets. Use each number once at most. Within 10 counts, and exact is best. Try as often as you like: your closest is kept.',
  make(r) {
    for (;;) { // it starts from numbers put together at random, so there is always an exact way
      const n = [...shuffle(r, [25, 50, 75, 100]).slice(0, 1 + int(r, 2))]; while (n.length < 6) n.push(1 + int(r, 10)); let l = shuffle(r, n).slice(0, 4 + int(r, 2)).map(v => ({ v, s: String(v), o: '' }));
      while (l.length > 1) { l = shuffle(r, l); let [a, b] = l.splice(0, 2); if (a.v < b.v) [a, b] = [b, a]; const o = pick(r, a.v % b.v === 0 && b.v > 1 ? ['+', '-', '*', '*', '/'] : b.v === 1 ? ['+', '-'] : ['+', '-', '*', '*']), wrap = (x, tight) => tight && /[+-]/.test(x.o) || o === '/' && x.o ? `(${x.s})` : x.s, v = o === '+' ? a.v + b.v : o === '-' ? a.v - b.v : o === '*' ? a.v * b.v : a.v / b.v; if (!v) break; l.push({ v, o, s: wrap(a, o === '*' || o === '/') + o + (o === '-' && b.o ? `(${b.s})` : wrap(b, o === '*' || o === '/')) }); }
      if (l.length === 1 && l[0].v > 100 && l[0].v < 1000 && !n.includes(l[0].v)) return { n: n.sort((a, b) => b - a), target: l[0].v, way: l[0].s };
    }
  },
  start: () => ({ tries: [], best: null }), view: (p, s) => ({ n: p.n, target: p.target, tries: s.tries, best: s.best, off: off(p, s), way: s.end ? p.way : '' }),
  act(p, s, a) {
    if (a.k === 'keep') { need(s.best && off(p, s) <= 10, 'You need to be within 10 of the target first.'); s.end = 'won'; return `Kept: ${s.best.v}, which is ${off(p, s)} away.`; }
    const v = work(a.sum, p.n), x = { s: String(a.sum).replace(/\s+/g, '').slice(0, 80), v }; s.tries.push(x); if (s.tries.length > 12) s.tries.shift(); if (!s.best || Math.abs(v - p.target) < off(p, s)) s.best = x;
    if (v === p.target) { s.end = 'won'; return `${v} exactly.`; } const d = Math.abs(v - p.target); return `That makes ${v}, which is ${d} away.${d <= 10 ? ' Close enough to keep.' : ''}`;
  },
  points: (p, s) => worth(off(p, s)), answer: p => `${p.way} = ${p.target}`, share: (p, s) => off(p, s) ? `${off(p, s)} away` : 'exact',
  text: { help: 'Type a sum, such as (25+3)*7. KEEP stops with your closest.', prompt: 'Your sum: ', lines: v => [`|07Numbers: |15${v.n.join('   ')}`, `|07Target:  |14${v.target}`, ...(v.best ? [`|07Closest: |15${v.best.v}|07, ${v.off} away`] : [])], parse: t => /^keep$/i.test(t) ? { k: 'keep' } : { sum: t } },
};
