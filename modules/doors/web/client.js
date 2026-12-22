// Doors in the browser: each one opens in the terminal.
import { h, head, empty } from '/ui.js';
import { call, has, on } from '/app.js';
import { openTerminal } from '/views.js';

async function doors(c) { const l = await call('doors.list'); c.show(head('Doors'), l.length ? h('ul', { class: 'rows' }, l.map(d => h('li', {}, h('a', { class: 'grow', href: '#/door/' + d.id }, h('b', {}, d.name))))) : empty('There are no doors open to you.')); }
async function door(c) { const d = await call('doors.info', { id: c.args[0] }); if (c.gone) return; if (!has('terminal')) return c.show(head(d.name), h('p', {}, 'Doors need the browser terminal, which is turned off on this board.')); const t = openTerminal(c, 'door:' + d.id); c.show(head(d.name), t); t.focusKeys(); }

export const views = { door, doors };
