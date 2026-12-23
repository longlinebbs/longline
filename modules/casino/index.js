// The Party Line Casino: bingo, slots, poker, craps, roulette and blackjack, shared live by everyone who walks in.
// Chips are for play only. They cannot be bought, sold or turned into board credits, and that is on purpose.
import crypto from 'node:crypto';
import { Bingo, CARD, letter, toGo, wins } from './bingo.js';
import { Roulette } from './roulette.js';
import { Blackjack } from './blackjack.js';
import { Poker } from './poker.js';
import { Dice } from './dice.js';
import { Slots } from './slots.js';

const NAMES = { bingo: 'Bingo hall', slots: 'Slots', poker: 'Poker', dice: 'Craps', roulette: 'Roulette', blackjack: 'Blackjack' };
let api; const n_ = k => api.cfg(k), openRooms = () => Object.keys(NAMES).filter(k => api.cfg(k)); const tables = {}, where = new Map() /* Line -> room */, talk = Object.fromEntries(Object.keys(NAMES).map(k => [k, []])), talked = new Map();

/* ---------- chips ---------- */
const purse = uid => api.store.get('w:' + uid);
const put = (uid, w) => api.store.set('w:' + uid, w);
const day = () => new Date().toDateString();
function open(u) {
  let w = purse(u.id), hello = ''; if (!w) { w = { chips: n_('start'), best: n_('start'), day: day(), staked: 0 }; hello = `The cashier slides you ${n_('start').toLocaleString('en')} chips. Good luck.`; } else if (w.day !== day()) { w.day = day(); w.chips += n_('daily'); if (n_('daily')) hello = `Welcome back. Here are ${n_('daily')} chips for coming in today.`; }
  w.name = u.name; w.best = Math.max(w.best, w.chips); put(u.id, w); return hello;
}
const stakes = uid => Object.keys(NAMES).reduce((n, g) => n + api.store.get(`e:${g}:${uid}`, 0), 0);
const house = game => ({
  now: () => Date.now(), random: n => crypto.randomInt(n), need: (ok, m) => api.need(ok, m), online: uid => api.isOnline(uid),
  here: (uid, room) => [...where].some(([l, r]) => r === room && !l.closed && l.user?.id === uid),
  // Chips at stake are written down, so a crash in mid-game gives them back.
  take(uid, n) { const w = purse(uid); api.need(w && w.chips >= n, `That takes ${n.toLocaleString('en')} chips and you have ${(w?.chips || 0).toLocaleString('en')}.`); w.chips -= n; put(uid, w); api.store.set(`e:${game}:${uid}`, api.store.get(`e:${game}:${uid}`, 0) + n); },
  pay(uid, n) { const w = purse(uid); if (!w) return; w.chips += n; w.best = Math.max(w.best, w.chips); put(uid, w); },
  refund(uid) { const n = api.store.get(`e:${game}:${uid}`, 0); api.store.del(`e:${game}:${uid}`); if (n) this.pay(uid, n); },
  settle() { for (const [k] of api.store.list(`e:${game}:`)) api.store.del(k); },
  hold(uid, n) { const k = `e:${game}:${uid}`; n ? api.store.set(k, n) : api.store.del(k); }, // what a crash should give back
  note: (uid, text) => api.notify(uid, text),
  keep: d => api.store.set('t:' + game, d),
});

