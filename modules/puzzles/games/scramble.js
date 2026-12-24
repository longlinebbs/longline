import { WORDS } from '../data/words.js';
import { clamp, need, shuffle } from '../util.js';
// These can also be put in order as another word, so they are kept for the crossword.
const TWINS = new Set('CANDLE CASTLE CELLAR CIRCLE DESERT DRAWER FARMER FINGER FOREST GARDEN HURDLE KITCHEN LADDER LOBSTER MARBLE ORCHESTRA OYSTER PARROT PLANET RECIPE SADDLE SHOVEL SIGNAL SILVER SPIDER STABLE STATUE SUNRISE TEMPLE THEATER TOASTER TREASURE WINTER'.split(' '));
const letters = s => String(s ?? '').toUpperCase().replace(/[^A-Z]/g, '');
// A word such as AAAAAA is the same in any order, so it is no use here.
export const mixable = w => w.length > 5 && new Set(w).size > 1;
export function mix(r, w) { for (let k = 0; k < 20; k++) { const m = shuffle(r, w).join(''); if (m !== w) return m; } const a = [...w], j = a.findIndex(c => c !== a[0]); [a[0], a[j]] = [a[j], a[0]]; return a.join(''); }
export default {
  id: 'scramble', name: 'Word Scramble', about: 'Put the letters back in order.', how: 'Every letter is used once. A wrong guess costs 10 points and a hint costs 20.',
  make(r, c) { const all = [...WORDS.filter(x => !TWINS.has(x.w)), ...c.words].filter(x => mixable(x.w)), x = all[c.nth(all.length)]; return { w: x.w, c: x.c, m: mix(r, x.w) }; },
  start: () => ({ bad: [], hints: 0 }),
  view: (p, s) => ({ letters: p.m, bad: s.bad, hints: s.hints, clue: s.hints > 0 ? p.c : '', first: s.hints > 1 ? p.w.slice(0, s.hints - 1) : '', more: s.hints < 4, word: s.end ? p.w : '' }),
  act(p, s, a) {
    if (a.k === 'hint') { need(s.hints < 4, 'There are no more hints.'); s.hints++; return s.hints === 1 ? `Clue: ${p.c}` : `It begins with ${p.w.slice(0, s.hints - 1)}.`; }
    const g = letters(a.word); need(g, 'Type the word.'); if (g === p.w) { s.end = 'won'; return `Yes, ${p.w}.`; }
    need([...g].sort().join('') === [...p.w].sort().join(''), `Use every letter once: ${p.m}.`); need(!s.bad.includes(g), 'You tried that already.'); s.bad.push(g); return 'That is not it.';
  },
  points: (p, s) => clamp(100 - 10 * s.bad.length - 20 * s.hints, 10, 100), answer: p => p.w,
  share: (p, s) => `${s.bad.length + 1} ${s.bad.length ? 'tries' : 'try'}, ${s.hints || 'no'} hint${s.hints === 1 ? '' : 's'}`,
  text: { help: 'Type the word, or HINT.', prompt: 'The word: ', lines: v => [`|15   ${[...v.letters].join(' ')}`, ...(v.clue ? [`|07Clue: ${v.clue}`] : []), ...(v.first ? [`|07It begins with |15${v.first}`] : []), ...(v.bad.length ? [`|08Not: ${v.bad.join(', ')}`] : [])], parse: t => /^hint$/i.test(t) ? { k: 'hint' } : { word: t } },
};
