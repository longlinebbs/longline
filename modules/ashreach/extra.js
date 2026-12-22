// Ashreach: magical gear, good and evil, titles, gang houses, and things that happen in the world.
import { CLASSES, IF, M, MF, RF, RICH, T, int, div, same } from './world.js';

const MAKE = [ // before, after, on weapons (1) or armor (2), what it adds. Saved characters refer to these by place, so add new ones at the end.
  null, ['keen ', '', 1, [[M.ACC, 6]]], ['cruel ', '', 1, [[M.DMG, 3]]], ['quick ', '', 1, [[M.SPEED, 6]]], ['wicked ', '', 1, [[M.CRIT, 4]]], ['silent ', '', 1, [[M.BS, 14], [M.STEALTH, 4]]], ['runed ', '', 1, [[M.SC, 6], [M.MANA, 10]]], ['thirsty ', '', 1, [[M.REGEN, 2], [M.HP, 8]]], ['', ' of the storm', 1, [[M.DMG, 2], [M.ACC, 3]]],
  ['sturdy ', '', 2, [[M.AC, 2], [M.DR, 1]]], ['warded ', '', 2, [[M.MR, 6]]], ['blessed ', '', 2, [[M.REGEN, 2]]], ['lucky ', '', 2, [[M.DODGE, 3], [M.CRIT, 1]]], ['shadowed ', '', 2, [[M.STEALTH, 6], [M.THIEF, 4]]], ['', ' of clear water', 2, [[M.MREGEN, 2], [M.MANA, 8]]], ['', ' of the bull', 3, [[M.STR, 5]]], ['', ' of the cat', 3, [[M.AGI, 5]]],
  ['', ' of the bear', 3, [[M.HEA, 5], [M.HP, 8]]], ['', ' of the owl', 3, [[M.WIL, 5], [M.MANA, 8]]], ['', ' of the fox', 3, [[M.INT, 5], [M.MANA, 8]]], ['', ' of the nightingale', 3, [[M.CHM, 6], [M.MANA, 6]]], ['gleaming ', '', 3, [[M.LIGHT, 1], [M.MR, 4]]], ['kingly ', '', 3, [[M.HP, 18], [M.ACC, 3]]], ['ancient ', '', 3, [[M.SC, 5], [M.HP, 12]]],
], N = MAKE.length, HOUSES = 8, CHEST = 40, HOUSE = 2000000;
const EXTRA = [['SHRINE', 1, 1500000, 'HEAL at home, free', RF.TEMPLE], ['YARD', 2, 1000000, 'TRAIN at home', RF.TRAIN], ['BOARD', 4, 500000, 'take bounties at home', RF.BOARD], ['VAULT', 8, 750000, 'bank at home', RF.BANK]], RAID = 1, CHAMP = 2, HOARD = 3, MOON = 4;

