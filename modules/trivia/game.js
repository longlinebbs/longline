// One quiz, shared by everyone in the hall. It runs on the server's clock and never sends an answer before time is up.
import crypto from 'node:crypto';
import { BANK } from './questions.js';

export const ROUNDS = 10, VOTE = 15000, ASK = 16000, SHOW = 6500, AFTER = 14000, MIXED = 'Mixed bag';
export const idOf = q => crypto.createHash('sha1').update(q.toLowerCase().replace(/\s+/g, ' ').trim()).digest('base64url').slice(0, 10);
// "question | right | wrong | wrong | wrong | note"
export function parseLine(cat, ln) { const f = ln.split('|').map(x => x.trim()); if (f.length < 5 || f.length > 6 || f.slice(0, 5).some(x => !x)) return null; if (new Set(f.slice(1, 5).map(x => x.toLowerCase())).size < 4) return null; return { id: idOf(f[0]), cat, q: f[0], a: f.slice(1, 5), note: f[5] || '' }; }
export const builtIn = Object.entries(BANK).flatMap(([cat, t]) => t.split('\n').filter(x => x.trim()).map(ln => parseLine(cat, ln) || (() => { throw new Error('Bad question: ' + ln); })()));

export class Trivia {
  // hall: { now, random(n), here(uid), pool() -> questions, recent() -> ids, remember(ids), record(list) }
  constructor(hall) { this.hall = hall; this.dirty = true; this.reset(); }
  reset() { this.phase = 'lobby'; this.until = 0; this.length = 0; this.players = new Map(); this.votes = new Map(); this.options = []; this.deck = []; this.n = -1; this.cat = ''; this.order = []; this.final = null; this.dirty = true; }
  opt(k) { return this.hall.opt?.(k) ?? { rounds: ROUNDS, vote: VOTE / 1000, ask: ASK / 1000, show: SHOW / 1000 }[k]; }
  go(phase, ms) { this.phase = phase; this.length = ms; this.until = ms ? this.hall.now() + ms : 0; this.dirty = true; }
  pick(list, n) { const a = [...list]; for (let i = 0; i < Math.min(n, a.length); i++) { const j = i + this.hall.random(a.length - i); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); }
  need(ok, m) { if (!ok) throw Object.assign(new Error(m), { trivia: true }); }
  join(u) { let p = this.players.get(u.id); if (!p) this.players.set(u.id, p = { uid: u.id, name: u.name, score: 0, streak: 0, right: 0, seen: 0, gain: 0, pick: null, at: 0, idle: 0, was: 0 }); return p; }
  start(u) {
    this.need(this.phase === 'lobby', 'A game is already going. Just answer the next question to join in.'); const n = new Map(); for (const q of this.hall.pool()) n.set(q.cat, (n.get(q.cat) || 0) + 1); const cats = [...n].filter(x => x[1] >= this.opt('rounds')).map(x => x[0]); this.need(n.size, 'There are no questions to ask.');
    this.options = [...this.pick(cats, 3), MIXED]; this.join(u); this.go('vote', this.opt('vote') * 1000);
  }
  vote(u, i) { this.need(this.phase === 'vote', 'Voting has closed.'); this.need(Number.isInteger(i) && i >= 0 && i < this.options.length, 'Pick one of the subjects shown.'); this.join(u); this.votes.set(u.id, i); this.dirty = true; this.hurry(); }
  // Once everyone in the hall has voted there is nothing to wait for.
  hurry() { const all = this.hall.people(); if (all.length && all.every(id => this.votes.has(id))) this.until = Math.min(this.until, this.hall.now() + 1200); }
  begin() {
    const tally = this.options.map((_, i) => [...this.votes.values()].filter(v => v === i).length), top = Math.max(...tally), won = tally.map((t, i) => t === top && (top || i === this.options.length - 1) ? i : -1).filter(i => i >= 0); this.cat = this.options[won[this.hall.random(won.length)]];
    const pool = this.hall.pool().filter(q => this.cat === MIXED || q.cat === this.cat), old = this.hall.recent(), age = new Map(old.map((id, i) => [id, i + 1])); // questions not asked lately come first
    const sorted = this.pick(pool, pool.length).sort((a, b) => (age.get(a.id) || 0) - (age.get(b.id) || 0)); let deck = sorted.slice(0, this.opt('rounds')); if (this.cat === MIXED) { const by = new Map(); deck = []; for (const limit of [1, 2, 99]) for (const q of sorted) if (deck.length < this.opt('rounds') && !deck.includes(q) && (by.get(q.cat) || 0) < limit) { deck.push(q); by.set(q.cat, (by.get(q.cat) || 0) + 1); } }
    this.deck = this.pick(deck, deck.length); this.hall.remember(this.deck.map(q => q.id)); this.n = -1; this.next();
  }
  next() { this.n++; if (this.n >= this.deck.length) return this.finish(); for (const p of this.players.values()) { p.pick = null; p.gain = 0; } this.order = this.pick([0, 1, 2, 3], 4); this.askedAt = this.hall.now(); this.askFor = this.opt('ask') * 1000; this.go('ask', this.askFor); }
  get question() { return this.deck[this.n]; }
  get last() { return this.n === this.deck.length - 1; }
  answer(u, i, n) {
    this.need(this.phase === 'ask' && (n === undefined || n === this.n), 'Too late. Time was up.'); this.need(Number.isInteger(i) && i >= 0 && i < 4, 'Answer A, B, C or D.'); const p = this.join(u); this.need(p.pick === null, 'Your answer is in. You cannot change it.'); p.pick = i; p.at = this.hall.now(); p.idle = 0; this.dirty = true;
    if ([...this.players.values()].every(x => x.pick !== null || x.idle >= 2 || !this.hall.here(x.uid))) this.until = Math.min(this.until, this.hall.now() + 500);
  }
  // 500 for being right, up to 500 more for being quick, and 100 for each right answer in a row before it, up to 300. The last question counts double.
  worth(p) { const spent = Math.max(0, p.at - this.askedAt - 600), quick = Math.max(0, 1 - spent / (this.askFor - 1600)); return (500 + Math.round(quick * 50) * 10 + Math.min(3, p.streak) * 100) * (this.last ? 2 : 1); }
  reveal() { const right = this.order.indexOf(0), rank = this.ranked().map(p => p.uid); for (const p of this.players.values()) { p.was = rank.indexOf(p.uid); if (p.pick === null) { p.idle++; p.streak = 0; } else p.seen++; if (p.pick === right) { p.gain = this.worth(p); p.score += p.gain; p.streak++; p.right++; } else if (p.pick !== null) p.streak = 0; } this.go('show', this.opt('show') * 1000); }
  ranked() { return [...this.players.values()].sort((a, b) => b.score - a.score || b.right - a.right || a.name.localeCompare(b.name)); }
  finish() { const r = this.ranked().filter(p => p.seen); this.final = r.map((p, i) => ({ uid: p.uid, name: p.name, score: p.score, right: p.right, place: r.findIndex(x => x.score === p.score) + 1 })); this.hall.record(this.final, this.deck.length); this.go('final', AFTER); }
  tick() {
    if (!this.until || this.hall.now() < this.until) return;
    if (this.phase === 'vote') return this.begin(); if (this.phase === 'ask') return this.reveal(); if (this.phase === 'final') return this.reset();
    if (this.phase === 'show') { if (![...this.players.values()].some(p => this.hall.here(p.uid) && p.idle < 3)) return this.n >= 2 && [...this.players.values()].some(p => p.seen) ? this.finish() : this.reset(); return this.next(); } // nobody is playing any more
  }
  state(uid) {
    const q = this.question, show = this.phase === 'show', me = this.players.get(uid), asking = this.phase === 'ask'; return { phase: this.phase, left: this.until ? Math.max(0, this.until - this.hall.now()) : 0, length: this.length, n: this.n + 1, of: this.deck.length || this.opt('rounds'), cat: this.cat, double: (asking || show) && this.last,
      vote: this.phase === 'vote' ? { options: this.options.map((name, i) => ({ name, n: [...this.votes.values()].filter(v => v === i).length })), mine: this.votes.get(uid) ?? null } : null,
      ask: asking || show ? { id: q.id, cat: q.cat, q: q.q, a: this.order.map(i => q.a[i]), right: show ? this.order.indexOf(0) : null, note: show ? q.note : '', picks: show ? [0, 1, 2, 3].map(i => [...this.players.values()].filter(p => p.pick === i).map(p => p.name)) : null } : null,
      players: this.ranked().map((p, i) => ({ name: p.name, me: p.uid === uid, score: p.score, streak: p.streak, in: p.pick !== null, gain: show ? p.gain : 0, right: show && p.pick !== null ? p.gain > 0 : null, up: show ? p.was - i : 0, away: !this.hall.here(p.uid) })), mine: me ? me.pick : null, final: this.phase === 'final' ? this.final.map(({ uid: u, ...f }) => ({ ...f, me: u === uid })) : null };
  }
}
