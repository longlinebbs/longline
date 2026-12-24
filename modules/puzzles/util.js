// Chance that can be repeated: the same words always give the same numbers.
export function rng(seed) { let a = 0x811c9dc5; for (const c of String(seed)) a = Math.imul(a ^ c.codePointAt(0), 0x01000193); a >>>= 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const int = (r, n) => Math.floor(r() * n), pick = (r, l) => l[int(r, l.length)];
export function shuffle(r, l) { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = int(r, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export class No extends Error {} // a move that is not allowed: the player sees why
export const need = (ok, why) => { if (!ok) throw new No(why); };
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n)), plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const at = (i, w) => 'ABCDEFGHIJKLMNOP'[i % w] + (Math.floor(i / w) + 1); // B3: column B, row 3
export function spot(s, w, h) { const m = /^([A-P])\s*(\d{1,2})$/i.exec(String(s).trim()); need(m, 'Write a square as a letter and a number, such as B3.'); const x = m[1].toUpperCase().charCodeAt(0) - 65, y = m[2] - 1; need(x < w && y >= 0 && y < h, 'That square is not on the board.'); return y * w + x; }
