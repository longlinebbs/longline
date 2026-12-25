// Search: asks every module that can be searched.
import { limit, need, str } from '../../lib/core.js';
import { ask, modules } from '../../lib/modules.js';
import { pad, safe, spaced } from '../../lib/term/ui.js';
let api;
function find(l, { q }) { l.at('Search'); limit('search:' + l.user.id, api.cfg('per_minute'), 60000); q = str(q, 100); need(q.length >= api.cfg('letters'), `Type at least ${api.cfg('letters')} letters.`); return Object.fromEntries(ask(l, 'search', q).map(([m, rows]) => [m.id, rows.slice(0, api.cfg('most'))])); }
// What was found, in a terminal. Each module says with `hits(rows)` what a line of it looks like and what opens it. One that does not is still named.
function found(l, r) {
  const parts = [], browser = []; for (const [id, rows] of Object.entries(r)) { if (!rows.length) continue; const m = modules.get(id); let g = null; try { g = m.x.hits?.(rows, l); } catch (e) { console.error(`module ${id}, hits:`, e); } if (g?.rows?.length) parts.push({ id, title: g.title || m.name, rows: g.rows.slice(0, 20), more: Math.max(0, rows.length - 20) }); else browser.push(`${m.name}: ${rows.length}`); }
  return { parts, browser };
}
async function search(l, t, ui) {
  let q = (await t.line('|03Search for: ')).trim();
  while (q) {
    const { parts, browser } = found(l, find(l, { q })), all = parts.flatMap(p => p.rows.map(x => ({ ...x, id: p.id }))), wide = Math.min(t.cols || 80, 100) - 1;
    for (;;) {
      const out = []; let n = 0; for (const p of parts) { const rows = []; if (out.length) out.push(''); out.push(`|11${safe(p.title)}`); for (const x of p.rows) { const by = safe(x.by || '').slice(0, 30), name = safe(x.t).replace(/\s+/g, ' '), room = wide - 6 - (by ? by.length + 2 : 0); const row = [`|14${pad(++n, 3, true)}  |15${name.length > room ? name.slice(0, room - 3).trimEnd() + '...' : name}${by ? `  |08${by}` : ''}`]; rows.push(row); if (x.s) row.push(`|07     ${safe(x.s).replace(/\s+/g, ' ').trim().slice(0, wide - 6)}`); } out.push(...spaced(rows)); if (p.more) out.push(`|08     and ${p.more} more, in a browser`); }
      if (browser.length) out.push(...(out.length ? [''] : []), `|07${all.length ? 'Also, in' : 'In'} a browser: ${safe(browser.join(', '))}`); if (!out.length) out.push('|07Nothing matches.'); t.say(); await t.page(out); t.say();
      const a = (await t.line(`|03${all.length ? 'Number to open, ' : ''}something else to search for, |14X|03 to leave: `)).trim(); if (!a || /^x$/i.test(a)) return; const x = /^\d{1,3}$/.test(a) && all[a - 1]; if (!x) { q = a; break; }
      try { await ui.open(x.id, x.open); } catch (e) { ui.oops(e); } l.at('Search');
    }
  }
}
export default { guest: ['find'],
  name: 'Search', version: '2.1', kind: 'service', sort: 9, descr: 'Looks through posts, files, videos, music and members at once.', web: 'client.js', views: ['search'], rpc: { find }, terminal: search, init(a) { api = a; },
  config: { letters: [2, 'Fewest letters to search for', { min: 1, max: 10 }], most: [40, 'Most results of each kind', { min: 5, max: 200 }], per_minute: [30, 'Searches one member may make in a minute', { min: 1, max: 600 }] },
};
