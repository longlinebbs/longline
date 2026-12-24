import { PASSAGES } from '../data/passages.js';
import { need } from '../util.js';
function apart(a, b) { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[b.length]; }
const tidy = s => String(s ?? '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
export default {
  id: 'typing', name: 'Typing Challenge', about: 'One passage, as fast and as exactly as you can.', how: 'The clock starts when the passage is shown. 90% right counts as solved. Speed is ranked by itself, and separately for browsers and terminals, because they are different to type in. You can start three times, in case something interrupts you, but the first one you finish is the one that counts.',
  make: (r, c) => ({ t: PASSAGES[c.nth(PASSAGES.length)] }), start: () => ({ starts: 0, t: 0 }), view: (p, s) => ({ text: s.t || s.end ? p.t : '', starts: 3 - s.starts, going: !!s.t && !s.end, wpm: s.wpm, right: s.right, where: s.where }),
  act(p, s, a, c) {
    if (a.k === 'go') { need(s.starts < 3, 'You have started three times.'); s.starts++; s.t = c.now; return ''; } need(s.t, 'Start it first.'); const g = tidy(String(a.text ?? '').slice(0, 1000)), min = Math.max(1, c.now - s.t) / 60000; need(g, 'Type the passage.');
    const right = Math.max(0, 1 - apart(g, p.t) / p.t.length), wpm = p.t.length * right / 5 / min; if (wpm > 230) { s.t = 0; if (s.starts >= 3) { s.end = 'lost'; s.wpm = 0; s.right = 0; } return 'Nobody types that fast. It does not count.'; }
    s.right = Math.round(right * 100); s.wpm = Math.round(wpm); s.where = c.how; s.end = s.right >= 90 ? 'won' : 'lost'; s.t = 0; return `${s.wpm} words a minute, ${s.right}% right.${s.end === 'lost' ? ' It takes 90% to count.' : ''}`;
  },
  fell: s => s.right !== undefined, // lost by playing, and not by giving up
  points: (p, s) => s.end === 'won' && s.wpm ? s.right : 0, speed: (p, s) => s.wpm ? { wpm: s.wpm, where: s.where } : null, answer: p => p.t, share: (p, s) => s.wpm ? `${s.wpm} words a minute, ${s.right}% right` : 'no result',
  text: { special: true, help: 'Press Enter to begin.' },
};
