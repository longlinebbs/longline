// The few pages that belong to the board itself. Every other page comes from a module.
import { h, go, head, toast } from './ui.js';
import { terminal } from './terminal.js';
import { assetOf, call, fileOf, has, linkFor, onModule, state, style } from './app.js';
import { admin } from './admin.js';
import { sound } from './sound.js';

export const menuList = items => h('ul', { class: 'bigmenu' }, items.map(m => h('li', {}, h('a', { href: linkFor(m), target: linkFor(m).startsWith('http') ? '_blank' : undefined, rel: 'noopener' }, h('kbd', {}, m.hotkey.toUpperCase()), h('span', { class: 'lbl' }, m.label), h('span', { class: 'desc' }, m.descr)))));
function submenu(c) { const m = state.menu.flatMap(x => [x, ...(x.items || [])]).find(x => String(x.id) === c.args[0]); if (!m) return go('#/'); c.show(head(m.label), h('p', { class: 'quiet' }, 'Press a letter, or choose one.'), menuList(m.items || [])); }
// Opens the terminal on this page, and hangs it up when the member leaves the page.
export function openTerminal(c, target) { const t = terminal({ go: target, speed: state.me.settings.speed ?? state.terminal?.speed ?? 0, fade: state.terminal?.fade, onspeed: v => call('account.settings', { speed: v }).catch(() => {}) }); c.cleanup(() => t.stop()); return t; }
async function game(c) {
  const m = state.mods.find(x => x.id === c.args[0]), text = c.args[1] === 'terminal'; if (m?.views.length && !text) return go('#/' + m.views[0]); const i = await call('module.info', { id: c.args[0] }); if (c.gone) return;
  if (i.play && !text) return (await import('./play.js')).play(c, i);
  if (i.web && !text) { // everything it needs is here before the last page goes
    const [x] = await Promise.all([import(fileOf(i, i.web)), i.style && style(fileOf(i, i.style))]); if (c.gone) return; const box = h('div', { class: 'modbox' }); c.show(head(i.name, i.terminal && has('terminal') && h('a', { class: 'btn', href: `#/module/${i.id}/terminal` }, 'Play in the terminal')), h('p', { class: 'quiet' }, i.descr), box); const stop = x.mount(box, { h, toast, sound, me: state.me, asset: f => assetOf(i, f), call: (fn, args) => call('module.call', { id: i.id, fn, args }), on: fn => c.cleanup(onModule(i.id, fn)) }); if (typeof stop === 'function') c.cleanup(stop); c.cleanup(() => sound.hush()); return; }
  if (!has('terminal')) return c.show(head(i.name), h('p', {}, 'This one needs the browser terminal, which is turned off on this board.')); const t = openTerminal(c, 'module:' + i.id); c.show(head(i.name, i.web && h('a', { class: 'btn', href: `#/module/${i.id}` }, 'Play in the browser')), h('p', { class: 'quiet' }, i.descr), t); t.focusKeys();
}
export const views = { menu: submenu, module: game, admin, missing: c => c.show(head('Nothing here'), h('p', {}, 'That address does not lead anywhere, or that part of the board is closed to you.'), h('a', { class: 'btn', href: '#/' }, 'Main menu')) };
