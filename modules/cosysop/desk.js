// What the co-sysop has asked for and done, who let it in, and the account it uses.
import { audit, broadcast, bus, checkName, createUser, Fail, hasKey, int, limit, need, now, str, token, userById, userByName } from '../../lib/core.js';
import { modules, setting } from '../../lib/modules.js';
import * as door from './door.js';
import { quiet } from './seat.js';
import { change, describe, TOOLS } from './tools.js';
const cfg = k => setting('cosysop', k), DAY = 864e5, sys = l => need(l.can('SYSOP'), 'Only the sysop can do that.', 403);
let api; export const store = { get: (...a) => api.store.get(...a), set: (...a) => api.store.set(...a), del: k => api.store.del(k), list: p => api.store.list(p) };
export const secret = () => { let k = store.get('secret'); if (!k) store.set('secret', k = token(32)); return k; };

/* ---------- its account ---------- */
export const uid = () => api && store.get('uid');
export const account = () => { const id = store.get('uid'); return id ? userById(id) : null; };
// It reads with the eyes of an ordinary member, unless the sysop opens more to it. What it does, it does as an operator, but only
// through the tools in tools.js: the account itself holds no such keys, and nobody can sign in to it.
const person = (u, can) => ({ user: u, can, at() {}, event() {}, ip: '', kind: 'cosysop' });
export const reader = u => person(u, k => cfg('locked') || hasKey(u, k)), doer = u => person(u, () => true);
async function open(name) {
  const had = account(); if (had) { need(had.status === 'active', `${had.name} is suspended. Let the account back in under Members first.`); return had; }
  name = checkName(name); need(!userByName(name), `A member is already called ${name}. Choose another name for the co-sysop.`);
  const u = await createUser({ name, pass: token(40), credits: 0, profile: { occupation: 'Co-sysop', about: 'I am an AI assistant that helps the sysop run this board. Mail you write to me is read by an AI service.' } }, true); store.set('uid', u.id); return u;
}

/* ---------- who is connected ---------- */
export const conns = () => api ? store.list('conn:').map(([, c]) => c) : []; // `longline check` looks without starting the modules
export const saveConn = c => store.set('conn:' + c.id, c);
export function drop(id, who, why = '') { const c = store.get('conn:' + id); if (!c) return; store.del('conn:' + id); if (!conns().length) quiet(true); audit(who, `Disconnected the co-sysop (${c.client}, ${c.host})${why}`); changed(); }
const changed = () => broadcast('module', { id: 'cosysop', d: {} }, l => l.can('SYSOP'));
// A page that tells members what the board keeps about them has to mention this, so it does while anybody is connected.
export const note = () => conns().length ? `The co-sysop. The sysop has help from an AI assistant, ${account()?.name || 'the co-sysop'}, run by the company behind ${[...new Set(conns().map(c => c.host === 'localhost' ? 'the sysop\u2019s own program' : c.host))].join(' and ')}. It can read what members can read here, the list of members, the board\u2019s log, mail written to it, and what is said in a public chat channel while it is in there, where the list of people shows it as an AI. It is never shown your password, your e-mail address, your network address, or mail between other people.` : '';

/* ---------- asking and doing ---------- */
const all = () => store.list('req:').map(([, r]) => r).sort((a, b) => b.id - a.id);
export const waiting = () => all().filter(r => r.state === 'waiting').reverse(), stillWaiting = id => store.get('req:' + pad(id))?.state === 'waiting';
const pad = n => String(int(n)).padStart(9, '0'), save = r => { store.set('req:' + pad(r.id), r); changed(); broadcast('menu', {}, l => l.can('SYSOP')); return r; };
const file = r => { const id = store.get('next', 1); store.set('next', id + 1); return save({ id, at: now(), ...r }); };
export const mode = (tool, args) => { const g = [].concat(tool.group(args)).map(cfg); return g.includes('no') ? 'no' : g.includes('ask') ? 'ask' : 'yes'; };

