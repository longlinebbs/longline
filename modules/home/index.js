// The main menu page: a greeting, and whatever the other modules have to show.
import { all } from '../../lib/db.js';
import { ask, playing } from '../../lib/modules.js';
let api;
export default { guest: true,
  name: 'Main menu', version: '2.0', kind: 'service', required: true, sort: -1, descr: 'The page members see first. Other modules add their news to it.', web: 'client.js', views: ['home'],
  config: { greeting: ['', 'A line of your own under the greeting'], items: [8, 'Most things to list under each heading', { min: 1, max: 50 }], callers: [8, 'Recent visitors to show', { max: 50, hint: '0 hides the list.' }] },
  init(a) { api = a; },
  rpc: { get(l) { l.at('Main menu'); const n = api.cfg('callers'); return { prev_call: l.user.prev_call || 0, calls: l.user.calls, greeting: api.cfg('greeting'), panels: ask(l, 'home', api.cfg('items')).map(([m, data]) => ({ id: m.id, data })), playing: playing(l), callers: n ? all(`SELECT name,last_call,settings FROM users WHERE last_call>0 AND status<>'guest' ORDER BY last_call DESC LIMIT ?`, n + 20).filter(c => !JSON.parse(c.settings).hidden).slice(0, n).map(c => ({ name: c.name, last_call: c.last_call })) : [] }; } },
  greet: () => api.cfg('greeting') ? '|07' + api.cfg('greeting').replace(/\|/g, '/') : null,
};
