import { RIDDLES } from '../data/riddles.js';
import { clamp, need } from '../util.js';
const bare = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\b(a|an|the|your|my|it is|its|is|it|some|they are|letter)\b/g, ' ').replace(/\s+/g, ' ').trim(), forms = s => { const b = bare(s), t = b || String(s ?? '').toLowerCase().trim(); return [t, t.replace(/e?s$/, ''), t.replace(/s$/, '')]; };
export default {
  id: 'riddle', name: 'Riddle', about: 'One question with a trick in it.', how: 'Five guesses. Each wrong one costs 10 points, and each hint costs 15.',
  make(r, c) { const all = [...RIDDLES, ...c.riddles]; return all[c.nth(all.length)]; }, start: () => ({ bad: [], hints: 0 }),
  view: (p, s) => ({ q: p.q, bad: s.bad, left: 5 - s.bad.length, hint: s.hints ? p.a[0].replace(/[A-Za-z0-9]/g, (c, i) => s.hints > 1 && (i === 0 || p.a[0][i - 1] === ' ') ? c : '_') : '', more: s.hints < 2, word: s.end ? p.a[0] : '' }),
  act(p, s, a) { if (a.k === 'hint') { need(s.hints < 2, 'There are no more hints.'); s.hints++; return s.hints === 1 ? 'You can see how long it is.' : 'You can see how it begins.'; } const g = String(a.word ?? '').trim().slice(0, 60); need(g, 'Type your answer.'); const f = forms(g); if (p.a.some(x => forms(x).some(y => f.includes(y)))) { s.end = 'won'; return `Yes: ${p.a[0]}.`; } need(!s.bad.some(b => bare(b) === bare(g)), 'You tried that already.'); s.bad.push(g); if (s.bad.length === 5) { s.end = 'lost'; return `It was ${p.a[0]}.`; } return `No. ${5 - s.bad.length} left.`; },
  fell: s => s.bad.length === 5, // lost by playing, and not by giving up
  points: (p, s) => clamp(100 - 10 * s.bad.length - 15 * s.hints, 10, 100), answer: p => p.a[0], share: (p, s) => s.end === 'won' ? `${s.bad.length + 1} ${s.bad.length ? 'guesses' : 'guess'}, ${s.hints || 'no'} hint${s.hints === 1 ? '' : 's'}` : 'it got away',
  text: { help: 'Type your answer, or HINT.', prompt: 'Your answer: ', wrap: true, lines: (v, safe) => [`|15${safe(v.q)}`, ...(v.hint ? [`|07${safe([...v.hint].join(' '))}`] : []), ...(v.bad.length ? [`|08Not: ${v.bad.map(safe).join(', ')}`] : [])], parse: t => /^hint$/i.test(t) ? { k: 'hint' } : { word: t } },
};
