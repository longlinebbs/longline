// The main menu page. Each module draws its own news.
import { h, $, ago, stamp, plural, person, inline } from '/ui.js';
import { call, on, state } from '/app.js';
import { client } from '/app.js';
import { menuList } from '/views.js';

async function home(c) {
  const d = await call('home.get'), left = []; for (const p of d.panels) { const m = await client(p.id); if (m?.panel) left.push([p.id, m.panel(p.data, { redraw: id => { left.splice(left.findIndex(x => x[0] === id), 1); draw(); } })]); } if (c.gone) return;
  const draw = () => { const others = new Set(state.who.map(w => w.name).filter(n => n !== state.me.name)).size, top = left.filter(([id]) => id === 'pages').map(x => x[1]), rest = left.filter(([id]) => id !== 'pages').map(x => x[1]); c.show(
    h('header', { class: 'hello' }, h('h1', {}, d.calls > 1 ? `Welcome back, ${state.me.name}` : `Welcome, ${state.me.name}`), h('p', {}, d.prev_call ? ['Your last visit was ', stamp(d.prev_call), '.'] : '', ' ', others ? `${plural(others, 'other person is', 'other people are')} online.` : 'You have the board to yourself.'), d.greeting ? h('p', {}, inline(d.greeting)) : null),
    h('div', { class: 'phoneonly' }, menuList(state.menu)), top, h('div', { class: 'cols' }, h('div', {}, rest), d.callers.length ? h('section', { class: 'side' }, h('h2', {}, 'Recent visitors'), h('ul', { class: 'leaders' }, d.callers.map(u => h('li', {}, person(u.name), h('span', { class: 'dots' }), h('span', {}, ago(u.last_call)))))) : null)); };
  draw(); c.listen('who', draw);
}

export const views = { home };
