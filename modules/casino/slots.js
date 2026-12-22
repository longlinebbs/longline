// Slots: a row of machines on one jackpot. Five reels, ten lines, and a ring that everyone on the row answers.
import { Table } from './table.js';

export const SPIN = 2600, LINES = 10, BETS = [1, 2, 5, 10, 25], SEED = 2500, FREE = 8, FRIENDS = 5, PLAYING = 60000;
// S seven, P telephone, M modem, F floppy, J joystick, K key, C coin, W wild (middle reels only), R ring
export const COUNTS = { S: 3, P: 3, M: 4, F: 4, J: 5, K: 5, C: 4, W: 1, R: 1 };
export const PAYS = { S: [50, 200, 1000], P: [30, 120, 500], M: [22, 90, 300], F: [18, 60, 250], J: [12, 40, 150], K: [10, 30, 100], C: [10, 30, 80] }; // for 3, 4 and 5 from the left, times the bet on a line
export const PATHS = [[1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2], [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 0, 0, 0, 1], [1, 2, 2, 2, 1], [0, 1, 1, 1, 0]];
// Each strip is a fixed order of thirty symbols, like a real reel. The outer reels carry a fifth coin in place of the wild.
const ORDER = ['KJMCFSJKPMCJFKRJSMKFCJPKMFJSCK', 'JKCMSJFKPCJMKWFJCSKMRFJPKCMFSK'];
const build = (order, outer) => { const left = { ...COUNTS, ...(outer ? { W: 0, C: 5 } : {}) }, out = []; for (const c of order) if (left[c] > 0) { left[c]--; out.push(c); } for (const c of 'JKCFMPSWR') while (left[c] > 0) { let at = out.length - 1; while (at > 0 && (out[at] === c || out[at - 1] === c)) at--; out.splice(at, 0, c); left[c]--; } return out; };
const turn = (s, k) => [...s.slice(k), ...s.slice(0, k)];
export const STRIPS = [build(ORDER[0], true), build(ORDER[1]), turn(build(ORDER[0]), 11), turn(build(ORDER[1]), 7), turn(build(ORDER[1], true), 17)];

// grid[reel][row] -> every winning line, the number of rings, and whether a line holds five true sevens
export function judge(grid) {
  const wins = []; let jackpot = 0; PATHS.forEach((path, i) => { const line = path.map((r, k) => grid[k][r]), s = line[0]; if (!PAYS[s]) return; let n = 1; while (n < 5 && (line[n] === s || line[n] === 'W')) n++; if (n >= 3) wins.push({ line: i, n, s, pays: PAYS[s][n - 3] }); if (line.every(c => c === 'S')) jackpot++; });
  return { wins, jackpot, rings: grid.flat().filter(c => c === 'R').length };
}
export class Slots extends Table {
  constructor(house, saved = {}) { super('slots', house); this.pot = Math.max(saved.pot || 0, SEED * 100); this.row = new Map(); } // the pot is kept in hundredths of a chip
  get jackpot() { return Math.floor(this.pot / 100); }
  reels() { return STRIPS.map(s => { const k = this.house.random(s.length); return [0, 1, 2].map(r => s[(k + r) % s.length]); }); }
  machine(u) { let m = this.row.get(u.id); if (!m) this.row.set(u.id, m = { uid: u.id, name: u.name, bet: 1, free: 0, freeBet: 1, seq: 0, grid: null, end: 0, last: 0, out: null, won: 0 }); return m; }
  spin(u, bet) {
    const m = this.machine(u); this.need(!m.end, 'Your reels are still turning.'); const free = m.free > 0; if (!free) { bet = Number(bet); this.need(BETS.includes(bet), `Bet ${BETS.join(', ')} chips a line.`); this.house.take(u.id, bet * LINES, this.id); m.bet = bet; this.pot += bet * LINES * 2; } else { m.free--; bet = m.freeBet; } // two chips in every hundred feed the jackpot
    const grid = this.reels(), r = judge(grid), times = free ? 2 : 1; let prize = 0; if (r.jackpot) { prize = Math.floor(this.jackpot * bet / BETS.at(-1)); this.pot = Math.max(SEED * 100, this.pot - prize * 100); } // a bigger bet wins a bigger share, so the jackpot favours nobody
    const wins = r.wins.map(w => ({ ...w, chips: w.pays * bet * times })), total = wins.reduce((n, w) => n + w.chips, 0) + prize; this.house.hold(u.id, total); // what a crash from here on should pay
    Object.assign(m, { grid, seq: m.seq + 1, end: this.house.now() + SPIN, last: this.house.now(), out: { wins, total, prize, rings: r.rings, free, bet } }); this.save(); this.dirty = true;
  }
  stop(u) { const m = this.row.get(u.id); if (m?.end) this.land(m); }
  land(m) {
    m.end = 0; m.won = m.out.total; this.house.hold(m.uid, 0); if (m.won) this.house.pay(m.uid, m.won); const say = []; if (m.out.prize) say.push(`${m.name} wins the jackpot: ${m.out.prize.toLocaleString('en')} chips!`);
    if (m.out.rings >= 3) {
      if (!m.free) m.freeBet = m.out.bet; m.free += FREE; const now = this.house.now(), friends = [...this.row.values()].filter(x => x !== m && now - x.last < PLAYING && this.house.here(x.uid, this.id)).sort((a, b) => b.last - a.last).slice(0, FRIENDS); for (const x of friends) { if (!x.free) x.freeBet = x.out?.bet || x.bet; x.free++; } say.push(`${m.name} shares the luck: ${FREE} free spins${friends.length ? `, and one each for ${friends.map(x => x.name).join(', ')}` : ''}.`);
    } else if (!m.out.prize && m.won >= m.out.bet * LINES * 20) say.push(`${m.name} wins ${m.won.toLocaleString('en')} chips.`);
    if (say.length) { this.news = say.join(' '); this.newsAt = this.house.now(); } this.dirty = true;
  }
  save() { this.house.keep?.({ pot: this.pot }); }
  tick() {
    const now = this.house.now(); for (const m of [...this.row.values()]) { if (m.end && now >= m.end) this.land(m); if (!m.end && !m.free && !this.house.here(m.uid, this.id)) { this.row.delete(m.uid); this.dirty = true; } } // free spins wait for a caller who steps away
    if (this.news && now - this.newsAt > 20000) { this.news = ''; this.dirty = true; }
  }
  state(uid) {
    const m = this.row.get(uid), now = this.house.now(); return { ...this.base, left: m?.end ? Math.max(0, m.end - now) : 0, length: SPIN, jackpot: this.jackpot, bets: BETS, lines: LINES, me: m ? { bet: m.bet, seq: m.seq, grid: m.grid, spinning: !!m.end, free: m.free, freeBet: m.freeBet, out: m.out } : null,
      row: [...this.row.values()].filter(x => x.uid !== uid && this.house.here(x.uid, this.id)).slice(0, 8).map(x => ({ name: x.name, bet: x.bet * LINES, spinning: !!x.end, grid: x.end ? null : x.grid, won: x.end ? null : x.won, free: x.free })) };
  }
}