/* ---------- rooms ---------- */
const people = room => { const m = new Map(); for (const [l, r] of where) if (r === room && l.user) m.set(l.user.id, l.user.name); return m; };
const counts = () => Object.fromEntries(openRooms().map(r => [r, people(r).size]));
const mine = uid => { const w = purse(uid); return { chips: w.chips, best: w.best, stake: w.chips < n_('broke') && !stakes(uid) ? Math.max(0, w.staked + n_('rest') * 60000 - Date.now()) : null }; };
const view = (room, uid) => ({ room, me: mine(uid), counts: counts(), here: [...people(room).values()].sort(), s: tables[room].state(uid) });
const push = room => { for (const uid of people(room).keys()) if (purse(uid)) api.tell(uid, view(room, uid)); };
function leave(l) { const r = where.get(l); if (!r) return; where.delete(l); tables[r].dirty = true; }
function tick() {
  for (const l of [...where.keys()]) if (l.closed) leave(l);
  for (const [room, t] of Object.entries(tables)) { t.tick(); if (t.dirty) { t.dirty = false; push(room); } }
}
const seat = (l, room) => { api.need(where.get(l) === room, 'Come back to the table first.'); if (!purse(l.user.id)) open(l.user); return [tables[room], l.user]; };
const play = (room, fn) => (l, a) => { const [t, u] = seat(l, room); const r = fn(t, u, a); return { ...view(room, u.id), r: r ?? null }; };

const rpc = {
  enter(l, { room }) { api.need(!room || Object.hasOwn(NAMES, room), 'There is no such room.'); leave(l); if (!room) return null; if (!api.cfg(room)) { room = openRooms()[0]; api.need(room, 'Every room in the casino is closed right now.'); } const hello = open(l.user); where.set(l, room); tables[room].dirty = true; l.at(`Casino: ${NAMES[room]}`); return { ...view(room, l.user.id), talk: talk[room], hello }; },
  stake(l) { const u = l.user, w = purse(u.id); api.need(w && w.chips < n_('broke') && !stakes(u.id), `The cashier helps when you are under ${n_('broke')} chips with nothing on a table.`); api.need(Date.now() >= w.staked + n_('rest') * 60000, `The cashier can help you again in ${Math.ceil((w.staked + n_('rest') * 60000 - Date.now()) / 60000)} minutes.`); w.chips = n_('stake'); w.staked = Date.now(); put(u.id, w); return mine(u.id); },
  top: () => api.store.list('w:').map(([k, w]) => ({ name: w.name, chips: w.chips + stakes(k.slice(2)) })).sort((a, b) => b.chips - a.chips).slice(0, 10),
  say(l, { text }) {
    const room = where.get(l); api.need(room, 'Come in first.'); api.need(l.can('CHAT'), 'You need the CHAT key to speak here.'); text = api.str(text, 200); if (!text) return null; const t = Date.now(), times = (talked.get(l.user.id) || []).filter(x => t - x < 10000); api.need(times.length < 6, 'Slow down a little.'); times.push(t); talked.set(l.user.id, times);
    const m = { name: l.user.name, text, at: t }; talk[room].push(m); if (talk[room].length > 40) talk[room].shift(); for (const uid of people(room).keys()) api.tell(uid, { room, say: m }); return null;
  },
  'bingo.buy': play('bingo', (t, u, a) => t.buy(u, a.count)), 'bingo.claim': play('bingo', (t, u) => t.claim(u)), 'bingo.auto': play('bingo', (t, u, a) => t.setAuto(u, a.on)), 'bingo.ready': play('bingo', (t, u) => t.setReady(u)),
  'slots.spin': play('slots', (t, u, a) => t.spin(u, a.bet)), 'slots.stop': play('slots', (t, u) => t.stop(u)),
  'poker.sit': play('poker', (t, u, a) => t.sit(u, a.seat, a.buy)), 'poker.leave': play('poker', (t, u) => t.leave(u)), 'poker.act': play('poker', (t, u, a) => t.act(u, a.move, a.to)),
  'dice.bet': play('dice', (t, u, a) => t.bet(u, a.spot, a.amount)), 'dice.clear': play('dice', (t, u) => t.clear(u)), 'dice.throw': play('dice', (t, u) => t.throw_(u)),
  'roulette.bet': play('roulette', (t, u, a) => t.bet(u, a.spot, a.amount)), 'roulette.clear': play('roulette', (t, u) => t.clear(u)), 'roulette.again': play('roulette', (t, u) => t.again(u)), 'roulette.ready': play('roulette', (t, u) => t.setReady(u)),
  'blackjack.sit': play('blackjack', (t, u, a) => t.sit(u, a.seat)), 'blackjack.leave': play('blackjack', (t, u) => t.stand_(u)), 'blackjack.bet': play('blackjack', (t, u, a) => t.bet(u, a.amount)), 'blackjack.act': play('blackjack', (t, u, a) => t.act(u, a.move)),
};

