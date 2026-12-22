// Ashreach: fighting, magic, what creatures do, and getting better again.
import { BACK, CLASSES, DIRS, IF, K, M, MF, NMOD, RACES, RF, RICH, S, TG, TOP, X, int, ROUND, div, clamp } from './world.js';

const HIT = 0, BASH = 1, SMASH = 2, STAB = 3, VERB = ['stab', 'slash', 'chop', 'crush', 'strike', 'thrust at', 'shoot'], THEY = { slash: 'slashes', crush: 'crushes', punch: 'punches', 'thrust at': 'thrusts at' }, EL = ['', 'fire', 'frost', 'storm', 'light', 'shadow', 'venom', 'earth'];
export const mobexp = L => { const x = L * L * L * 100; let r = Math.floor(Math.sqrt(x)); while ((r + 1) ** 2 <= x) r++; while (r * r > x) r--; return div(12 * r, 10) + 8; }; // 12 * L^1.5 + 8, in whole numbers
const BASE = [0, 0]; for (let i = 2; i <= TOP + 1; i++) BASE[i] = BASE[i - 1] + mobexp(i - 1) * (12 + 3 * (i - 1));
const pct = (v, p) => div(v, 100) * p + div(v % 100 * p, 100);

export const fight = g => {
  const { w, rnd, out, toroom, on, here } = g, pid = s => 'p' + s.n, mid = l => 'm' + l.id, foe = { fire: 'fire', light: 'light', frost: 'frost', storm: 'storm', shadow: 'shadow', venom: 'venom', earth: 'earth' };
  const prime = s => { const k = CLASSES[s.p.cls].school; return k === S.ARCANE || k === S.SHADOW ? s.st[1] : k === S.SONG ? s.st[5] : s.st[2]; }, addmod = (m, list, scale) => { for (const [k, by] of list || []) m[k] += div(by * scale, 20); };
  const addeff = (s, sp, left, pow) => { let e = s.eff.find(x => x.spell === sp); if (!e) { if (s.eff.length >= 12) return false; let slot = 0; while (s.eff.some(x => x.slot === slot)) slot++; s.eff.push(e = { spell: sp, slot }); s.eff.sort((x, y) => x.slot - y.slot); } e.left = left; e.pow = pow; g.recalc(s); return true; };
  const hand = s => { const it = w.items[s.p.eq[0]]; if (s.p.eq[0] && it) { let k = 0; while (k < 6 && !(it.kind & 1 << k)) k++; return [it.lo, it.hi, VERB[k]]; } if (CLASSES[s.p.cls].school === S.KI) return [2 + div(s.p.level, 3), 7 + div(s.p.level * 2, 3), 'strike']; return [1, 4, 'punch']; };
  const harm = (l, dam, by) => { l.hp -= dam; if (l.hp < 1) { g.slay(l, by); return true; } return false; }, amount = (p, level, sc) => { const v = p.lo + (p.hi > p.lo ? rnd(p.hi - p.lo + 1) : 0) + div(p.per * level, 10); return div(v * (100 + sc), 100); };
  const provoke = (l, s) => { if (!l.tp) { l.tp = s; if (l.act < g.beat + 1 || l.act > g.beat + 3) l.act = g.beat + 1 + rnd(3); } for (const x of w.rooms[l.room].mobs) if (x !== l && !x.tp && !x.own && !x.tm && x.d.flags & MF.HELP && !(x.d.flags & MF.NPC)) { x.tp = s; x.act = g.beat + 2 + rnd(3); } };
  const calm = s => { for (const l of g.live) if (l?.tp === s) l.tp = null; for (const x of g.all()) if (x.tp === s) x.tp = null; s.tm = s.tp = null; s.aspell = 0; s.mode = HIT; };

  function hurt(s, dam, by) { // true if it killed
    const p = s.p; p.hp -= dam; s.rest = 0; s.path = null; if (p.hp < 1) { g.die(s, by); return true; }
    if (p.wimpy && !s.tp && div(p.hp * 100, s.maxhp) < p.wimpy && s.tm) { const r = here(s); for (let d = 0, k = rnd(10); d < 10; d++, k = (k + 1) % 10) if (r.to[k] && !(r.hid & 1 << k) && (r.xt[k] === X.OPEN || r.open & 1 << k)) { out(s, '|14You look for a way out!|07\n'); g.walk(s, k, 0); break; } } return false;
  }
  function strike(s, l, how) { // one swing at a creature
    const m = l.d, p = s.p, ac = m.ac - l.cac, [lo, hi, v] = hand(s), name = g.mobname(m), r = p.room; let hit = 66 + s.acc - ac, crit = 0; if (how === SMASH) hit -= 20; if (how === STAB) hit += 25; if (!g.cansee(s)) hit -= 25;
    if (rnd(100) >= clamp(hit, 10, 97)) { out(s, `|08You ${how === BASH ? 'bash at' : how === SMASH ? 'smash at' : how === STAB ? 'lunge for' : v} ${name} but miss.|07\n`); toroom(r, s, null, `|08${s.name} misses ${name}.|07\n`); g.fx(r, { k: 'miss', a: pid(s), b: mid(l) }); g.hear(s, 'swish'); return; }
    let dam = lo + rnd(hi - lo + 1) + div(s.st[0] - 50, 8) + s.mod[M.DMG] + div(p.level, 10); dam += div(dam * p.level * CLASSES[p.cls].drill, 10000); if (how === BASH) dam = div(dam * 13, 10); if (how === SMASH) dam = div(dam * 5, 2);
    if (how === STAB) dam = div(dam * (20 + CLASSES[p.cls].stealth * 6 + div(p.level * 8, 10)), 10) + s.mod[M.BS]; else if (rnd(100) < s.crit) { dam *= 2; crit = 1; } dam -= m.dr; if (dam < 1) dam = 1;
    if (how === STAB) { out(s, `|15You backstab ${name} for ${dam} damage!|07\n`); toroom(r, s, null, `|15${s.name} backstabs ${name}!|07\n`); } else { out(s, `You ${crit ? 'critically ' : ''}${how === BASH ? 'bash' : how === SMASH ? 'smash' : v} ${name} for |15${dam}|07 damage!\n`); toroom(r, s, null, `|08${s.name} ${how === BASH ? 'bashes' : how === SMASH ? 'smashes' : THEY[v] || v + 's'} ${name} for ${dam} damage!|07\n`); }
    g.fx(r, { k: v === 'shoot' && how === HIT ? 'shot' : 'hit', a: pid(s), b: mid(l), n: dam, c: crit || how === STAB ? 1 : 0, t: how === SMASH ? 'big' : '' }); g.hear(s, 'hit'); if (harm(l, dam, s)) return;
    if (how === BASH && rnd(100) < div(s.st[0], 4) + 10 - div(m.level, 2) && !(m.flags & MF.BOSS)) { l.hold = g.beat + ROUND + 1; toroom(r, null, null, `|14${g.mobname(m, 1)} is stunned!|07\n`); g.fx(r, { k: 'stun', b: mid(l), ms: (ROUND + 1) * 1000 }); } const it = w.items[p.eq[0]]; if (p.eq[0] && it.flags & IF.PROC && rnd(100) < 12 && l.def) g.zap(s, it.spell, l, 15 + div(p.level, 2));
  }
  function duel(s, x) { // one action against another player
    const [lo, hi, v] = hand(s); s.energy = Math.min(700, s.energy + s.swing); for (let sw = 0; s.energy >= 100 && on(x) && s.tp === x; s.energy -= 100) {
      if (rnd(100) >= clamp(60 + s.acc - 30 - x.p.level - x.ac, 10, 95) || rnd(100) < x.dodge) { out(s, `|08You miss ${x.name}.|07\n`); out(x, `|08${s.name} misses you.|07\n`); g.fx(s.p.room, { k: 'miss', a: pid(s), b: pid(x) }); continue; }
      let dam = lo + rnd(hi - lo + 1) + div(s.st[0] - 50, 8) + s.mod[M.DMG] - x.dr; if (s.mode === STAB) { dam *= 2 + div(CLASSES[s.p.cls].stealth, 2); s.mode = HIT; } if (rnd(100) < s.crit) dam = div(dam * 3, 2); if (dam < 1) dam = 1;
      out(s, `You ${v} ${x.name} for |15${dam}|07 damage!\n`); out(x, `|12${s.name} hits you for ${dam} damage!|07\n`); toroom(s.p.room, s, x, `|08${s.name} fights ${x.name}.|07\n`); g.fx(s.p.room, { k: 'hit', a: pid(s), b: pid(x), n: dam, t: '' }); if (!x.tp && !x.tm) x.tp = s; if (hurt(x, dam, s.name)) return g.pkill(s, x); if (++sw > 6) break;
    }
  }
  // The weapon and the spell are two separate attacks. Each has its own clock, and neither waits for the other.
  function spellact(s) {
    const l = s.tm; if (!s.aspell || !l || g.beat < s.anext) return; if (!l.def || l.room !== s.p.room) { s.tm = null; s.aspell = 0; return; } s.anext = g.beat + ROUND; if (g.heldfast(s)) return; if (s.wove) { s.wove = 0; return; } // another spell took this one's turn
    const q = w.spells[s.aspell]; if (s.p.mana < q.mana) { out(s, `|14You are out of mana for ${q.name}.|07\n`); s.aspell = 0; return; } castat(s, s.aspell, l);
  }
  function weaponact(s) {
    if ((!s.tm && !s.tp) || g.beat < s.next) return; s.next = g.beat + ROUND; if (g.heldfast(s)) return out(s, '|12You cannot move!|07\n'); if (s.tp) { const x = s.tp; if (!on(x) || x.p.room !== s.p.room) { s.tp = null; return; } s.pk = g.beat + 120; return duel(s, x); }
    const l = s.tm; if (!l.def || l.room !== s.p.room) { s.tm = null; s.aspell = 0; return; } provoke(l, s); if (s.mode === STAB) { s.mode = HIT; s.energy = 0; return strike(s, l, STAB); } if (s.mode === SMASH) return strike(s, l, SMASH); if (s.mode === BASH) { strike(s, l, BASH); if (s.swing >= 250 && s.tm === l && l.def) strike(s, l, BASH); return; }
    s.energy = Math.min(700, s.energy + s.swing); while (s.energy >= 100 && s.tm === l && l.def) { s.energy -= 100; strike(s, l, HIT); }
  }
  const act = s => { weaponact(s); if (on(s)) spellact(s); };
  function legalpk(s, x) {
    if (!g.opt('pvp')) { out(s, 'Players cannot fight each other in this realm.\n'); return false; } if (here(s).flags & RF.SAFE) { out(s, 'Not here. This place is safe.\n'); return false; } const a = s.p, b = x.p, least = g.opt('pvplevel'); if (a.level < least || b.level < least || Math.abs(a.level - b.level) > 8) { out(s, 'That would not be a fair fight.\n'); return false; }
    if ((a.nopvp || b.nopvp) && g.beat >= x.pk) { out(s, 'One of you has chosen peace. See PEACE.\n'); return false; } if (g.inparty(s, x)) { out(s, 'You travel together.\n'); return false; } return true;
  }

  /* ---------- magic ---------- */
  function onmob(s, sp, l, level, sc) { // true if it died
    const p = w.spells[sp], m = l.d, r = l.room, t = g.mobname(m), T_ = g.mobname(m, 1); let v = amount(p, level, sc); const res = clamp((m.level - level) * 3 + (m.flags & MF.BOSS ? 15 : 5), 0, 60); provoke(l, s);
    if (m.flags & MF.EVIL && p.school === S.HOLY && g.align(s.p) === 1) v = div(v * 6, 5); if (p.school === S.SHADOW && g.align(s.p) === 2) v = div(v * 11, 10); if (p.element && m.weak === p.element) v = div(v * 3, 2); if (p.element && m.resist === p.element) v = div(v * 2, 3);
    if (rnd(100) < res) { if (p.kind === K.DMG || p.kind === K.DRAIN) v = div(v, 2); else { out(s, `|08${T_} resists!|07\n`); g.fx(r, { k: 'miss', a: pid(s), b: mid(l) }); return false; } } const el = EL[p.element] || (p.school === S.SHADOW ? 'shadow' : 'magic');
    switch (p.kind) {
      case K.DMG: case K.DRAIN: if (v < 1) v = 1; out(s, `|11${g.capital(p.say)} hits ${t} for ${v} damage!|07\n`); toroom(r, s, null, `|08${s.name}'s ${p.name} hits ${t} for ${v} damage!|07\n`); g.fx(r, { k: 'bolt', a: pid(s), b: mid(l), n: v, t: el, all: p.target === TG.FOES }); if (p.kind === K.DRAIN) { s.p.hp = Math.min(s.maxhp, s.p.hp + div(v, 2)); g.fx(r, { k: 'heal', b: pid(s), n: div(v, 2) }); } return harm(l, v, s);
      case K.DOT: l.dot = clamp(v, 1, 250); l.dotleft = p.dur; l.dotby = s; break;
      case K.HOLD: if (m.flags & MF.BOSS) { out(s, `|08${T_} shrugs it off.|07\n`); return false; } l.hold = g.beat + p.dur * ROUND; g.fx(r, { k: 'stun', b: mid(l), ms: p.dur * ROUND * 1000 }); break;
      case K.FEAR: if (m.flags & MF.BOSS) { out(s, `|08${T_} is not afraid.|07\n`); return false; } l.fear = 3; l.act = g.beat + 1; l.tp = null; break;
      case K.CURSE: l.cac = l.cacc = clamp(v, 0, 60); break; default: return false;
    } out(s, `|11${g.capital(p.say)} takes hold of ${t}!|07\n`); toroom(r, s, null, `|08${s.name}'s ${p.name} takes hold of ${t}.|07\n`); g.fx(r, { k: 'hex', a: pid(s), b: mid(l), t: el }); return false;
  }
  const fails = (s, p) => { const c = clamp(82 + (s.p.level - p.level) * 3 + div(prime(s) - 50, 3), 40, 98); if (rnd(100) < c) return false; out(s, `|08Your ${p.name} fails.|07\n`); toroom(s.p.room, s, null, `|08${s.name}'s magic fizzles.|07\n`); g.fx(s.p.room, { k: 'fizzle', a: pid(s) }); s.p.mana -= div(p.mana, 2); return true; };
  function castat(s, sp, l) { // an attack spell lands, or not
    const p = w.spells[sp], r = s.p.room; if (fails(s, p)) return; s.p.mana -= p.mana; g.hear(s, 'spark'); if (p.target === TG.FOES) { out(s, `|11${g.capital(p.say)} fills the room!|07\n`); toroom(r, s, null, `|11${g.capital(p.say)} fills the room!|07\n`); for (const x of [...w.rooms[r].mobs]) if (x.def && g.foes(x) && (x.tp || x.d.flags & MF.AGGRO || s.tm === x)) onmob(s, sp, x, s.p.level, s.sc); return; } onmob(s, sp, l, s.p.level, s.sc);
  }
  function summon(s, sp) {
    const p = w.spells[sp]; if (s.pet) return out(s, 'You already have a companion. DISMISS it first.\n'); const l = g.birth(p.lo, s.p.room, null); if (!l) return out(s, 'Nothing answers.\n'); l.own = s; l.until = g.beat + p.dur * ROUND; l.hp += p.per * s.p.level; l.full = l.hp; l.pow = s.p.level; s.pet = l; out(s, `|13${g.mobname(l.d, 1)} answers your call.|07\n`); toroom(s.p.room, s, null, `|13${g.mobname(l.d, 1)} appears beside ${s.name}.|07\n`);
  }

  /* ---------- creatures ---------- */
  function victim(l) { let tot = 0, got = null; for (const s of g.inroom(l.room)) { if (l.d.flags & MF.GUARD && s.p.karma < 50) continue; if (s.sneak && rnd(100) < s.stealth - div(l.d.level, 2)) continue; const k = [5, 2, 1][s.rank]; tot += k; if (rnd(tot) < k) got = s; } return got; }
  function mobhits(l, s) { // one action against a player
    const m = l.d; for (let k = 0; k < m.swings; k++) {
      if (rnd(100) >= clamp(60 + m.acc - l.cacc - s.ac, 8, 95)) { out(s, `|08${g.mobname(m, 1)} ${m.verb} at you but misses.|07\n`); g.fx(l.room, { k: 'miss', a: mid(l), b: pid(s) }); continue; } if (rnd(100) < s.dodge) { out(s, `|08You dodge ${g.mobname(m)}.|07\n`); g.fx(l.room, { k: 'miss', a: mid(l), b: pid(s) }); continue; }
      let dam = m.lo + rnd(m.hi - m.lo + 1); if (l.champ === 1) dam = div(dam * 13, 10); if (g.moon()) dam = div(dam * 23, 20); dam -= s.dr; if (dam < 1) dam = 1; out(s, `|12${g.mobname(m, 1)} ${m.verb} you for ${dam} damage!|07\n`); toroom(s.p.room, s, null, `|08${g.mobname(m, 1)} ${m.verb} ${s.name} for ${dam} damage!|07\n`);
      g.fx(l.room, { k: 'hit', a: mid(l), b: pid(s), n: dam, t: '' }); g.hear(s, 'hurt'); if (hurt(s, dam, g.mobname(m))) return true; if (s.p.room !== l.room) return false;
    } return false;
  }
  function mobcast(l, s) {
    const m = l.d, p = w.spells[m.spell], r = l.room; if (p.kind === K.HEAL) { if (l.hp * 2 < m.hp) { l.hp = Math.min(m.hp, l.hp + amount(p, m.level, 0)); toroom(r, null, null, `|13${g.mobname(m, 1)} heals itself.|07\n`); g.fx(r, { k: 'heal', b: mid(l), n: 0 }); } else mobhits(l, s); return; }
    toroom(r, null, null, `|13${g.mobname(m, 1)} unleashes ${p.name}!|07\n`); const el = EL[p.element] || 'shadow'; for (const x of g.seats) if (on(x) && x.p.room === r && (x === s || p.target === TG.FOES)) {
      let v = amount(p, m.level, 0); if (rnd(100) < clamp(x.mr + (x.p.level - m.level) * 2 + 5, 3, 60)) { v = div(v, 2); if (p.kind !== K.DMG && p.kind !== K.DRAIN) { out(x, '|10You shake it off.|07\n'); continue; } }
      if (p.kind === K.DMG || p.kind === K.DRAIN) { if (v < 1) v = 1; out(x, `|12${g.capital(p.say)} hits you for ${v} damage!|07\n`); g.fx(r, { k: 'bolt', a: mid(l), b: pid(x), n: v, t: el }); if (p.kind === K.DRAIN) l.hp += div(v, 2); hurt(x, v, g.mobname(m)); if (!l.def) return; }
      else if ([K.DOT, K.CURSE, K.HOLD].includes(p.kind)) { out(x, `|12${g.capital(p.say)} takes hold of you!|07\n`); g.fx(r, { k: 'hex', a: mid(l), b: pid(x), t: el }); addeff(x, m.spell, p.kind === K.HOLD ? 2 : p.dur, p.kind === K.DOT ? v : m.level); }
    }
  }
  function step(l, scared) { // wander, or run
    const r = w.rooms[l.room]; for (let k = 0, d = rnd(10); k < 10; k++, d = (d + 1) % 10) { const to = w.rooms[r.to[d]]; if (!to || r.hid & 1 << d || (r.xt[d] && !(r.open & 1 << d)) || to.area !== r.area || to.flags & RF.SAFE) continue; toroom(r.id, null, null, `${g.mobname(l.d, 1)} ${scared ? 'flees' : 'wanders'} ${DIRS[d]}.\n`); g.fx(r.id, { k: 'out', a: mid(l), d }); g.shift(l, to.id); toroom(to.id, null, null, `${g.mobname(l.d, 1)} arrives from ${d < 8 ? 'the ' : ''}${d === 8 ? 'below' : d === 9 ? 'above' : DIRS[BACK[d]]}.\n`); g.fx(to.id, { k: 'in', a: mid(l), d: BACK[d] }); return; }
  }
  function brawl(a, b) { // creature against creature
    const m = a.d, q = b.d, up = a.pow > m.level; for (let k = 0; k < m.swings && b.def; k++) {
      if (rnd(100) >= clamp(66 + m.acc + (up ? div((a.pow - m.level) * 3, 2) : 0) - div(q.ac, 2) + b.cac, 10, 95)) continue; let dam = m.lo + rnd(m.hi - m.lo + 1); if (up) dam = div(dam * a.pow, m.level); dam -= q.dr; if (dam < 1) dam = 1; // the called grow with the caller
      toroom(a.room, null, null, `|08${g.mobname(m, 1)} ${m.verb} ${g.mobname(q)} for ${dam} damage!|07\n`); g.fx(a.room, { k: 'hit', a: mid(a), b: mid(b), n: dam, t: '' }); if (b.own) { b.hp -= dam; if (b.hp < 1) { if (on(b.own)) out(b.own, '|12Your companion falls!|07\n'); g.slay(b, null); } } else { if (!b.tp && !b.tm) { b.tm = a; b.act = g.beat + 2; } if (harm(b, dam, a.own)) return; }
    }
  }
  function mobturn(l) {
    const m = l.d, busy = w.areas[w.rooms[l.room].area].folk > 0; let s; l.act = g.beat + (busy ? 6 + rnd(8) : 15 + rnd(15));
    if (l.own) { // a companion
      s = l.own; if (!on(s)) return g.unlive(l); if (l.until && g.beat >= l.until) { out(s, `|13${g.mobname(m, 1)} leaves your service.|07\n`); return g.unlive(l); } if (l.room !== s.p.room) g.shift(l, s.p.room); l.act = g.beat + ROUND; if (s.tm) l.tm = s.tm; if (!l.tm) l.tm = w.rooms[l.room].mobs.find(x => x.tp === s || x.tm === l) || null; if (l.tm && (!l.tm.def || l.tm.room !== l.room || l.tm.own)) l.tm = null; if (l.tm && !(w.rooms[l.room].flags & RF.SAFE)) brawl(l, l.tm); else if (l.hp < m.hp) l.hp += div(m.hp, 20) + 1; return;
    }
    if (l.hold > g.beat) { l.act = l.hold; return; } if (l.fear) { l.fear--; step(l, 1); l.act = g.beat + 2; return; } if (l.tp && (!on(l.tp) || l.tp.p.room !== l.room)) l.tp = null; if (l.tm && (!l.tm.def || l.tm.room !== l.room)) l.tm = null; if (m.flags & MF.NPC) return; if (!busy && !l.tm) { l.hp = g.fullhp(l); l.cac = l.cacc = 0; if (l.until && g.beat >= l.until) g.unlive(l); return; }
    if (!l.tp && !l.tm && m.flags & (MF.AGGRO | MF.GUARD) && !(w.rooms[l.room].flags & RF.SAFE) && (s = victim(l))) { l.tp = s; out(s, `|12${g.mobname(m, 1)} turns on you!|07\n`); toroom(l.room, s, null, `|12${g.mobname(m, 1)} turns on ${s.name}!|07\n`); g.fx(l.room, { k: 'warn', a: mid(l) }); g.hear(s, 'growl'); }
    if (l.tp || l.tm) {
      l.act = g.beat + ROUND; if (m.flags & MF.FLEE && l.hp * 5 < m.hp && rnd(100) < 40) { l.tp = l.tm = null; return step(l, 1); } if (l.tp && l.tm && rnd(100) < 50) return brawl(l, l.tm); if (!l.tp) return brawl(l, l.tm); s = l.tp;
      if (rnd(100) < 20) { const v = victim(l); if (v && g.inparty(v, s)) s = v; } if (m.spell && rnd(100) < m.pct) mobcast(l, s); else mobhits(l, s); return; // spread the pain around
    }
    if (l.until && g.beat >= l.until) { toroom(l.room, null, null, `${g.mobname(m, 1)} loses interest and goes.\n`); return g.unlive(l); } const full = g.fullhp(l); if (l.hp < full) l.hp = Math.min(full, l.hp + div(full, 8) + 1);
    if (m.flags & MF.ROAM && l.spawn && rnd(100) < 15) step(l, 0); else if (l.spawn && l.room !== l.spawn.room && rnd(100) < 15) { toroom(l.room, null, null, `${g.mobname(m, 1)} slinks away.\n`); g.shift(l, l.spawn.room); } // back to its own ground
  }

  Object.assign(g, {
    mobexp, pct, calm, act, hurt, recalc(s) { // everything that follows from gear and scores
      const p = s.p, c = CLASSES[p.cls], r = RACES[p.race], L = p.level; let ac = 0, dr = 0, spd; const mod = s.mod = Array(NMOD).fill(0); s.load = 0; addmod(mod, r.mod, 20); const wp = w.items[p.eq[0]];
      for (let i = 0; i < 16; i++) { const id = p.eq[i], it = id && w.items[id]; if (!it) continue; addmod(mod, it.mod, 20); if (g.quality(id, p.eqn[i])) addmod(mod, g.qmods(id, p.eqn[i]), g.qscale(id)); ac += it.ac; dr += it.dr; s.load += it.wt; } p.pack.forEach((id, i) => { if (id && w.items[id]) s.load += w.items[id].wt * g.pile(id, p.packn[i]); });
      for (const e of s.eff) { const q = w.spells[e.spell]; if (q.kind === K.MOD || q.kind === K.CURSE) addmod(mod, q.mod, 20 + clamp(e.pow - q.level, 0, 30)); } for (let i = 0; i < 6; i++) s.st[i] = clamp(p.stat[i] + mod[M.STR + i], 1, 250);
      s.maxhp = Math.max(5, 12 + (c.hp + r.hp) * (L + 1) + div(L * (s.st[4] - 50), 20) + mod[M.HP] + p.mastery * 3); s.maxma = c.magic ? Math.max(0, 6 + L * (2 + 2 * c.magic) + div(L * (prime(s) - 50), 12) + mod[M.MANA]) : 0; if (p.hp > s.maxhp) p.hp = s.maxhp; if (p.mana > s.maxma) p.mana = s.maxma;
      s.acc = 32 + div(L * (12 + 2 * c.combat), 10) + div(s.st[3] - 50, 5) + div(s.st[0] - 50, 10) + mod[M.ACC] + p.mastery; s.ac = ac + div(s.st[3] - 50, 5) + mod[M.AC] + (c.school === S.KI ? div(L * 6, 10) : 0); s.dr = dr + mod[M.DR]; const quick = !c.magic && c.stealth === 3 ? 1 : 0; // rogues live by speed, having no magic
      s.crit = clamp(3 + div(s.st[3] - 40, 12) + div(s.st[1] - 40, 20) + mod[M.CRIT] + quick * div(L, 4), 1, 45); s.dodge = clamp(div(s.st[3] - 40, 6) + c.stealth * 3 + mod[M.DODGE] + quick * div(L, 3), 0, 50); s.sc = div(prime(s) - 50, 2) + mod[M.SC] + p.mastery; s.stealth = c.stealth || mod[M.STEALTH] > 0 ? clamp(div(s.st[3] - 30, 2) + c.stealth * 18 + L + mod[M.STEALTH], 0, 97) : 0; s.mr = div(s.st[2] - 50, 3) + mod[M.MR]; s.maxload = s.st[0] * 5 + 100;
      spd = p.eq[0] && wp ? wp.speed : c.school === S.KI ? 96 : 80; let i = Math.max(60, 120 + div(L * c.combat * 12, 10) + (s.st[3] - 50) + div(s.st[0] - 50, 2)); if (s.load * 3 > s.maxload * 2) i = div(i * 3, 4); i = div(i * (100 + mod[M.SPEED]), 100); s.swing = clamp(div(i * 100, spd || 100), 50, 700);
    },
    heldfast: s => s.eff.some(e => w.spells[e.spell].kind === K.HOLD), mobname: (m, cap) => { const t = (m.flags & MF.PROPER ? '' : cap ? 'The ' : 'the ') + m.name; return cap ? t[0].toUpperCase() + t.slice(1) : t; },
    unseen: l => !!(l.d.flags & MF.HIDDEN) && !l.tp && !l.tm && !l.seen, foes: l => !!l.def && !l.own && !(l.d.flags & MF.NPC), inparty: (a, b) => a === b || (!!a.lead && a.lead === b.lead),
    need(s, level) { return level < 2 ? 0 : pct(BASE[Math.min(level, TOP + 1)], CLASSES[s.p.cls].xp + RACES[s.p.race].xp); },
    gain(s, x) { const p = s.p, was = p.exp, t = g.need(s, p.level + 1); x = Math.min(RICH - p.exp, Math.max(1, pct(x, g.opt('xp')))); g.gangexp(s, x); p.exp += x; out(s, `|10You gain ${x} experience.|07\n`); if (was < t && p.exp >= t && p.level < TOP) { out(s, `|14You have learned enough to TRAIN for level ${p.level + 1}!|07\n`); g.hear(s, 'win'); } },
    slay(l, by) { // a creature dies, by a player's hand or by nobody's
      const m = l.d, def = l.def, r = l.room, own = l.own, champ = l.champ === 1; if (l.champ && !own && by && on(by)) g.fallen(l, by); toroom(r, null, null, `|15${g.mobname(m, 1)} ${m.flags & MF.UNDEAD ? 'crumbles and is still.' : 'falls dead.'}|07\n`); g.fx(r, { k: 'die', b: mid(l) }); if (m.flags & MF.BOSS && l.spawn) g.bossDown(def, l.spawn.regen); g.unlive(l); if (own || !by || !on(by)) return;
      const near = g.all().filter(s => s.p.room === r && g.inparty(s, by)), k = near.length || 1, top = Math.max(0, ...near.map(s => s.p.level)); let x = m.exp; if (champ) x *= 5; if (g.moon()) x = div(x, 4) * 5 + x % 4; x = div(x, k); if (k > 1) x += div(x * (k > 4 ? 40 : k * 10), 100); // parties earn a little extra
      for (const s of g.seats) if (on(s) && (s === by || (s.p.room === r && g.inparty(s, by)))) { let y = x; const d = (s.p.level > top - 6 ? s.p.level : top - 6) - m.level; if (d > 6) y = div(y * (d > 15 ? 5 : 100 - 10 * (d - 6)), 100); if (s.pet) y = div(y * 85, 100); g.gain(s, y); reward(s, def); if (on(s) && m.flags & MF.BOSS && m.level > s.p.best) s.p.best = m.level; }
      if (m.flags & MF.BOSS && on(by)) { g.news(`${by.name} has slain ${g.mobname(m)}!`); g.hear(by, 'big'); } if (m.coins) { const c = div(m.coins, 2) + rnd(m.coins > 60000 ? 60000 : m.coins + 1); if (on(by) && by.p.loot) { g.pay(by, c); out(by, `You collect ${g.money(c)}.\n`); g.hear(by, 'chips'); } else g.dropitem(r, 1, 0, c); }
      for (const [id, ch] of m.drop) if (id && rnd(1000) < ch) { const it = w.items[id]; if (it.limit && it.live >= it.limit) continue; if (it.limit) it.live++; const q = (rnd(100) < (m.flags & MF.BOSS ? 60 : 30) ? g.enchant(id) : 0) || it.charges; g.dropitem(r, id, q); toroom(r, null, null, `|14${g.capital(g.iname(id, q))} drops to the ground.|07\n`); }
    },
    die(s, why) {
      const p = s.p, r = p.room, floor = g.need(s, p.level); calm(s); out(s, `\n|12You have been killed by ${why}!|07\n`); toroom(r, s, null, `|12${s.name} has been killed by ${why}!|07\n`); g.fx(r, { k: 'die', b: pid(s) }); g.hear(s, 'lose'); let lose = div(g.need(s, p.level + 1) - floor, 100) * g.opt('loss'); if (p.level < 4) lose = 0; if (p.exp - lose < floor) lose = p.exp > floor ? p.exp - floor : 0; p.exp -= lose; p.deaths++;
      if (p.coins && g.opt('loss')) { g.dropitem(r, 1, 0, p.coins); p.coins = 0; } s.eff = []; if (s.pet) { g.unlive(s.pet); s.pet = null; } s.sneak = 0; if (!g.homeok(s, p.home)) p.home = g.start(); g.arrive(s, p.home); g.recalc(s); p.hp = div(s.maxhp, 3) + 1; p.mana = div(s.maxma, 4); if (lose) out(s, `You lose ${lose} experience. Your coins lie where you fell.\n`); out(s, 'You wake in a safe place, sore but breathing.\n\n'); g.look(s, 0); g.save(s);
    },
    findmob(s, what) { what = String(what); if (what[0] === '#') { const id = int(what.slice(1)); return here(s).mobs.find(l => l.id === id && !g.unseen(l)) || null; } let k = 1; if (/^[1-9]\./.test(what)) { k = +what[0]; what = what.slice(2); } return here(s).mobs.find(l => g.likes(l.d.name, what) && !g.unseen(l) && !--k) || null; }, // 2.rat is the second rat
    attack(s, what, mode) {
      const c = CLASSES[s.p.cls]; let l, x; if (here(s).flags & RF.SAFE) return out(s, 'You cannot fight here.\n'); if (!what) { if (s.tm) { out(s, 'You press the attack.\n'); s.mode = mode; return; } l = here(s).mobs.find(q => g.foes(q) && !g.unseen(q) && !(q.d.flags & MF.GOOD)); if (!l) return out(s, 'There is nothing here to fight.\n'); } // never an honest pilgrim by accident
      else if (!(l = g.findmob(s, what))) {
        x = g.who1(what); if (x && x !== s && x.p.room === s.p.room && legalpk(s, x)) { s.tp = x; s.tm = null; s.aspell = 0; s.rest = 0; s.mode = mode === STAB && s.sneak ? STAB : HIT; s.sneak = 0; s.pk = g.beat + 120; out(s, `|12You attack ${x.name}!|07\n`); out(x, `|12${s.name} attacks you!|07\n`); toroom(s.p.room, s, x, `|12${s.name} attacks ${x.name}!|07\n`); if ((!x.pk || g.beat >= x.pk) && g.align(x.p) !== 2) g.turn(s, 5); return act(s); }
        if (!x || x === s || x.p.room !== s.p.room) out(s, `You do not see ${what} here.\n`); return;
      }
      if (!g.foes(l)) return out(s, `${g.mobname(l.d, 1)} is not someone you would fight.\n`); if (mode === STAB) { if (c.stealth < 1) return out(s, 'You have no training in that.\n'); if (!s.sneak) return out(s, 'You must be sneaking or hidden to backstab.\n'); } if (mode === SMASH && c.combat < 4) return out(s, 'You have no training in that.\n');
      if (!s.tm) s.aspell = 0; s.tm = l; s.tp = null; s.mode = mode; s.rest = 0; if (mode !== STAB) s.sneak = 0; out(s, `|14You move to attack ${g.mobname(l.d)}.|07\n`); toroom(s.p.room, s, null, `${s.name} moves to attack ${g.mobname(l.d)}.\n`); act(s); s.sneak = 0;
    },
    zap(s, sp, l, level) { if (sp && w.spells[sp] && l.def) onmob(s, sp, l, level, 0); }, // from an item, at no cost
    bless(s, x, sp, level, sc) { // help for another player, or for oneself
      const p = w.spells[sp], b = x.p; let v = amount(p, level, sc); const say = g.capital(p.say); g.fx(s.p.room, { k: 'cast', a: pid(s), b: pid(x), s: p.kind === K.MOD ? 'ward' : 'heal' });
      switch (p.kind) {
        case K.HEAL: v = Math.min(v, x.maxhp - b.hp); b.hp += v; out(x, `|10${say} heals you for ${v}.|07\n`); g.fx(s.p.room, { k: 'heal', b: pid(x), n: v }); if (s !== x) out(s, `|10${say} heals ${x.name} for ${v}.|07\n`); return;
        case K.MANA: b.mana = Math.min(x.maxma, b.mana + v); return out(x, `|11Your mind clears. ${v} mana returns.|07\n`);
        case K.CURE: x.eff = x.eff.filter(e => ![K.DOT, K.CURSE, K.HOLD].includes(w.spells[e.spell].kind)); g.recalc(x); out(x, '|10You feel clean again.|07\n'); if (s !== x) out(s, `${x.name} looks better.\n`); return;
        case K.MOD: case K.HOT: if (!addeff(x, sp, p.dur, p.kind === K.HOT ? v : level)) return out(s, `${s === x ? 'You' : x.name} can hold no more magic.\n`); out(x, `|10${say} settles over you.|07\n`); if (s !== x) out(s, `|10${say} settles over ${x.name}.|07\n`);
      }
    },
    canlearn(s, sp) { const c = CLASSES[s.p.cls], p = w.spells[sp], cap = c.magic === 3 ? TOP : c.magic === 2 ? 30 : 18; return !p || c.school !== p.school || !c.magic || p.level > cap ? 0 : s.p.level >= p.level ? 2 : 1; }, // 0 never, 1 not yet, 2 yes
    cast(s, sp, at, free) { // free is the power of a scroll, potion or wand, or 0 for a real casting
      const p = w.spells[sp], r = here(s), lv = free || s.p.level, sc = free ? 0 : s.sc, no = t => { out(s, t); return 0; }; let l, x; if (!free) { if (!s.p.spells.has(sp)) return no('You do not know that spell.\n'); if (s.p.mana < p.mana) return no(`You need ${p.mana} mana for that.\n`); if (g.heldfast(s)) return no('|12You cannot move!|07\n'); }
      if (p.target === TG.FOE || p.target === TG.FOES) {
        if (r.flags & RF.SAFE) return no('You cannot fight here.\n'); l = at ? g.findmob(s, at) : s.tm || r.mobs.find(q => g.foes(q) && !g.unseen(q) && !(q.d.flags & MF.GOOD)) || null;
        if (!l) {
          if (at && (x = g.who1(at)) && x !== s && x.p.room === s.p.room && p.kind === K.DMG && p.target === TG.FOE) {
            if (!legalpk(s, x)) return 0; if (g.beat < s.cnext) return no('You are still gathering your strength.\n'); s.cnext = g.beat + ROUND; s.tm = null; s.tp = x; s.pk = g.beat + 120; s.sneak = s.rest = 0; if (!free) { if (fails(s, p)) return 1; s.p.mana -= p.mana; } if ((!x.pk || g.beat >= x.pk) && g.align(x.p) !== 2) g.turn(s, 5);
            let v = div(amount(p, lv, sc) * 2, 3); if (rnd(100) < x.mr + 10) v = div(v, 2); if (v < 1) v = 1; out(s, `|11${g.capital(p.say)} hits ${x.name} for ${v} damage!|07\n`); out(x, `|12${s.name}'s ${p.name} hits you for ${v} damage!|07\n`); g.fx(r.id, { k: 'bolt', a: pid(s), b: pid(x), n: v, t: EL[p.element] || 'magic' }); if (!x.tp && !x.tm) x.tp = s; if (hurt(x, v, s.name)) g.pkill(s, x); return 1;
          } return no(at ? 'You do not see that here.\n' : 'Cast it at what?\n');
        }
        if (!g.foes(l)) return no(`${g.mobname(l.d, 1)} is not someone you would fight.\n`); s.sneak = s.rest = 0; if (free) { if (g.beat < s.cnext) return no('You are not ready yet.\n'); s.cnext = g.beat + ROUND; s.tm = l; onmob(s, sp, l, lv, 0); return 1; }
        if (p.kind === K.DMG || p.kind === K.DRAIN) { out(s, s.tm !== l ? `|14You turn your magic on ${g.mobname(l.d)}.|07\n` : s.aspell === sp ? `|14You are already casting ${p.name}.|07\n` : `|14You begin casting ${p.name}.|07 CAST OFF stops it.\n`); s.tm = l; s.tp = null; s.aspell = sp; act(s); return 1; } // keeps casting each round
        if (g.beat < s.cnext) return no('You are still gathering your strength.\n'); s.cnext = g.beat + ROUND; s.wove = s.aspell ? 1 : 0; s.tp = null; s.tm = l; castat(s, sp, l); return 1;
      }
      if (!free) { if (g.beat < s.cnext) return no('You are still gathering your strength.\n'); if ((p.kind === K.RECALL || p.kind === K.PET) && (s.tm || s.tp)) return no('Not in the middle of a fight.\n'); } x = s; if (p.target === TG.ALLY && at) { x = g.who1(at); if (!x || x.p.room !== s.p.room) return no('You do not see them here.\n'); } if (p.kind === K.RECALL && r.flags & RF.NORECALL) return no('Something here holds you back.\n');
      if (!free) { s.cnext = g.beat + ROUND; if (s.tm) s.wove = s.aspell ? 1 : 0; if (fails(s, p)) return 1; s.p.mana -= p.mana; } // one spell a round, and the weapon keeps going
      if (p.kind === K.RECALL) { out(s, '|11The world folds around you.|07\n'); toroom(s.p.room, s, null, `${s.name} fades away.\n`); if (s.tm || s.tp) calm(s); s.sneak = 0; if (!g.homeok(s, s.p.home)) s.p.home = g.start(); g.arrive(s, s.p.home); toroom(s.p.room, s, null, `${s.name} steps out of nowhere.\n`); g.look(s, 0); return 1; }
      if (p.kind === K.PET) { summon(s, sp); return 1; } if (p.target === TG.PARTY) { for (const q of g.seats) if (on(q) && q.p.room === s.p.room && g.inparty(s, q)) g.bless(s, q, sp, lv, sc); } else g.bless(s, x, sp, lv, sc); return 1;
    },
    monsters() { for (let i = 0; i < g.live.length; i++) { const l = g.live[i]; if (!l) continue; if (l.dotleft && (g.beat + i) % ROUND === 0) { l.dotleft--; toroom(l.room, null, null, `|08${g.mobname(l.d, 1)} suffers.|07\n`); g.fx(l.room, { k: 'hit', b: mid(l), n: l.dot, t: 'venom' }); if (harm(l, l.dot, on(l.dotby) ? l.dotby : null)) continue; } if (g.beat >= l.act) mobturn(l); } },
    upkeep(s) { // time passing for a player
      const p = s.p; act(s); if ((g.beat + s.n) % ROUND === 0) { let again = 0; for (const e of [...s.eff]) { const q = w.spells[e.spell]; if (!s.eff.includes(e)) continue; if (q.kind === K.DOT) { out(s, `|12${g.capital(q.say)} hurts you for ${e.pow}.|07\n`); g.fx(p.room, { k: 'hit', b: pid(s), n: e.pow, t: 'venom' }); if (hurt(s, e.pow, q.name)) return; } if (q.kind === K.HOT && p.hp < s.maxhp) p.hp = Math.min(s.maxhp, p.hp + e.pow); if (--e.left <= 0) { s.eff = s.eff.filter(y => y !== e); again = 1; out(s, `|08${g.capital(q.name)} fades.|07\n`); } } if (again) g.recalc(s); }
      if ((g.beat + s.n) % 12 === 0 && p.level) {
        const fighting = s.tm || s.tp, was = p.hp < s.maxhp || p.mana < s.maxma, inn = here(s).flags & RF.INN; let v = 1 + div(p.level, 6) + (s.st[4] > 50 ? div(s.st[4] - 50, 25) : 0) + div(s.maxhp, 60) + s.mod[M.REGEN]; if (s.rest === 1) v *= 4; if (inn) v *= 2; if (!fighting || s.mod[M.REGEN] > 0) p.hp = Math.min(s.maxhp, p.hp + (fighting ? s.mod[M.REGEN] : v));
        if (s.maxma) { v = 1 + div(p.level * CLASSES[p.cls].magic, 8) + div(s.maxma, 50) + s.mod[M.MREGEN]; if (s.rest) v *= s.rest === 2 ? 4 : 2; if (inn) v *= 2; if (fighting) v = div(v, 3) + 1; p.mana = Math.min(s.maxma, p.mana + v); } if (s.rest && was && p.hp >= s.maxhp && p.mana >= s.maxma) { s.rest = 0; out(s, '|10You feel fully rested.|07\n'); }
      }
    },
  });
  function reward(s, def) { // credit for a kill
    const p = s.p, m = w.mobs[def]; p.kills++; if (m.flags & MF.EVIL && m.level + 6 >= p.level && p.karma > -300 && !rnd(3)) g.turn(s, -1); if (m.flags & MF.GOOD) g.turn(s, 6); if (p.bmob === def && p.bhave < p.bneed) { p.bhave++; out(s, `|14Bounty: ${p.bhave} of ${p.bneed}.|07${p.bhave >= p.bneed ? ' Return to a bounty board to collect.' : ''}\n`); } if (m.flags & MF.TRIG) g.killed(s, def);
  }
};
