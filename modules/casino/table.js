// What every table shares: a phase with a deadline, the people at stake, and a way to say "something changed".
export class Table {
  // house: { now, random(n), take(uid, amount, game), pay(uid, amount), settle(game), online(uid), need, note(uid, text) }
  constructor(id, house) { this.id = id; this.house = house; this.need = house.need; this.phase = 'open'; this.until = 0; this.dirty = true; this.ready = new Set(); this.news = ''; }
  go(phase, ms = 0) { this.phase = phase; this.until = ms ? this.house.now() + ms : 0; this.length = ms; this.dirty = true; }
  get due() { return this.until > 0 && this.house.now() >= this.until; }
  get base() { return { phase: this.phase, left: this.until ? Math.max(0, this.until - this.house.now()) : 0, length: this.length || 0, news: this.news }; }
  // When everyone with something at stake says they are ready, stop waiting.
  hurry(uids) { if (uids.length && uids.every(u => this.ready.has(u) || !this.house.online(u)) && uids.some(u => this.ready.has(u))) this.until = this.house.now(); }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = this.house.random(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
}
export const wholeChips = (need, n, min, max) => { n = Number(n); need(Number.isInteger(n) && n >= min && n <= max, `Bets here run from ${min} to ${max.toLocaleString('en')} chips.`); return n; };
