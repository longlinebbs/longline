// The bingo hall: 75-ball bingo, up to four cards each, a different pattern every game.
import { Table } from './table.js';

export const CARD = 10, MOST = 4, SELLING = 30000, BALL = 3500, AFTER = 11000, JACKPOT = 250;
const row = r => [0, 1, 2, 3, 4].map(c => r * 5 + c), col = c => [0, 1, 2, 3, 4].map(r => r * 5 + c), D1 = [0, 6, 12, 18, 24], D2 = [4, 8, 12, 16, 20];
// `jackpot`: finish within this many balls to take the jackpot. Each is about a 1 in 300 chance for one card.
export const PATTERNS = {
  line: { name: 'Any line', how: 'Five in a row, in any direction.', sets: [0, 1, 2, 3, 4].flatMap(i => [row(i), col(i)]).concat([D1, D2]), jackpot: 14 },
  corners: { name: 'Four corners', how: 'The four corner squares.', sets: [[0, 4, 20, 24]], jackpot: 19 },
  x: { name: 'Big X', how: 'Both diagonals.', sets: [[...new Set([...D1, ...D2])]], jackpot: 38 },
  cross: { name: 'Crossroads', how: 'The middle row and the middle column.', sets: [[...new Set([...row(2), ...col(2)])]], jackpot: 38 },
  frame: { name: 'Picture frame', how: 'Every square around the edge.', sets: [[...new Set([...row(0), ...row(4), ...col(0), ...col(4)])]], jackpot: 55 },
  blackout: { name: 'Blackout', how: 'The whole card.', sets: [Array.from({ length: 25 }, (_, i) => i)], jackpot: 62 },
};
export const ORDER = ['line', 'corners', 'x', 'line', 'cross', 'frame', 'line', 'blackout'];
export const letter = n => 'BINGO'[Math.floor((n - 1) / 15)];
export const wins = (card, called, pattern) => PATTERNS[pattern].sets.find(s => s.every(i => card[i] === 0 || called.has(card[i]))) || null;
export const toGo = (card, called, pattern) => Math.min(...PATTERNS[pattern].sets.map(s => s.filter(i => card[i] !== 0 && !called.has(card[i])).length));

