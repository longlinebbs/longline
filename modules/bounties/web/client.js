// Bounties in the browser.
import { h, head, empty, plural, person, stamp } from '/ui.js';
import { call, onModule } from '/app.js';

const left = t => { const n = Math.max(0, Math.ceil((t - Date.now()) / 36e5)); return n > 48 ? `${Math.floor(n / 24)} days left` : n > 1 ? `${n} hours left` : 'Under an hour left'; };
const card = (b, full) => h('article', { class: 'bounty' + (b.done ? ' over' : '') }, h('h3', {}, b.title), h('p', { class: 'quiet' }, [b.game, b.prize ? `${b.prize.toLocaleString()} credits to the winner` : null, b.done ? `ended ${stamp(b.ends)}` : left(b.ends)].filter(Boolean).join(', ')), b.note && (full || !b.done) ? h('p', {}, b.note) : null,
  b.done ? h('p', {}, b.winner ? ['Won by ', person(b.winner), ` with ${b.score.toLocaleString()} ${b.unit}.`] : 'Nobody played.') : [b.top.length ? h('ol', { class: 'leaders' }, b.top.map(x => h('li', {}, x.me ? h('b', {}, x.name) : person(x.name), h('span', { class: 'dots' }), h('span', {}, `${x.n.toLocaleString()} ${b.unit}`)))) : h('p', { class: 'quiet' }, 'Nobody is on the board yet. The first to play leads.'),
    b.guest ? h('p', { class: 'quiet' }, b.mine ? `You have ${b.mine.toLocaleString()} ${b.unit}. Create an account to be in the running, and they come with you.` : 'Guests can play. Create an account to be in the running.') : b.mine && !b.top.some(x => x.me) ? h('p', { class: 'quiet' }, `You have ${b.mine.toLocaleString()} ${b.unit}.`) : null, b.open ? h('a', { class: 'btn primary', href: '#/module/' + b.module }, `Play ${b.game}`) : null]);
export const panel = bs => h('section', { class: 'bounties' }, h('h2', {}, bs.filter(b => !b.done).length > 1 ? 'Bounties' : 'Bounty'), bs.map(b => card(b)));
async function bounties(c) { const draw = async () => { const l = await call('bounties.list'); if (!c.gone) c.show(head('Bounties'), h('p', { class: 'quiet' }, 'Whoever earns the most before time runs out takes the prize. Everyone starts from nothing when a bounty opens.'), l.length ? l.map(b => card(b, true)) : empty('No bounties right now.')); }; await draw(); c.cleanup(onModule('bounties', () => !c.gone && draw())); }
export const views = { bounties };
