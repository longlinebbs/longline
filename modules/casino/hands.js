// Poker hand ranking for any five to seven cards. A bigger number is a better hand.
const R = '23456789TJQKA', S = 'SHDC', NAMES = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'], many = r => NAMES[r] === 'six' ? 'sixes' : NAMES[r] + 's';
export const DECK = [...R].flatMap(r => [...S].map(s => r + s));
const rank = {}, suit = {}; for (const c of DECK) { rank[c] = R.indexOf(c[0]); suit[c] = S.indexOf(c[1]); }
const straight = m => { for (let t = 12; t >= 4; t--) if ((m >> (t - 4) & 31) === 31) return t; return (m & 0b1000000001111) === 0b1000000001111 ? 3 : -1; };
const pack = (cat, ks) => { let n = cat; for (let i = 0; i < 5; i++) n = n * 13 + (ks[i] ?? 0); return n; };
export function score(cards) {
  const n = new Array(13).fill(0), sm = [0, 0, 0, 0], sc = [0, 0, 0, 0]; let m = 0; for (const c of cards) { const r = rank[c], s = suit[c]; n[r]++; m |= 1 << r; sm[s] |= 1 << r; sc[s]++; }
  const f = sc.findIndex(x => x > 4); if (f >= 0) { const t = straight(sm[f]); if (t >= 0) return pack(8, [t]); }
  const by = k => { const o = []; for (let r = 12; r >= 0; r--) if (n[r] === k) o.push(r); return o; }, rest = (...not) => { const o = []; for (let r = 12; r >= 0; r--) if (n[r] && !not.includes(r)) o.push(r); return o; };
  const q = by(4), t = by(3), p = by(2); if (q.length) return pack(7, [q[0], rest(q[0])[0]]); if (t.length > 1 || (t.length && p.length)) return pack(6, [t[0], Math.max(t[1] ?? -1, p[0] ?? -1)]);
  if (f >= 0) { const o = []; for (let r = 12; r >= 0 && o.length < 5; r--) if (sm[f] >> r & 1) o.push(r); return pack(5, o); } const st = straight(m); if (st >= 0) return pack(4, [st]);
  if (t.length) return pack(3, [t[0], ...rest(t[0]).slice(0, 2)]); if (p.length > 1) return pack(2, [p[0], p[1], rest(p[0], p[1])[0]]); if (p.length) return pack(1, [p[0], ...rest(p[0]).slice(0, 3)]); return pack(0, rest().slice(0, 5));
}
export function describe(n) {
  const k = []; for (let i = 0; i < 5; i++) { k.unshift(n % 13); n = Math.floor(n / 13); } const [a, b] = k;
  return [`${NAMES[a]} high`, `a pair of ${many(a)}`, `two pair, ${many(a)} and ${many(b)}`, `three ${many(a)}`, `a straight to the ${NAMES[a]}`, `a flush, ${NAMES[a]} high`, `a full house, ${many(a)} over ${many(b)}`, `four ${many(a)}`, a === 12 ? 'a royal flush' : `a straight flush to the ${NAMES[a]}`][n];
}