export class Bingo extends Table {
  constructor(house, saved = {}) { super('bingo', house); this.jackpot = saved.jackpot || JACKPOT; this.game = saved.game || 0; this.players = new Map(); this.called = []; this.drum = []; this.houseCards = []; this.claims = new Map(); this.winners = []; this.pot = 0; }
  get pattern() { return ORDER[this.game % ORDER.length]; }
  card() { const c = []; for (let k = 0; k < 5; k++) { const pool = this.shuffle(Array.from({ length: 15 }, (_, i) => k * 15 + i + 1)); for (let r = 0; r < 5; r++) c[r * 5 + k] = pool[r]; } c[12] = 0; return c; }
  buy(u, count) {
    this.need(this.phase === 'open' || this.phase === 'selling', this.phase === 'calling' ? 'This game has started. Buy cards for the next one.' : 'Cards go on sale in a moment.');
    count = Number(count); const p = this.players.get(u.id) || { uid: u.id, name: u.name, cards: [], auto: false, hold: 0 }; this.need(Number.isInteger(count) && count > 0 && p.cards.length + count <= MOST, `You can hold up to ${MOST} cards.`);
    this.house.take(u.id, count * CARD, this.id); for (let i = 0; i < count; i++) p.cards.push(this.card()); this.players.set(u.id, p); this.pot += count * CARD; this.ready.delete(u.id); if (this.phase === 'open') this.go('selling', SELLING); this.dirty = true;
  }
  setAuto(u, on) { const p = this.players.get(u.id); if (p) p.auto = !!on; this.dirty = true; }
  setReady(u) { this.need(this.phase === 'selling' && this.players.has(u.id), 'Buy a card first.'); this.ready.add(u.id); this.hurry([...this.players.keys()]); this.dirty = true; }
  start() {
    // With one or two callers the house plays too, and pays for its cards like anyone else.
    const n = this.players.size; this.houseCards = Array.from({ length: Math.max(0, 3 - n) * 3 }, () => this.card()); this.pot += this.houseCards.length * CARD;
    this.drum = this.shuffle(Array.from({ length: 75 }, (_, i) => i + 1)); this.called = []; this.claims.clear(); this.winners = []; this.news = ''; this.go('calling', 2500);
  }
  // A caller says "bingo". Everyone who claims before the next ball shares the pot.
  claim(u) {
    const p = this.players.get(u.id); this.need(this.phase === 'calling' && p && this.called.length, 'There is no game to claim.'); if (this.claims.has(u.id)) return true; this.need(this.called.length >= p.hold, 'After a false call you sit out two balls.');
    const set = new Set(this.called), i = p.cards.findIndex(c => wins(c, set, this.pattern)); if (i < 0) { p.hold = this.called.length + 2; this.news = `${p.name} called too soon.`; this.dirty = true; return false; }
    this.claims.set(u.id, { uid: u.id, name: p.name, card: p.cards[i], cells: wins(p.cards[i], set, this.pattern) }); this.news = `${p.name} calls bingo!`; this.dirty = true; return true;
  }
  tick() {
    if (!this.due) return;
    if (this.phase === 'selling') return this.start();
    if (this.phase === 'calling') {
      if (this.called.length) {
        // The ball has had its time. Now claim for callers on automatic, callers who dropped off, and the house.
        const set = new Set(this.called), last = this.called.length === 75; for (const p of this.players.values()) if ((p.auto || last || !this.house.online(p.uid)) && !this.claims.has(p.uid)) { const c = p.cards.find(c => wins(c, set, this.pattern)); if (c) this.claims.set(p.uid, { uid: p.uid, name: p.name, card: c, cells: wins(c, set, this.pattern) }); }
        const hc = this.houseCards.find(c => wins(c, set, this.pattern)); if (hc) this.claims.set(0, { uid: 0, name: 'The house', card: hc, cells: wins(hc, set, this.pattern) }); if (this.claims.size) return this.finish();
      }
      this.called.push(this.drum.pop()); this.go('calling', BALL); return;
    }
    if (this.phase === 'done') { this.players.clear(); this.houseCards = []; this.called = []; this.claims.clear(); this.winners = []; this.ready.clear(); this.pot = 0; this.news = ''; this.game++; this.house.keep?.({ jackpot: this.jackpot, game: this.game }); this.go('open'); }
  }
  finish() {
    // One chip in ten feeds the jackpot. The rest is shared by the winners; a share the house wins leaves the game.
    const all = [...this.claims.values()], people = all.filter(w => w.uid), cut = Math.floor(this.pot / 10), share = Math.floor((this.pot - cut) / all.length); this.jackpot += cut;
    const hit = this.called.length <= PATTERNS[this.pattern].jackpot && people.length > 0, bonus = hit ? Math.floor(this.jackpot / people.length) : 0; if (hit) this.jackpot = JACKPOT;
    this.winners = all.map(w => ({ ...w, prize: share + (w.uid ? bonus : 0) })); for (const w of this.winners) if (w.uid) this.house.pay(w.uid, w.prize); this.house.settle(this.id);
    const names = all.map(w => w.name), many = names.length > 1; this.news = `${many ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)} win ${share.toLocaleString('en')} chips each` : `${names[0]} wins ${share.toLocaleString('en')} chips`} on ball ${this.called.length}.${hit ? ` And the jackpot: ${bonus.toLocaleString('en')} chips${people.length > 1 ? ' each' : ''}!` : ''}`; this.house.keep?.({ jackpot: this.jackpot, game: this.game }); this.go('done', AFTER);
  }
  state(uid) {
    const p = this.players.get(uid), pt = PATTERNS[this.pattern], set = new Set(this.called), next = PATTERNS[ORDER[(this.game + 1) % ORDER.length]];
    return { ...this.base, price: CARD, most: MOST, pattern: { id: this.pattern, name: pt.name, how: pt.how, sets: pt.sets, jackpot: pt.jackpot }, next: next.name, pot: this.pot, jackpot: this.jackpot, called: this.called, players: [...this.players.values()].map(x => ({ name: x.name, n: x.cards.length, ready: this.ready.has(x.uid), near: this.phase === 'calling' ? Math.min(...x.cards.map(c => toGo(c, set, this.pattern))) : null })), house: this.houseCards.length,
      winners: this.winners.map(({ name, card, cells, prize }) => ({ name, card, cells, prize })), mine: p ? { cards: p.cards, auto: p.auto, ready: this.ready.has(uid), held: Math.max(0, p.hold - this.called.length), claimed: this.claims.has(uid) } : null };
  }
}
