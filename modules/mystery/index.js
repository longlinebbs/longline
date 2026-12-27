// The Case Room, a part of Longline BBS: a mystery that a whole board works on. room.js has the rules, and this joins it to the board.
import { realpathSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import orchid from './cases/orchid.js';
import tape from './cases/tape.js';
import whistle from './cases/whistle.js';
import { hub } from './hub.js';
import { No, room } from './room.js';
import { terminal } from './terminal.js';
let api, cr, M = null, opening = false; const busy = new Map(), guest = l => l.can('GUEST') && !l.can('SYSOP'), who = l => ({ id: l.user.id, name: l.user.name, guest: guest(l), op: l.can('SYSOP'), mod: l.can('OPERATOR'), born: l.user.created || undefined });
// The forums belong to Longline. A discussion is opened there as the member who opens it, with that member's own keys, so nothing can be posted that they could not post themselves.
let D = null; const lib = n => import(pathToFileURL(path.join(path.dirname(realpathSync(process.argv[1])), '..', 'lib', n)).href);
(async () => { try { M = await lib('modules.js'); D = await lib('db.js'); if (!M.callModule || !D.get) M = D = null; } catch { M = D = null; } })();
const kind = fn => async (l, a) => { try { return await fn(who(l), a || {}, l); } catch (e) { if (e instanceof No) api.need(false, e.message); throw e; } }, slow = r => { const t = Date.now(), b = (busy.get(r.id) || []).filter(x => x > t - 10000); api.need(b.length < 25, 'Not so fast.'); b.push(t); busy.set(r.id, b); };
const listed = name => { const u = api.userByName(name); let s = u?.settings; if (typeof s === 'string') try { s = JSON.parse(s); } catch { s = {}; } return !!u && !s?.unlisted; }, person = n => { const u = api.userByName(String(n ?? '').trim()); return u && u.status !== 'suspended' && u.status !== 'guest' ? { id: u.id, name: u.name } : null; };
const line = w => `${w.fresh ? `${w.fresh} new ${w.fresh === 1 ? 'piece' : 'pieces'} of evidence today. ` : ''}${w.left ? `${w.left} more ${w.left === 1 ? 'day' : 'days'} to answer` : 'The last day to answer'}${w.done ? ', and you have' : ''}`, brief = b => { const w = cr?.waits(b.user); if (w) b.add(`“${w.title}”, day ${w.day}: ${line(w)}${w.asked ? '. A team asks you to join' : ''}`, '#/mystery', 'mystery'); };
const args = (name, a) => name === 'ask' ? { ...a, who: person(a?.name) } : name === 'thread' ? api.need(false, 'There is no such thing to do.') : a;
// Tells every open page that something has changed, but not what.
const nudge = () => api.broadcast({ news: true });
export async function discuss(l, { forum, text, no }) {
  const w = who(l); api.need(!w.guest, 'Create an account to do that.'); api.need(M, 'This Longline has no way to open one from here. Open a thread in the forums yourself.'); const c = cr.now(w).now; api.need(c, 'There is no case at the moment.'); api.need(Number(no) === c.no, 'That case is over, and another one has begun. Nothing was posted.'); api.need(!opening, 'Somebody is opening it at this moment.'); opening = true; try { api.need(!c.thread, 'There is a discussion already.');
  const r = await M.callModule(l, 'forums', 'start', { forum: Number(forum), subject: `Case ${c.no}: ${c.title}`.slice(0, 120), body: String(text || '').trim().slice(0, 4000) || 'What do you make of it?' }); return cr.act(w, 'thread', { no: c.no, id: r.thread }); } finally { opening = false; }
}
export const forums = async l => { if (!M || guest(l)) return []; try { return (await M.callModule(l, 'forums', 'list', {})).filter(f => f.write).map(f => ({ id: f.id, name: f.name })); } catch { return []; } };
export default {
  api: 1, kind: 'game', sort: 25, name: 'Case Room', version: '1.0.2', descr: 'A mystery for the whole board. New evidence every day, and a solution at the end.', web: 'client.js', style: 'mystery.css', views: ['mystery'], guest: ['now', 'old', 'pic', 'library', 'ranks'],
  config: { auto: [true, 'Begin the next case by itself', { hint: 'On the Monday after the last one was solved, as long as there are cases that nobody has played. Otherwise nothing begins until you plan it.' }] },
  init(a) {
    api = a; cr = room({ store: api.store, shipped: { whistle, orchid, tape }, cfg: k => api.cfg(k), alive: id => !D || !!D.get('SELECT 1 x FROM threads WHERE id=?', id), tell: (u, t) => { if (api.isOnline(u)) { api.notify(u, t); api.tell(u, { news: true }); } }, told: ({ names = [], plain, ...e }) => { const all = names.every(listed); hub().emit('event', { source: 'mystery', at: Date.now(), audience: 'public', name: all ? names[0] : undefined, ...e, text: all ? e.text : plain }); } });
    hub().on('briefing', brief); api.onRemoved((u, n) => cr.forget(u, n)); api.menuItem({ keys: 'KCY', label: 'Case Room', descr: 'A mystery to solve together' }); api.every(30000, () => { if (cr.tick()) nudge(); });
  },
  stop() { hub().off('briefing', brief); }, hourly() { busy.clear(); },
  rpc: Object.fromEntries(Object.entries({
    now: (r, a, l) => { l.at('Case Room'); return cr.now(r); }, old: (r, { no }) => cr.old(r, no), pic: (r, { no, id }) => cr.pic(r, no, id), library: r => cr.library(r), ranks: () => cr.ranks(), do: (r, { name, args: a }) => { slow(r); const x = cr.act(r, String(name), args(name, a)); return x; }, star: (r, { no, k }) => { slow(r); return cr.star(r, no, k); }, report: (r, { no, k, what }) => { slow(r); cr.report(r, no, k, what); return null; },
    forums: (r, a, l) => forums(l), discuss: async (r, a, l) => { slow(r); const x = await discuss(l, a); nudge(); return x; },
    mine: r => cr.mine(r), draft: (r, { id }) => cr.draft(r, id), write: (r, { id, c, rev }) => { slow(r); return cr.write(r, id, c, rev); }, send: (r, { id, back, rev }) => { slow(r); return cr.send(r, id, !!back, rev); }, drop: (r, { id, rev }) => cr.drop(r, id, rev),
    desk: r => cr.desk(r), peek: (r, { id, out }) => { const x = cr.peek(r, id, out === true); if (out === true) nudge(); return x; }, judge: (r, { id, yes, note, sent }) => cr.judge(r, id, !!yes, note, sent), plan: (r, { id, wait, from, was }) => { const x = cr.plan(r, id ?? null, wait, from, was); nudge(); return x; }, shelve: (r, { id, off }) => cr.shelve(r, id, !!off), halt: (r, { no }) => { const x = cr.halt(r, no); nudge(); return x; }, strike: (r, { key }) => { cr.settle(r, key, true); nudge(); return null; }, dismiss: (r, { key }) => { cr.settle(r, key, false); return null; },
  }).map(([k, f]) => [k, kind(f)])),
  terminal: (l, t, ui) => terminal(l, t, ui, { cr, who: () => who(l), slow: () => slow(who(l)), person, forums: () => forums(l), discuss: a => discuss(l, a) }),
  playing: l => { const w = !guest(l) && cr.waits(l.user.id); return w && (w.known || w.asked) ? { text: `“${w.title}”: ${line(w)}`, to: 'mystery', now: !!w.fresh || w.asks && !w.done || w.asked } : null; }, scores: () => ({ unit: 'points', rows: cr.ranks().map(x => [x.u, x.p]) }),
  todo: l => { const o = []; if (l.can('OPERATOR')) o.push(...cr.reports().map(x => ({ text: x.what === 'team' ? `The team ${x.text}` : x.text.slice(0, 90), sub: `Case ${x.no}. Reported by ${x.by}`, href: x.what === 'team' ? '#/mystery' : `#/mystery/case/${x.no}`, acts: [['Take it away', 'mystery.strike', { key: x.key }], ['Leave it', 'mystery.dismiss', { key: x.key }]] }))); if (l.can('SYSOP')) { const d = cr.desk(who(l)); o.push(...d.waiting.map(c => ({ text: `A case to look at: ${c.title}`, sub: `Written by ${c.by}`, href: '#/mystery/desk', acts: [] }))); if (!d.now && !d.next && !d.shelf.some(c => !c.used && !c.off)) o.push({ text: 'Every case has been played', sub: 'Write one, or take one from a member.', href: '#/mystery/desk', acts: [] }); } return o.length ? { title: 'Case Room', rows: o } : null; },
  stats: () => [['Cases solved', cr.library({ id: 0 }).length]],
};
