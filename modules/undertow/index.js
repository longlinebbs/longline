// Undertow: a small shared world for terminal callers. The tide turns every few minutes and takes the harbour floor with it.
import { START, rooms, mobs, items, stock } from './world.js';

let api; const players = new Map(); // uid -> live player
const alive = []; // creatures in the world: { k, room, hp, target, deadAt }
let tide = 'low', turn = Date.now() + 240000; const spell = () => api.cfg(tide) * 60000;
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1)), cap = s => s[0].toUpperCase() + s.slice(1);
const need = lv => 60 * lv * lv, DIRS = { n: 'north', s: 'south', e: 'east', w: 'west', u: 'up', d: 'down' }, BACK = { n: 'the south', s: 'the north', e: 'the west', w: 'the east', u: 'below', d: 'above' };
const here = (r, but) => [...players.values()].filter(p => p.room === r && p !== but), foes = r => alive.filter(m => m.room === r && !m.deadAt);
const send = (p, s, fx) => { if (fx) p.t.sound(fx); p.t.notify(s); }, room = (r, s, but) => here(r, but).forEach(p => send(p, s));
const save = p => api.store.set('p:' + p.uid, { name: p.name, room: p.room, hp: p.hp, xp: p.xp, lv: p.lv, shells: p.shells, weapon: p.weapon, armour: p.armour, bag: p.bag, kills: p.kills, keeper: p.keeper });
const maxhp = p => 30 + p.lv * 10, flooded = r => rooms[r].tide === 'low' && tide === 'high';
const match = (list, s, nm) => { s = s.toLowerCase().replace(/^(a|an|the) /, ''); return s && list.find(x => nm(x).toLowerCase().replace(/^(a|an|the) /, '').split(/[ -]/).some(w => w.startsWith(s)) || nm(x).toLowerCase().includes(s)); };

