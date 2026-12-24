import { ALLOWED, ANSWERS } from '../data/five.js';
import { need } from '../util.js';
// 2 in its place, 1 somewhere else in the word, 0 not in it. A letter is counted no more often than the word has it.
export function mark(word, guess) { const m = [0, 0, 0, 0, 0], left = [...word]; for (let i = 0; i < 5; i++) if (guess[i] === word[i]) { m[i] = 2; left[i] = ''; } for (let i = 0; i < 5; i++) if (!m[i]) { const j = left.indexOf(guess[i]); if (j >= 0) { m[i] = 1; left[j] = ''; } } return m; }
const known = (p, s) => { const k = {}; for (const g of s.g) mark(p.w, g).forEach((m, i) => { k[g[i]] = Math.max(k[g[i]] ?? 0, m); }); return k; };
export default {
  id: 'fiveletters', name: 'Five Letters', about: 'Find the hidden word in six guesses.', how: 'Each guess is a word of five letters. You are told which letters are in the right place, and which belong somewhere else.',
  make: (r, c) => ({ w: ANSWERS[c.nth(ANSWERS.length)] }), start: () => ({ g: [] }), view: (p, s) => ({ rows: s.g.map(g => ({ g, m: mark(p.w, g) })), keys: known(p, s), left: 6 - s.g.length, word: s.end ? p.w : '' }),
  act(p, s, a) { const g = String(a.word ?? '').toLowerCase().trim(); need(/^[a-z]{5}$/.test(g), 'Type a word of five letters.'); need(ALLOWED.has(g) || g === p.w, `“${g}” is not in the word list. It cost you nothing.`); need(!s.g.includes(g), 'You tried that already.'); s.g.push(g); if (g === p.w) { s.end = 'won'; return `Yes, ${g.toUpperCase()}.`; } if (s.g.length === 6) { s.end = 'lost'; return `It was ${p.w.toUpperCase()}.`; } return ''; },
  fell: s => s.g.length === 6, // lost by playing, and not by giving up
  points: (p, s) => [100, 95, 90, 80, 70, 60][s.g.length - 1] ?? 0, answer: p => p.w.toUpperCase(), share: (p, s) => `${s.end === 'won' ? s.g.length : 'X'}/6\n${s.g.map(g => mark(p.w, g).map(m => '░▒█'[m]).join('')).join('\n')}`,
  text: { help: 'Type a word of five letters.', prompt: 'Your guess: ', parse: t => ({ word: t }), lines: v => [...v.rows.map(r => '   ' + r.m.map((m, i) => `${['|08', '|14', '|10'][m]}${m === 2 ? `[${r.g[i].toUpperCase()}]` : m === 1 ? `(${r.g[i].toUpperCase()})` : ` ${r.g[i].toUpperCase()} `}`).join('')), `|07${v.left} left.  |10[A]|07 in place  |14(A)|07 elsewhere`, '   ' + [...'abcdefghijklmnopqrstuvwxyz'].map(c => `${v.keys[c] === undefined ? '|15' : ['|08', '|14', '|10'][v.keys[c]]}${v.keys[c] === 0 ? '.' : c.toUpperCase()}`).join(' ')] },
};
