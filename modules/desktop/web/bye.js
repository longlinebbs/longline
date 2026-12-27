// What a member did on this visit, counted here in this tab and nowhere else, and shown when they sign off. It counts; it does not remember what was said.
import { h, plural } from '/ui.js';
import { exit, on, state } from '/app.js';

const COUNT = { 'mail.send': 'letters', 'forums.start': 'posts', 'forums.reply': 'posts', 'chat.say': 'lines', 'chat.whisper': 'messages' }, key = () => 'longline-visit:' + state.me?.id;
const read = () => { try { return JSON.parse(sessionStorage.getItem(key())) || null; } catch { return null; } }, write = v => { try { sessionStorage.setItem(key(), JSON.stringify(v)); } catch { /* a private window */ } };
const fresh = () => ({ at: Date.now(), n: {}, games: [] }); let mine = null;
const add = fn => { if (!state.me) return; mine = read() || mine || fresh(); fn(mine); write(mine); };
let on_ = false; export function begin() { add(() => {}); if (on_) return; on_ = true; on('called', m => COUNT[m] && add(v => { v.n[COUNT[m]] = (v.n[COUNT[m]] || 0) + 1; })); }
export const visited = name => add(v => { if (!v.games.includes(name)) v.games.push(name); });
const lasted = ms => { const m = Math.round(ms / 60000), hr = Math.floor(m / 60), r = m % 60; return m < 1 ? 'less than a minute' : [hr && plural(hr, 'hour'), r && plural(r, 'minute')].filter(Boolean).join(' and '); };
const and = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`;
// Everything is worked out before the board is told, so nothing here can hold up signing off.
export function goodbye({ name, bye, logo, again }) {
  const v = read() || mine || fresh(), who = state.me.name, n = v.n, did = [n.letters && plural(n.letters, 'letter') + ' sent', n.posts && plural(n.posts, 'post') + ' in the forums', n.lines && plural(n.lines, 'line') + ' said in Chat', n.messages && plural(n.messages, 'private message') + ' sent'].filter(Boolean), gone = new Date(); try { sessionStorage.removeItem(key()); } catch { /* as above */ } mine = null;
  const tick = h('input', { type: 'checkbox', checked: true, onchange: () => again(tick.checked) });
  return () => h('main', { class: 'gate ld-bye' }, logo ? h('img', { src: logo, alt: '' }) : null, h('h1', {}, `Goodbye, ${who}`), h('p', {}, bye || `You have signed off from ${name}.`), h('dl', {}, h('dt', {}, 'On for'), h('dd', {}, lasted(gone - v.at)), did.length ? [h('dt', {}, 'You'), h('dd', {}, did.map(x => h('div', {}, x)))] : null, v.games.length ? [h('dt', {}, 'Games'), h('dd', {}, and(v.games.slice(0, 8)))] : null), h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', autofocus: true, onclick: () => location.reload() }, 'Sign in again'), exit ? h('button', { class: 'btn', type: 'button', onclick: exit }, 'Exit') : null), h('label', { class: 'check' }, tick, h('span', {}, 'Show this summary when I sign off')));
}
