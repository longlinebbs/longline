// Who is on, in the browser.
import { h, $, clock, person, head } from '/ui.js';
import { call, callerMenu, on, state, moodText } from '/app.js';

async function who(c) { let idle = (await call('who.list')).idle; const draw = () => c.show(head('Who is online'), h('table', { class: 'grid' }, h('thead', {}, h('tr', {}, ['No.', 'Member', 'Doing', 'By', 'Since', ...(idle ? ['Idle'] : [])].map(x => h('th', { scope: 'col' }, x)))), h('tbody', {}, state.who.map(w => h('tr', {}, h('td', { class: 'num' }, w.num), h('td', {}, w.name === state.me.name ? person(w.name) : h('button', { class: 'link', onclick: () => callerMenu(w) }, w.name)), h('td', {}, w.where, w.away ? h('span', { class: 'quiet' }, ` (${moodText(w)})`) : ''), h('td', {}, { web: 'browser', telnet: 'Telnet', terminal: 'terminal' }[w.kind]), h('td', {}, clock(w.since)), idle ? h('td', { class: 'num' }, `${Math.floor(w.idle / 60000)} min`) : null))))); draw(); c.listen('who', draw); }

export const views = { who };
