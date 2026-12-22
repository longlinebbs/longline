// The casino's front door: chips, room tabs, who is here, table talk. Each room draws itself.
import { bingo } from './bingo.js';
import { roulette } from './roulette.js';
import { blackjack } from './blackjack.js';
import { poker } from './poker.js';
import { dice } from './dice.js';
import { slots } from './slots.js';

const ROOMS = { bingo: ['Bingo hall', bingo], slots: ['Slots', slots], poker: ['Poker', poker], dice: ['Craps', dice], roulette: ['Roulette', roulette], blackjack: ['Blackjack', blackjack] };
export const fmt = n => Number(n).toLocaleString();
const keep = { get(k, d) { try { return localStorage.getItem('casino.' + k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('casino.' + k, v); } catch { /* private window */ } } };

export function mount(root, host) {
  const { h } = host, sound = host.sound || { on: false, play() {}, hush() {}, toggle: () => null }; let room = '', view = null, d = null, gone = false, deadline = 0, span = 0;
  const call = async (fn, args) => { try { const r = await host.call(fn, args); if (r?.room && r.room === room) apply(r); return r; } catch (e) { if (!gone) host.toast(e.message, 'bad'); return null; } };
  const chips = h('b', {}, '0'), stake = h('button', { class: 'btn', hidden: true, onclick: async () => { const r = await call('stake'); if (r) { d.me = r; purse(); sound.play('chips'); host.toast(`The cashier gives you ${fmt(r.chips)} chips.`); } } }, 'Ask the cashier for chips'), tabs = h('nav', { class: 'cs-tabs', 'aria-label': 'Rooms' }), stage = h('div', { class: 'cs-stage' }), here = h('ul', { class: 'cs-here' }), hereN = h('h2'), log = h('ol', { class: 'cs-log', 'aria-label': 'Table talk', 'aria-live': 'polite' }), top = h('ol', { class: 'rows cs-top' });
  const said = h('input', { 'aria-label': 'Say something to the room', placeholder: 'Talk to the room', maxlength: 200, autocomplete: 'off' }), form = h('form', { class: 'row cs-say', onsubmit: e => { e.preventDefault(); const t = said.value.trim(); said.value = ''; if (t) call('say', { text: t }); } }, said, h('button', { class: 'btn' }, 'Say'));
  root.replaceChildren(h('div', { class: 'cs' }, h('div', { class: 'cs-bar' }, tabs, h('p', { class: 'cs-purse', 'aria-live': 'off' }, h('i', { class: 'cs-chip v500', 'aria-hidden': 'true' }), chips, ' chips'), sound.toggle(h), stake), h('div', { class: 'cs-body' }, stage, h('aside', { class: 'cs-side' }, h('section', {}, hereN, here), h('section', {}, h('h2', {}, 'Table talk'), log, form), h('section', {}, h('h2', {}, 'Biggest stacks'), top)))));
  const talk = m => { const low = log.scrollHeight - log.scrollTop - log.clientHeight < 60; log.append(h('li', {}, h('b', {}, m.name), ' ', m.text)); while (log.children.length > 40) log.firstChild.remove(); if (low) log.scrollTop = log.scrollHeight; };
  let shown = null; function purse() { const n = d.me.chips; if (shown !== null && n !== shown) { const el = chips.parentNode; el.classList.remove('up', 'down'); void el.offsetWidth; el.classList.add(n > shown ? 'up' : 'down'); if (n < shown) sound.play('chip'); } shown = n; chips.textContent = fmt(n); stake.hidden = d.me.stake === null; stake.disabled = d.me.stake > 0; stake.textContent = d.me.stake > 0 ? `Cashier back in ${Math.ceil(d.me.stake / 60000)} min` : 'Ask the cashier for chips'; }
  function drawTabs() { tabs.replaceChildren(...Object.entries(ROOMS).filter(([k]) => !d || k in d.counts).map(([k, [n]]) => h('button', { 'aria-current': k === room ? 'true' : undefined, onclick: () => k !== room && enter(k) }, n, d?.counts[k] ? h('span', {}, d.counts[k]) : null))); }
  function apply(x) { const old = d; d = { ...d, ...x }; deadline = performance.now() + x.s.left; span = x.s.length; purse(); if (JSON.stringify(old?.counts) !== JSON.stringify(x.counts) || old?.room !== x.room) drawTabs(); hereN.textContent = x.here.length === 1 ? 'Just you here' : `${x.here.length} people here`; here.replaceChildren(...x.here.map(n => h('li', {}, n))); view.update(x.s, d); if (old?.s?.phase !== x.s.phase && ['done', 'open'].includes(x.s.phase)) leaders(); }
  const leaders = async () => { const t = await host.call('top').catch(() => null); if (t && !gone) top.replaceChildren(...t.map(p => h('li', {}, h('span', { class: 'grow' }, p.name), h('span', { class: 'num' }, fmt(p.chips))))); };
  async function enter(k) {
    const r = await host.call('enter', { room: k }).catch(e => { if (!gone) host.toast(e.message, 'bad'); }); if (!r || gone) return; k = r.room; view?.stop?.(); sound.hush(); room = k; keep.set('room', k); d = null; stage.replaceChildren(); stage.dataset.room = k; view = ROOMS[k][1]({ h, call, sound, toast: host.toast, me: host.me, keep, stage, left: () => Math.max(0, deadline - performance.now()), span: () => span }); log.replaceChildren(); apply(r); r.talk.forEach(talk); log.scrollTop = log.scrollHeight; if (r.hello) host.toast(r.hello); leaders();
  }
  host.on(x => { if (gone || x.room !== room) return; if (x.say) talk(x.say); else if (x.s) apply(x); });
  let ticked = 0; const clock = setInterval(() => { const l = Math.max(0, deadline - performance.now()), sec = Math.ceil(l / 1000); if (sec !== ticked) { ticked = sec; if (sec > 0 && sec <= 5 && view?.urgent?.()) sound.play('tick'); } for (const e of stage.querySelectorAll('[data-secs]')) e.textContent = Math.ceil(l / 1000); for (const e of stage.querySelectorAll('[data-fill]')) e.style.width = span ? `${l / span * 100}%` : '0'; }, 100);
  const first = keep.get('room', 'bingo'); enter(Object.hasOwn(ROOMS, first) ? first : 'bingo');
  return () => { gone = true; clearInterval(clock); view?.stop?.(); host.call('enter', { room: '' }).catch(() => {}); };
}
// Shared by the tables that take bets: a rack of chips to bet with.
export const DENOMS = [5, 25, 100, 500];
export function rack(h, keep, onpick) { let v = Number(keep.get('chip', 25)); if (!DENOMS.includes(v)) v = 25; const el = h('div', { class: 'cs-rack', role: 'radiogroup', 'aria-label': 'Chip to bet with' }); const draw = () => el.replaceChildren(...DENOMS.map(n => h('button', { class: `cs-chip v${n}`, role: 'radio', 'aria-checked': String(n === v), 'aria-label': `${n} chips`, onclick: () => { v = n; keep.set('chip', n); draw(); onpick?.(n); } }, h('span', {}, n)))); draw(); return { el, get value() { return v; } }; }
export const INK = ['#6a4fb0', '#1f7fa8', '#b5176e', '#b8651b', '#3c7d3f', '#8a2f2f'];
// Everyone's chips on one spot: yours on top with the amount, others in their own colours.
export function piles(h, el, bets, k) { const on = bets.map((p, i) => [p, i]).filter(([p]) => p.spots[k]).sort((a, z) => a[0].me - z[0].me); el.querySelector('.rl-pile').replaceChildren(...on.slice(-4).map(([p, i]) => h('b', { class: p.me ? 'mine' : '', style: { '--k': p.me ? '#ffdf8a' : INK[i % INK.length] }, title: `${p.name}: ${p.spots[k]}` }, p.me ? p.spots[k] : ''))); }
export const timer = h => h('div', { class: 'cs-timer', 'aria-hidden': 'true' }, h('i', { 'data-fill': '' }));
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