export const extra = g => {
  const { w, rnd, out, toroom, on, here } = g, gear = id => w.items[id].type === T.WEAPON || w.items[id].type === T.ARMOR, ev = g.ev = { kind: 0, text: '', mob: 0, room: 0, left: 0, end: 0, next: 0 };
  const calloff = why => { if (ev.kind) g.news(why); ev.kind = 0; ev.next = g.beat + div(g.opt('events') * 180, 4) + rnd(g.opt('events') * 30); };
  const clear = h => { for (const c of h?.chest || []) if (c && w.items[c[0]]?.limit && w.items[c[0]].live) w.items[c[0]].live--; };
  Object.assign(g, {
    /* ---------- magical gear: the quality travels where other things keep their charges ---------- */
    quality: (id, ch) => id && w.items[id] && gear(id) && ch > 0 && ch < N ? ch : 0, qscale: id => Math.min(44, 12 + w.items[id].level), qmods: (id, ch) => MAKE[g.quality(id, ch)]?.[3], // 20 is as written
    iname(id, ch) { const q = g.quality(id, ch), n = w.items[id].name; return q ? MAKE[q][0] + n + MAKE[q][1] : n; },
    enchant(id) { const it = w.items[id]; if (!gear(id) || it.limit || it.mod.length > 1) return 0; const kind = it.type === T.WEAPON ? 1 : 2; for (let k = 0; k < 40; k++) { const q = 1 + rnd(N - 1); if (MAKE[q][2] & kind && (q < N - 2 || rnd(3) === 0)) return q; } return 0; },
    pay(s, v) { s.p.coins = Math.max(0, Math.min(RICH, s.p.coins + v)); },

    /* ---------- good and evil: above 0 is wicked, below 0 is kind ---------- */
    align: p => p.karma >= 50 ? 2 : p.karma <= -50 ? 1 : 0, alignname: ({ karma: k }) => k >= 300 ? 'a villain' : k >= 50 ? 'an outlaw' : k >= 15 ? 'shady' : k > -15 ? 'neutral' : k > -50 ? 'decent' : k > -300 ? 'good' : 'a paragon',
    turn(s, by) { const p = s.p, was = g.align(p); p.karma = Math.max(-1000, Math.min(1000, p.karma + by)); const now = g.align(p); if (now === was) return; out(s, now === 2 ? '|12People lower their voices when you pass. You are an outlaw now.|07\n' : now === 1 ? '|11Strangers nod to you in the street. You have a good name now.|07\n' : '|15Your name means neither good nor ill now.|07\n'); g.recalc(s); },
    titleof: p => CLASSES[p.cls].ranks[Math.min(4, div(p.level, 10))],

    /* ---------- gang houses ---------- */
    openhouses() { for (let i = 0; i < HOUSES; i++) { const h = g.houses[i]; if (!h?.gang) { g.houses[i] = null; continue; } h.chest = h.chest.map(c => c && w.items[c[0]] ? c : null); for (const c of h.chest) if (c && w.items[c[0]].limit) w.items[c[0]].live++; if (!g.st.gangs.some(q => same(q.name, h.gang))) { clear(h); g.houses[i] = null; } } },
    gangover(name) { g.houses.forEach((h, i) => { if (h && same(h.gang, name)) { clear(h); g.houses[i] = null; g.saveHouses(); } }); }, // a gang is gone, and so is its house
    myhouse: (s, n) => { const h = g.houses[n - 1]; return !!h?.gang && !!s.p.gang && same(h.gang, s.p.gang); }, homeok: (s, r) => r > 0 && !!w.rooms[r] && (!w.rooms[r].house || g.myhouse(s, w.rooms[r].house)),
    houseflag(s, flag) { if (here(s).flags & flag) return true; const n = here(s).house; return !!n && g.myhouse(s, n) && EXTRA.some(x => x[4] === flag && g.houses[n - 1].up & x[1]); }, // does the house give what a town would?
    housecmd(s, q, k, rest) { // true if it was a command about houses
      const p = s.p, n = here(s).house, no = t => { out(s, t); return true; }; if (k === 'HOUSES') { out(s, '|11Gang Row|07\n'); for (let i = 0; i < HOUSES; i++) out(s, `  ${i + 1}  ${g.houses[i]?.gang || 'for sale'}\n`); return no(`A house costs ${g.money(HOUSE)} from the gang's vault. The leader types GANG BUY number,\non Gang Row in Hearthmere.\n`); }
      if (k === 'BUY') {
        if (!q || q.boss !== s.uid) return no("Only a gang's leader can buy a house.\n"); if (!(here(s).flags & RF.ROW)) return no('Do that on Gang Row in Hearthmere.\n'); if (g.houses.some(h => h && same(h.gang, q.name))) return no(`${q.name} has a house already.\n`); const i = int(rest); if (i < 1 || i > HOUSES) return no(`GANG BUY 1 to ${HOUSES}. GANG HOUSES lists them.\n`); if (g.houses[i - 1]) return no(`That one belongs to ${g.houses[i - 1].gang}.\n`); if (q.bank < HOUSE) return no(`A house costs ${g.money(HOUSE)}. The gang vault holds ${g.money(q.bank)}. GANG DEPOSIT at a bank.\n`);
        q.bank -= HOUSE; g.houses[i - 1] = { gang: q.name, up: 0, chest: Array(CHEST).fill(null) }; g.saveState(); g.saveHouses(); g.news(`${q.name} has bought a house on Gang Row!`); return no('The key is yours. Members walk in, sign the book, and STORE things in the chest.\n');
      }
      if (!['CHEST', 'STORE', 'TAKE', 'UPGRADE'].includes(k)) return false; if (!n || !g.myhouse(s, n)) return no("Do that in your gang's house.\n"); const u = g.houses[n - 1];
      if (k === 'UPGRADE') { const x = EXTRA.find(y => same(y[0], rest)); if (!x || !q) { for (const y of EXTRA) out(s, `  ${y[0].padEnd(7)} ${y[3].padEnd(24)} ${u.up & y[1] ? 'built' : g.money(y[2])}\n`); return no('The leader types GANG UPGRADE and a name. The gang vault pays.\n'); } if (q.boss !== s.uid) return no('Only the leader can.\n'); if (u.up & x[1]) return no('It is built already.\n'); if (q.bank < x[2]) return no(`That costs ${g.money(x[2])}. The gang vault holds ${g.money(q.bank)}.\n`); q.bank -= x[2]; u.up |= x[1]; g.saveState(); g.saveHouses(); for (const y of g.all()) if (same(y.p.gang, q.name)) out(y, '|10The gang house has been improved. GANG UPGRADE shows it.|07\n'); return true; }
      if (k === 'STORE') { const i = rest ? g.inpack(s, rest) : -1; if (i < 0) return no('You are not carrying that.\n'); const id = p.pack[i], ch = p.packn[i]; if (w.items[id].flags & IF.NODROP) return no('You cannot part with it.\n'); const at = u.chest.indexOf(null); if (at < 0) return no('The chest is full.\n'); u.chest[at] = [id, ch]; p.pack[i] = 0; g.recalc(s); g.save(s); g.saveHouses(); toroom(p.room, s, null, `${s.name} puts ${g.iname(id, ch)} in the chest.\n`); return no(`You put ${g.iname(id, ch)} in the chest.\n`); }
      if (k === 'TAKE') { let i = int(rest), at = i > 0 && i <= CHEST && u.chest[i - 1] ? i - 1 : rest && !i ? u.chest.findIndex(c => c && g.likes(g.iname(...c), rest)) : -1; if (at < 0) return no('That is not in the chest.\n'); const [id, ch] = u.chest[at]; if (s.load + w.items[id].wt > s.maxload) return no('You could not carry it.\n'); if (g.giveitem(s, id, ch) < 0) return no('Your pack is full.\n'); u.chest[at] = null; g.saveHouses(); g.save(s); toroom(p.room, s, null, `${s.name} takes ${g.iname(id, ch)} from the chest.\n`); return no(`You take ${g.iname(id, ch)} from the chest.\n`); }
      let c = 0; u.chest.forEach((x, i) => { if (!x) return; if (!c++) out(s, '|11In the chest|07\n'); const many = g.pile(x[0], x[1]); out(s, `${String(i + 1).padStart(2)} ${g.iname(...x)}${many > 1 ? ` (${many})` : ''}\n`); }); if (!c) out(s, 'The chest is empty.\n'); return no('GANG STORE item, GANG TAKE item or number.\n');
    },

    /* ---------- things that happen in the world ---------- */
    moon: () => ev.kind === MOON, fullhp: l => l.full || l.d.hp * (l.champ === 1 ? 4 : 1), stopevents() { ev.kind = 0; ev.next = 0; },
    moods() { for (let n = g.beat % 8; n < g.seats.length; n += 8) { const s = g.seats[n]; if (!on(s) || s.p.ambient || s.tm || s.tp || here(s).flags & RF.SAFE || rnd(14)) continue; const k = w.areas[here(s).area].mood[rnd(6)]; if (k && w.desc.has(k)) out(s, `|08${w.desc.get(k)}|07\n`); } }, // now and then, a sight or a sound
    events() { // once a second
      if (ev.kind) { if (g.beat < ev.end) return; if (ev.kind === RAID) for (const l of [...g.live]) if (l?.champ === 2 && !l.tp) g.unlive(l); return calloff(['', 'The raiders have slipped away.', 'The champion has gone to ground.', 'Someone else must have found the hidden hoard.', 'The moon pales again.'][ev.kind]); } if (!g.opt('events')) return; if (!ev.next) { ev.next = g.beat + 600 + rnd(600); return; } if (g.beat < ev.next) return; ev.next = g.beat + 120; let k = 0, s = null; for (const x of g.seats) if (on(x)) { k++; if (!rnd(k)) s = x; } if (s) g.startevent(s, 1 + rnd(4));
    },
    startevent(s, k) { // for about the level of player s. True if it began
      const L = s.p.level; if (ev.kind) return false; if (k === MOON) { ev.kind = k; ev.end = g.beat + 900; ev.text = 'The moon is red. Monsters hit harder, and you learn a quarter more from them.'; g.news('A red moon rises. Monsters hit harder, and there is more to learn from them.'); return true; }
      let best = null, j = 0; for (const q of w.spawns) { const m = w.mobs[q.mob]; if (m.flags & (MF.BOSS | MF.NPC | MF.GUARD | MF.GOOD) || m.level > L + 1 || m.level < L - 2 || w.rooms[q.room].flags & (RF.SAFE | RF.NORECALL)) continue; if (k === CHAMP && !q.alive) continue; if (!rnd(++j)) best = q; } if (!best) return false; // a fitting creature, where it lives
      ev.mob = best.mob; ev.room = best.room; ev.left = 0; const m = w.mobs[ev.mob], a = r => w.areas[w.rooms[r].area].name, r = w.rooms[ev.room]; let t;
      if (k === RAID) { for (let i = 0; i < 8; i++) { const l = g.birth(ev.mob, ev.room, null); if (l) { l.champ = 2; ev.left++; } } if (!ev.left) return false; t = `A raiding party gathers at ${r.name}, ${a(r.id)}: ${m.name}, ${ev.left} strong!`; ev.text = `Raiders at ${r.name} in ${a(r.id)}: ${m.name}. Break the raid for a share of the reward.`; }
      else if (k === CHAMP) { const l = r.mobs.find(x => x.def === ev.mob && !x.own) || g.live.find(x => x && x.def === ev.mob && x.spawn === best); if (!l) return false; l.champ = 1; l.hp = m.hp * 4; ev.room = l.room; t = `A champion has risen among the ${m.name} kind in ${a(l.room)}. TRACK it if you dare!`; ev.text = `A ${m.name} champion walks ${a(l.room)}. It carries something worth having.`; }
      else { k = HOARD; t = `A dying smuggler spoke of a hoard hidden in ${a(r.id)}, near a place called ${r.name}.`; ev.text = `A hoard is hidden in ${a(r.id)}, in some room called ${r.name}. SEARCH for it.`; } ev.kind = k; ev.end = g.beat + (k === HOARD ? 2400 : 1500); g.news(t); return true;
    },
    eventcmd(s) { if (!ev.kind) return out(s, 'All is quiet in the Reach. News travels when something happens.\n'); out(s, `|14${ev.text}|07\nIt lasts another ${div(ev.end - g.beat, 60) + 1} minutes.\n`); }, showevent(s) { if (ev.kind) out(s, `|14${ev.text}|07\n`); },
    hoard(s) { // SEARCH in the right place
      const L = s.p.level, r = w.rooms[ev.room]; if (ev.kind !== HOARD || here(s).name !== r.name || here(s).area !== r.area) return false; if (here(s) !== r && rnd(4)) { out(s, '|14The earth has been turned here, but this is not quite the spot.|07\n'); return true; }
      const c = div((200 + L * L * 18) * (5 + rnd(6)), 5); g.pay(s, c); out(s, `|14You dig, and your fingers touch a chest! You find ${g.money(c)}.|07\n`); g.hear(s, 'big'); g.wonder(s, L); g.gain(s, g.mobexp(L) * 4); calloff(`${s.name} has found the hidden hoard!`); g.save(s); return true;
    },
    wonder(s, L) { // magical gear near level L, at the feet
      for (let k = 0; k < 300; k++) { const id = 1 + rnd(1999), it = w.items[id]; if (!it || !gear(id) || it.limit || !it.cost || it.level > L || it.level + 7 < L || it.mod.length > 1 || it.flags & (IF.NODROP | IF.NOSELL)) continue; if (k < 250 && !g.canuse(s, id)) continue; const q = g.enchant(id); if (!q) continue; g.dropitem(s.p.room, id, q); toroom(s.p.room, null, null, `|14${g.capital(g.iname(id, q))} lies on the ground!|07\n`); return id; } return 0;
    },
    fallen(l, by) { // an event creature dies
      const L = l.d.level; if (l.champ === 1) { g.wonder(by, L); if (ev.kind === CHAMP) calloff(`${by.name} has slain the ${l.d.name} champion!`); return; } if (l.champ !== 2 || ev.kind !== RAID) return; for (const s of g.all()) if (s === by || (g.inparty(s, by) && s.p.room === by.p.room)) s.raid = g.beat; ev.left = g.live.filter(x => x?.champ === 2 && x !== l).length; if (ev.left) { if (ev.left === 1) g.news('One raider is left!'); return; }
      for (const s of g.seats) if (on(s) && s.raid && g.beat - s.raid < 1500) { s.raid = 0; out(s, '|14You helped to break the raid!|07\n'); g.pay(s, L * L * 25 + 300); g.gain(s, g.mobexp(L) * 5); g.turn(s, -3); } calloff(`The raid on ${w.areas[w.rooms[ev.room].area].name} is broken!`);
    },
  });
};
