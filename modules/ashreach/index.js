// Ashreach: a whole MUD, with pictures in the browser and the same world in text over Telnet.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { VERSION, realm } from './game.js';
import { CLASSES, RACES, readWorld } from './world.js';
import { blocks, hero, creature } from './web/sprites.js';
import { wrap } from './web/text.js';

const DIR = import.meta.dirname, ID = path.basename(DIR); // the folder's name, so a copy of this module is a realm of its own
let api, g, shut = ''; const where = new Map(); // line -> the account playing on it
const playing = uid => [...where].some(([l, id]) => id === uid && !l.closed), seat = l => { const s = where.has(l) && g?.of(l.user.id); api.need(s, 'Come back into Ashreach first.'); return s; };
const off = l => { const uid = where.get(l); if (uid === undefined) return; where.delete(l); const s = !playing(uid) && g.of(uid); if (s) { g.leave(s); g.flush(); } };
function tick() { if (!g) return; for (const l of [...where.keys()]) if (l.closed) off(l); g.tick(); g.flush(); }
const rpc = {
  enter(l) {
    api.need(g, `Ashreach is closed. ${shut}`); l.at('Ashreach'); const c = g.w.counts;
    if (!g.has(l.user.id)) return { fresh: true, size: [c.rooms, c.mobs, c.items, c.spells], races: RACES.map(r => ({ name: r.name, text: r.note, st: r.st })), classes: CLASSES.map(k => ({ name: k.name, text: k.note, magic: k.magic, armor: k.armor, stealth: k.stealth, combat: k.combat })), top: g.top() };
    where.set(l, l.user.id); const s = g.enter(l.user.id, l.user.name); setTimeout(() => g.flush()); return { ok: !!s };
  },
  create(l, { race, cls }) { api.need(g, 'Ashreach is closed.'); race = +race; cls = +cls; api.need(RACES[race] && CLASSES[cls], 'Choose a people and a calling.'); if (!g.has(l.user.id)) { l.at('Ashreach'); where.set(l, l.user.id); g.create(l.user.id, l.user.name, race, cls); setTimeout(() => g.flush()); return { ok: true }; } return rpc.enter(l); },
  cmd(l, { text }) { const s = seat(l); if (g.command(s, api.str(text, 200)) === false) { g.flush(); off(l); return { left: true }; } g.flush(s); g.flush(); return null; },
  leave(l) { if (g) off(l); return null; },
};

/* ---------- over Telnet, or in the browser's own terminal ---------- */
async function terminal(l, t, ui) {
  if (!g) { t.say('|12Ashreach is closed. ' + ui.safe(shut)); return t.pause(); } const w = () => Math.min(79, t.cols - 1), tell = x => { for (const y of wrap(x, w())) t.notify(y); }, art = p => { for (const x of blocks(p, Math.min(w(), 46))) t.notify('  ' + x); }; let over = false;
  const ask = () => { const s = g.of(l.user.id); if (!s) return '> '; const p = s.p; return `|${p.hp * 4 < s.maxhp ? 12 : 11}[HP=${Math.max(0, p.hp)}${s.maxma ? `/MA=${p.mana}` : ''}${s.rest ? s.rest === 2 ? ' (Meditating)' : ' (Resting)' : ''}]:|07 `; };
  l.onModule = ({ id, d }) => { if (id !== ID) return; for (const f of d.fx || []) if (f.k === 'art') art(creature(f.id, g.w.mobs[f.id]?.name)); for (const x of d.log || []) tell(x); for (const x of d.snd || []) t.sound(x); if (d.gone) over = true; };
  const choose = async (title, list, extra) => { for (;;) { t.say(); t.say(`|11${title}`); list.forEach((x, i) => wrap(`|07${String(i + 1).padStart(2)} |15${x.name.padEnd(11)}|07 ${x.note}`, w()).forEach(y => t.say(y))); if (extra) t.say(extra); const a = (await t.line('|03Type a number or a name: ')).trim().toLowerCase(); if (!a) continue; if (a === 'x') return -1; if (a === 'back') return -2; const n = +a ? +a - 1 : list.findIndex(x => a.length > 1 && x.name.toLowerCase().startsWith(a)); if (list[n]) return n; } };
  t.cls(); t.say('|12   .  |14*|12   .      |15A S H R E A C H|12      .   |14*|12  .'); t.say('|08  where the old fire went out, and something else woke up'); const c = g.w.counts; t.say(`|07  ${c.rooms} rooms, ${c.mobs} kinds of creature, ${c.items} things to find.`);
  if (!g.has(l.user.id)) { let r = -2, k = -2; while (k === -2) { r = await choose('Who were your people?', RACES); if (r === -1) return; if (r === -2) continue; k = await choose('And what is your calling?', CLASSES, '|07BACK picks another people. New to this? |15Warrior|07, |15Knight|07 and |15Priest|07 forgive mistakes.'); if (k === -1) return; } t.say(); for (const x of blocks(hero({ race: r, cls: k, id: l.user.id % 97 }), 40)) t.say('  ' + x); rpc.create(l, { race: r, cls: k }); } else rpc.enter(l);
  try { for (;;) { const x = (await t.line(ask, { max: 200 })).trim(); if (over) return; if (/^sound$/i.test(x)) { t.say(ui.soundSwitch?.() || ''); continue; } const s = seat(l), stay = g.command(s, x); g.flush(s); g.flush(); if (over) return; if (stay === false) { t.say('|07The Reach will be waiting.'); return; } } } finally { rpc.leave(l); l.onModule = null; }
}

