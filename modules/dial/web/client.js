// Other boards in the browser: the list, and each one in the terminal.
import { h, head, empty, crumb } from '/ui.js';
import { call, guest, has, joinHint } from '/app.js';
import { openTerminal } from '/views.js';

async function dial(c) {
  if (c.args[0]) return visit(c, c.args[0]); const l = await call('dial.list');
  c.show(head('Other boards'), h('p', { class: 'quiet' }, 'Other bulletin boards that you can visit from here. Each has its own members and its own rules.'), joinHint('to visit them'), l.length ? h('ul', { class: 'rows' }, l.map(b => h('li', {}, h('div', { class: 'grow' }, h('b', {}, b.name), b.descr ? h('p', {}, b.descr) : null, h('small', {}, b.port === 23 ? b.host : `${b.host}, port ${b.port}`, b.down ? '. It did not answer the last time.' : '')), guest() || !has('terminal') ? null : h('a', { class: 'btn', href: '#/dial/' + b.id }, 'Visit')))) : empty('There are no other boards on the list yet.'));
}
async function visit(c, id) {
  const b = await call('dial.get', { id: +id }); if (c.gone) return; if (!has('terminal')) return c.show(crumb('#/dial', 'Other boards'), head(b.name), h('p', {}, 'Other boards need the browser terminal, which is turned off on this board.'));
  const t = openTerminal(c, 'dial:' + b.id); c.show(crumb('#/dial', 'Other boards'), head(b.name), t); t.focusKeys();
}
export const views = { dial };
