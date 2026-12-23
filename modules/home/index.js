// The main menu page: a greeting, and whatever the other modules have to show.
import { all } from '../../lib/db.js';
import { ask } from '../../lib/modules.js';
let api;
// What each game says this member has going. One that waits for them comes first.
const playing = l => ask(l, 'playing').filter(([, p]) => p && typeof p.text === 'string').map(([m, p]) => ({ id: m.id, name: m.name, text: p.text.slice(0, 60), to: typeof p.to === 'string' ? '#/' + p.to.replace(/^#?\/?/, '') : m.views[0] ? '#/' + m.views[0] : '#/module/' + m.id, now: p.now === true })).sort((a, b) => b.now - a.now).slice(0, 8);
export default { guest: true,
  name: 'Main menu', version: '2.0', kind: 'service', required: true, sort: -1, descr: 'The page members see first. Other modules add their news to it.', web: 'client.js', views: ['home'],
  config: { greeting: ['', 'A line of your own under the greeting'], items: [8, 'Most things to list under each heading', { min: 1, max: 50 }], callers: [8, 'Recent visitors to show', { max: 50, hint: '0 hides the list.' }] },
  init(a) { api = a; },
  rpc: { get(l) { l.at('Main menu'); const n = api.cfg('callers'); return { prev_call: l.user.prev_call || 0, calls: l.user.calls, greeting: api.cfg('greeting'), panels: ask(l, 'home', api.cfg('items')).map(([m, data]) => ({ id: m.id, data })), playing: playing(l), callers: n ? all(`SELECT name,last_call,settings FROM users WHERE last_call>0 AND status<>'guest' ORDER BY last_call DESC LIMIT ?`, n + 20).filter(c => !JSON.parse(c.settings).hidden).slice(0, n).map(c => ({ name: c.name, last_call: c.last_call })) : [] }; } },
  greet: () => api.cfg('greeting') ? '|07' + api.cfg('greeting').replace(/\|/g, '/') : null,
};
