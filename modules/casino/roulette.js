// Roulette: one wheel, one zero, everybody's chips on the same cloth.
import { Table, wholeChips } from './table.js';

export const BETTING = 25000, SPIN = 8000, AFTER = 6000, SPOT = 500, TOTAL = 2000;
export const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const SPOTS = { red: n => RED.has(n), black: n => n > 0 && !RED.has(n), odd: n => n % 2 === 1, even: n => n > 0 && n % 2 === 0, low: n => n >= 1 && n <= 18, high: n => n >= 19, d1: n => n >= 1 && n <= 12, d2: n => n >= 13 && n <= 24, d3: n => n >= 25, c1: n => n % 3 === 1, c2: n => n % 3 === 2, c3: n => n > 0 && n % 3 === 0 };
for (let i = 0; i <= 36; i++) SPOTS['n' + i] = n => n === i;
export const pays = (spot, n) => !Object.hasOwn(SPOTS, spot) || !SPOTS[spot](n) ? 0 : spot[0] === 'n' ? 36 : /^[dc]\d/.test(spot) ? 3 : 2; // chips returned for each chip bet, stake included

export class Roulette extends Table {
  constructor(house, saved = {}) { super('roulette', house); this.history = saved.history || []; this.bets = new Map(); this.result = null; this.results = []; this.last = new Map(); }
  bet(u, spot, amount) {
    this.need(this.phase === 'open' || this.phase === 'betting', 'No more bets until the ball lands.'); this.need(Object.hasOwn(SPOTS, String(spot)), 'There is no such bet.'); amount = wholeChips(this.need, amount, 1, SPOT);
    const b = this.bets.get(u.id) || { uid: u.id, name: u.name, spots: {} }, sum = Object.values(b.spots).reduce((a, c) => a + c, 0); this.need((b.spots[spot] || 0) + amount <= SPOT, `${SPOT} chips is the most on one spot.`); this.need(sum + amount <= TOTAL, `${TOTAL.toLocaleString('en')} chips is the most on one spin.`);
    this.house.take(u.id, amount, this.id); b.spots[spot] = (b.spots[spot] || 0) + amount; this.bets.set(u.id, b); this.ready.delete(u.id); if (this.phase === 'open') this.go('betting', BETTING); this.dirty = true;
  }
  clear(u) { const b = this.bets.get(u.id); if (!b) return; this.need(this.phase === 'betting', 'The bets are down.'); this.house.refund(u.id, this.id); this.bets.delete(u.id); this.ready.delete(u.id); if (!this.bets.size) this.go('open'); else this.hurry([...this.bets.keys()]); this.dirty = true; }
  again(u) {
    const l = this.last.get(u.id); this.need(l, 'You have no earlier bet to repeat.'); this.need(!this.bets.has(u.id), 'You have already bet this spin.'); this.need(this.phase === 'open' || this.phase === 'betting', 'No more bets until the ball lands.');
    this.house.take(u.id, Object.values(l).reduce((a, c) => a + c, 0), this.id); this.bets.set(u.id, { uid: u.id, name: u.name, spots: { ...l } }); this.ready.delete(u.id); if (this.phase === 'open') this.go('betting', BETTING); this.dirty = true;
  }
  setReady(u) { this.need(this.phase === 'betting' && this.bets.has(u.id), 'Place a bet first.'); this.ready.add(u.id); this.hurry([...this.bets.keys()]); this.dirty = true; }
  tick() {
    if (!this.due) return;
    if (this.phase === 'betting') { this.result = this.house.random(37); this.news = ''; return this.go('spinning', SPIN); }
    if (this.phase === 'spinning') {
      const n = this.result; this.results = [...this.bets.values()].map(b => { const won = Object.entries(b.spots).reduce((a, [s, c]) => a + c * pays(s, n), 0), put = Object.values(b.spots).reduce((a, c) => a + c, 0); if (won) this.house.pay(b.uid, won); this.last.set(b.uid, b.spots); return { name: b.name, uid: b.uid, net: won - put, won }; }); this.house.settle(this.id);
      this.history = [n, ...this.history].slice(0, 16); this.house.keep?.({ history: this.history }); this.news = `${n}, ${n ? (RED.has(n) ? 'red' : 'black') : 'the house number'}.`; return this.go('done', AFTER);
    }
    if (this.phase === 'done') { this.bets.clear(); this.ready.clear(); this.results = []; this.result = null; this.news = ''; if (this.last.size > 500) this.last.clear(); this.go('open'); }
  }
  state(uid) { const showing = this.phase === 'spinning' || this.phase === 'done'; return { ...this.base, result: showing ? this.result : null, history: this.history, bets: [...this.bets.values()].map(b => ({ name: b.name, me: b.uid === uid, spots: b.spots, ready: this.ready.has(b.uid) })), results: this.results.map(({ name, net, won, uid: u }) => ({ name, net, won, me: u === uid })), canRepeat: this.last.has(uid) && !this.bets.has(uid), most: SPOT }; }
}
