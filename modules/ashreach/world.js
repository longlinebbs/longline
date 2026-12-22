// Ashreach: the world file reader, and the tables that the rules are built on.
// A world file is plain text, one thing on each line. docs/ASHREACH.md explains every line type.
export const DIRS = ['north', 'south', 'east', 'west', 'northeast', 'northwest', 'southeast', 'southwest', 'up', 'down'], SHORT = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw', 'u', 'd'], BACK = [1, 0, 3, 2, 7, 6, 5, 4, 9, 8];
export const MAXROOM = 6000, MAXITEM = 2000, MAXMOB = 800, MAXSPELL = 250, TOP = 50, RICH = 2000000000;
// Room flags, exit kinds, item types, slots, monster flags, spell targets and kinds: the numbers the world file uses.
export const RF = { SAFE: 1, DARK: 2, TRAIN: 4, TEMPLE: 8, BANK: 16, INN: 32, OUT: 64, NORECALL: 128, BOARD: 256, TRIG: 512, SHOP: 1024, ROW: 2048, WICKED: 4096 };
export const X = { OPEN: 0, DOOR: 1, LOCK: 2, LEVEL: 3, ITEM: 4, TRAP: 5, FLAG: 6, PICK: 7, GOOD: 8, EVIL: 9, HOUSE: 10 };
export const T = { JUNK: 0, WEAPON: 1, ARMOR: 2, LIGHT: 3, POTION: 4, SCROLL: 5, KEY: 6, WAND: 7, COIN: 8, QUEST: 9 };
export const IF = { TWO: 1, NODROP: 2, NOSELL: 4, PROC: 8, GOOD: 16, EVIL: 32 };
export const SL = { WEAPON: 0, OFF: 1, LIGHT: 2, HEAD: 3, NECK: 4, BODY: 5, ARMS: 6, HANDS: 7, WAIST: 8, LEGS: 9, FEET: 10, BACK: 11, WRIST: 12, RING: 13, RING2: 14, CHARM: 15 }, NSLOT = 16, NPACK = 40;
export const MF = { AGGRO: 1, ROAM: 2, HELP: 4, BOSS: 8, UNDEAD: 16, NPC: 32, HUNT: 64, PROPER: 128, TRIG: 256, GUARD: 512, FLEE: 1024, HIDDEN: 2048, EVIL: 4096, GOOD: 8192 };
export const S = { ARCANE: 1, HOLY: 2, NATURE: 3, SONG: 4, KI: 5, SHADOW: 6 }, TG = { SELF: 0, FOE: 1, ALLY: 2, FOES: 3, PARTY: 4 };
export const K = { DMG: 0, HEAL: 1, MOD: 2, DOT: 3, HOT: 4, HOLD: 5, CURE: 6, RECALL: 7, DRAIN: 8, PET: 9, FEAR: 10, CURSE: 11, MANA: 12 };
const MODKEY = ['', 'str', 'int', 'wil', 'agi', 'hea', 'chm', 'acc', 'ac', 'dr', 'hp', 'mana', 'sc', 'crit', 'stealth', 'dodge', 'regen', 'mregen', 'light', 'dmg', 'mr', 'thief', 'bs', 'speed'];
export const M = { STR: 1, INT: 2, WIL: 3, AGI: 4, HEA: 5, CHM: 6, ACC: 7, AC: 8, DR: 9, HP: 10, MANA: 11, SC: 12, CRIT: 13, STEALTH: 14, DODGE: 15, REGEN: 16, MREGEN: 17, LIGHT: 18, DMG: 19, MR: 20, THIEF: 21, BS: 22, SPEED: 23 }, NMOD = 24;
export const MODNAME = ['', 'strength', 'intellect', 'will', 'agility', 'health', 'charm', 'accuracy', 'armor', 'damage resistance', 'hit points', 'mana', 'spell power', 'critical chance', 'stealth', 'dodge', 'healing', 'mana recovery', 'light', 'damage', 'magic resistance', 'thievery', 'backstab damage', 'speed'];
export const ELEMENT = ['', 'fire', 'frost', 'storm', 'light', 'shadow', 'venom', 'earth'], STATS = ['Strength', 'Intellect', 'Will', 'Agility', 'Health', 'Charm'], STATKEY = ['str', 'int', 'wil', 'agi', 'hea', 'chm'];
export const SLOTNAME = ['weapon', 'off hand', 'light', 'head', 'neck', 'body', 'arms', 'hands', 'waist', 'legs', 'feet', 'back', 'wrists', 'finger', 'finger', 'charm'];

