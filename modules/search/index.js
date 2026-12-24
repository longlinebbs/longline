// Search: asks every module that can be searched.
import { limit, need, str } from '../../lib/core.js';
import { ask } from '../../lib/modules.js';
import { safe } from '../../lib/term/ui.js';
let api;
function find(l, { q }) { l.at('Search'); limit('search:' + l.user.id, api.cfg('per_minute'), 60000); q = str(q, 100); need(q.length >= api.cfg('letters'), `Type at least ${api.cfg('letters')} letters.`); return Object.fromEntries(ask(l, 'search', q).map(([m, rows]) => [m.id, rows.slice(0, api.cfg('most'))])); }
async function search(l, t) {
  const q = (await t.line('|03Search for: ')).trim(); if (!q) return; const r = find(l, { q }), out = [], add = (title, rows, fn) => { if (rows?.length) out.push('|11' + title, ...rows.slice(0, 20).flatMap(fn)); };
  add('Posts', r.forums, p => [`|15${safe(p.subject)} |08in ${safe(p.name)} by ${safe(p.who)}`, `|07  ${safe(p.snip).replace(/\n/g, ' ').slice(0, 74)}`]); add('Files', r.libs, f => `|15${safe(f.name)} |08in ${safe(f.where)}`); add('Videos', r.videos, v => `|15${safe(v.title)} |08from ${safe(v.who)}`); add('Music', r.music, s => `|15${safe(s.title)} |08${s.artist ? `by ${safe(s.artist)}, ` : ''}from ${safe(s.who)}`); add('Members', r.registry, c => `|15${safe(c.name)}`);
  if (!out.length) out.push('|07Nothing matches.'); await t.page(out); await t.pause();
}
export default { guest: ['find'],
  name: 'Search', version: '2.0', kind: 'service', sort: 9, descr: 'Looks through posts, files, videos, music and members at once.', web: 'client.js', views: ['search'], rpc: { find }, terminal: search, init(a) { api = a; },
  config: { letters: [2, 'Fewest letters to search for', { min: 1, max: 10 }], most: [40, 'Most results of each kind', { min: 5, max: 200 }], per_minute: [30, 'Searches one member may make in a minute', { min: 1, max: 600 }] },
};
