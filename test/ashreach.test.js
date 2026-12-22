import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { realm } from '../modules/ashreach/game.js';
import { CLASSES, RACES, RF, readWorld } from '../modules/ashreach/world.js';
import { blocks, creature, hero, icon } from '../modules/ashreach/web/sprites.js';
import { paint } from '../modules/ashreach/web/scenery.js';
import { len, wrap } from '../modules/ashreach/web/text.js';
const file = f => readFileSync(new URL(`../modules/ashreach/${f}`, import.meta.url), 'utf8'), WORLD = file('ashreach.wld');
// The original's own dice, so the same typing must give the same story.
function play({ pvp = false, files = [['ashreach.wld', WORLD]], real = false } = {}) {
  let sd = (1 ^ (0x5D90 << 9)) >>> 0, now = 1.7e12; const rnd = n => { const lim = 65535 - 65536 % n; let x; do { sd = (sd ^ (sd << 13)) >>> 0; sd = (sd ^ (sd >>> 17)) >>> 0; sd = (sd ^ (sd << 5)) >>> 0; x = ((sd >>> 16) ^ (Math.floor(sd * 40503 / 256) % 65536)) & 0xffff; } while (x > lim); return x % n; };
  const db = new Map(), sent = new Map(), w = readWorld(files), g = realm({ world: w, rnd, now: () => now, opt: k => k === 'pvp' ? pvp : undefined, load: u => db.get(u) && JSON.parse(db.get(u)), save: (u, d) => db.set(u, JSON.stringify(d)), forget: u => db.delete(u), set() {}, send: (u, d) => { const h = sent.get(u) || { log: [], fx: [], v: {} }; h.log.push(...d.log || []); h.fx.push(...d.fx || []); Object.assign(h.v, d.v); sent.set(u, h); }, sysop: () => true }); g.open();
  return { g, w, db, sent, get seed() { return sd; }, stir(t) { const l = t.replace(/ +/g, ' ').trim().slice(0, 200); for (let i = 0; i < l.length; i++) sd = (sd + l.charCodeAt(i) * (i + 7)) >>> 0; if (!sd) sd = 1; }, run(n) { while (n--) { now += 1000; g.tick(); g.flush(); } }, say(s, t) { const h = sent.get(s.uid); if (h) h.log = []; g.command(s, t); g.flush(); return (sent.get(s.uid)?.log || []).join('\n').replace(/\|\d\d/g, ''); } };
}
const hash = s => createHash('sha1').update(s).digest('hex').slice(0, 7), plain = t => t.replace(/\|\d\d/g, '').replace(/\[HP=-?\d+(\/MA=-?\d+)?( \((Resting|Meditating)\))?\]: ?/g, ' ').replace(/SET COLOR +ON, OFF or AUTO: \w+/, '').replace(/^.*Version 1\.6/s, '').replace(/SYSOP GOTO room.*$/s, 'SYSOPMENU').replace(/\s+/g, ' ').trim();

