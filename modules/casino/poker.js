// Texas hold'em, no limit, six seats, blinds of 5 and 10. With one or two callers the house sends players to fill the table.
// House players see only their own cards and the board, the same as anyone.
import { Table, wholeChips } from './table.js';
import { DECK, score, describe } from './hands.js';

export const SEATS = 6, SMALL = 5, BIG = 10, MINBUY = 100, MAXBUY = 1000, TURN = 25000, AFTER = 7000, HOUSE_STACK = 500, HOUSE = ['Dot', 'Ringo', 'Zero'];
const STREETS = ['preflop', 'flop', 'turn', 'river'];

export class Poker extends Table {
  constructor(house) { super('poker', house); this.seats = Array(SEATS).fill(null); this.clear(); this.button = -1; }
  clear() { this.board = []; this.deck = []; this.turn = -1; this.cur = 0; this.up = BIG; this.street = ''; this.shown = false; this.results = null; this.raises = 0; }
  get live() { return this.seats.filter(s => s?.in && !s.folded); }
  get pot() { return this.seats.reduce((n, s) => n + (s?.in ? s.put : 0), 0); }
  get playing() { return ['acting', 'between'].includes(this.phase); }
  seatOf(uid) { return this.seats.find(s => s && !s.house && s.uid === uid); }
  after(i, ok) { for (let k = 1; k <= SEATS; k++) { const j = (i + k + SEATS) % SEATS; if (this.seats[j] && ok(this.seats[j])) return j; } return -1; }

  sit(u, n, buy) {
    n = Number(n); this.need(!this.seatOf(u.id), 'You already have a seat.'); this.need(Number.isInteger(n) && n >= 0 && n < SEATS && (!this.seats[n] || (this.seats[n].house && !this.playing)), 'That seat is taken.'); buy = Number(buy); this.need(Number.isInteger(buy) && buy >= MINBUY && buy <= MAXBUY, `Sit down with ${MINBUY} to ${MAXBUY.toLocaleString('en')} chips.`);
    this.house.take(u.id, buy, this.id); this.seats[n] = { uid: u.id, name: u.name, house: false, stack: buy, cards: [], bet: 0, put: 0, in: false, folded: false, acted: false, away: 0, leaving: false, say: '' }; if (this.phase === 'open') this.go('starting', 3000); this.dirty = true;
  }
  leave(u) {
    const i = this.seats.findIndex(s => s && !s.house && s.uid === u.id); if (i < 0) return; const s = this.seats[i];
    if (s.in && this.playing) { s.leaving = true; this.dirty = true; if (this.turn === i) this.move(s, 'fold'); return; } // chips already bet stay in the pot; the rest is cashed out after the hand
    this.cash(i); if (!this.seats.some(x => x && !x.house)) { this.seats.fill(null); this.clear(); this.news = ''; this.go('open'); }
  }
  cash(i) { const s = this.seats[i]; if (!s.house) { this.house.hold(s.uid, 0); if (s.stack) this.house.pay(s.uid, s.stack); } this.seats[i] = null; this.dirty = true; }

  start() {
    for (let i = 0; i < SEATS; i++) { const s = this.seats[i]; if (s && !s.house && (s.leaving || !s.stack || s.away >= 2 || !this.house.here(s.uid, this.id))) { if (!s.stack) this.house.note?.(s.uid, 'You are out of chips at the poker table. Sit down again to buy more.'); else if (s.away >= 2) this.house.note?.(s.uid, 'You missed two turns at poker, so your chips went back to the cashier.'); this.cash(i); } }
    const people = this.seats.filter(s => s && !s.house).length, want = people ? Math.max(0, 3 - people) : 0; let have = this.seats.filter(s => s?.house).length;
    for (let i = SEATS - 1; i >= 0 && have > want; i--) if (this.seats[i]?.house) { this.seats[i] = null; have--; }
    for (const i of [2, 4, 0, 1, 3, 5]) if (have < want && !this.seats[i]) { const name = HOUSE.find(n => !this.seats.some(s => s?.house && s.name === n)); this.seats[i] = { uid: 0, name, house: true, stack: HOUSE_STACK }; have++; }
    this.clear(); this.news = ''; if (!people) { this.seats.fill(null); return this.go('open'); }
    for (const s of this.seats) if (s) { if (s.house && (s.stack < BIG * 5 || s.stack > HOUSE_STACK * 4)) s.stack = HOUSE_STACK; Object.assign(s, { cards: [], bet: 0, put: 0, in: true, folded: false, acted: false, say: '', won: 0, hand: '' }); }
    const all = this.seats.filter(Boolean); this.deck = this.shuffle([...DECK]); this.button = this.after(this.button, () => true); const sb = all.length === 2 ? this.button : this.after(this.button, () => true), bb = this.after(sb, () => true);
    this.pay(this.seats[sb], SMALL); this.pay(this.seats[bb], BIG); this.seats[sb].say = 'Small blind'; this.seats[bb].say = 'Big blind'; this.cur = BIG; for (let k = 0; k < 2; k++) for (const s of all) s.cards.push(this.deck.pop()); this.street = 'preflop'; this.turn = bb; this.step();
  }
  pay(s, n) { n = Math.min(n, s.stack); s.stack -= n; s.bet += n; s.put += n; return n; }

