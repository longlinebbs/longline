// The main menu page. Each module draws its own news.
import { h, $, ago, stamp, plural, person, inline } from '/ui.js';
import { call, on, state } from '/app.js';
import { client } from '/app.js';
import { menuList } from '/views.js';

async function home(c) {
  const d = await call('home.get'), left = []; for (const p of d.panels) { const m = await client(p.id); if (m?.panel) left.push([p.id, m.panel(p.data, { redraw: id => { left.splice(left.findIndex(x => x[0] === id), 1); draw(); } })]); } if (c.gone) return;
  // Up to three games, the ones that wait for this member first.
  const game = state.menu.find(m => m.target === 'menu' && /game/i.test(m.label)), P = d.playing || [], going = P.length ? h('section', {}, h('h2', {}, 'Continue playing'), h('ul', { class: 'rows' }, P.slice(0, 3).map(p => h('li', {}, h('a', { class: 'grow', href: p.to }, p.now ? h('b', {}, p.name) : p.name), h('span', { class: p.now ? '' : 'quiet' }, p.text)))), P.length > 3 && game ? h('p', {}, h('a', { href: '#/menu/' + game.id }, 'All games')) : null) : null;
  const draw = () => { const others = new Set(state.who.map(w => w.name).filter(n => n !== state.me.name)).size, top = left.filter(([id]) => id === 'pages').map(x => x[1]), rest = left.filter(([id]) => id !== 'pages').map(x => x[1]); c.show(
    h('header', { class: 'hello' }, h('h1', {}, d.calls > 1 ? `Welcome back, ${state.me.name}` : `Welcome, ${state.me.name}`), h('p', {}, d.prev_call ? ['Your last visit was ', stamp(d.prev_call), '.'] : '', ' ', others ? `${plural(others, 'other person is', 'other people are')} online.` : 'You have the board to yourself.'), d.greeting ? h('p', {}, inline(d.greeting)) : null),
    h('div', { class: 'phoneonly' }, menuList(state.menu)), top, h('div', { class: 'cols' }, h('div', {}, going, rest), d.callers.length ? h('section', { class: 'side' }, h('h2', {}, 'Recent visitors'), h('ul', { class: 'leaders' }, d.callers.map(u => h('li', {}, person(u.name), h('span', { class: 'dots' }), h('span', {}, ago(u.last_call)))))) : null)); };
  draw(); c.listen('who', draw);
}

export const views = { home };