/* ---------- peoples and callings ---------- */
const race = (name, hp, st, xp, mod, note) => ({ name, hp, st, xp, mod, note });
export const RACES = [
  race('Human', 0, [50, 50, 50, 50, 50, 55], 0, [], 'Even in all things, quick to learn.'), race('Dwarf', 1, [58, 45, 55, 42, 62, 40], 10, [[M.MR, 10], [M.DR, 1]], 'Hardy, stubborn, slow to bewitch.'),
  race('Elf', -1, [42, 60, 50, 60, 42, 55], 15, [[M.MANA, 10], [M.STEALTH, 5]], 'Quick and bright, not sturdy.'), race('Half-Elf', 0, [48, 55, 50, 55, 46, 58], 10, [[M.MANA, 5], [M.ACC, 2]], 'At home in two worlds.'),
  race('Halfling', -1, [38, 50, 52, 66, 50, 55], 10, [[M.DODGE, 6], [M.THIEF, 5]], 'Small, nimble and lucky.'), race('Gnome', -1, [40, 62, 55, 54, 48, 50], 10, [[M.SC, 5], [M.THIEF, 5]], 'Tinkers with a gift for magic.'),
  race('Half-Orc', 1, [62, 42, 45, 52, 58, 35], 5, [[M.DMG, 1]], 'Strong, and impatient with books.'), race('Goblin', -1, [44, 48, 42, 66, 48, 30], 0, [[M.STEALTH, 8], [M.CRIT, 2]], 'Sneaky and fast. Nobody trusts them.'),
  race('Giantkin', 2, [74, 36, 42, 38, 68, 35], 15, [[M.DMG, 2], [M.DODGE, -4]], 'Huge. Hard to kill, easy to find.'), race('Duskborn', 0, [48, 58, 52, 58, 44, 42], 15, [[M.STEALTH, 8], [M.SC, 4]], 'Raised without the sun.'),
  race('Scaleborn', 1, [60, 48, 50, 48, 60, 32], 15, [[M.AC, 4], [M.REGEN, 1]], 'Scaled, patient and cold-eyed.'), race('Fennari', 0, [50, 48, 46, 68, 46, 52], 15, [[M.DODGE, 4], [M.CRIT, 3]], 'Cat-blooded hunters of the hills.'),
  race('Hollow', 0, [54, 56, 62, 46, 40, 25], 20, [[M.MR, 12], [M.REGEN, 2]], 'They died once. It did not take.'),
];
// drill: how much harder a calling hits as it grows, in percent of the level, to keep pace with those that also cast.
const calling = (name, combat, hp, school, magic, armor, stealth, xp, prime, second, weapons, drill, note, ranks) => ({ name, combat, hp, school, magic, armor, stealth, xp, prime, second, weapons, drill, note, ranks });
export const CLASSES = [
  calling('Warrior', 5, 9, 0, 0, 3, 0, 90, 0, 4, 127, 95, 'Any weapon, the heaviest armor, and no tricks.', ['Recruit', 'Soldier', 'Champion', 'Warlord', 'Legend']),
  calling('Reaver', 5, 10, 0, 0, 2, 0, 95, 0, 3, 127, 60, 'Two-handed fury. Hits hardest of all.', ['Brawler', 'Raider', 'Ravager', 'Doombringer', 'Cataclysm']),
  calling('Knight', 4, 8, S.HOLY, 1, 3, 0, 110, 0, 2, 10, 45, 'Plate and prayer. Very hard to kill.', ['Squire', 'Knight', 'Banneret', 'Justicar', 'Lord Protector']),
  calling('Warden', 4, 7, S.NATURE, 1, 2, 1, 105, 3, 2, 123, 0, 'Bow, blade and the old green magic.', ['Tracker', 'Warden', 'Pathfinder', 'Greenguard', 'Master of the Wild']),
  calling('Spellblade', 4, 7, S.ARCANE, 2, 2, 0, 110, 0, 1, 3, 0, 'Steel in one hand, fire in the other.', ['Duelist', 'Spellblade', 'Battlemage', 'Runelord', 'Archon']),
  calling('Monk', 4, 8, S.KI, 2, 0, 1, 115, 3, 2, 16, 0, 'Fights bare-handed, fast and focused.', ['Novice', 'Disciple', 'Adept', 'Master', 'Grandmaster']),
  calling('Rogue', 3, 7, 0, 0, 1, 3, 95, 3, 0, 67, 95, 'Locks, shadows and one perfect strike.', ['Cutpurse', 'Burglar', 'Shadowhand', 'Guildmaster', 'Prince of Thieves']),
  calling('Shade', 4, 6, S.SHADOW, 1, 1, 2, 120, 3, 1, 19, 70, 'A killer who borrows from the dark.', ['Lurker', 'Shade', 'Nightblade', 'Deathwhisper', 'Unseen']),
  calling('Cantor', 3, 6, S.SONG, 3, 1, 1, 100, 5, 3, 67, 0, 'Songs that mend, harden and harm.', ['Busker', 'Minstrel', 'Troubadour', 'Songmaster', 'Voice of Ages']),
  calling('Vagabond', 3, 7, S.ARCANE, 2, 1, 2, 105, 3, 1, 83, 60, 'A little of everything, taken from everyone.', ['Drifter', 'Rover', 'Trickster', "Fortune's Own", 'King of the Road']),
  calling('Priest', 2, 6, S.HOLY, 3, 2, 0, 100, 2, 4, 24, 0, 'The best healer, and no friend of the dead.', ['Acolyte', 'Priest', 'Prelate', 'High Priest', 'Saint']),
  calling('Druid', 2, 6, S.NATURE, 3, 1, 0, 105, 2, 4, 49, 0, 'Storm, thorn and bear.', ['Seedling', 'Druid', 'Stormcaller', 'Elder', 'Heart of the Wood']),
  calling('Wizard', 1, 6, S.ARCANE, 3, 0, 0, 110, 1, 3, 17, 0, 'Thin robes. Enormous explosions.', ['Apprentice', 'Wizard', 'Magus', 'Archmage', 'Sorcerer Supreme']),
  calling('Necromancer', 1, 6, S.SHADOW, 3, 0, 0, 115, 1, 4, 17, 0, 'Never alone, whatever the company smells like.', ['Gravedigger', 'Necromancer', 'Bonelord', 'Lich', 'Master of the Dead']),
  calling('Witch', 2, 6, S.SHADOW, 2, 1, 1, 105, 1, 5, 17, 0, 'Curses, poisons and a sharp tongue.', ['Hedge Witch', 'Witch', 'Hexer', 'Coven Mother', 'Queen of Curses']),
];