  // Work out who acts next, or close the betting.
  step() {
    const live = this.live; if (live.length === 1) return this.finish(); const able = live.filter(s => s.stack > 0); if (able.length <= 1 && able.every(s => s.bet >= this.cur)) return this.close();
    const i = this.after(this.turn, s => s.in && !s.folded && s.stack > 0 && (!s.acted || s.bet < this.cur)); if (i < 0) return this.close(); this.turn = i; this.go('acting', this.seats[i].house ? 1000 + this.house.random(1300) : TURN);
  }
  close() { this.turn = -1; if (this.street === 'river') return this.finish(); if (this.live.filter(s => s.stack > 0).length <= 1) this.shown = true; this.go('between', this.shown ? 1600 : 800); }
  deal() {
    for (const s of this.seats) if (s) { s.bet = 0; s.acted = false; if (!s.folded && s.stack > 0) s.say = ''; } this.cur = 0; this.up = BIG; this.raises = 0; this.street = STREETS[STREETS.indexOf(this.street) + 1]; this.deck.pop(); for (let i = this.street === 'flop' ? 3 : 1; i; i--) this.board.push(this.deck.pop());
    if (this.shown) return this.street === 'river' ? this.finish() : this.go('between', 1600); this.turn = this.button; this.step();
  }
  act(u, what, to) { const s = this.seats[this.turn]; this.need(this.phase === 'acting' && s && !s.house && s.uid === u.id, 'It is not your turn.'); this.move(s, what, to); s.away = 0; }
  move(s, what, to) {
    const owe = this.cur - s.bet;
    if (what === 'fold') { s.folded = true; s.say = 'Fold'; }
    else if (what === 'call') { const n = this.pay(s, owe); s.acted = true; s.say = s.stack === 0 ? 'All in' : n ? `Call ${n}` : 'Check'; }
    else if (what === 'raise') {
      this.need(!s.acted, 'That all-in was too small to reopen the betting. You can call or fold.'); this.need(this.live.some(x => x !== s && x.stack > 0), 'Everyone else is all in. You can call or fold.'); const top = s.bet + s.stack; to = wholeChips((ok) => this.need(ok, `Raise to between ${Math.min(top, this.cur + this.up)} and ${top} chips.`), to, 1, top); this.need(to > this.cur && (to >= this.cur + this.up || to === top), `The smallest raise is to ${Math.min(top, this.cur + this.up)}.`);
      const up = to - this.cur, first = this.cur === 0; if (up >= this.up) { this.up = up; for (const x of this.seats) if (x && x !== s) x.acted = false; } this.pay(s, to - s.bet); this.cur = to; s.acted = true; this.raises++; s.say = s.stack === 0 ? 'All in' : `${first ? 'Bet' : 'Raise to'} ${to}`;
    } else this.need(false, 'That is not a poker move.');
    this.step();
  }
  // Split what was bet into a main pot and side pots, each open only to those who paid for it.
  pots() {
    const all = this.seats.filter(s => s?.in), live = this.live, out = []; let was = 0; for (const lvl of [...new Set(live.map(s => s.put))].sort((a, b) => a - b)) { out.push({ n: all.reduce((n, s) => n + Math.min(s.put, lvl) - Math.min(s.put, was), 0), who: live.filter(s => s.put >= lvl) }); was = lvl; } const over = all.reduce((n, s) => n + Math.max(0, s.put - was), 0); if (over) out.at(-1).n += over; return out;
  }
  finish() {
    const live = this.live, pot = this.pot; this.turn = -1; for (const s of this.seats) if (s) s.won = 0;
    if (live.length === 1) { live[0].won = pot; this.news = `${live[0].name} takes ${pot.toLocaleString('en')} chips.`; }
    else {
      this.shown = true; for (const s of live) { s.score = score([...s.cards, ...this.board]); s.hand = describe(s.score); }
      for (const p of this.pots()) { const best = Math.max(...p.who.map(s => s.score)); let w = p.who.filter(s => s.score === best); w.sort((a, b) => (this.seats.indexOf(a) - this.button - 1 + 2 * SEATS) % SEATS - (this.seats.indexOf(b) - this.button - 1 + 2 * SEATS) % SEATS); const each = Math.floor(p.n / w.length); let odd = p.n - each * w.length; for (const s of w) { s.won += each + (odd-- > 0 ? 1 : 0); } if (p.who.length === 1) p.who[0].back = p.n; }
      const win = live.filter(s => s.won > (s.back || 0)).sort((a, b) => b.won - a.won); this.news = win.map(s => `${s.name} wins ${(s.won - (s.back || 0)).toLocaleString('en')} with ${s.hand}`).join('. ') + '.'; for (const s of live) s.back = 0;
    }
    for (const s of this.seats) if (s?.in) { s.net = s.won - s.put; s.stack += s.won; if (!s.house) this.house.hold(s.uid, s.stack); } this.results = true; this.go('done', live.length === 1 ? 3500 : AFTER);
  }
  // House players: estimate the chance of winning by dealing the unseen cards at random, then weigh it against the price.
  think(s) {
    const foes = this.live.length - 1, seen = new Set([...s.cards, ...this.board]), rest = DECK.filter(c => !seen.has(c)), N = 160; let won = 0;
    for (let i = 0; i < N; i++) { const need = 2 * foes + 5 - this.board.length; for (let k = 0; k < need; k++) { const j = k + this.house.random(rest.length - k); [rest[k], rest[j]] = [rest[j], rest[k]]; } const b = [...this.board, ...rest.slice(2 * foes, need)], me = score([...s.cards, ...b]); let tie = 1, ok = true; for (let f = 0; f < foes && ok; f++) { const x = score([rest[2 * f], rest[2 * f + 1], ...b]); if (x > me) ok = false; else if (x === me) tie++; } if (ok) won += 1 / tie; }
    const eq = won / N, owe = Math.min(this.cur - s.bet, s.stack), price = owe / (this.pot + owe), edge = eq * (foes + 1), luck = this.house.random(100), top = s.bet + s.stack, canRaise = !s.acted && this.raises < 3 && top > this.cur && this.live.some(x => x !== s && x.stack > 0);
    if (canRaise && (edge > 1.5 ? luck < 65 : owe === 0 ? (edge > 1.2 ? luck < 45 : luck < 8) : luck < 3)) { const size = Math.round((this.pot + owe) * (40 + this.house.random(45)) / 100 / 5) * 5; return ['raise', Math.min(top, Math.max(this.cur + this.up, this.cur + size))]; }
    return owe === 0 || eq - 0.14 * owe / (s.stack + s.put) > price * 1.05 ? ['call'] : ['fold'];
  }
  tick() {
    const s = this.seats[this.turn]; if (this.phase === 'acting' && s && !s.house && (s.leaving || this.due || !this.house.online(s.uid))) { if (this.due) s.away++; return this.move(s, this.cur > s.bet || s.leaving ? 'fold' : 'call'); }
    if (!this.due) return; if (this.phase === 'acting') return this.move(s, ...this.think(s)); if (this.phase === 'between') return this.deal(); if (this.phase === 'starting' || this.phase === 'done') return this.start();
  }
  state(uid) {
    const me = this.seatOf(uid), mine = this.phase === 'acting' && me && this.seats[this.turn] === me, top = me ? me.bet + me.stack : 0;
    return { ...this.base, street: this.street, board: this.board, pot: this.pot, cur: this.cur, button: this.button, turn: this.turn, small: SMALL, big: BIG, buy: [MINBUY, MAXBUY], seats: this.seats.map(s => s && { name: s.name, me: s === me, house: s.house, stack: s.stack, bet: s.bet || 0, in: !!s.in, folded: !!s.folded, say: s.say || '', cards: s.in ? (s === me || (this.shown && !s.folded) ? s.cards : s.cards.map(() => null)) : [], leaving: !!s.leaving, won: this.phase === 'done' ? s.won || 0 : 0, net: this.phase === 'done' && s.in ? s.net : null, hand: this.phase === 'done' && this.shown && !s.folded ? s.hand : '' }), seated: !!me, leaving: !!me?.leaving,
      hold: me?.in && !me.folded && this.board.length >= 3 ? describe(score([...me.cards, ...this.board])) : '', legal: mine ? { call: Math.min(this.cur - me.bet, me.stack), raise: !me.acted && top > this.cur && this.live.some(x => x !== me && x.stack > 0), min: Math.min(top, this.cur + this.up), max: top, bet: me.bet } : null };
  }
}