test('it plays exactly as Ashreach 1.6 for Worldgroup does: every line, score and die', () => {
  for (const [n, run] of JSON.parse(readFileSync(new URL('./ashreach.golden.json', import.meta.url), 'utf8')).runs.entries()) {
    const p = play({ pvp: run.pvp }), { g } = p, names = [], making = []; let k = 0, left = [];
    const look = () => { const o = []; for (let i = 0; i < 6; i++) { const s = g.seats[i]; if (!s) continue; const t = plain(s.text); if (t) o.push(`<${i} ${t}`); s.text = ''; s.fx = []; s.snd = []; } o.push(...left); left = []; for (const s of g.seats) if (s) o.push(`=${s.n} r${s.p.room} hp${s.p.hp}/${s.maxhp} ma${s.p.mana}/${s.maxma} x${s.p.exp} c${s.p.coins} b${s.p.bank} k${s.p.karma} l${s.p.level} ld${s.load} acc${s.acc} ac${s.ac} dr${s.dr} cr${s.crit} dg${s.dodge} sc${s.sc} sw${s.swing} cp${s.p.cp}`); o.push(`#${p.seed} ${g.nlive}`); return o.join('\n'); };
    for (const x of run.script) {
      if (x[0] === 'G') continue; const [, i, text] = x.match(/^\w (\d+) ?(.*)$/) || []; if (x[0] === 'N') { names[i] = text; making[i] = []; continue; }
      if (x[0] === 'T') for (let t = +i; t--;) g.tick(); else { p.stir(text); const s = g.seats[i]; if (s) { if (g.command(s, text) === false) { const t = plain(s.text); s.text = ''; g.leave(s); if (t) left.push(`<${i} ${t}`); } } else if (g.has(+i + 1)) g.enter(+i + 1, names[i]); else if (making[i].push(text) === 3) g.create(+i + 1, names[i], RACES.findIndex(r => r.name.toLowerCase() === making[i][1]), CLASSES.findIndex(c => c.name.toLowerCase() === making[i][2])); }
      const want = run.want[k++]; if (want) { const got = look(); assert.equal(hash(got), want, `session ${n + 1}, step ${k}, "${x}" went another way:\n${got.slice(0, 900)}`); }
    } assert.ok(k > 1000);
  }
});
test('the world file is whole, and a board can add its own areas', () => {
  const w = readWorld([['ashreach.wld', WORLD]]); assert.deepEqual(w.problems, []); assert.deepEqual([w.counts.rooms, w.counts.mobs, w.counts.items, w.counts.spells], [1638, 268, 648, 109]);
  const mine = readWorld([['ashreach.wld', WORLD], ['myarea.wld', file('myarea.wld')]]); assert.deepEqual(mine.problems, []); assert.ok(mine.counts.rooms > 1638); const bad = readWorld([['ashreach.wld', WORLD], ['oops.wld', 'R|3000|99|Nowhere|S|1|n:9999\nfish\n']]); assert.ok(bad.problems.length === 3 && /^oops\.wld line 2/.test(bad.problems[0]) && bad.problems.slice(1).every(p => /room 3000/.test(p)), bad.problems.join('\n')); assert.equal(bad.counts.rooms >= 1638, true);
  const p = play({ files: [['ashreach.wld', WORLD], ['myarea.wld', file('myarea.wld')]] }), s = p.g.create(1, 'Ann', 0, 0), room = mine.rooms.find(r => r && r.id >= 3000); assert.ok(room); p.say(s, `sysop goto ${room.id}`); assert.equal(s.p.room, room.id);
});
test('what the pictures ask for: walking to a place, and pointing at one thing among many', () => {
  const p = play(), { g } = p, s = g.create(1, 'Ann', 0, 0), start = s.p.room; g.flush(); for (const d of ['n', 'w', 'w', 'w']) { p.say(s, d); p.run(1); } const yard = s.p.room; assert.notEqual(yard, start); assert.match(p.say(s, 'go nowhere at all'), /know of no/); p.say(s, 'go lantern'); p.run(8); assert.equal(s.p.room, start); p.say(s, `go #${yard}`); p.run(8); assert.equal(s.p.room, yard); p.say(s, `go #${start}`); p.run(1); p.say(s, 'look'); p.run(1); const stopped = s.p.room; p.run(6); assert.equal(s.p.room, stopped, 'typing anything stops the walk');
  p.say(s, 'sysop goto 211'); for (let i = 0; i < 3; i++) p.say(s, 'sysop spawn 22'); const foes = p.w.rooms[211].mobs, last = foes.at(-1); p.say(s, `attack #${last.id}`); assert.equal(p.sent.get(1).v.me.target, last.id); assert.match(p.say(s, 'attack #999999'), /\w/); const v = p.sent.get(1).v; assert.ok(v.mobs.length >= 3 && v.mobs.every(m => m.hp >= 0 && m.hp <= 100 && m.name)); assert.ok(v.map.some(m => m[0] === 211));
});
test('darkness hides the room in the pictures too', () => { const p = play(), { g } = p, s = g.create(1, 'Ann', 0, 0); p.say(s, 'sysop goto 205'); p.say(s, 'sysop spawn 22'); const lit = p.sent.get(1).v; assert.ok(lit.mobs.length); p.say(s, 'remove torch'); const v = p.sent.get(1).v; assert.ok(v.room.dark); assert.equal(v.mobs.length, 0); assert.doesNotMatch(JSON.stringify([v.room, v.ground, v.people.filter(x => x.sid !== s.n)]), /Root Cellar/); });
test('every creature, hero, thing and room can be drawn', () => {
  const w = readWorld([['ashreach.wld', WORLD]]), some = p => { let n = 0; for (const c of p.c) if (c) n++; return n; }; for (const m of w.mobs.filter(Boolean)) { const c = creature(m.id, m.name); assert.ok(blocks(c, 60).length > 3, m.name); } for (let r = 0; r < RACES.length; r++) for (let c = 0; c < CLASSES.length; c++) assert.ok(blocks(hero({ race: r, cls: c, id: r * 3 + c }), 40).length > 5); for (const i of w.items.filter(Boolean)) assert.ok(icon({ kind: 'goods', name: i.name, lv: i.level, mat: i.kind }), i.name);
  const p = play(), s = p.g.create(1, 'Ann', 0, 0); p.g.flush(); for (const r of w.rooms.filter(Boolean).filter((r, i) => i % 23 === 0 || r.flags & RF.SHOP)) { p.say(s, `sysop goto ${r.id}`); const x = paint(p.sent.get(1).v.room); assert.ok(some(x.px) > 20000, r.name); s.p.hp = s.maxhp; }
});
test('lines wrap without losing colours or columns', () => { for (const w of [39, 46, 79]) for (const l of ['|11Towns|07          LIST, BUY, SELL (or SELL ALL), VALUE, TRAIN, HEAL, DEPOSIT, WITHDRAW, BOUNTY', '|10' + 'one two three '.repeat(20)]) { const o = wrap(l, w); assert.ok(o.length > 1 && o.every(x => len(x) <= w)); assert.equal(o.join(' ').replace(/\|\d\d/g, '').replace(/\s+/g, ' '), l.replace(/\|\d\d/g, '').replace(/\s+/g, ' ').trim() ); } });
