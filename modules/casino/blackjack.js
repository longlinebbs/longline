// Blackjack: five seats, six decks shuffled every hand, dealer stands on every 17, naturals pay 3 to 2, one split.
import { Table, wholeChips } from './table.js';

export const BETTING = 15000, TURN = 20000, STEP = 900, AFTER = 7000, MIN = 5, MAX = 500, SEATS = 5;
export const points = c => 'A' === c[0] ? 11 : 'TJQK'.includes(c[0]) ? 10 : Number(c[0]);
export function total(cards) { let t = cards.reduce((a, c) => a + points(c), 0), aces = cards.filter(c => c[0] === 'A').length; while (t > 21 && aces) { t -= 10; aces--; } return { t, soft: aces > 0 }; }
const natural = h => h.cards.length === 2 && !h.split && total(h.cards).t === 21;

export class Blackjack extends Table {
  constructor(house) { super('blackjack', house); this.seats = Array(SEATS).fill(null); this.dealer = []; this.hidden = true; this.shoe = []; this.at = null; }
  seatOf(uid) { return this.seats.find(s => s?.uid === uid); }
  draw() { return this.shoe.pop(); }
  sit(u, n) { n = Number(n); this.need(!this.seatOf(u.id), 'You already have a seat.'); this.need(Number.isInteger(n) && n >= 0 && n < SEATS && !this.seats[n], 'That seat is taken.'); this.seats[n] = { uid: u.id, name: u.name, bet: 0, hands: [], missed: 0, net: null }; this.dirty = true; }
  stand_(u) { const i = this.seats.findIndex(s => s?.uid === u.id); if (i < 0) return; const s = this.seats[i]; if (s.bet) { this.need(this.phase === 'betting', 'Finish the hand first.'); this.house.refund(u.id, this.id); } this.seats[i] = null; if (this.phase === 'betting') { if (!this.seats.some(x => x?.bet)) this.go('open'); else this.rush(); } this.dirty = true; }
  rush() { const s = this.seats.filter(Boolean); if (s.every(x => x.bet)) this.until = this.house.now(); }
  bet(u, amount) { const s = this.seatOf(u.id); this.need(s, 'Take a seat first.'); this.need(this.phase === 'open' || this.phase === 'betting', 'Wait for the next hand.'); this.need(!s.bet, 'Your bet is down.'); amount = wholeChips(this.need, amount, MIN, MAX); this.house.take(u.id, amount, this.id); s.bet = amount; s.missed = 0; if (this.phase === 'open') this.go('betting', BETTING); this.rush(); this.dirty = true; }
  deal() {
    this.shoe = this.shuffle(Array.from({ length: 6 }, () => [...'A23456789TJQK'].flatMap(r => [...'SHDC'].map(s => r + s))).flat()); const p = this.seats.filter(s => s?.bet); for (const s of this.seats) if (s) { s.hands = []; s.net = null; if (!s.bet) s.missed++; }
    for (const s of p) s.hands = [{ cards: [], bet: s.bet, done: false, split: false, result: '' }]; this.dealer = []; this.hidden = true; for (let i = 0; i < 2; i++) { for (const s of p) s.hands[0].cards.push(this.draw()); this.dealer.push(this.draw()); } for (const s of p) if (natural(s.hands[0])) s.hands[0].done = true;
    this.news = ''; if (total(this.dealer).t === 21) { this.at = null; return this.go('dealer', STEP); } this.at = null; this.next();
  }
  next() { for (let i = 0; i < SEATS; i++) for (let j = 0; j < (this.seats[i]?.hands.length || 0); j++) if (!this.seats[i].hands[j].done) { this.at = [i, j]; return this.go('turns', TURN); } this.at = null; this.go('dealer', STEP); }
  act(u, what) {
    this.need(this.phase === 'turns' && this.at, 'No hand is being played.'); const s = this.seats[this.at[0]]; this.need(s.uid === u.id, 'It is not your turn.'); const h = s.hands[this.at[1]], end = () => { if (total(h.cards).t >= 21) h.done = true; h.done ? this.next() : this.go('turns', TURN); };
    if (what === 'hit') { h.cards.push(this.draw()); return end(); } if (what === 'stand') { h.done = true; return this.next(); }
    if (what === 'double') { this.need(h.cards.length === 2, 'You can only double on your first two cards.'); this.house.take(u.id, h.bet, this.id); h.bet *= 2; h.cards.push(this.draw()); h.done = true; return this.next(); }
    if (what === 'split') { this.need(s.hands.length === 1 && h.cards.length === 2 && points(h.cards[0]) === points(h.cards[1]), 'You can split a pair once.'); this.house.take(u.id, h.bet, this.id); const aces = h.cards[0][0] === 'A', [a, b] = h.cards; s.hands = [a, b].map(c => { const x = { cards: [c, this.draw()], bet: h.bet, done: false, split: true, result: '' }; x.done = aces || total(x.cards).t === 21; return x; }); return this.next(); }
    this.need(false, 'That is not a blackjack move.');
  }
  tick() {
    for (let i = 0; i < SEATS; i++) { const s = this.seats[i]; if (s && !s.bet && !s.hands.length && (!this.house.here(s.uid, this.id) || s.missed >= 3)) { this.seats[i] = null; this.dirty = true; if (this.phase === 'betting') this.rush(); } }
    if (this.phase === 'turns' && this.at && !this.house.online(this.seats[this.at[0]].uid)) { this.seats[this.at[0]].hands[this.at[1]].done = true; return this.next(); }
    if (!this.due) return;
    if (this.phase === 'betting') return this.deal(); if (this.phase === 'turns') { this.seats[this.at[0]].hands[this.at[1]].done = true; return this.next(); }
    if (this.phase === 'dealer') {
      if (this.hidden) { this.hidden = false; return this.go('dealer', STEP); } const live = this.seats.some(s => s?.hands.some(h => total(h.cards).t <= 21 && !natural(h))); if (live && total(this.dealer).t < 17) { this.dealer.push(this.draw()); return this.go('dealer', STEP); } return this.settle();
    }
    if (this.phase === 'done') { for (const s of this.seats) if (s) { s.bet = 0; s.hands = []; s.net = null; } this.dealer = []; this.hidden = true; this.news = ''; this.go('open'); }
  }
  settle() {
    const d = total(this.dealer).t, dn = this.dealer.length === 2 && d === 21;
    for (const s of this.seats) { if (!s?.hands.length) continue; let back = 0, put = 0; for (const h of s.hands) { put += h.bet; const t = total(h.cards).t, n = natural(h); let r; if (t > 21) r = ['Bust', 0]; else if (n && !dn) r = ['Blackjack', Math.floor(h.bet * 2.5)]; else if (dn && !n) r = ['Lose', 0]; else if (d > 21 || t > d) r = ['Win', h.bet * 2]; else if (t === d) r = ['Push', h.bet]; else r = ['Lose', 0]; h.result = r[0]; back += r[1]; } s.net = back - put; if (back) this.house.pay(s.uid, back); }
    this.house.settle(this.id); this.news = dn ? 'Dealer has blackjack.' : d > 21 ? `Dealer busts with ${d}.` : `Dealer has ${d}.`; this.go('done', AFTER);
  }
  state(uid) {
    const me = this.seatOf(uid), turn = this.at && this.seats[this.at[0]]?.uid === uid, h = turn ? this.seats[this.at[0]].hands[this.at[1]] : null;
    return { ...this.base, dealer: this.dealer.map((c, i) => i === 1 && this.hidden ? null : c), dealerTotal: this.dealer.length ? total(this.hidden ? this.dealer.slice(0, 1) : this.dealer).t : 0, at: this.at, seats: this.seats.map(s => s && { name: s.name, me: s.uid === uid, bet: s.bet, net: s.net, hands: s.hands.map(x => ({ cards: x.cards, bet: x.bet, result: x.result, ...total(x.cards) })) }), seated: !!me, betDown: !!me?.bet, moves: h ? ['hit', 'stand', ...(h.cards.length === 2 ? ['double'] : []), ...(h.cards.length === 2 && !h.split && points(h.cards[0]) === points(h.cards[1]) ? ['split'] : [])] : [], min: MIN, max: MAX };
  }
}
