// Draws a galaxy from a number. The same number gives the same stars, so only the number is kept.
import { STATIONS, WORLDS } from './web/rules.js';
export const rng = seed => { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); let a = h >>> 0; return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const A = 'Ar Bel Cor Dun El Fen Gar Hal Is Jor Kel Lor Mar Nev Or Pel Quor Ros Sel Tar Ul Ver Wen Yar Zel Ash Bran Cael Dre Ost Tov Ryn Sab Lum Vash Nim'.split(' '), B = 'a e i o u an en or ar in al is a e o'.split(' '), C = 'dis mora ton vell ra nus thas lune gard mir reach sk vane holm dra pol len wick by stad fell ros kar tine'.split(' '), TAIL = ['', '', '', '', '', ' Prime', ' Minor', ' Gate', ' Rest', ' Deep', ' Light', ' Cross'];
// Version 2 sees to it that there are ruins enough for every relic. A galaxy from version 1 keeps the stars it has.
export const RUINS = 12;
export function galaxy(seed, n, v = 2) {
  const r = rng(seed), pick = l => l[Math.floor(r() * l.length)], S = [], used = new Set(['Meridian']), types = Object.keys(STATIONS).filter(k => k !== 'hub'), core = Math.max(12, Math.round(n * .13)), march = Math.round(n * .5); let made = 0;
  for (let i = 0; i < n; i++) { const a = i * 2.399963 + (r() - .5) * .35, d = Math.sqrt(i) * 10 + (i ? (r() - .5) * 5 : 0); let name = 'Meridian'; while (i && used.has(name)) name = pick(A) + pick(B) + pick(C) + pick(TAIL); used.add(name); S.push({ id: i, name, x: Math.round(Math.cos(a) * d * 10) / 10, y: Math.round(Math.sin(a) * d * 10) / 10, reg: i < core ? 0 : i < march ? 1 : 2, l: [], st: '', w: null, ruin: false }); }
  const far = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2, join = (a, b) => { if (a !== b && !a.l.includes(b.id)) { a.l.push(b.id); b.l.push(a.id); } };
  for (const s of S.slice(1)) { const near = S.slice(0, s.id).sort((a, b) => far(a, s) - far(b, s)); join(s, near.find(x => x.l.length < 5) || near[0]); } // each star joins one nearer the middle, so all of them can be reached
  for (const s of S) { const want = 2 + (r() < .45) + (s.reg === 0), near = S.filter(x => x !== s && !s.l.includes(x.id)).sort((a, b) => far(a, s) - far(b, s)).slice(0, 5); for (const x of near) if (s.l.length < want && x.l.length < 5) join(s, x); } for (const s of S) s.l.sort((a, b) => a - b);
  for (const s of S) { if (!s.id) { s.st = 'hub'; continue; } const p = [.62, .34, .13][s.reg]; if (r() < p || s.id <= types.length) s.st = types[made++ % types.length]; else if (r() < [.15, .45, .45][s.reg]) s.w = { t: pick(Object.keys(WORLDS)), z: 1 + Math.floor(r() * 3) }; else if (r() < [0, .2, .4][s.reg]) s.ruin = true; }
  if (v > 1) { const more = [...S.filter(s => s.reg && !s.st && !s.w && !s.ruin).reverse(), ...S.filter(s => s.reg === 2 && s.w).reverse()]; while (S.filter(s => s.ruin).length < RUINS && more.length) { const s = more.shift(); s.w = null; s.ruin = true; } }
  return S;
}
// The cheapest way between two stars, over those that `ok` allows.
export function route(S, from, to, ok = () => true) { if (from === to) return []; const back = new Map([[from, -1]]), q = [from]; while (q.length) { const at = q.shift(); for (const x of S[at].l) if (!back.has(x) && (x === to || ok(x))) { back.set(x, at); if (x === to) { const p = []; for (let y = to; y !== from; y = back.get(y)) p.unshift(y); return p; } q.push(x); } } return null; }
export function reach(S, from, most, ok = () => true) { const d = new Map([[from, 0]]), q = [from]; while (q.length) { const at = q.shift(), n = d.get(at); if (n < most) for (const x of S[at].l) if (!d.has(x) && ok(x)) { d.set(x, n + 1); q.push(x); } } return d; }