function look(p) {
  const r = rooms[p.room], o = [`|11${r.name}`, ...p.wrap(r.text, Math.min(76, p.t.cols - 1)).map(x => '|07' + x)]; if (p.room === 'slip') o.push(tide === 'low' ? '|03The water is out. The harbour floor lies open to the south.' : '|03The tide is in. Black water covers the ramp to the south.');
  o.push(`|03Ways out: ${Object.entries(r.exits).map(([d, to]) => DIRS[d] + (flooded(to) ? ' (under water)' : '')).join(', ')}`); for (const m of foes(p.room)) o.push(`|12${cap(mobs[m.k].name)} is here${m.target ? ', fighting ' + (m.target === p.uid ? 'you' : players.get(m.target)?.name || 'someone') : ''}.`); for (const q of here(p.room, p)) o.push(`|10${p.safe(q.name)} is here.`); if (r.shop) o.push('|14Type LIST to see what is for sale.'); if (r.rest) o.push('|14You mend quickly here.'); return o;
}
function move(p, d) {
  const to = rooms[p.room].exits[d]; if (!to) return '|07You cannot go that way.'; if (flooded(to)) return '|09Black water fills the way. Wait for the tide to go out.'; if (p.foe && !p.foe.deadAt && p.foe.target === p.uid) return '|12You are in a fight. Try FLEE.';
  room(p.room, `|08${p.safe(p.name)} leaves ${DIRS[d]}.`, p); p.room = to; p.foe = null; room(to, `|08${p.safe(p.name)} arrives from ${BACK[d]}.`, p); save(p); p.t.sound('step'); return look(p);
}
function hurtMob(p, m) {
  const k = mobs[m.k], crit = Math.random() < 0.08, dmg = Math.max(1, rnd(2, 5) + p.lv + (items[p.weapon]?.hit || 0) - k.def) * (crit ? 2 : 1); m.hp -= dmg; m.target ||= p.uid; send(p, crit ? `|15You strike ${k.name} hard for ${dmg}!` : `|07You hit ${k.name} for ${dmg}.`, 'hit'); room(p.room, `|08${p.safe(p.name)} hits ${k.name}.`, p);
  if (m.hp > 0) return; m.deadAt = Date.now(); m.target = null; const team = here(p.room).filter(q => q.foe === m), got = rnd(...k.shells); room(p.room, `|14${cap(k.name)} falls.`);
  for (const q of team) { q.foe = null; q.kills++; const xp = Math.ceil(k.xp * api.cfg('xp') / 100 / Math.max(1, team.length * 0.7)), sh = Math.ceil(got / team.length); q.xp += xp; q.shells += sh; if (m.k === 'keeper') { q.keeper = (q.keeper || 0) + 1; api.broadcast({ room: 0 }); for (const x of players.values()) if (x !== q) send(x, `|13Far out on the rock, the light comes on. ${x.safe(q.name)} has beaten the Keeper.`); } send(q, `|10You gain ${xp} experience and ${sh} shells.`, 'chips'); while (q.xp >= need(q.lv)) { q.lv++; q.hp = maxhp(q); send(q, `|15You are now level ${q.lv}.`, 'level'); } }
  for (const [i, c] of Object.entries(k.drop || {})) if (Math.random() < c && p.bag.length < 12) { p.bag.push(i); send(p, `|14You take ${items[i].name}.`); } team.forEach(save);
}
function hurtPlayer(m, p) {
  const k = mobs[m.k]; if (Math.random() < 0.18) return send(p, `|08${cap(k.name)} misses you.`); const dmg = Math.max(1, rnd(...k.hit) - (items[p.armour]?.def || 0) - Math.floor(p.lv / 3)); p.hp -= dmg; send(p, `|12${cap(k.name)} hits you for ${dmg}. |07(${Math.max(0, p.hp)}/${maxhp(p)})`, 'hurt');
  if (p.hp > 0) return; const lost = Math.floor(p.shells * api.cfg('loss') / 100); p.shells -= lost; room(p.room, `|12${p.safe(p.name)} goes down.`, p); for (const x of alive) if (x.target === p.uid) x.target = null; p.foe = null; p.room = 'chapel'; p.hp = Math.ceil(maxhp(p) / 2); send(p, `|12You go under. |07You wake on the chapel floor${lost ? `, ${lost} shells lighter` : ''}. Your name is on the wall, freshly crossed out.`, 'down'); save(p);
}
let beat = 0;
function tick() {
  beat++; const t = Date.now();
  if (t > turn) { tide = tide === 'low' ? 'high' : 'low'; turn = t + spell(); for (const p of players.values()) { const r = rooms[p.room]; if (tide === 'high' && r.tide === 'low') { p.foe = null; p.room = r.wash; p.hp = Math.max(1, p.hp - 10); send(p, '|09The sea comes back all at once. It carries you off and throws you down somewhere else.', 'tide'); look(p).forEach(s => send(p, s)); save(p); } else if (['quay', 'slip', 'lighthouse', 'cliff'].includes(p.room)) send(p, tide === 'high' ? '|09The tide comes in.' : '|09The tide goes out, and the harbour floor shows through.', 'tide'); } if (tide === 'high') for (const m of alive) m.target = null; }
  else if (tide === 'low' && turn - t < 30000 && turn - t > 27900) for (const p of players.values()) if (rooms[p.room].tide) send(p, '|14Water is running back between the stones. You have about half a minute.', 'turn');
  for (const m of alive) { if (m.deadAt) { if (t - m.deadAt > mobs[m.k].back * 1000) { m.deadAt = 0; m.hp = mobs[m.k].hp; room(m.room, `|12${cap(mobs[m.k].name)} appears.`); } continue; } if (m.target) { const p = players.get(m.target); if (!p || p.room !== m.room) m.target = null; } }
  for (const p of [...players.values()]) { if (p.foe) { if (p.foe.deadAt || p.foe.room !== p.room) p.foe = null; else hurtMob(p, p.foe); } }
  for (const m of alive) if (!m.deadAt) { if (m.target) { const p = players.get(m.target); if (p) hurtPlayer(m, p); } else { if (m.hp < mobs[m.k].hp && beat % 5 === 0) m.hp++; const p = here(m.room).find(q => q.foe === m) || (beat % 4 === 0 && Math.random() < 0.3 && here(m.room)[0]); if (p) { m.target = p.uid; if (!p.foe) { p.foe = m; send(p, `|12${cap(mobs[m.k].name)} comes at you.`); } } } }
  for (const p of players.values()) if (!p.foe && p.hp < maxhp(p) && (rooms[p.room].rest || beat % 4 === 0)) p.hp = Math.min(maxhp(p), p.hp + (rooms[p.room].rest ? 4 : 1 + Math.floor(p.lv / 2)));
}
const ranks = () => api.store.list('p:').map(([, v]) => v).sort((a, b) => b.xp - a.xp).slice(0, 10);