/* ---------- bingo for terminal callers ---------- */
const TINT = ['|11', '|13', '|14', '|10'];
function drawCards(d, ui, cols) {
  const called = new Set(d.called), out = [], per = cols >= 78 ? 4 : 2, cell = (n, hit) => n === 0 ? '|15 **' : called.has(n) ? `${hit ? '|20' : '|17'}|15${ui.pad(n, 3, true)}|00|07|16` : `|07${ui.pad(n, 3, true)}`;
  for (let i = 0; i < d.mine.cards.length; i += per) { const g = d.mine.cards.slice(i, i + per); out.push(g.map((_, k) => TINT[i + k] + '  B  I  N  G  O').join('    ')); for (let r = 0; r < 5; r++) out.push(g.map(c => { const w = wins(c, called, d.pattern.id) || []; return [0, 1, 2, 3, 4].map(k => cell(c[r * 5 + k], w.includes(r * 5 + k))).join(''); }).join('    ').replace(/^/, ' ')); out.push(''); } return out;
}
async function terminal(l, t, ui) {
  if (!api.cfg('bingo')) { t.say('|07The bingo hall is closed. The other tables need a browser.'); return t.pause(); } let d, ball = 0, news = '', phase = ''; const { room: _, ...first } = rpc.enter(l, { room: 'bingo' }); const say = s => t.notify(s);
  const hear = x => {
    if (x.say) { if (x.say.name !== l.user.name) say(`|11${ui.safe(x.say.name)}|07: ${ui.safe(x.say.text)}`); return; } if (!x.s) return; d = x.s; const c = d.called;
    if (c.length > ball && d.phase === 'calling') { const n = c.at(-1), set = new Set(c), near = d.mine ? Math.min(...d.mine.cards.map(k => toGo(k, set, d.pattern.id))) : null, hit = d.mine?.cards.some(k => k.includes(n)); t.sound(near === 0 ? 'call' : hit ? 'daub' : 'pop'); say(`|03Ball ${ui.pad(c.length, 2)}  |15${letter(n)} ${ui.pad(n, 2)}  ${hit ? '|10on your card' : '|08            '}  ${near === 0 ? '|14BINGO! Type B now.' : near === null ? '' : `|07${near} to go`}`); } ball = c.length;
    if (d.phase === 'done' && phase === 'calling' && d.mine) t.sound(d.winners.some(w => w.name === l.user.name) ? 'win' : 'lose'); if (d.news && d.news !== news) say(`|14${ui.safe(d.news)}`); news = d.news; if (d.phase !== phase) { if (d.phase === 'selling' && !d.mine) say('|10A game is about to start. Type 1 to 4 to buy cards.'); if (d.phase === 'calling') say(`|11Eyes down. The pattern is ${d.pattern.name}.`); if (d.phase === 'open') say(`|07Cards are on sale for the next game: ${d.pattern.name}.`); } phase = d.phase;
  };
  l.onModule = ({ id, d: x }) => { if (id === 'casino' && (x.room === 'bingo')) hear(x); };
  try {
    t.cls(); t.rule('The casino: bingo hall'); if (first.hello) t.say('|10' + first.hello); d = first.s; phase = d.phase; ball = d.called.length; t.say(`|07Cards cost ${CARD} chips. Now playing: |15${d.pattern.name}|07. ${d.pattern.how}`); t.say('|08The other tables need a browser.');
    for (;;) {
      const s = (await t.line(() => `|03${purse(l.user.id).chips} chips. |14${d.mine ? 'C|03ards, |14B|03ingo, |14A|03uto, |14R|03eady, ' : '1|03 to |144|03 buys cards, '}|14H|03elp, |14X|03: `, { max: 200 })).trim(), k = s.toUpperCase();
      try {
        if (k === 'X') { if (d.mine && !d.mine.auto && ['selling', 'calling'].includes(d.phase)) tables.bingo.setAuto(l.user, true); return; }
        if (!s) continue; const cards = () => drawCards(tables.bingo.state(l.user.id), ui, t.cols).forEach(x => t.say(x));
        if (/^[1-4]$/.test(s)) { d = rpc['bingo.buy'](l, { count: s }).s; cards(); t.say('|07Good luck. The pattern is |15' + d.pattern.name + '|07.'); } else if (k === 'C') d.mine ? cards() : t.say('|07You have no cards. Type 1 to 4 to buy some.');
        else if (k === 'B') { const r = rpc['bingo.claim'](l); t.say(r.r ? '|14Bingo! The caller is checking your card.' : '|12Not yet. You sit out two balls.'); } else if (k === 'A') { if (!d.mine) t.say('|07Buy a card first.'); else { const on = !d.mine.auto; d = rpc['bingo.auto'](l, { on }).s; t.say(on ? '|07The hall will call bingo for you.' : '|07You are calling your own bingo.'); } } else if (k === 'R') { rpc['bingo.ready'](l); t.say('|07You are ready.'); }
        else if (k === 'H' || k === '?') { t.say('|07Numbers are marked for you. Type |14B|07 when you have the pattern, before the next ball. |14A|07 lets the hall do it.'); t.say('|07Type |14S|07 when you are out of chips, or anything longer to talk to the hall.'); } else if (k === 'S') { const m = rpc.stake(l); t.say(`|10The cashier gives you a fresh stack: ${m.chips} chips.`); } else if (s.length > 1) { rpc.say(l, { text: s }); t.say(`|15${ui.safe(l.user.name)}|07: ${ui.safe(s)}`); } else t.say('|07Type H for help.');
      } catch (e) { if (!e.code) throw e; t.say(`|12${ui.safe(e.message)}`); }
    }
  } finally { leave(l); }
}

