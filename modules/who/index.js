// Who is on: every line, right now.
import { MOODS, board, online, whoChanged } from '../../lib/core.js';
import { pad, safe } from '../../lib/term/ui.js';
let api;
// The line board is drawn by the core, so it is told what to show.
const apply = () => { board.doing = api.cfg('doing'); board.idle = api.cfg('idle'); whoChanged(); };
async function who(l, t) { t.say(); t.rule('Who is online'); t.say(`|03${pad('No.', 6)}${pad('Member', 25)}${pad('Doing', 34)}Idle`); await t.page(online(l.user).map(x => `|14${pad(x.num, 6)}|15${pad(safe(x.name), 25)}|07${pad(safe(x.where) + (x.away ? ` (${MOODS[x.mood] || 'away'})` : ''), 34)}|08${api.cfg('idle') || l.can('OPERATOR') ? Math.floor(x.idle / 60000) + 'm' : ''}`)); t.say(); }
export default { guest: ['list'],
  name: 'Who is online', version: '2.0', kind: 'service', sort: 8, descr: 'Everyone who is here, and what they are doing.', web: 'client.js', views: ['who'], rpc: { list: l => ({ rows: online(l.user), idle: api.cfg('idle') || l.can('OPERATOR') }) }, terminal: who,
  config: { doing: [true, 'Show what members are doing', { hint: 'Operators always see it. This covers the names under the board\'s name too.' }], idle: [true, 'Show how long members have been idle', { hint: 'Operators always see it.' }] },
  init(a) { api = a; apply(); }, changed: () => apply(), slash: async (l, s, t) => /^\/who$/i.test(s) && (await who(l, t), true),
};
