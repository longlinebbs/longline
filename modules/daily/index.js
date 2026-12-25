// The Longline Daily, a part of Longline BBS: a newspaper that the board writes itself. press.js prints it, and this joins it to the board.
import path from 'node:path';
import { hub } from './hub.js';
import { No, press } from './press.js';
import { reporter } from './desk.js';
import { terminal } from './terminal.js';
let api, pr, rd; const hears = e => pr?.hear(e), guest = l => l.can('GUEST') && !l.can('SYSOP'), who = l => ({ id: l.user.id, name: l.user.name, guest: guest(l), mod: l.can('OPERATOR'), can: k => l.can(k) }), quick = new Map();
const kind = fn => (l, a) => { try { return fn(who(l), a || {}, l); } catch (e) { if (e instanceof No) api.need(false, e.message); throw e; } }, desk = r => pr.desk(r), changed = r => { api.broadcast({ printed: true }); return desk(r); };
const slow = r => { const t = Date.now(), b = (quick.get(r.id) || []).filter(x => x > t - 60000); api.need(b.length < 20, 'That is a lot of looking. Wait a minute.'); b.push(t); quick.set(r.id, b); };
export default {
  api: 1, kind: 'service', sort: 0.5, name: 'The Longline Daily', version: '1.1.0', descr: 'A newspaper that the board writes itself, with a private briefing for each member.', web: 'client.js', style: 'daily.css', views: ['daily'], guest: ['read', 'archive', 'find'],
  config: { name: ['The Longline Daily', 'Name of the paper'], motto: ['All the news that came down the line', 'Line under the name'], people: [true, 'Say who joined'], files: [true, 'List new files'], homes: [true, 'Tell of new homepages and journal entries', { hint: 'Only what the reader may see is told.' }], home: [true, 'Show the paper on the main menu page until it is read'], keep: [400, 'Papers to keep', { min: 7, max: 3000 }] },
  init(a) {
    api = a; api.personal('r:'); rd = reporter(path.dirname(api.dir)); pr = press({ store: api.store, desk: rd, cfg: k => api.cfg(k), find: n => hub().find(n), robot: () => api.assistant?.() ?? null, more: (user, add) => hub().emit('briefing', { user, add }) });
    hub().on('event', hears); api.onRemoved(uid => pr.forget(uid)); api.menuItem({ keys: 'NYL', label: api.cfg('name'), descr: 'What happened, and what waits for you', main: true }); let day = ''; api.every(60000, () => { const i = pr.print(); if (day && day !== i.day) api.broadcast({ printed: true }); day = i.day; });
  },
  stop() { hub().off('event', hears); rd?.close(); }, hourly() { quick.clear(); },
  rpc: Object.fromEntries(Object.entries({
    read: (r, { day }, l) => { l.at('Reading the paper'); const p = pr.paper(r, day ? String(day) : ''); if (p.today) pr.read(r); return p; }, archive: (r, { page }) => pr.archive(r, page), find: (r, { q }) => { slow(r); return pr.find(r, q); },
    desk, own: (r, { id }) => pr.own(r, id), mine: r => pr.mine(r), write: (r, d) => { const wrote = pr.write(r, d); return { ...changed(r), wrote }; }, drop: (r, { id }) => { pr.drop(r, id); return changed(r); }, pull: (r, { day, id, on }) => { pr.pull(r, day, id, !!on); return changed(r); },
  }).map(([k, f]) => [k, kind(f)])),
  terminal: (l, t, ui) => terminal(l, t, ui, { pr, who: () => who(l), keys: () => rd.keys(who(l)), name: () => api.cfg('name') }),
  home: l => { const r = who(l); if (!api.cfg('home') || !pr.unread(r)) return null; const p = pr.paper(r), all = [...p.second, ...p.sections.flatMap(s => s.l)]; return { name: p.name, no: p.no, day: p.day, lead: p.lead && { t: p.lead.t, href: p.lead.href }, l: all.slice(0, 3).map(s => ({ t: s.t, href: s.href })), brief: p.brief ? p.brief.length : 0, off: p.challenge.filter(c => !c.done).slice(0, 1).map(c => ({ t: c.t, href: c.href })) }; },
  greet: l => { const r = who(l); if (!pr.unread(r)) return null; const p = pr.paper(r); return `|14${p.name.replace(/\|/g, '/')}|07, No. ${p.no}: ${(p.lead?.t || 'a quiet day').replace(/\|/g, '/')}.`; },
  // For the weekly letter that members can ask Longline for. It names only what any member may read.
  news: (u, since) => { pr.print(); const r = { id: u.id, name: u.name, guest: false, mod: false, can: k => !k }; return { title: api.cfg('name'), items: pr.days().filter(d => new Date(d + 'T12:00').getTime() > since).slice(-7).map(d => pr.paper(r, d)).filter(p => p.lead).map(p => [`No. ${p.no}: ${p.lead.t}`, `daily/${p.day}`]) }; },
  search: (l, q) => { try { return pr.find(who(l), q).rows.slice(0, 10); } catch (e) { if (e instanceof No) return []; throw e; } },
  stats: () => [['Papers printed', pr.days().length]],
};
