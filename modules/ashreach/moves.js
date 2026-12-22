// Ashreach: rooms, the creatures and things in them, walking, doors, searching and the map.
import { BACK, CLASSES, DIRS, M, MF, RF, SHORT, T, X, int, ROUND, div, starts } from './world.js';

const DOORS = [X.DOOR, X.LOCK, X.PICK], STEP = [[0, -1], [0, 1], [1, 0], [-1, 0], [1, -1], [-1, -1], [1, 1], [-1, 1]];
export const moves = g => {
  const { w, rnd, out, toroom, on, here } = g; let nextSpawn = 0, nextSweep = 1, ajar = [];
  const cameFrom = d => `${d < 8 ? 'the ' : ''}${d === 8 ? 'below' : d === 9 ? 'above' : DIRS[BACK[d]]}`;
  Object.assign(g, {
    paras: t => t ? t.split('~').map(x => x.trim() + '\n').join('') : '', // ~ starts a new paragraph
    /* ---------- creatures and things ---------- */
    birth(def, r, sp) {
      const room = w.rooms[r], d = w.mobs[def]; if (!g.free.length || !room || !d) return null; const i = g.free.pop(), l = { i, id: ++g.serial, def, d, room: r, spawn: sp, tp: null, tm: null, own: null, hp: d.hp, act: g.beat + 2 + rnd(6), until: 0, hold: 0, dot: 0, dotleft: 0, dotby: null, cac: 0, cacc: 0, robbed: 0, fear: 0, seen: 0, pow: 0, champ: 0 };
      g.live[i] = l; room.mobs.unshift(l); g.nlive++; if (sp) sp.alive++; return l;
    },
    shift(l, r) { const m = w.rooms[l.room].mobs, i = m.indexOf(l); if (i >= 0) m.splice(i, 1); l.room = r; w.rooms[r].mobs.unshift(l); },
    unlive(l) {
      if (!l.def) return; const m = w.rooms[l.room].mobs, i = m.indexOf(l); if (i >= 0) m.splice(i, 1); if (l.spawn?.alive) { l.spawn.alive--; l.spawn.due = g.beat + l.spawn.regen; }
      for (const s of g.seats) if (s) { if (s.tm === l) { s.tm = null; s.aspell = 0; } if (s.pet === l) s.pet = null; } for (const x of g.live) if (x?.tm === l) x.tm = null; l.def = 0; g.live[l.i] = null; g.free.push(l.i); g.nlive--;
    },
    respawn(all) { // a slice of the list each second
      const n = w.spawns.length; if (!n) return; for (let k = all ? n : 60; k--;) { if (nextSpawn >= n) nextSpawn = 0; const q = w.spawns[nextSpawn]; if (q.alive < q.max && g.beat >= q.due) { do { const l = g.birth(q.mob, q.room, q); if (!l) break; if (!all && !(l.d.flags & MF.HIDDEN)) { toroom(q.room, null, null, `|08${g.mobname(l.d, 1)} arrives.|07\n`); } } while (all && q.alive < q.max); q.due = g.beat + q.regen; } nextSpawn++; }
    },
    dropitem(r, id, ch, qty = 0) { const room = w.rooms[r]; if (id === 1) { const c = room.drops.find(x => x.item === 1); if (c) { c.qty += qty; return c; } } if (g.drops >= 5000) return null; const x = { item: id, ch, qty, gone: g.beat + (id !== 1 && w.items[id].type === T.JUNK ? 600 : 1800) }; g.drops++; room.drops.unshift(x); return x; }, // trophies rot sooner
    undrop(r, x) { const a = w.rooms[r].drops, i = a.indexOf(x); if (i >= 0) { a.splice(i, 1); g.drops--; } },
    sweep() { for (let k = 0; k < 80; k++) { if (nextSweep > 6000) nextSweep = 1; const r = w.rooms[nextSweep]; if (r) { if (r.hid !== r.hid0 && !rnd(6) && !g.inroom(r.id).length) r.hid = r.hid0; for (const x of [...r.drops]) if (g.beat >= x.gone) { const it = w.items[x.item]; if (it.limit && it.live) it.live--; g.undrop(r.id, x); } } nextSweep++; } },

    /* ---------- looking ---------- */
    cansee: s => !(here(s).flags & RF.DARK) || s.mod[M.LIGHT] > 0 || g.inroom(s.p.room).some(x => x.mod[M.LIGHT] > 0),
    look(s, full) {
      const r = here(s); if (!g.cansee(s)) return out(s, '|08It is too dark to see. You need a light.|07\n'); out(s, `|11${r.name}|07\n`); if (full && r.desc) out(s, g.roomtext(r) + '\n');
      const lie = r.drops.map(x => x.item === 1 ? g.money(x.qty) : g.iname(x.item, x.ch)); if (lie.length) out(s, `|14You notice ${lie.join(', ')} here.|07\n`);
      const all = [...g.inroom(r.id).filter(x => x !== s && x.sneak < 2).map(x => x.name), ...r.mobs.filter(l => !g.unseen(l)).map(l => l.d.name + (l.champ ? l.champ === 1 ? ' (champion)' : ' (raider)' : '') + (l.own ? ` (${l.own.name}'s)` : ''))]; if (all.length) out(s, `|13Also here: ${all.join(', ')}.|07\n`);
      const ways = []; for (let i = 0; i < 10; i++) if (r.to[i] && !(r.hid & 1 << i)) ways.push((DOORS.includes(r.xt[i]) ? r.open & 1 << i ? 'open door ' : 'closed door ' : '') + DIRS[i]); out(s, `|10Obvious exits: ${ways.join(', ') || 'none'}|07\n`);
      if (r.flags & RF.SAFE && full) { const signs = []; for (let i = 0; i < 10; i++) { const q = r.to[i] && !(r.hid & 1 << i) ? w.rooms[r.to[i]] : null; if (q && q.flags & (RF.SHOP | RF.TRAIN | RF.TEMPLE | RF.BANK | RF.INN | RF.BOARD | RF.ROW) && !q.house && q.name !== r.name) signs.push(`${DIRS[i]}, ${q.name}`); } if (signs.length) out(s, `|08Signs: ${signs.join('; ')}.|07\n`); } // towns have signs
      s.p.seen[r.id >> 3] |= 1 << (r.id & 7);
    },
    roomtext: r => [r.desc, r.more].map(i => w.desc.get(i)).filter(Boolean).join(' '), seen: (s, r) => s.p.seen[r >> 3] >> (r & 7) & 1,
    // A picture of the rooms you have walked, built from their exits. Returns { x,y -> room } around the caller.
    grid(s, W, H) { const at = new Map([[`${W >> 1},${H >> 1}`, here(s)]]), q = [[here(s), W >> 1, H >> 1]], area = here(s).area; for (const [r, x, y] of q) for (let d = 0; d < 8; d++) { const to = w.rooms[r.to[d]], X_ = x + STEP[d][0], Y = y + STEP[d][1], k = `${X_},${Y}`; if (!to || r.hid & 1 << d || X_ < 0 || Y < 0 || X_ >= W || Y >= H || at.has(k) || !g.seen(s, to.id) || to.area !== area) continue; at.set(k, to); q.push([to, X_, Y]); } return at; },
    showmap(s) {
      const W = 17, H = 9, at = g.grid(s, W, H), get = (x, y) => at.get(`${x},${y}`), link = (r, d, to) => r && to && r.to[d] === to.id && !(r.hid & 1 << d); out(s, `|11${w.areas[here(s).area].name}|07\n`);
      for (let y = 0; y < H; y++) {
        let t = ''; for (let x = 0; x < W; x++) { const r = get(x, y); if (!r) t += '   '; else { const f = r.flags; t += r === here(s) ? '|15[|12@|15]|07' : f & RF.SHOP ? '|14[$]|07' : f & RF.TRAIN ? '|14[T]|07' : f & RF.TEMPLE ? '|14[+]|07' : f & RF.INN ? '|14[I]|07' : r.to[8] && r.to[9] ? '[%]' : r.to[8] ? '[<]' : r.to[9] ? '[>]' : '[ ]'; } t += link(r, 2, get(x + 1, y)) ? '-' : ' '; } if (/\[/.test(t)) out(s, t.trimEnd() + '\n');
        if (y + 1 < H) { let u = ''; for (let x = 0; x < W; x++) { const r = get(x, y), v = link(r, 1, get(x, y + 1)), se = r && get(x + 1, y + 1) && r.to[6] === get(x + 1, y + 1).id, sw = get(x + 1, y) && get(x, y + 1) && get(x + 1, y).to[7] === get(x, y + 1).id; u += (v ? ' | ' : '   ') + (se && sw ? 'X' : se ? '\\' : sw ? '/' : ' '); } if (u.trim()) out(s, u.trimEnd() + '\n'); }
      } out(s, '|12@|07 you  |14$|07 shop  |14T|07 trainer  |14+|07 temple  |14I|07 inn  < up  > down  % both\n');
    },

    /* ---------- walking ---------- */
    dirof: t => { t = String(t).toLowerCase(); const i = SHORT.indexOf(t); return i >= 0 ? i : DIRS.indexOf(t); },
    arrive(s, r) { const old = w.areas[here(s).area]; old.folk--; s.p.room = r; s.rest = 0; w.areas[here(s).area].folk++; for (const l of w.rooms[r].mobs) if (l.d.flags & MF.AGGRO && l.act > g.beat + 3) l.act = g.beat + 1 + rnd(3); if (s.pet?.own === s) g.shift(s.pet, r); },
    walk(s, d, led) { // true if they moved
      const r = here(s), p = s.p, to = r.to[d], t = r.xt[d], i = r.xi[d], no = x => { out(s, x); return false; };
      if (!to || (r.hid & 1 << d && !led)) return no(`There is no exit ${DIRS[d]}.\n`); if (g.heldfast(s)) return no('|12You cannot move!|07\n'); if (s.load > s.maxload) return no('You are carrying too much to move. DROP something.\n'); if (DOORS.includes(t) && !(r.open & 1 << d)) return no(`The door ${DIRS[d]} is closed.\n`);
      if (t === X.LEVEL && p.level < i) return no(`Something turns you back. Return at level ${i}.\n`); if (t === X.ITEM && g.carried(s, i) < 0) return no(`You cannot pass without ${w.items[i].name}.\n`); if (t === X.FLAG && !p.flags.has(i)) return no(`The way ${DIRS[d]} is barred to you for now.\n`); if (t === X.GOOD && g.align(p) === 2) return no('The wardens know your face. You are not welcome there.\n'); if (t === X.EVIL && g.align(p) !== 2) return no('A hard voice says: "We do not know you. Come back with worse friends."\n');
      if (t === X.HOUSE && !g.myhouse(s, i)) { const h = g.houses[i - 1]; return no(h?.gang ? `This house belongs to ${h.gang}.\n` : 'This house is for sale. GANG HOUSES tells you more.\n'); }
      if ((s.tm || s.tp) && !led) { if (rnd(100) > 45 + div(s.st[3], 3)) { out(s, '|12You cannot break away!|07\n'); s.next = g.beat + ROUND; return false; } out(s, '|14You break away from the fight!|07\n'); } s.tm = s.tp = null; s.aspell = 0; s.mode = 0;
      if (t === X.TRAP) { if (rnd(100) < div(s.st[3], 2) + s.mod[M.THIEF] + CLASSES[p.cls].stealth * 15) out(s, '|14You spot a trap and step around it.|07\n'); else { out(s, `|12A trap springs! You take ${i} damage.|07\n`); toroom(p.room, s, null, `${s.name} springs a trap!\n`); g.fx(p.room, { k: 'hit', b: 'p' + s.n, n: i, t: 'big' }); p.hp -= i; if (p.hp < 1) { g.die(s, 'a trap'); return true; } } }
      const quiet = s.sneak && rnd(100) < s.stealth, old = r.id; if (s.sneak && !quiet) { s.sneak = 0; out(s, 'You make a noise as you go.\n'); } if (!quiet) { toroom(old, s, null, `${s.name} leaves ${DIRS[d]}.\n`); for (const x of g.inroom(old)) if (x !== s) x.fx.push({ k: 'out', a: 'p' + s.n, d }); } g.arrive(s, to); g.hear(s, 'step'); const r2 = here(s); if (s.sneak === 2) s.sneak = 1; if (!quiet) toroom(to, s, null, `${s.name} arrives from ${cameFrom(d)}.\n`); g.fx(to, { k: 'in', a: 'p' + s.n, d: BACK[d] });
      const a = w.areas[r2.area]; if (r.area !== r2.area && a.hi) out(s, `|14${a.name}, for levels ${a.lo} to ${a.hi}.${p.level < a.lo ? ' You are not ready for this place!' : ''}|07\n`); g.look(s, !p.brief);
      for (const l of [...r.mobs]) if (l.tp === s) { if (l.d.flags & MF.HUNT && !quiet && rnd(100) < 65 && !(r2.flags & RF.SAFE)) { g.shift(l, to); l.act = g.beat + 2; toroom(to, null, null, `|12${g.mobname(l.d, 1)} comes after ${s.name}!|07\n`); g.fx(to, { k: 'in', a: 'm' + l.id, d: BACK[d] }); } else l.tp = null; } // hunters follow
      for (const x of [...g.seats]) if (x !== s && on(x) && x.lead === s && x.p.room === old && !x.tm && !x.tp && !x.rest) { out(x, `|08You follow ${s.name} ${DIRS[d]}.|07\n`); g.walk(x, d, 1); }
      g.enterroom(s); return true;
    },
    // GO name: walk by yourself, a room a second, to somewhere you have seen.
    goto(s, what) {
      const at = g.dirof(what); if (at >= 0) return g.walk(s, at, 0); if (s.tm || s.tp) return out(s, 'Not in the middle of a fight.\n'); const id = what[0] === '#' ? int(what.slice(1)) : 0, from = new Map([[s.p.room, null]]), q = [s.p.room]; let hit = 0;
      for (const r of q) { if (r !== s.p.room && (id ? r === id : g.likes(w.rooms[r].name, what))) { hit = r; break; } for (let d = 0; d < 10; d++) { const to = w.rooms[r].to[d], t = w.rooms[r].xt[d]; if (to && !from.has(to) && g.seen(s, to) && !(w.rooms[r].hid & 1 << d) && t !== X.TRAP && (!DOORS.includes(t) || w.rooms[r].open & 1 << d)) { from.set(to, [r, d]); q.push(to); } } }
      if (!hit) return out(s, 'You know of no open way to a place like that.\n'); const path = []; for (let r = hit; from.get(r); r = from.get(r)[0]) path.unshift(from.get(r)[1]); if (path.length > 1) out(s, `|08You set out for ${w.rooms[hit].name}, ${path.length} rooms away.|07\n`); s.path = path; g.stride(s);
    },
    stride(s) { const p = s.path, d = p?.shift(); if (d === undefined) { s.path = null; return; } if (s.tm || s.tp || here(s).mobs.some(l => l.tp === s)) { s.path = null; return out(s, '|08You stop.|07\n'); } s.rest = 0; s.path = null; if (g.walk(s, d, 0) && p.length) s.path = p; },

    /* ---------- doors ---------- */
    both(r, d, open) { const a = w.rooms[r], b = w.rooms[a.to[d]]; if (open) a.open |= 1 << d; else a.open &= ~(1 << d); if (b?.to[BACK[d]] === r) { if (open) b.open |= 1 << BACK[d]; else b.open &= ~(1 << BACK[d]); } },
    swing(r, d, open) { g.both(r, d, open); if (open && ajar.length < 40) ajar.push({ r, d, at: g.beat + 120 }); }, // doors close again by themselves
    doors() { for (const x of [...ajar]) if (g.beat >= x.at) { if (w.rooms[x.r].open & 1 << x.d) { g.both(x.r, x.d, 0); toroom(x.r, null, null, `The door ${DIRS[x.d]} swings shut.\n`); } ajar = ajar.filter(y => y !== x); } },
    doorcmd(s, what, where) { // 0 open, 1 close, 2 pick, 3 bash
      const r = here(s), isdoor = d => r.to[d] && !(r.hid & 1 << d) && DOORS.includes(r.xt[d]); let d = g.dirof(where); if (d < 0) for (d = 0; d < 10 && !isdoor(d); d++); if (d > 9 || !isdoor(d)) return out(s, 'There is no door there.\n'); const t = r.xt[d], c = CLASSES[s.p.cls];
      if (what === 1) { if (!(r.open & 1 << d)) return out(s, 'It is already closed.\n'); g.both(r.id, d, 0); out(s, `You close the door ${DIRS[d]}.\n`); return toroom(r.id, s, null, `${s.name} closes the door ${DIRS[d]}.\n`); } if (r.open & 1 << d) return out(s, 'It is already open.\n');
      if (what === 0) { if (t === X.PICK) return out(s, 'It is locked, and there is no keyhole you know. PICK or BASH it.\n'); if (t === X.LOCK) { if (g.carried(s, r.xi[d]) < 0) return out(s, 'It is locked, and you do not have the key.\n'); out(s, `You unlock it with ${w.items[r.xi[d]].name}.\n`); } } else {
        if (g.beat < s.next) return out(s, 'You are not ready yet.\n'); s.next = g.beat + ROUND;
        if (what === 2) { if (c.stealth < 2 && s.mod[M.THIEF] < 1) return out(s, 'You do not know how to pick locks.\n'); const hard = t === X.PICK ? r.xi[d] : t === X.LOCK ? 60 : 20; if (rnd(100) >= div(s.st[3], 2) + c.stealth * 12 + s.p.level + s.mod[M.THIEF] - div(hard, 2)) return out(s, 'The lock resists you.\n'); out(s, '|10The lock clicks open.|07\n'); }
        else { const hard = t === X.DOOR ? r.xi[d] : 90; if (rnd(100) >= div(s.st[0], 2) + s.p.level - div(hard, 3)) { out(s, 'You bounce off the door. Ouch!\n'); s.p.hp = Math.max(1, s.p.hp - 1); return toroom(r.id, s, null, `${s.name} slams into the door ${DIRS[d]}.\n`); } out(s, '|10The door bursts open!|07\n'); }
      } g.swing(r.id, d, 1); if (!what) out(s, `You open the door ${DIRS[d]}.\n`); toroom(r.id, s, null, `${s.name} opens the door ${DIRS[d]}.\n`); toroom(r.to[d], null, null, `The door ${DIRS[BACK[d]]} opens.\n`); g.hear(s, 'gate');
    },
    search(s) {
      const r = here(s); let hit = 0; if (g.beat < s.next) return out(s, 'You are still busy.\n'); s.next = g.beat + ROUND; toroom(r.id, s, null, `${s.name} searches the area.\n`);
      for (let d = 0; d < 10; d++) if (r.to[d] && r.hid & 1 << d && rnd(100) < 30 + div(s.st[1], 4) + s.mod[M.THIEF] + CLASSES[s.p.cls].stealth * 10) { r.hid &= ~(1 << d); hit = 1; out(s, `|14You find a hidden way ${DIRS[d]}!|07\n`); g.hear(s, 'win'); toroom(r.id, s, null, `${s.name} uncovers a way ${DIRS[d]}!\n`); }
      for (const l of r.mobs) if (g.unseen(l) && rnd(100) < 60) { l.seen = 1; out(s, `|12You notice ${g.mobname(l.d)} lurking here!|07\n`); hit = 1; } for (const x of g.inroom(r.id)) if (x !== s && x.sneak === 2 && rnd(100) < 40) { x.sneak = 0; out(s, `You find ${x.name} hiding here.\n`); out(x, `${s.name} finds you!\n`); hit = 1; } if (g.hoard(s)) hit = 1; if (!hit) out(s, 'You find nothing new.\n');
    },
    track(s, what) { // walk the exits outward to find the way to a kind of creature
      const from = new Map([[s.p.room, null]]), q = [s.p.room]; let h = 0; while (h < q.length) { let r = q[h++]; const l = h > 1 && w.rooms[r].mobs.find(x => !x.own && g.likes(x.d.name, what)); if (l) { while (from.get(r)[0] !== s.p.room) r = from.get(r)[0]; return out(s, `You pick up the trail of ${g.mobname(l.d)}. It leads |14${DIRS[from.get(r)[1]]}|07.\n`); } for (let d = 0; d < 10; d++) { const to = w.rooms[r].to[d]; if (to && !from.has(to) && !(w.rooms[r].hid & 1 << d) && q.length < 1200 && h < 400) { from.set(to, [r, d]); q.push(to); } } } out(s, 'You find no trail like that nearby.\n');
    },
  });
};