export const ROUND = 4; // seconds between one blow and the next
export const div = (a, b) => Math.trunc(a / b), clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v, same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase(), starts = (a, b) => a.slice(0, b.length).toLowerCase() === b.toLowerCase();

/* ---------- reading the files ---------- */
export const int = s => { const m = /^\s*[+-]?\d+/.exec(s ?? ''); return m ? +m[0] : 0; }, hex = s => parseInt(s, 16) || 0;
export function readWorld(files) { // [[name, text], …] in the order they are to be read
  const w = { rooms: [], items: [], mobs: [], spells: [], spawns: [], trigs: [], shops: new Map(), quests: [], areas: [], desc: new Map(), problems: [], counts: {} }; let file = '', n = 0;
  const gripe = (why, what = '') => { if (w.problems.length < 200) w.problems.push(`${file}${n ? ` line ${n}` : ''}: ${why} ${what}`.trim()); }, range = (v, hi, what) => v > 0 && v <= hi || (gripe('bad number for', what), false);
  const bits = (s, keys) => { let v = 0; for (const c of s) { const i = keys.indexOf(c); if (i >= 0 && c !== '.') v |= 1 << i; else gripe('unknown flag', c); } return v; }, span = s => { const [a, b] = s.split('-'); return [int(a), b === undefined ? int(a) : int(b)]; };
  const mods = (s, most) => { const out = []; for (const x of s ? s.split(',') : []) { if (out.length >= most) break; const m = /^([a-z]+)([+-]\d+)/.exec(x), k = m ? MODKEY.indexOf(m[1]) : -1; if (k < 1) { gripe('unknown modifier', x); break; } out.push([k, +m[2]]); } return out; };
  const exits = (r, s) => { for (const one of s ? s.split(',') : []) { const c = one.indexOf(':'), d = SHORT.indexOf(one.slice(0, c)); if (c < 0) return gripe('bad exit', one); if (d < 0) return gripe('bad direction', one); const [to, ...more] = one.slice(c + 1).split('/'); r.to[d] = int(to); for (const q of more) { const m = /^(door|lock|pick|level|item|trap|flag|house)(\d*)$/.exec(q); if (m) { r.xt[d] = X[m[1].toUpperCase()]; r.xi[d] = int(m[2]); } else if (q === 'good') r.xt[d] = X.GOOD; else if (q === 'evil') r.xt[d] = X.EVIL; else if (q === 'hidden') r.hid |= 1 << d; else gripe('unknown exit type', q); } } };
  function row(s) {
    const t = s[0], f = s.split('|'); if (s[1] !== '|') return gripe('unreadable line'); const id = int(f[1]), num = i => int(f[i]), str = i => f[i] ?? '';
    if (t === 'D') { if (range(id, 4999, 'description')) w.desc.set(id, f.slice(2).join('|')); return; }
    if ('XTKE'.includes(t)) {
      if (f.length < 6) return gripe('short trigger'); const g = { kind: t, ref: id, words: str(2).split('/'), need: str(3), act: str(4), text: f.slice(5).join('|') };
      if (t === 'X' || t === 'E') { if (!w.rooms[id]) return gripe('trigger in no room'); w.rooms[id].flags |= RF.TRIG; } else { if (!w.mobs[id]) return gripe('trigger on no monster'); if (t === 'K') w.mobs[id].flags |= MF.TRIG; } w.trigs.push(g); return;
    }
    switch (t) {
      case 'A': if (range(id, 99, 'area')) w.areas[id] = { id, name: str(2), lo: num(3), hi: num(4), folk: 0, mood: w.areas[id]?.mood || [] }; return;
      case 'R': { if (!range(id, MAXROOM, 'room')) return; if (w.rooms[id]) return gripe('room used twice', str(3)); const r = w.rooms[id] = { id, area: num(2), name: str(3), flags: bits(str(4), 'SDTHBIOXQ..GW'), desc: num(5), more: int(str(5).split('+')[1]), to: Array(10).fill(0), xt: Array(10).fill(0), xi: Array(10).fill(0), hid: 0, hid0: 0, open: 0, house: 0, mobs: [], drops: [] }; exits(r, str(6)); r.hid0 = r.hid; return; }
      case 'L': if (!range(id, MAXROOM, 'room')) return; if (!w.rooms[id]) return gripe('no such room', str(1)); exits(w.rooms[id], str(2)); w.rooms[id].hid0 = w.rooms[id].hid; return;
      case 'I': { if (!range(id, MAXITEM - 1, 'item')) return; if (w.items[id]) return gripe('item used twice', str(2)); const [lo, hi] = span(str(9)); w.items[id] = { id, name: str(2), type: num(3), slot: num(4), kind: num(5), wt: num(6), cost: num(7), level: num(8), lo, hi, speed: num(10), ac: num(11), dr: num(12), classes: hex(str(13)), flags: bits(str(14) === '0' ? '' : str(14), '2DSPGE'), spell: num(15), charges: num(16), mod: mods(str(17), 4), desc: num(18), limit: num(19), live: 0 }; return; }
      case 'M': { if (!range(id, MAXMOB - 1, 'monster')) return; if (w.mobs[id]) return gripe('monster used twice', str(2)); const [lo, hi] = span(str(9)); w.mobs[id] = { id, name: str(2), verb: str(3), level: num(4), hp: num(5), ac: num(6), dr: num(7), acc: num(8), lo, hi, swings: num(10), exp: num(11), coins: num(12), flags: bits(str(13), 'ARHBUNFP.GCVEL'), spell: num(14), pct: num(15), resist: num(16), weak: num(17), desc: num(18), drop: (str(19) ? str(19).split(',') : []).slice(0, 5).map(x => { const [a, b] = x.split(':'); return [int(a), b === undefined ? 1000 : int(b)]; }) }; return; }
      case 'S': { if (!range(id, MAXSPELL - 1, 'spell')) return; const [lo, hi] = span(str(10)); w.spells[id] = { id, name: str(2), cmd: str(3).toLowerCase(), school: num(4), level: num(5), mana: num(6), target: num(7), kind: num(8), element: num(9), lo, hi, per: num(11), dur: num(12), mod: mods(str(13), 3), say: str(14) }; return; }
      case 'P': if (!w.rooms[id] || !w.mobs[num(2)]) return gripe('spawn of nothing or nowhere', str(2)); w.spawns.push({ room: id, mob: num(2), max: num(3), regen: num(4), boss: !!(w.mobs[num(2)].flags & MF.BOSS), alive: 0, due: 0 }); return;
      case 'H': { if (!w.rooms[id]) return gripe('shop nowhere'); const h = { room: id, markup: Math.trunc(num(2) / 2) * 2, items: [] }; for (const x of str(3).split(',')) { const i = int(x); if (!w.items[i]) gripe('shop sells nothing', x); else if (h.items.length < 30) h.items.push(i); } if (!w.shops.has(id)) w.shops.set(id, h); w.rooms[id].flags |= RF.SHOP; return; }
      case 'Z': if (range(id, 99, 'area')) (w.areas[id] ||= { id, name: '', lo: 0, hi: 0, folk: 0 }).mood = str(2).split(',').slice(0, 6).map(int); return;
      case 'Q': w.quests.push({ on: id, off: num(2), name: str(3), hint: str(4), classes: hex(str(5)) }); return;
    } gripe('unknown line type', s.slice(0, 40));
  }
  for (const [name, text] of files) { file = name; n = 0; for (const l of text.split('\n')) { n++; const s = l.replace(/[\r ]+$/, '').replace(/[^\x20-\x7e]/g, ''); if (s.length > 2 && s[0] !== ';') row(s); } }
  // Every reference must lead somewhere.
  file = 'world'; n = 0; w.areas[0] ||= { id: 0, name: 'the wilds', lo: 0, hi: 0, folk: 0, mood: [] };
  for (const r of w.rooms) if (r) { for (let d = 0; d < 10; d++) { if (r.to[d] && !w.rooms[r.to[d]]) { gripe('exit to nowhere, room', `${r.id} ${SHORT[d]}`); r.to[d] = 0; } if ((r.xt[d] === X.LOCK || r.xt[d] === X.ITEM) && !w.items[r.xi[d]]) { gripe('no such key, room', `${r.id} ${SHORT[d]}`); r.xt[d] = X.DOOR; r.xi[d] = 60; } } if (r.desc && !w.desc.has(r.desc)) { gripe('no description, room', r.id); r.desc = 0; } if (!w.areas[r.area]?.name) { gripe('no area, room', r.id); r.area = 0; } }
  for (const m of w.mobs) if (m) { for (const d of m.drop) if (d[0] && !w.items[d[0]]) { gripe('drops nothing,', m.name); d[0] = 0; } if (m.spell && !w.spells[m.spell]) { gripe('casts nothing,', m.name); m.spell = 0; } }
  for (const i of w.items) if (i?.spell && !w.spells[i.spell]) { gripe('has no spell,', i.name); i.spell = 0; }
  const ok = w.rooms.filter(Boolean); for (const r of ok) for (let d = 0; d < 10; d++) if (r.to[d] && r.xt[d] === X.HOUSE) w.rooms[r.to[d]].house = r.xi[d]; // a gang house is every room behind its door
  for (let k = 0; k < 6; k++) for (const r of ok) if (r.house) for (let d = 0; d < 10; d++) { const q = r.to[d] && !r.xt[d] ? w.rooms[r.to[d]] : null; if (q && q.area === r.area && !(q.flags & RF.ROW)) q.house = r.house; }
  w.byRoom = new Map(); w.byMob = new Map(); for (const t of w.trigs) { const m = t.kind === 'X' || t.kind === 'E' ? w.byRoom : w.byMob; if (!m.has(t.ref)) m.set(t.ref, []); m.get(t.ref).push(t); } w.byCmd = new Map(); for (const p of w.spells) if (p?.cmd && !w.byCmd.has(p.cmd)) w.byCmd.set(p.cmd, p.id);
  w.counts = { rooms: ok.length, mobs: w.mobs.filter(Boolean).length, items: w.items.filter(Boolean).length, spells: w.spells.filter(Boolean).length }; return w;
}