function command(p, s) {
  const [c, ...r] = s.trim().split(/\s+/), a = r.join(' '), k = c.toLowerCase(), full = Object.entries(DIRS).find(([d, n]) => k === d || k === n); if (full) return move(p, full[0]); const shop = rooms[p.room].shop;
  switch (k) {
    case 'l': case 'look': return look(p);
    case 'a': case 'attack': case 'kill': case 'k': { const m = a ? match(foes(p.room), a, x => mobs[x.k].name) : foes(p.room)[0]; if (!m) return '|07There is nothing like that to fight here.'; p.foe = m; return `|15You go for ${mobs[m.k].name}.`; }
    case 'flee': case 'f': { if (!p.foe) return '|07You are not fighting.'; if (Math.random() < 0.3) return '|12You cannot get clear!'; for (const m of alive) if (m.target === p.uid) m.target = null; p.foe = null; const out = Object.keys(rooms[p.room].exits).filter(d => !flooded(rooms[p.room].exits[d])); return out.length ? move(p, out[rnd(0, out.length - 1)]) : '|12There is nowhere to run.'; }
    case 'i': case 'inv': case 'inventory': return [`|03Wielding: |07${items[p.weapon]?.name || 'bare hands'}   |03Wearing: |07${items[p.armour]?.name || 'a wet shirt'}`, `|03Carrying: |07${p.bag.map(x => items[x].name).join(', ') || 'nothing'}`, `|03Shells: |14${p.shells}`];
    case 'st': case 'stats': case 'score': return `|03Level |15${p.lv}  |03Health |15${p.hp}/${maxhp(p)}  |03Experience |15${p.xp}/${need(p.lv)}  |03Shells |15${p.shells}  |03Kills |15${p.kills}`;
    case 'wield': case 'wear': case 'use': case 'drink': case 'eq': { const i = match(p.bag, a, x => items[x].name); if (!i) return '|07You are not carrying that.'; const it = items[i]; if (it.kind === 'trophy') return '|07You hold it up. It gives no light, but people move out of your way.'; p.bag.splice(p.bag.indexOf(i), 1); if (it.kind === 'heal') { p.hp = Math.min(maxhp(p), p.hp + it.heal); save(p); return `|10It tastes of iron and works at once. (${p.hp}/${maxhp(p)})`; } if (p[it.kind]) p.bag.push(p[it.kind]); p[it.kind] = i; save(p); return `|10You ready ${it.name}.`; }
    case 'list': return shop ? ['|14Mother Quill sells:', ...stock.map(x => `  |15${p.pad(items[x].name, 28)}|07${p.pad(items[x].cost + ' shells', 13)}|08${items[x].hit ? `+${items[x].hit} damage` : items[x].def ? `+${items[x].def} armour` : `heals ${items[x].heal}`}`), '|07BUY or SELL something. She pays half.'] : '|07There is no shop here.';
    case 'buy': { if (!shop) return '|07There is no shop here.'; const i = match(stock, a, x => items[x].name); if (!i) return '|07She does not have that.'; if (p.shells < items[i].cost) return `|07That costs ${items[i].cost} shells and you have ${p.shells}.`; if (p.bag.length >= 12) return '|07Your bag is full.'; p.shells -= items[i].cost; p.bag.push(i); save(p); p.t.sound('chip'); return `|10You buy ${items[i].name}.`; }
    case 'sell': { if (!shop) return '|07There is no shop here.'; const i = match(p.bag, a, x => items[x].name); if (!i) return '|07You are not carrying that.'; p.bag.splice(p.bag.indexOf(i), 1); const g = Math.floor(items[i].cost / 2); p.shells += g; save(p); p.t.sound('chips'); return `|10She gives you ${g} shells for ${items[i].name}.`; }
    case 'give': { const q = match(here(p.room, p), r[0] || '', x => x.name), i = match(p.bag, r.slice(1).join(' '), x => items[x].name); if (!q || !i) return '|07Try GIVE name item.'; if (q.bag.length >= 12) return '|07Their bag is full.'; p.bag.splice(p.bag.indexOf(i), 1); q.bag.push(i); send(q, `|10${q.safe(p.name)} gives you ${items[i].name}.`); save(p); save(q); return `|10You give ${p.safe(q.name)} ${items[i].name}.`; }
    case 'say': case '\'': if (a && !p.talks()) return '|07You need the CHAT key to speak here.'; if (a) { room(p.room, `|11${p.safe(p.name)} says: |15${p.safe(a)}`, p); return `|11You say: |15${p.safe(a)}`; } return '|07Say what?';
    case 'shout': if (a && !p.talks()) return '|07You need the CHAT key to speak here.'; if (a) { for (const q of players.values()) send(q, `|13${p.safe(p.name)} shouts: |15${p.safe(a)}`); return []; } return '|07Shout what?';
    case 'who': return ['|03In Saltmere now:', ...[...players.values()].map(q => `  |15${p.pad(p.safe(q.name), 25)}|07level ${q.lv}, ${rooms[q.room].name}`)];
    case 'rank': case 'top': return ['|03Longest lived:', ...ranks().map((q, i) => `  |14${p.pad(i + 1, 3)}|15${p.pad(p.safe(q.name), 25)}|07level ${p.pad(q.lv, 4)}${q.kills} kills${q.keeper ? `, Keeper beaten ${q.keeper} time${q.keeper > 1 ? 's' : ''}` : ''}`)];
    case 'tide': { const m = Math.ceil((turn - Date.now()) / 60000); return `|09The tide is ${tide === 'low' ? 'out' : 'in'} and turns in about ${m} minute${m > 1 ? 's' : ''}.`; }
    case 'sound': return p.soundSwitch();
    case 'help': case '?': case 'h': return ['|14n s e w u d|07 to move, |14look|07, |14attack|07 something, |14flee|07, |14use|07 a tonic, |14wield|07 or |14wear|07 gear', '|14inv|07, |14stats|07, |14tide|07, |14list buy sell|07 in the market, |14say shout give who rank|07', '|07Fight together to share the spoils. The inn heals. The sea does not wait. |14sound|07 turns sounds on or off. |14X|07 leaves.'];
  }
  return '|07You consider it, and do nothing. Type HELP for what you can do.';
}
export default { clears: true, guest: true,
  name: 'Undertow', version: '1.0', descr: 'A drowned town, shared by everyone who visits. Mind the tide.',
  config: { low: [4, 'Minutes the tide stays out', { min: 1, max: 120 }], high: [2, 'Minutes the tide stays in', { min: 1, max: 120 }], xp: [100, 'Experience from fights, in percent of normal', { min: 10, max: 1000 }], loss: [25, 'Shells lost on going under, in percent', { max: 100 }] },
  playing: l => { const p = players.get(l.user.id) || api.store.get('p:' + l.user.id); return p ? { text: `Level ${p.lv || 1}` } : null; },
  scores: () => { const m = new Map(api.store.list('p:').map(([k, p]) => [Number(k.slice(2)), p.xp || 0])); for (const p of players.values()) m.set(p.uid, p.xp || 0); return { unit: 'experience', rows: [...m] }; }, // for bounties
  init(a) { api = a; api.personal('p:'); for (const [r, v] of Object.entries(rooms)) for (const k of v.spawn || []) alive.push({ k, room: r, hp: mobs[k].hp, target: null, deadAt: 0 }); api.every(2000, tick); },
  async terminal(l, t, ui) {
    const u = l.user; if (players.has(u.id)) { t.say('|12You are already in Saltmere somewhere else.'); return t.pause(); }
    const old = api.store.get('p:' + u.id), p = { room: START, hp: 40, xp: 0, lv: 1, shells: 15, weapon: '', armour: '', bag: ['tonic'], kills: 0, keeper: 0, ...old, uid: u.id, name: u.name, t, foe: null, ...ui, talks: () => l.can('CHAT') }; if (!rooms[p.room] || flooded(p.room)) p.room = START; players.set(u.id, p);
    try {
      t.cls(); t.say('|09~ ~ ~  |15U N D E R T O W|09  ~ ~ ~'); t.say(old ? '|07The bell on the quay rings once. You are back.' : '|07You step off the last boat to Saltmere. It does not wait for you. Type HELP if you are new.'); t.say(); look(p).forEach(s => t.say(s)); room(p.room, `|08${p.safe(p.name)} is here.`, p);
      for (;;) { const s = (await t.line(() => `|08[|10${p.hp}|08/${maxhp(p)}] `, { max: 200 })).trim(); if (!s) continue; if (/^(x|quit|exit)$/i.test(s)) { if (p.foe) { t.say('|12Not in the middle of a fight. FLEE first.'); continue; } break; } const o = command(p, s[0] === '\'' ? 'say ' + s.slice(1) : s); for (const x of [].concat(o)) t.say(x); }
      t.say('|07You find a dry doorway and wait for morning.');
    } finally { for (const m of alive) if (m.target === p.uid) m.target = null; save(p); players.delete(u.id); room(p.room, `|08${p.safe(p.name)} slips away.`); }
  },
};
export const test = { players, alive, rooms, mobs, items, tick, command };