export default { clears: true, guest: true,
  name: 'Ashreach', version: VERSION, descr: 'A great dark realm of 1,638 rooms: fifteen callings, gangs, quests, raids and red moons.', web: 'client.js', style: 'ashreach.css', rpc, terminal,
  playing: l => { const p = (g && [...g.all()].find(s => s.uid === l.user.id)?.p) || api.store.get('p:' + l.user.id); return p?.level ? { text: `Level ${p.level}` } : null; },
  scores: () => { const m = new Map(api.store.list('p:').map(([k, p]) => [Number(k.slice(2)), p.exp || 0])); if (g) for (const s of g.all()) m.set(s.uid, s.p.exp); return { unit: 'experience', rows: [...m] }; }, // for bounties
  config: {
    xp: [100, 'Experience, in percent of normal', { min: 10, max: 1000 }], loss: [5, 'Experience lost on falling, in percent of a level', { max: 50, hint: 'Nobody drops a level, and below level 4 nothing is lost. 0 also lets people keep their coins.' }], events: [40, 'Minutes between raids, champions, hoards and red moons', { max: 480, hint: 'Roughly. They happen only while somebody is playing. 0 turns them off.' , check: v => v && v < 10 ? 'Minutes between events: use 0, or 10 or more.' : '' }],
    pvp: [false, 'Let players fight each other', { hint: 'Towns stay safe, players more than 8 levels apart cannot fight, and anyone may refuse with SET PEACE.' }], pvplevel: [10, 'Least level for fighting other players', { min: 1, max: 50 }], sysop: ['SYSOP', 'Key needed for the SYSOP commands in the game', { type: 'lock', check: v => v.trim() ? '' : 'The SYSOP commands need a key. Blank would give them to everyone.' }],
    start: [112, 'Room where new characters begin', { min: 1, max: 6000, hint: '112 is Lantern Square.' }], worlds: ['', 'Your own areas', { type: 'lines', hint: `One file name a line, read from the ${ID} folder inside the board\u2019s data folder. See docs/ASHREACH.md. Restart the board after changing this.` }],
  },
  init(a) {
    api = a; const files = [['ashreach.wld', readFileSync(path.join(DIR, 'ashreach.wld'), 'utf8')]], missing = [];
    for (const n of api.cfg('worlds').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 7)) { try { if (!/^[\w.-]+$/.test(n) || n.startsWith('.')) throw 0; const real = readdirSync(api.dir).find(x => x.toLowerCase() === n.toLowerCase()); files.push([n, readFileSync(path.join(api.dir, real), 'utf8')]); } catch { missing.push(`${n}: not found in ${api.dir}`); } }
    const world = readWorld(files); world.problems.unshift(...missing); if (world.problems.length) console.error(`${ID}: ${world.problems.length} problem${world.problems.length === 1 ? '' : 's'} in the world files.\n  ${world.problems.slice(0, 20).join('\n  ')}`); if (!world.counts.rooms) { shut = 'Its world file could not be read.'; return; }
    g = realm({ world, now: () => Date.now(), opt: k => api.cfg(k), get: k => api.store.get(k), set: (k, v) => api.store.set(k, v), load: uid => api.store.get('p:' + uid), save: (uid, d) => api.store.set('p:' + uid, d), forget: uid => api.store.del('p:' + uid), list: () => api.store.list('p:').map(([, v]) => v), send: (uid, d) => api.tell(uid, d), chat: uid => [...where].some(([l, id]) => id === uid && l.can('CHAT')), sysop: uid => [...where].some(([l, id]) => id === uid && l.can(api.cfg('sysop'))) }); g.open();
    api.menuItem({ keys: 'ARE', label: 'Ashreach MUD', descr: 'A great dark realm, in pictures and text' }); api.every(1000, tick); api.onRemoved(uid => g.forget(uid));
  },
  stop() { if (g) { for (const s of g.all()) g.leave(s); g.saveState(); } },
};