export default { clears: true, guest: true,
  name: 'Casino', version: '1.2', descr: 'Bingo, slots, poker, craps, roulette and blackjack with whoever is here. Play chips only.', web: 'client.js', style: 'casino.css', rpc, terminal,
  config: {
    start: [1000, 'Chips a new player gets', { min: 10, max: 1000000 }], daily: [250, 'Chips for coming in each day', { max: 1000000 }], broke: [100, 'The cashier helps players with fewer chips than this', { max: 1000000 }], stake: [500, 'Chips the cashier gives', { min: 10, max: 1000000 }], rest: [30, 'Minutes before the cashier helps the same player again', { max: 10080 }],
    ...Object.fromEntries(Object.entries(NAMES).map(([k, n]) => [k, [true, `Open the room: ${n}`]])),
  },
  playing: l => { const w = purse(l.user.id); return w ? { text: `${(w.chips || 0).toLocaleString('en')} chips` } : null; },
  scores: () => ({ unit: 'chips', rows: api.store.list('w:').map(([k, w]) => [Number(k.slice(2)), w.chips || 0]) }), // for bounties
  init(a) {
    api = a; api.personal('w:', ...Object.keys(NAMES).map(k => `e:${k}:`)); for (const [k, n] of api.store.list('e:')) { const uid = k.split(':')[2], w = purse(uid); if (w) { w.chips += n; put(uid, w); } api.store.del(k); } // the board stopped in mid-game: give the stakes back
    tables.bingo = new Bingo(house('bingo'), api.store.get('t:bingo', {})); tables.roulette = new Roulette(house('roulette'), api.store.get('t:roulette', {})); tables.blackjack = new Blackjack(house('blackjack')); tables.slots = new Slots(house('slots'), api.store.get('t:slots', {})); tables.poker = new Poker(house('poker')); tables.dice = new Dice(house('dice'), api.store.get('t:dice', {}));
    api.menuItem({ keys: 'CPK', label: 'Casino', descr: 'Bingo, slots, poker, craps and more' }); api.every(200, tick);
  },
};
