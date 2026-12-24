import { need, plural, shuffle, spot } from '../util.js';
const W = 10, H = 10, MINES = 14, NEAR = Array.from({ length: W * H }, (_, i) => { const x = i % W, y = Math.floor(i / W), o = []; for (let b = y - 1; b <= y + 1; b++) for (let a = x - 1; a <= x + 1; a++) if ((a !== x || b !== y) && a >= 0 && b >= 0 && a < W && b < H) o.push(b * W + a); return o; });
const spread = (n, mine, open, i) => { const q = [i]; while (q.length) { const j = q.pop(); if (open[j] || mine[j]) continue; open[j] = 1; if (!n[j]) q.push(...NEAR[j]); } };
// Whether it can be finished from the start by reasoning, with no guess. It looks at one number, and at two that share squares.
export function fair(mine, n, start) {
  const open = Array(W * H).fill(0), known = Array(W * H).fill(0); spread(n, mine, open, start);
  for (;;) { let moved = false; const rules = []; for (let i = 0; i < W * H; i++) if (open[i] && n[i]) { const u = NEAR[i].filter(j => !open[j] && !known[j]), k = n[i] - NEAR[i].filter(j => known[j]).length; if (u.length) rules.push({ u, k }); }
    const settle = (u, k) => { if (k === 0) { for (const j of u) if (!open[j]) { spread(n, mine, open, j); moved = true; } } else if (k === u.length) for (const j of u) if (!known[j]) { known[j] = 1; moved = true; } };
    for (const { u, k } of rules) settle(u, k); if (!moved) for (const a of rules) { for (const b of rules) if (a !== b && a.u.length < b.u.length && a.u.every(j => b.u.includes(j))) { settle(b.u.filter(j => !a.u.includes(j)), b.k - a.k); if (moved) break; } if (moved) break; }
    if (open.every((o, i) => o || mine[i])) return true; if (!moved) return false; }
}
const clear = (p, s) => p.m.every((m, i) => m || s.open[i]);
export default {
  id: 'minefield', name: 'Lost Mines', about: 'Clear the field without waking anything.', how: 'A number says how many of the eight squares around it hold a mine. The first patch is cleared for you, and the rest can be worked out without guessing. You can step on two mines and go on, at 30 points each. The third one ends it.',
  make(r) { for (;;) { const m = Array(W * H).fill(0); for (const i of shuffle(r, m.map((_, i) => i)).slice(0, MINES)) m[i] = 1; const n = NEAR.map(l => l.filter(j => m[j]).length), z = shuffle(r, n.map((v, i) => v || m[i] ? -1 : i).filter(i => i >= 0)).slice(0, 4), s = z.find(i => fair(m, n, i)); if (s !== undefined) return { m, n, s }; } },
  start(p) { const open = Array(W * H).fill(0); spread(p.n, p.m, open, p.s); return { open, flag: [], hit: [] }; },
  view: (p, s) => ({ w: W, h: H, cells: p.m.map((m, i) => s.hit.includes(i) ? 'X' : s.end && m ? '*' : s.open[i] || s.end ? String(p.n[i]) : s.flag.includes(i) ? 'F' : ''), mines: MINES, left: Math.max(0, MINES - s.flag.length - s.hit.length), extra: Math.max(0, s.flag.length + s.hit.length - MINES), lives: 3 - s.hit.length }),
  act(p, s, a) {
    const i = Number(a.i); need(Number.isInteger(i) && i >= 0 && i < W * H, 'Choose a square.'); const hit = () => { if (s.hit.length === 3) { s.end = 'lost'; return 'A third mine. That is the end of it.'; } return s.hit.length === 2 ? 'A mine. One more ends it.' : 'A mine. You can afford one more.'; };
    if (a.k === 'flag') { need(!s.open[i] && !s.hit.includes(i), 'That square is open.'); s.flag = s.flag.includes(i) ? s.flag.filter(x => x !== i) : [...s.flag, i]; return ''; } need(!s.flag.includes(i), 'There is a flag on it. Take the flag off first.'); need(!s.hit.includes(i), 'You know about that one.');
    let bang = false; const step = j => { if (p.m[j]) { if (!s.hit.includes(j)) { s.hit.push(j); bang = true; } } else spread(p.n, p.m, s.open, j); };
    if (s.open[i]) { need(p.n[i] && NEAR[i].filter(j => s.flag.includes(j) || s.hit.includes(j)).length === p.n[i], 'That square is open. When its mines are all flagged, open it again to clear the rest around it.'); const l = NEAR[i].filter(j => !s.open[j] && !s.flag.includes(j) && !s.hit.includes(j)); need(l.length, 'Everything around it is clear.'); for (const j of l) if (s.hit.length < 3) step(j); } else step(i); s.flag = s.flag.filter(j => !s.open[j]);
    if (bang) { const t = hit(); if (s.end) return t; if (clear(p, s)) s.end = 'won'; return t; } if (clear(p, s)) { s.end = 'won'; return 'The field is clear.'; } return '';
  },
  fell: s => s.hit.length === 3, // lost by playing, and not by giving up
  points: (p, s) => s.end === 'won' ? 100 - 30 * s.hit.length : 0, answer: p => p.m.map((m, i) => m ? 'ABCDEFGHIJ'[i % W] + (Math.floor(i / W) + 1) : '').filter(Boolean).join(', '), share: (p, s) => s.end === 'won' ? s.hit.length ? `${s.hit.length} mine${s.hit.length === 1 ? '' : 's'} stepped on` : 'not a scratch' : 'three mines',
  text: { help: 'Type a square to open it, such as D4. F D4 puts a flag there, or takes it off.', prompt: 'Square: ', lines: v => ['|03     ' + [...'ABCDEFGHIJ'].join(' '), ...Array.from({ length: v.h }, (_, y) => `|03 ${String(y + 1).padStart(2)}  ` + Array.from({ length: v.w }, (_, x) => { const c = v.cells[y * v.w + x]; return c === '' ? '|07■' : c === 'F' ? '|12F' : c === 'X' || c === '*' ? '|12*' : c === '0' ? '|08.' : `${['', '|09', '|10', '|12', '|13', '|14', '|11', '|15', '|07'][c]}${c}`; }).join(' ')), `|07${v.extra ? `${plural(v.extra, 'flag')} too many` : `${plural(v.left, 'mine')} not flagged`}. You can step on ${v.lives - 1} more.`], parse: t => { const m = /^f(?:lag)?\s+(.+)$/i.exec(t); return m ? { k: 'flag', i: spot(m[1], W, H) } : { k: 'open', i: spot(t, W, H) }; } },
};
