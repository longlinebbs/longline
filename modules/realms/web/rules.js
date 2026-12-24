// Rival Realms: what there is and what the numbers are. The turn itself, both screens and "How it works" all read this, so what a screen promises is what happens.
export const RES = { food: 'Food', timber: 'Timber', iron: 'Iron', gold: 'Gold' }, START = { food: 200, timber: 160, iron: 100, gold: 200 }, START_TROOPS = { spear: 10, bow: 6, horse: 4, ram: 0 };
// Land: name, what a day of it brings, what it adds for whoever defends it, and its letter on a map of letters.
export const LAND = { plain: ['Plains', { food: 7 }, 0, '.'], wood: ['Forest', { timber: 5, food: 2 }, .2, '^'], hill: ['Hills', { iron: 4, food: 2 }, .3, 'n'], marsh: ['Marsh', { food: 3, timber: 2 }, .1, '~'], peak: ['Mountains', null, 0, 'A'], sea: ['Water', null, 0, ' '] };
// Troops, by the company: name, strength, cost, food a day, what they beat, and what they are for.
export const TROOPS = { spear: ['Spears', 10, { gold: 10, timber: 6 }, 1, 'horse', 'Good against horse'], bow: ['Bows', 10, { gold: 12, timber: 10 }, 1, 'spear', 'Good against spears'], horse: ['Horse', 13, { gold: 20, iron: 8 }, 2, 'bow', 'Good against bows'], ram: ['Rams', 3, { gold: 25, timber: 25, iron: 5 }, 1, '', 'Break walls'] }, EDGE = .5, LUCK = .1, MILITIA = 4;
// What a town can build, up to three of each: name, cost of the first, what it does.
export const BUILD = { market: ['Market', { timber: 50, gold: 30 }, '12 gold a day'], granary: ['Granary', { timber: 60 }, '8 food a day, and room for 250 more of everything'], barracks: ['Barracks', { timber: 50, iron: 30, gold: 20 }, '4 more companies can be raised a day'], walls: ['Walls', { iron: 40, timber: 50, gold: 20 }, '25% more strength for whoever defends the town'], school: ['School', { timber: 40, gold: 60 }, '5 learning a day'] }, MOST = 3, TOWN = { gold: 9, food: 6, raise: 3, learn: 2 }, TOWN_MOST = 5, ROOM = 500;
export const building = (k, lv) => Object.fromEntries(Object.entries(BUILD[k][1]).map(([r, n]) => [r, n * (lv + 1)])), growing = lv => ({ food: 90 * lv, timber: 70 * lv, gold: 60 * lv }), raising = (k, n) => Object.fromEntries(Object.entries(TROOPS[k][2]).map(([r, x]) => [r, x * n]));
// Learning, in four branches of three. The second of a branch needs the first.
export const LEARN = { crops: ['Crop rotation', 'Land', 80, '25% more food'], mines: ['Sawmills and pumps', 'Land', 170, '25% more timber and iron'], canals: ['Canals', 'Land', 320, '20% more of everything that land brings'], coin: ['Coinage', 'Trade', 80, '25% more gold'], fairs: ['Fairs', 'Trade', 170, 'The Fair takes a third and not half'], banks: ['Banks', 'Trade', 320, '25% more gold, and room for half as much again'], drill: ['Drill', 'War', 80, '10% more strength when attacking'], masons: ['Masonry', 'War', 170, '15% more strength when defending your own land'], stirrup: ['Stirrups', 'War', 320, 'Horse is a quarter stronger'], roads: ['Roads', 'Crown', 80, 'Troops march three provinces through friendly land, and not two'], envoys: ['Envoys', 'Crown', 170, 'One more ally, and you see the troops of everybody you border on, everywhere'], law: ['Law', 'Crown', 320, 'Town militias are twice as strong'] }, BRANCH = { Land: ['crops', 'mines', 'canals'], Trade: ['coin', 'fairs', 'banks'], War: ['drill', 'masons', 'stirrup'], Crown: ['roads', 'envoys', 'law'] }, BASE_LEARN = 6;
export const needs = k => { const b = BRANCH[LEARN[k][1]], i = b.indexOf(k); return i ? b[i - 1] : ''; };
export const ALLIES = 2, PEACE = [5, 30], NOTICE = 1, AFTER_PACT = 3, LEAVE = 7, OFFERS = 8;
// Three ways to win before the last day.
export const CROWN = { share: .35, least: 6, turns: 5 }, WONDER = { stages: 5, cost: { food: 250, timber: 250, iron: 200, gold: 300 }, needs: 'fairs', name: 'the Great Lighthouse' }, BOOK = 500, FIRST_WIN = 20;
export const POINTS = { land: 10, town: 25, learn: 20, troop: 1, stage: 40 }, FAIR = [.5, .67];
export const say = n => Math.round(n).toLocaleString('en-US'), many = (n, w, p = w + 's') => `${say(n)} ${n === 1 ? w : p}`, bill = c => Object.entries(c).filter(x => x[1]).map(([r, n]) => `${say(n)} ${RES[r].toLowerCase()}`).join(', '), list = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`, host = t => list(Object.entries(t || {}).filter(x => x[1]).map(([k, n]) => `${say(n)} ${n === 1 ? TROOPS[k][0].toLowerCase().replace(/s$/, '') : TROOPS[k][0].toLowerCase()}`)) || 'nobody', count = t => Object.values(t || {}).reduce((a, b) => a + b, 0), can = (have, c) => Object.entries(c).every(([r, n]) => (have[r] || 0) >= n);
export const sum = l => l.reduce((a, t) => { for (const k of Object.keys(TROOPS)) a[k] += t[k] || 0; return a; }, { spear: 0, bow: 0, horse: 0, ram: 0 });

/* ---- strength ---- */
// How strong a host is against another. Troops that beat what they meet count for up to half as much again.
export function strength(t, foe, { learn = [], attack = false, own = false, land = 0, walls = 0, militia = 0 } = {}) {
  const n = count(foe) || 1; let s = 0; for (const [k, T] of Object.entries(TROOPS)) s += (t[k] || 0) * T[1] * (1 + EDGE * (T[4] ? (foe[T[4]] || 0) / n : 0)) * (k === 'horse' && learn.includes('stirrup') ? 1.25 : 1); s += militia * 10;
  const breach = walls ? Math.max(0, 1 - (foe.ram || 0) / (4 * walls)) : 0; return s * (attack && learn.includes('drill') ? 1.1 : 1) * (1 + land + .25 * walls * breach) * (own && learn.includes('masons') ? 1.15 : 1);
}
// What is left of the two sides, as a share of each. The winner loses little if it was much stronger.
export const outcome = (a, d) => { const won = a > d, hi = Math.max(a, d) || 1, r = Math.min(a, d) / hi; return { won, win: 1 - .6 * r ** 1.6, lose: .5 * r }; };
// What a screen may say before a march. `sure` is false when the other side is not known.
export function forecast(a, d) { if (!d) return 'The land is empty.'; const r = a / d; return r >= 1.6 ? 'You win for certain, and lose few.' : r >= 1.23 ? 'You win for certain.' : r > 1 ? 'You will probably win.' : r > .82 ? 'You will probably lose.' : 'You lose for certain.'; }

/* ---- the map ---- */
export const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
// Where troops can march from a place. `W` has hex, a list with own and l (the neighbors), and friend(uid), which says whose land may be crossed.
export function reach(W, from, steps, enter) { const at = new Map([[from, [from]]]); let edge = [from]; const out = new Map(); for (let i = 0; i < steps; i++) { const next = []; for (const h of edge) for (const n of W.hex[h].l) { if (at.has(n)) continue; const path = [...at.get(h), n]; if (W.friend(W.hex[n].own)) { at.set(n, path); out.set(n, path); next.push(n); } else if (!out.has(n) && enter(n)) out.set(n, path); } edge = next; } return out; }
