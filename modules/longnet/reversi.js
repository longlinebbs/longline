// The rules of Reversi, for both screens and for every board. A game is only its list of moves, so all boards that have the list see the same game.
export const SIZE = 8, START = '...........................WB......BW...........................', other = c => c === 'B' ? 'W' : 'B';
const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
export function flips(b, at, c) { if (b[at] !== '.') return []; const x = at % 8, y = at >> 3, o = []; for (const [dx, dy] of WAYS) { const l = []; let i = x + dx, j = y + dy; while (i >= 0 && i < 8 && j >= 0 && j < 8 && b[j * 8 + i] === other(c)) { l.push(j * 8 + i); i += dx; j += dy; } if (l.length && i >= 0 && i < 8 && j >= 0 && j < 8 && b[j * 8 + i] === c) o.push(...l); } return o; }
export const moves = (b, c) => [...b].flatMap((_, i) => flips(b, i, c).length ? [i] : []), count = (b, c) => [...b].filter(x => x === c).length;
export function put(b, at, c) { const f = flips(b, at, c); if (!f.length) return null; const l = [...b]; for (const i of [at, ...f]) l[i] = c; return l.join(''); }
// Who is next, or nobody if it is over. Somebody who cannot move is passed over.
export const next = (b, c) => moves(b, other(c)).length ? other(c) : moves(b, c).length ? c : null;
export const name = i => 'abcdefgh'[i % 8] + ((i >> 3) + 1), at = s => { const m = /^\s*([a-h])\s*([1-8])\s*$/i.exec(s || ''); return m ? 'abcdefgh'.indexOf(m[1].toLowerCase()) + (m[2] - 1) * 8 : -1; };
