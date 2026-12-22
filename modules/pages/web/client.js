// Information pages in the browser.
import { h, prose, act, head, empty } from '/ui.js';
import { call } from '/app.js';
import { still } from '/terminal.js';

export const body = p => p.kind === 'ansi' ? still(p.body, p.title) : prose(p.body);
export const panel = (b, { redraw }) => h('section', { class: 'bulletin' }, h('h2', {}, b.title), body(b), h('button', { class: 'btn', onclick: () => act(() => call('pages.seen'), () => redraw('pages')) }, 'Got it'));
async function page(c) {
  if (!c.args[0]) { const l = await call('pages.list'); return c.show(head('Information'), l.length ? h('ul', { class: 'rows' }, l.map(p => h('li', {}, h('a', { class: 'grow', href: '#/page/' + p.slug }, h('b', {}, p.title || p.slug))))) : empty('There are no pages yet.')); }
  const p = await call('pages.get', { slug: c.args[0] }); c.show(head(p.title), body(p));
}

export const views = { page };