// One thing the co-sysop wants to do. Either it is done, or it waits here for the sysop.
export async function wants(name, args, why, u) {
  const tool = TOOLS[name], how = mode(tool, args); need(how !== 'no', 'The sysop does not let you do that. It is set to “Not at all”.', 403); why = str(why, 500); need(why, 'Say why, in a sentence. The sysop reads it.');
  const { text, more, pic } = await describe(name, args, doer(u), reader(u)); // refuses here if it makes no sense
  if (how === 'yes' && tool.quiet) { limit('cosysop-chat', 40, 600000, 'You have said a lot. Let the others talk for a while.'); return (await change(name, args, doer(u))).text; } // everybody in the channel saw it, so it needs no list of its own
  if (how === 'yes') { limit('cosysop-do:' + cfg('an_hour'), cfg('an_hour'), 36e5, 'That is all the sysop lets you do in an hour. Try again later.'); const done = await change(name, args, doer(u)); file({ state: 'done', by: 'itself', name, args, why, text, more, pic, said: done.text, undo: done.undo || null, when: now() }); return done.text; }
  const same = waiting().find(r => r.name === name && JSON.stringify(r.args) === JSON.stringify(args)); if (same) return `You have already asked for this. It is request ${same.id}, and the sysop has not answered yet.`;
  need(waiting().length < 50, 'Fifty requests are waiting for the sysop already. Wait until some are answered.', 429); const r = file({ state: 'waiting', name, args, why, text, more, pic });
  broadcast('notice', { text: `${u.name} asks: ${text}` }, l => l.can('SYSOP')); for (const uid of new Set(conns().map(c => c.uid))) bus.emit('wrote', uid, { kind: 'cosysop', ref: r.id, who: u.name, subject: text });
  return `The sysop has been asked, as request ${r.id}. Nothing has changed yet. my_requests shows the answer.`;
}
async function yes(l, { id }) {
  sys(l); const r = store.get('req:' + pad(id)); need(r, 'That request is gone.', 404); need(r.state === 'waiting', 'That has been answered already.'); const u = account(); need(u?.status === 'active', 'The co-sysop has no account any more.');
  save({ ...r, state: 'doing' }); try { await describe(r.name, r.args, doer(u), reader(u)); const done = await change(r.name, r.args, doer(u)); audit(l.user.name, `Allowed what ${u.name} asked: ${r.text}`); save({ ...r, state: 'done', by: l.user.name, said: done.text, undo: done.undo || null, when: now() }); }
  catch (e) { if (!(e instanceof Fail)) console.error('cosysop:', e); save({ ...r, state: 'failed', by: l.user.name, said: e instanceof Fail ? e.message : 'Something went wrong on the board.', when: now() }); throw e; } return desk(l);
}
function no(l, { id, say }) { sys(l); const r = store.get('req:' + pad(id)); need(r?.state === 'waiting', 'That has been answered already.'); save({ ...r, state: 'refused', by: l.user.name, said: str(say, 300), when: now() }); audit(l.user.name, `Said no to the co-sysop: ${r.text}`); return desk(l); }
async function undo(l, { id }) { sys(l); const r = store.get('req:' + pad(id)); need(r?.state === 'done' && r.undo, 'That cannot be put back.'); const done = await change(r.undo[0], r.undo[1], l); audit(l.user.name, `Put back what the co-sysop did: ${r.text}`); save({ ...r, state: 'undone', undo: null, said: done.text, when: now() }); return desk(l); }
export const mine = () => all().slice(0, 30).map(r => ({ request: r.id, asked: new Date(r.at).toISOString(), what: r.text, answer: { waiting: 'not answered yet', doing: 'being done', done: r.by === 'itself' ? 'done' : 'allowed and done', refused: 'the sysop said no', failed: 'allowed, but it did not work', undone: 'done, and then put back by the sysop', old: 'never answered' }[r.state], ...(r.said ? { note: r.said } : {}) }));

export const checkup = add => { const cs = conns(); if (!cs.length) return; const list = Object.entries(modules.get('cosysop').config).filter(([k, d]) => d[2]?.options && cfg(k) === 'yes').map(([, d]) => d[1].toLowerCase()); add('ok', `${[...new Set(cs.map(c => c.client))].join(' and ')} can come in as co-sysop. ${list.length ? `By itself it may: ${list.join('; ')}.` : 'It may do nothing without asking you.'}`); };

/* ---------- the sysop's page ---------- */
const show = r => ({ id: r.id, at: r.at, when: r.when, state: r.state, text: r.text, more: r.more || '', pic: r.pic || 0, why: r.why, by: r.by, said: r.said, undo: !!r.undo });
function desk(l) { sys(l); const a = all(); return { address: door.address(), ready: door.ready(), name: account()?.name || '', conns: conns().map(c => ({ id: c.id, client: c.client, host: c.host, at: c.at, last: c.last, who: userById(c.uid)?.name || '' })), waiting: waiting().map(show), done: a.filter(r => r.state !== 'waiting').slice(0, 50).map(show) }; }
export const rpc = {
  desk, yes, no, undo, drop: (l, { id }) => { sys(l); drop(str(id, 40), l.user.name); return desk(l); },
  look: (l, { id }) => { sys(l); const p = door.pending(str(id, 60)); return { client: p.client, host: p.host, name: account()?.name || '', first: !account(), may: Object.entries(modules.get('cosysop').config).filter(([, d]) => d[2]?.options).map(([k, d]) => [d[1], cfg(k)]) }; },
  allow: async (l, { id, name }) => { sys(l); door.pending(str(id, 60)); const u = await open(name); return { to: door.allow(str(id, 60), l.user, u) }; }, refuse: (l, { id }) => { sys(l); return { to: door.refuse(str(id, 60)) }; },
};
export function tidy() { for (const r of all()) if (r.state === 'waiting' && r.at < now() - 14 * DAY) save({ ...r, state: 'old', when: now() }); for (const r of all().slice(300)) if (r.state !== 'waiting') store.del('req:' + pad(r.id)); for (const c of conns()) if (c.ends < now()) store.del('conn:' + c.id); }
export function init(a) {
  api = a; tidy(); for (const r of all()) if (r.state === 'doing') save({ ...r, state: 'failed', said: 'The board stopped in the middle of this.' });
  bus.on('user-deleted', id => { if (id === store.get('uid')) { store.del('uid'); for (const c of conns()) drop(c.id, '-', ', because its account was deleted'); } for (const c of conns()) if (c.uid === id) drop(c.id, '-', ', because the sysop who let it in is gone'); });
  bus.on('pass-changed', id => { for (const c of conns()) if (c.uid === id) drop(c.id, userById(id)?.name, ', because the password was changed'); }); // whoever is worried enough to change it wants everything else out
}
