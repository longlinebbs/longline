// Drop Four: two members, one board, seven columns. Browser and terminal members can play each other.
let api, next = 1; const tables = new Map(); // id -> { id, seats:[uid,uid], names, board: 42 cells, turn, over, line, at }
const W = 7, H = 6;
export function winLine(b) { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = b[y * W + x]; if (!c) continue; for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) { const l = [0, 1, 2, 3].map(i => [x + dx * i, y + dy * i]); if (l.every(([a, d]) => a >= 0 && a < W && d >= 0 && d < H && b[d * W + a] === c)) return l.map(([a, d]) => d * W + a); } } return null; }
const rating = uid => api.store.get('r:' + uid, { r: 1200, w: 0, l: 0, d: 0 });
// The computer sits in a seat of its own. Its games, like those against the board's AI assistant, are just for fun.
export const COMPUTER = -1; const LEVELS = { easy: 2, medium: 4, hard: 6 }; // plies ahead; an even number plays better here
const friendly = t => t.seats.includes(COMPUTER) || t.seats.includes(api.assistant());

/* ---------- the computer's play: look a few moves ahead, and score what it sees ---------- */
const ORDER = [3, 2, 4, 1, 5, 0, 6], WINDOWS = []; // centre columns first, which finds good moves sooner
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) { const w = [0, 1, 2, 3].map(i => [x + dx * i, y + dy * i]); if (w.every(([a, d]) => a >= 0 && a < W && d >= 0 && d < H)) WINDOWS.push(w.map(([a, d]) => d * W + a)); }
const rowOf = (b, col) => { let y = H - 1; while (y >= 0 && b[y * W + col]) y--; return y; };
// How good the board looks for `me` (1 moved first, 2 second). A gap that would complete four counts most when its row suits
// its owner: in the end the first player tends to get the odd rows from the bottom, and the second player the even ones.
function worth(b, me) {
  let n = 0; const you = 3 - me; for (let y = 0; y < H; y++) n += (b[y * W + 3] === me) * 3;
  for (const w of WINDOWS) { let a = 0, o = 0, gap = -1; for (const i of w) { if (b[i] === me) a++; else if (b[i] === you) o++; else gap = i; }
    if (a && o) continue; const k = a || o, who = a ? me : you, sign = a ? 1 : -1;
    if (k === 2) n += sign * 2; else if (k === 3) { const row = H - Math.floor(gap / W), good = (row % 2 === 1) === (who === 1); n += sign * (good ? 12 : 5); }
  }
  return n;
}
function search(b, me, depth, lo, hi) { // negamax with alpha-beta: the best score `me` can force
  const free = ORDER.filter(c => !b[c]); if (!free.length) return 0;
  for (const c of free) { const i = rowOf(b, c) * W + c; b[i] = me; const won = winLine(b); b[i] = 0; if (won) return 1000 + depth; }
  if (!depth) return worth(b, me);
  let best = -Infinity; for (const c of free) { const i = rowOf(b, c) * W + c; b[i] = me; const v = -search(b, 3 - me, depth - 1, -hi, -lo); b[i] = 0; if (v > best) best = v; if (v > lo) lo = v; if (lo >= hi) break; }
  return best;
}
export function choose(board, me, level = 'medium', rnd = Math.random) {
  const b = [...board], free = ORDER.filter(c => !b[c]), depth = typeof level === 'number' ? level : LEVELS[level] || 4;
  if (level === 'easy' && rnd() < 0.3) return free[Math.floor(rnd() * free.length)]; // it makes mistakes
  let best = -Infinity, pick = [];
  for (const c of free) { const i = rowOf(b, c) * W + c; b[i] = me; const v = winLine(b) ? 10000 : -search(b, 3 - me, depth - 1, -Infinity, Infinity); b[i] = 0; if (v > best) { best = v; pick = [c]; } else if (v === best) pick.push(c); }
  return pick[Math.floor(rnd() * pick.length)];
}
const view = t => ({ id: t.id, friendly: friendly(t) || undefined, names: t.names, board: t.board, turn: t.turn, over: t.over, line: t.line, last: t.last }), lobby = () => [...tables.values()].filter(t => !t.over).map(t => ({ id: t.id, names: t.names, open: !t.seats[1] }));
const push = t => { for (const s of t.seats) if (s) api.tell(s, { table: view(t) }); for (const s of t.watch) api.tell(s, { table: view(t) }); api.broadcast({ lobby: lobby() }); };
const mine = uid => [...tables.values()].find(t => !t.over && t.seats.includes(uid));
function finish(t, win, why) {
  t.over = why; if (friendly(t)) return void setTimeout(() => tables.delete(t.id), 300000).unref(); const [a, b] = t.seats.map(rating); const exp = 1 / (1 + 10 ** ((b.r - a.r) / 400)), s = win === null ? 0.5 : win === 0 ? 1 : 0, d = Math.round(api.cfg('swing') * (s - exp)); a.r += d; b.r -= d;
  if (win === null) { a.d++; b.d++; } else { [a, b][win].w++; [a, b][1 - win].l++; } api.store.set('r:' + t.seats[0], { ...a, name: t.names[0] }); api.store.set('r:' + t.seats[1], { ...b, name: t.names[1] }); setTimeout(() => tables.delete(t.id), 300000).unref();
}
function place(t, me, col) { t.last = rowOf(t.board, col) * W + col; t.board[t.last] = me + 1; t.line = winLine(t.board); if (t.line) finish(t, me, `${t.names[me]} wins.`); else if (t.board.every(Boolean)) finish(t, null, 'A draw.'); else t.turn = 1 - me; }
// When it is the computer's turn, it waits a moment, as a person would, then plays.
function think(t) { if (t.over || t.seats[t.turn] !== COMPUTER) return; setTimeout(() => { if (t.over || t.seats[t.turn] !== COMPUTER || !tables.has(t.id)) return; place(t, t.turn, choose(t.board, t.turn + 1, t.level)); push(t); }, 500 + Math.random() * 700).unref(); }
const rpc = {
  lobby: l => ({ tables: lobby(), mine: mine(l.user.id) ? view(mine(l.user.id)) : null, top: api.store.list('r:').map(([, v]) => v).sort((a, b) => b.r - a.r).slice(0, 10), me: rating(l.user.id), name: l.user.name }),
  open(l) { api.need(!mine(l.user.id), 'You already have a game going.'); const t = { id: next++, seats: [l.user.id, 0], names: [l.user.name, ''], board: Array(42).fill(0), turn: 0, over: '', line: null, last: -1, watch: new Set() }; tables.set(t.id, t); push(t); return view(t); },
  join(l, { id }) { const t = tables.get(Number(id)); api.need(t && !t.over && !t.seats[1], 'That table is full or gone.'); api.need(!mine(l.user.id), 'You already have a game going.'); t.seats[1] = l.user.id; t.names[1] = l.user.name; if (Math.random() < 0.5) { t.seats.reverse(); t.names.reverse(); } push(t); for (const s of t.seats) if (s !== l.user.id) api.notify(s, `${l.user.name} sat down at your Drop Four table.`); return view(t); },
  watch(l, { id }) { const t = tables.get(Number(id)); api.need(t, 'That table is gone.'); t.watch.add(l.user.id); return view(t); },
  computer(l, { level }) {
    api.need(!mine(l.user.id), 'You already have a game going.'); level = LEVELS[level] ? level : 'medium';
    const t = { id: next++, seats: [l.user.id, COMPUTER], names: [l.user.name, `Computer (${level})`], level, board: Array(42).fill(0), turn: 0, over: '', line: null, last: -1, watch: new Set() };
    if (Math.random() < 0.5) { t.seats.reverse(); t.names.reverse(); } tables.set(t.id, t); push(t); think(t); return view(t);
  },
  drop(l, { id, col }) {
    const t = tables.get(Number(id)), me = t?.seats.indexOf(l.user.id); api.need(t && me >= 0, 'You are not at that table.'); api.need(!t.over, 'That game is over.'); api.need(t.seats[1], 'Wait for someone to sit down.'); api.need(t.turn === me, 'It is not your turn.'); col = Number(col); api.need(Number.isInteger(col) && col >= 0 && col < W, 'Pick a column from 1 to 7.');
    api.need(rowOf(t.board, col) >= 0, 'That column is full.'); place(t, me, col); push(t); think(t); return view(t);
  },
  resign(l, { id }) { const t = tables.get(Number(id)), me = t?.seats.indexOf(l.user.id); api.need(t && me >= 0 && !t.over, 'You are not in that game.'); if (!t.seats[1] || !t.seats[0]) { tables.delete(t.id); t.over = 'Table closed.'; push(t); return view(t); } finish(t, 1 - me, `${t.names[me]} gave up. ${t.names[1 - me]} wins.`); push(t); return view(t); },
};
function draw(t, uid, ui) { const o = ['', `|12● ${ui.safe(t.names[0])}|07 against |14● ${ui.safe(t.names[1] || '(waiting)')}`, '|15  1   2   3   4   5   6   7']; for (let y = 0; y < H; y++) o.push('|09│' + t.board.slice(y * W, y * W + W).map((c, x) => { const hot = t.line?.includes(y * W + x); return c ? `${c === 1 ? '|12' : '|14'}${hot ? '»●«' : ' ● '}` : '|08 · '; }).join('|09│') + '|09│'); o.push('|09└───' + '┴───'.repeat(6) + '┘', ...(t.friendly ?? friendly(t) ? ['|08A friendly game. Ratings stay as they are.'] : []), t.over ? `|15${ui.safe(t.over)}` : !t.seats[1] ? '|07Waiting for someone to sit down.' : t.seats[t.turn] === uid ? '|10Your turn.' : `|07${ui.safe(t.names[t.turn])} is thinking.`); return o; }
export default { guest: true,
  name: 'Drop Four', version: '1.0', descr: 'Line up four before the other player does.', web: 'client.js', rpc,
  config: { grace: [60, 'Seconds a player may be disconnected before they lose', { min: 5, max: 3600 }], swing: [24, 'Most rating points one game can move', { min: 1, max: 100 }] },
  playing: l => { const t = mine(l.user.id), me = t?.seats.indexOf(l.user.id), r = api.store.get('r:' + l.user.id); return t ? { text: !t.seats[1] ? 'Your table is open' : `${t.turn === me ? 'Your turn' : 'Waiting for'}${t.turn === me ? ', against' : ''} ${t.names[1 - me]}`, now: !!t.seats[1] && t.turn === me } : r ? { text: `Rating ${Math.round(r.r)}` } : null; },
  scores: () => ({ unit: 'wins', rows: api.store.list('r:').map(([k, r]) => [Number(k.slice(2)), r.w || 0]) }), // for bounties
  init(a) { api = a; api.personal('r:'); api.onRemoved(uid => { const t = mine(uid); if (t) { if (t.seats[1]) finish(t, 1 - t.seats.indexOf(uid), 'They left the board.'); else tables.delete(t.id); push(t); } api.store.del('r:' + uid); }); api.onOffline(u => { const t = mine(u.id); if (t) setTimeout(() => { if (!api.isOnline(u.id) && !t.over) { if (!t.seats[1]) tables.delete(t.id); else finish(t, 1 - t.seats.indexOf(u.id), `${u.name} left.`); push(t); } }, api.cfg('grace') * 1000).unref(); }); },
  async terminal(l, t, ui) {
    let cur = mine(l.user.id)?.id; l.onModule = ({ id, d }) => { if (id === 'dropfour' && d.table && d.table.id === cur) { const g = d.table, seat = g.names.indexOf(l.user.name); t.sound(g.over ? (g.over.endsWith(`${l.user.name} wins.`) ? 'win' : 'lose') : g.board.some(Boolean) ? 'drop' : 'go'); if (!g.over && g.turn === seat && g.names[1]) t.sound('turn'); } if (id === 'dropfour' && d.table && d.table.id === cur) for (const s of draw(tables.get(cur) || { ...d.table, seats: [1, 1] }, l.user.id, ui)) t.notify(s); };
    for (;;) {
      if (!cur) { const d = rpc.lobby(l); t.say(); t.rule('Drop Four'); t.say(`|07Your rating is |15${d.me.r}|07 (${d.me.w} won, ${d.me.l} lost, ${d.me.d} drawn).`); for (const x of d.tables) t.say(`|14${ui.pad(x.id, 4)}|15${ui.safe(x.names[0] || x.names[1])}|07 ${x.open ? 'is waiting for a player' : 'against ' + ui.safe(x.names[1])}`); }
      const s = (await t.line(() => cur ? '|03Column 1 to 7, |14G|03ive up, |14X|03 to leave: ' : '|03Table number to join, |14O|03pen a table, play the |14C|03omputer, |14T|03op players, |14X|03 to leave: ')).trim().toUpperCase();
      try {
        if (s === 'X') return; if (!cur) { if (s === 'O') { const x = rpc.open(l); cur = x.id; t.say('|07Your table is open. You will hear when someone sits down.'); }
          else if (s === 'C') { const k = (await t.line(() => '|03How good: |14E|03asy, |14M|03edium or |14H|03ard? ')).trim().toUpperCase(), level = { E: 'easy', M: 'medium', H: 'hard' }[k[0]]; if (level) { const x = rpc.computer(l, { level }); cur = x.id; for (const s of draw(tables.get(cur), l.user.id, ui)) t.say(s); } } else if (s === 'T') rpc.lobby(l).top.forEach((p, i) => t.say(`|14${ui.pad(i + 1, 3)}|15${ui.pad(ui.safe(p.name), 25)}|07${p.r}`)); else if (s) { cur = Number(s); try { rpc.join(l, { id: s }); } catch (e) { cur = 0; throw e; } } }
        else if (s === 'G') { rpc.resign(l, { id: cur }); cur = 0; } else if (/^[1-7]$/.test(s)) rpc.drop(l, { id: cur, col: s - 1 }); if (cur && (!tables.get(cur) || tables.get(cur).over)) { t.drain(); cur = 0; }
      } catch (e) { if (!e.code) throw e; t.say(`|12${ui.safe(e.message)}`); if (cur && !tables.get(cur)) cur = 0; }
    }
  },
};
