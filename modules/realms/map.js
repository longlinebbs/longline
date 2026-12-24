// Makes the map of a season: land and water, towns that nobody rules yet, and names for all of it.
import { DIRS } from './web/rules.js';
const A = ['Al', 'Bar', 'Cor', 'Dun', 'El', 'Fen', 'Gar', 'Hol', 'Ister', 'Kel', 'Lor', 'Mar', 'Nor', 'Ost', 'Pel', 'Quen', 'Ros', 'Sel', 'Tar', 'Ul', 'Ver', 'Wes', 'Yar', 'Zem', 'Ash', 'Brin', 'Cald', 'Drum', 'Esk', 'Harl'], B = ['mere', 'ford', 'holt', 'wick', 'by', 'den', 'moor', 'stow', 'gate', 'ley', 'march', 'fell', 'combe', 'haven', 'ridge', 'thorpe', 'vale', 'wold', 'burn', 'croft'], ROWS = 'ABCDEFGHJKLMNPQRSTU';
export function world(random, R) {
  const pick = l => l[Math.floor(random() * l.length)], hex = [], by = new Map(); for (let r = -R; r <= R; r++) { let c = 0; for (let q = Math.max(-R, -r - R); q <= Math.min(R, -r + R); q++) { const h = { q, r, id: hex.length, code: ROWS[r + R] + (++c), own: 0 }; by.set(q + ',' + r, h); hex.push(h); } }
  for (const h of hex) h.l = DIRS.map(([a, b]) => by.get(`${h.q + a},${h.r + b}`)?.id).filter(x => x !== undefined);
  // Land comes in patches, around a few seeds of each kind.
  const seeds = Array.from({ length: Math.round(hex.length / 7) }, () => ({ h: pick(hex), t: pick(['plain', 'plain', 'plain', 'wood', 'wood', 'hill', 'hill', 'marsh']) })), far = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
  for (const h of hex) { h.t = seeds.reduce((a, s) => { const d = far(h, s.h) + random() * .9; return d < a[0] ? [d, s.t] : a; }, [99, 'plain'])[1]; const rim = Math.max(Math.abs(h.q), Math.abs(h.r), Math.abs(h.q + h.r)); if (random() < (rim === R ? .4 : .035)) h.t = 'sea'; else if (random() < .05) h.t = 'peak'; }
  const open = h => h.t !== 'sea' && h.t !== 'peak'; let best = [], seen = new Set(); for (const h of hex) if (open(h) && !seen.has(h.id)) { const l = [h.id]; seen.add(h.id); for (const x of l) for (const n of hex[x].l) if (open(hex[n]) && !seen.has(n)) { seen.add(n); l.push(n); } if (l.length > best.length) best = l; } const main = new Set(best); for (const h of hex) if (open(h) && !main.has(h.id)) h.t = 'sea';
  const used = new Set(); for (const h of hex) if (open(h)) { let n; do n = pick(A) + pick(B); while (used.has(n) && used.size < 560); used.add(n); h.n = n; h.guard = random() < .45 ? 0 : 1 + Math.floor(random() * 3); }
  const towns = []; for (const h of [...hex].filter(open).sort(() => random() - .5)) if (towns.length < hex.length / 11 && towns.every(t => far(t, h) >= 3)) { towns.push(h); h.town = { lv: 1 + (random() < .35 ? 1 : 0), b: {} }; h.guard = 5 + h.town.lv * 4 + Math.floor(random() * 4); }
  return hex;
}
// A place for a new realm: open land with open land around it, as far from other rulers as there is. Nobody rules there, and no town is lost to anybody.
// When all of it is taken, realms that nobody rules give some up.
export function place(hex, random) { return spot(hex, random, u => !u) || spot(hex, random, u => u <= 0); }
function spot(hex, random, free) { const far = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2, open = h => h.t !== 'sea' && h.t !== 'peak', taken = hex.filter(h => !free(h.own)), l = hex.filter(h => open(h) && free(h.own) && !h.town && h.l.every(n => free(hex[n].own)) && h.l.filter(n => open(hex[n])).length >= 4).map(h => ({ h, d: Math.min(9, ...taken.map(t => far(t, h))) + random() * .5 + h.l.filter(n => hex[n].t === 'plain').length * .12 })).filter(x => x.d >= 2).sort((a, b) => b.d - a.d); return l[0]?.h || null; }
