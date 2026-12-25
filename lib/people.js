// One member at a time, for the sysop: what they did, where their credits went, and what they can open.
import { all, get } from './db.js';
import { award, audit, hasKey, int, isGuest, linesOf, me, need, str, tell, userById, userByName } from './core.js';
import { menuTree } from './menu.js';
import { allowed, modules } from './modules.js';

const sys = l => need(l.can('SYSOP'), 'Only the sysop can do that.', 403);
const who = ({ id, name }) => { const u = name ? userByName(str(name, 60)) : userById(int(id)); need(u, 'There is no such member.', 404); return u; };
const entries = (u, before) => all('SELECT id,at,who,what FROM audit WHERE uid=? AND id<? ORDER BY id DESC LIMIT 51', u.id, int(before) || Number.MAX_SAFE_INTEGER);
export function member(l, a) {
  sys(l); const u = who(a), log = entries(u); return { id: u.id, name: u.name, guest: isGuest(u), class: u.class, class_until: u.class_until || 0, status: u.status, credits: u.credits, unlimited: hasKey(u, 'UNLIMITED'), calls: u.calls, minutes: u.minutes, created: u.created, last_call: u.last_call,
    on: linesOf(u.id).map(x => ({ num: x.num, kind: x.kind, where: x.where, since: x.since })), log: log.slice(0, 50), more: log.length > 50, old: !!get('SELECT 1 FROM audit WHERE uid=0 AND who=? LIMIT 1', u.name), ledger: all('SELECT at,n,why,by FROM ledger WHERE uid=? ORDER BY id DESC LIMIT 100', u.id) };
}
export const more = (l, a) => { sys(l); const r = entries(who(a), a.before); return { rows: r.slice(0, 50), more: r.length > 50 }; };
// Gives credits, or takes some away. The reason is kept, and the member hears of it.
export function credits(l, a) {
  sys(l); const u = who(a), n = Number(a.n), why = str(a.why, 200); need(Number.isInteger(n) && n && Math.abs(n) <= 1e9, 'Give a whole number of credits, such as 50 or -50.'); need(why, 'Say what it is for. The member sees that, and the log keeps it.'); need(!isGuest(u), 'A guest has no credits to keep.');
  need(n > 0 || u.credits >= -n, `${u.name} has ${u.credits} credits, so you cannot take ${-n}.`); award(u.id, n, why, l.user.name); const many = `${Math.abs(n).toLocaleString('en')} credit${Math.abs(n) === 1 ? '' : 's'}`;
  audit(l.user.name, n > 0 ? `Gave ${u.name} ${many}: ${why}` : `Took ${many} from ${u.name}: ${why}`); tell(u.id, 'notice', { text: `The sysop ${n > 0 ? `gave you ${many}` : `took ${many} away`}: ${why}` }); return { credits: userById(u.id).credits };
}
// What a member can open. It is worked out from their keys. It opens nothing for them, reads nothing of theirs, and has no way to change anything.
export function view(l, a) {
  sys(l); const u = who(a), as = { user: u, kind: 'web', num: 0, ip: '', session: null, can: k => hasKey(u, k), at() {}, event() {} }, can = as.can, on = id => allowed(as, id);
  const tree = t => t.map(m => ({ label: m.label, ...(m.items ? { items: tree(m.items) } : {}) }));
  return { name: u.name, class: u.class, status: u.status, keys: me(u).keys, menu: tree(menuTree(as)),
    shut: [...modules.values()].filter(m => m.enabled && !m.error && !on(m.id) && !['cosysop'].includes(m.id)).map(m => ({ name: m.name, key: m.lock })),
    forums: on('forums') ? all('SELECT name,read_lock,write_lock FROM forums ORDER BY sort,grp,name').map(f => ({ name: f.name, open: can(f.read_lock), act: can(f.read_lock) && can(f.write_lock) && can('POST'), key: can(f.read_lock) ? can(f.write_lock) ? can('POST') ? '' : 'POST' : f.write_lock : f.read_lock })) : null,
    libs: on('libs') ? all('SELECT name,read_lock,write_lock FROM libs ORDER BY sort,name').map(f => ({ name: f.name, open: can(f.read_lock), act: can(f.read_lock) && can(f.write_lock) && can('UPLOAD'), key: can(f.read_lock) ? can(f.write_lock) ? can('UPLOAD') ? '' : 'UPLOAD' : f.write_lock : f.read_lock })) : null,
    chat: on('chat') ? all('SELECT name,lock FROM channels ORDER BY sort,name').map(f => ({ name: f.name, open: can(f.lock), act: can(f.lock) && can('CHAT'), key: can(f.lock) ? can('CHAT') ? '' : 'CHAT' : f.lock })) : null };
}
export const rpc = { 'admin.member': member, 'admin.member.log': more, 'admin.credits': credits, 'admin.view': view };
