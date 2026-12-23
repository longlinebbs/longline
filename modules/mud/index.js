// Candlemark: a MUD with pictures. One world for everyone, in the browser or over Telnet.
import path from 'node:path';
import { TICK, World, wrap } from './game.js';
import { callings, kins, need } from './world.js';
import { blocks, person, sprite } from './web/sprites.js';

const ID = path.basename(import.meta.dirname); // the folder's name, so a copy of this module is a world of its own
let api, world; const where = new Map(); // line -> the account playing on it
const online = uid => [...where].some(([l, id]) => id === uid && !l.closed), who = l => ({ id: l.user.id, name: l.user.name });
const seat = l => { const p = world.players.get(l.user.id); api.need(where.has(l) && p, 'Come back into Candlemark first.'); return p; };
function tick() { for (const [l, uid] of where) if (l.closed) { where.delete(l); if (!online(uid)) world.leave(uid); } world.tick(); world.flush(); }
const rpc = {
  enter(l) { l.at('Candlemark'); if (!world.has(l.user.id)) return { fresh: true, callings: Object.entries(callings).map(([id, c]) => ({ id, name: c.name, text: c.text, start: c.start, skills: c.skills.map(s => [s.lv, s.name, s.text]) })), kins: Object.entries(kins).map(([id, k]) => ({ id, name: k.name, text: k.text })), top: world.top() }; where.set(l, l.user.id); const p = world.enter(who(l)); setTimeout(() => world.flush(p)); return { ok: true }; },
  create(l, { kin, cls, hue, hair }) { if (!world.has(l.user.id)) try { world.create(who(l), { kin: String(kin), cls: String(cls), hue, hair }); } catch (e) { api.need(!e.mud, e.message); throw e; } return rpc.enter(l); },
  cmd(l, { text }) { const p = seat(l); world.command(p, api.str(text, 240)); world.flush(); return null; },
  leave(l) { where.delete(l); if (!online(l.user.id)) world.leave(l.user.id); return null; },
};

/* ---------- over Telnet, or in the browser's own terminal ---------- */
async function terminal(l, t, ui) {
  const w = () => Math.min(78, t.cols - 1), tell = s => { for (const x of wrap(s, w())) t.notify(x); }, art = p => { for (const x of blocks(p, Math.min(w(), 46))) t.notify('  ' + x); };
  let over = false; const me = () => world.players.get(l.user.id) || { hp: 0, maxhp: 0, mp: 0, maxmp: 0 }, ask = () => { const p = me(); return `|08[|${p.hp < p.maxhp * .35 ? 12 : 10}${Math.ceil(p.hp)}|08/${p.maxhp} |09${Math.floor(p.mp)}|08/${p.maxmp}] `; }; l.onModule = ({ id, d }) => { if (id !== ID) return; for (const f of d.fx || []) if (f.k === 'art') { const p = sprite(f.id); if (p) art(p); } for (const s of d.log || []) tell(s); for (const s of d.snd || []) t.sound(s); if (d.retired) over = true; };
  t.cls(); t.say('|08\u2500\u2500\u2500 |14C A N D L E M A R K |08\u2500\u2500\u2500');
  if (!world.has(l.user.id)) {
    t.say('|07A town that lives by lamplight, and everything that would rather it did not.'); t.say(); t.say('|03Who are your people?'); Object.values(kins).forEach((k, i) => wrap(`|14${i + 1} |15${k.name}. |07${k.text}`, w()).forEach(x => t.say(x))); const a = await t.pick('|03Choose 1 to 4: ', ['1', '2', '3', '4']);
    t.say(); t.say('|03What is your calling?'); Object.values(callings).forEach((c, i) => wrap(`|14${i + 1} |15${c.name}. |07${c.text}`, w()).forEach(x => t.say(x))); const b = await t.pick('|03Choose 1 to 5: ', ['1', '2', '3', '4', '5']); const kin = Object.keys(kins)[a - 1], cls = Object.keys(callings)[b - 1], hue = l.user.id % 8, hair = l.user.id * 7 % 6;
    const g = Object.fromEntries(callings[cls].start.map(i => [/^(mail|leather|cloth)/.test(i) ? 'b' : /^shield/.test(i) ? 's' : 'w', i])); t.say(); for (const x of blocks(person({ kin, cls, hue, hair, ...g }), 40)) t.say('  ' + x); rpc.create(l, { kin, cls, hue, hair });
  } else rpc.enter(l);
  try {
    for (;;) { const s = (await t.line(ask, { max: 240 })).trim(); if (over) return; if (!s) continue; if (/^(x|quit|exit|bye)$/i.test(s)) { if (world.players.get(l.user.id)?.target) { t.say('|12Not in the middle of a fight. Try FLEE.'); continue; } t.say('|07You shade your lantern and slip away.'); return; } if (/^sound$/i.test(s)) { t.say(ui.soundSwitch?.() || ''); continue; } world.command(seat(l), s); world.flush(); if (over) return; }
  } finally { rpc.leave(l); l.onModule = null; }
}
export default { clears: true, guest: true,
  name: 'Candlemark', version: '1.0', descr: 'A world shared by everyone who visits. Take up a lantern, find company, and bring the light home.', web: 'client.js', style: 'mud.css', rpc, terminal,
  playing: l => { const p = world.players.get(l.user.id) || api.store.get('p:' + l.user.id); return p ? { text: `Level ${p.lv}` } : null; },
  scores: () => { const m = new Map([...api.store.list('p:').map(([k, p]) => [Number(k.slice(2)), p]), ...world.players]); return { unit: 'experience', rows: [...m].map(([id, p]) => { let n = p.xp || 0; for (let i = 1; i < p.lv; i++) n += need(i); return [id, n]; }) }; }, // for bounties
  config: {
    xp: [100, 'Experience, in percent of normal', { min: 10, max: 1000 }], gold: [100, 'Gold from creatures, in percent of normal', { min: 0, max: 1000 }], respawn: [100, 'How fast creatures come back, in percent of normal', { min: 10, max: 1000 }],
    loss: [10, 'Gold dropped on falling, in percent', { max: 100 }], flame: [2, 'Hours a flame burns in the Beacon', { min: 1, max: 720, hint: 'Flames already burning keep the time they were given.' }], party: [6, 'Most people in a party', { min: 2, max: 10 }],
  },
  init(a) {
    api = a; world = new World({ opt: k => api.cfg(k), now: () => Date.now(), random: Math.random, get: (k, d) => api.store.get(k, d), set: (k, v) => api.store.set(k, v), load: uid => api.store.get('p:' + uid), save: (uid, d) => api.store.set('p:' + uid, d), forget: uid => api.store.del('p:' + uid), list: () => api.store.list('p:').map(([, v]) => v), send: (uid, d) => api.tell(uid, d), chat: p => [...where].some(([l, uid]) => uid === p.uid && l.can('CHAT')) });
    api.menuItem({ keys: 'MKA', label: 'Candlemark MUD', descr: 'A shared adventure in pictures and text' }); api.every(TICK, tick); api.personal('p:'); api.onRemoved(uid => world.forget(uid));
  },
};
