// Craps: everyone bets on the same throw, and the dice pass round the table.
import { Table, wholeChips } from './table.js';

export const BETTING = 18000, ROLL = 2800, AFTER = 3800, SPOT = 500, TOTAL = 2000, WAIT = 6000;
const ODDS = { 4: [2, 1], 10: [2, 1], 5: [3, 2], 9: [3, 2], 6: [6, 5], 8: [6, 5] }, PLACE = { 4: [9, 5], 10: [9, 5], 5: [7, 5], 9: [7, 5], 6: [7, 6], 8: [7, 6] }, NUM = ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const SPOTS = ['pass', 'dont', 'odds', 'field', 'seven', 'craps', 'p4', 'p5', 'p6', 'p8', 'p9', 'p10', 'h4', 'h6', 'h8', 'h10'];
const share = (n, [a, b]) => Math.ceil(n * a / b - 0.5); // nearest chip, a half rounding down
// One bet, one throw. Returns [chips handed back, chips still on the table].
export function resolve(spot, n, a, b, point) {
  const t = a + b, win = odds => [n + share(n, odds), 0], lose = [0, 0], stay = [0, n], k = Number(spot.slice(1));
  switch (spot) {
    case 'pass': return point ? (t === point ? win([1, 1]) : t === 7 ? lose : stay) : t === 7 || t === 11 ? win([1, 1]) : t < 4 || t === 12 ? lose : stay;
    case 'dont': return point ? (t === 7 ? win([1, 1]) : t === point ? lose : stay) : t === 2 || t === 3 ? win([1, 1]) : t === 12 ? [n, 0] : t === 7 || t === 11 ? lose : stay;
    case 'odds': return t === point ? win(ODDS[point]) : t === 7 ? lose : stay;
    case 'field': return t === 2 ? win([2, 1]) : t === 12 ? win([3, 1]) : [3, 4, 9, 10, 11].includes(t) ? win([1, 1]) : lose;
    case 'seven': return t === 7 ? win([4, 1]) : lose; case 'craps': return t < 4 || t === 12 ? win([7, 1]) : lose;
  }
  if (!point) return stay; // numbers and hard ways rest during the first throw of a round
  if (spot[0] === 'p') return t === k ? [share(n, PLACE[k]), n] : t === 7 ? lose : stay; return t === k ? (a === b ? win(k === 4 || k === 10 ? [7, 1] : [9, 1]) : lose) : t === 7 ? lose : stay;
}
export class Dice extends Table {
  constructor(house, saved = {}) { super('dice', house); this.history = saved.history || []; this.bets = new Map(); this.point = 0; this.dice = [3, 4]; this.shooter = 0; this.results = []; this.began = 0; }
  sum(b) { return Object.values(b.spots).reduce((n, c) => n + c, 0); }
  open_() { this.need(this.phase === 'open' || this.phase === 'betting', 'Wait for the dice to land.'); }
  locked(spot) { return spot === 'pass' && this.point > 0; }
  bet(u, spot, amount) {
    this.open_(); this.need(SPOTS.includes(spot), 'There is no such bet.'); amount = wholeChips(this.need, amount, 1, SPOT); const b = this.bets.get(u.id) || { uid: u.id, name: u.name, spots: {} }, on = b.spots[spot] || 0;
    if (spot === 'pass' || spot === 'dont') this.need(!this.point, `The point is ${this.point}. Pass and don't pass open again on the next round.`); if (spot === 'odds') { this.need(this.point && b.spots.pass, 'Odds go behind a pass bet, once there is a point.'); this.need(on + amount <= b.spots.pass * 3, `Odds can be up to three times your pass bet, so ${b.spots.pass * 3} here.`); } else this.need(on + amount <= SPOT, `${SPOT} chips is the most on one spot.`);
    this.need(this.sum(b) + amount <= TOTAL, `${TOTAL.toLocaleString('en')} chips is the most you can have on the table.`); this.house.take(u.id, amount, this.id); b.spots[spot] = on + amount; this.bets.set(u.id, b); this.ready.delete(u.id); if (!this.shooter) this.shooter = u.id; if (this.phase === 'open') this.betting(); this.dirty = true;
  }
  betting() { this.began = this.house.now(); this.ready.clear(); this.go('betting', BETTING); }
  pull(b) { let n = 0; for (const [k, c] of Object.entries(b.spots)) if (!this.locked(k)) { n += c; delete b.spots[k]; } if (n) { this.house.hold(b.uid, this.sum(b)); this.house.pay(b.uid, n); } if (!this.sum(b)) this.bets.delete(b.uid); this.dirty = true; return n; }
  clear(u) { const b = this.bets.get(u.id); if (!b) return; this.open_(); this.need(this.pull(b), 'A pass bet stays down until the round is decided.'); this.settleDown(); }
  settleDown() { if (!this.bets.size) { this.point = 0; this.shooter = 0; this.news = ''; this.go('open'); } else if (!this.bets.has(this.shooter)) this.pass(); }
  pass() { const ids = [...this.bets.keys()], here = ids.filter(i => this.house.here(i, this.id)), l = here.length ? here : ids; this.shooter = l[(l.indexOf(this.shooter) + 1) % l.length] || 0; }
  throw_(u) {
    this.need(this.phase === 'betting' && this.bets.has(u.id), 'Place a bet first.'); this.ready.add(u.id); if (u.id === this.shooter && this.house.now() >= this.began + WAIT) this.until = this.house.now(); else this.hurry([...this.bets.keys()]); this.dirty = true;
  }
  tick() {
    if (!this.due) return;
    if (this.phase === 'betting') { this.dice = [this.house.random(6) + 1, this.house.random(6) + 1]; this.news = ''; this.results = []; return this.go('rolling', ROLL); }
    if (this.phase === 'rolling') {
      const [a, b] = this.dice, t = a + b, was = this.point, out = was > 0 && t === 7; this.results = [];
      for (const p of this.bets.values()) { let back = 0, gone = 0; for (const [k, n] of Object.entries(p.spots)) { const [x, left] = resolve(k, n, a, b, was); back += x; gone += n - left; if (left) p.spots[k] = left; else delete p.spots[k]; } if (back || gone) this.results.push({ uid: p.uid, name: p.name, net: back - gone }); this.house.hold(p.uid, this.sum(p)); if (back) this.house.pay(p.uid, back); }
      this.point = was ? (t === was || t === 7 ? 0 : was) : [4, 5, 6, 8, 9, 10].includes(t) ? t : 0; const name = NUM[t][0].toUpperCase() + NUM[t].slice(1), hard = a === b && [4, 6, 8, 10].includes(t) ? `Hard ${NUM[t]}` : name;
      this.news = was ? (out ? 'Seven out. The dice move on.' : t === was ? `${hard}. The point is made!` : `${hard}. The point is still ${NUM[was]}.`) : this.point ? `${hard}. That is the point.` : t === 7 || t === 11 ? `${name}. Pass wins.` : `${name}. Craps.`; this.out = out; this.history = [{ a, b, s: out ? 'out' : was && t === was ? 'made' : '' }, ...this.history].slice(0, 14); this.house.keep?.({ history: this.history }); return this.go('done', AFTER);
    }
    if (this.phase === 'done') { if (this.out) this.pass(); this.out = false; this.results = []; for (const b of [...this.bets.values()]) if (!this.house.here(b.uid, this.id)) this.pull(b); for (const [k, b] of this.bets) if (!this.sum(b)) this.bets.delete(k); this.settleDown(); if (this.bets.size) this.betting(); }
  }
  state(uid) {
    const show = this.phase === 'rolling' || this.phase === 'done', b = this.bets.get(uid); return { ...this.base, dice: this.dice, rolled: show, point: this.point, history: this.phase === 'rolling' ? this.history : this.history, shooter: this.bets.get(this.shooter)?.name || '', mineToThrow: this.shooter === uid, canThrow: this.shooter === uid && this.phase === 'betting', wait: Math.max(0, this.began + WAIT - this.house.now()), bets: [...this.bets.values()].map(x => ({ name: x.name, me: x.uid === uid, spots: x.spots, ready: this.ready.has(x.uid) })), results: this.results.map(r => ({ name: r.name, net: r.net, me: r.uid === uid })), canPull: !!b && Object.keys(b.spots).some(k => !this.locked(k)) };
  }
}
