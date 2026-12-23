// The call: a screen that pretends to telephone the board. The board has answered long before; all of this is for show, and Skip ends it at once.
import { h } from '/ui.js';
import { callScene, icon } from './icons.js';
import { calm, picture } from './look.js';
import { hush, play, timing } from './sounds.js';

export const SPEEDS = { instant: 'None. Open at once', classic: 'Classic', 2400: '2400 baud', 14400: '14400 baud', 33600: '33600 baud', 56000: '56000 baud' };
// d: { name, me, number, welcome, art, speed, look, off() when "Show this each time" is unticked }. Resolves when it is over.
export function dialing(area, d) {
  return new Promise(done => {
    const number = d.number || '555-0142', still = calm(d.look), t = timing(number, d.speed), cps = d.speed === 'classic' ? 1440 : d.speed / 10, print = d.welcome ? Math.min(6000, d.welcome.length / cps * 1000) : 0, total = still ? d.welcome ? 2600 : 900 : t.end * 1000 + (d.welcome ? print + 1500 : d.speed === 'classic' ? 100 : 700); let over = false, raf = 0, art = null;
    const pic = h('canvas', { class: 'ld-call', role: 'img', 'aria-label': `A call travelling along telephone wires from a house to ${d.name}` }), say = h('p', { class: 'ld-saying', role: 'status' }), text = h('pre', { class: 'ld-told', hidden: !d.welcome }, h('span', {}), h('i', {})), again = h('input', { type: 'checkbox', checked: true, onchange: () => d.off(!again.checked) });
    const end = () => { if (over) return; over = true; cancelAnimationFrame(raf); clearTimeout(stop); hush(); el.remove(); done(); }, skip = h('button', { class: 'btn primary', type: 'button', onclick: end }, 'Skip');
    if (d.art) { art = h('img', { class: 'ld-call', src: d.art, alt: '' }); art.onerror = () => art.replaceWith(pic); }
    const el = h('section', { class: 'ld-win on ld-dial', role: 'group', 'aria-label': `Calling ${d.name}` }, h('header', { class: 'ld-title' }, h('span', { class: 'ld-pic' }, icon('desktop', .67)), h('h2', {}, `Calling ${d.name}`)), h('div', { class: 'ld-body' }, art || pic, say, text, h('div', { class: 'ld-foot' }, h('label', { class: 'check' }, again, h('span', {}, 'Show this each time')), skip))); area.append(el); skip.focus();
    if (d.welcome) text.setAttribute('aria-label', d.welcome); const joined = d.speed === 'classic' ? '' : `CONNECT ${d.speed}. `, STEPS = [[0, `Dialing ${number}…`], [t.hand, 'The modems are talking…'], [t.end - (d.speed === 'classic' ? .9 : 0), `${joined}Signing on as ${d.me}…`]], began = performance.now(); if (!still) play('dial', 0, null, { number, speed: d.speed });
    const draw = now => { const s = (now - began) / 1000, p = Math.min(1, (now - began) / total); if (!art?.isConnected) callScene(pic, still ? 1 : s < t.hand ? s / t.hand * .12 : Math.min(1, .12 + (s - t.hand) / (t.end - t.hand) * .9), s); const line = still ? STEPS[2][1] : STEPS.filter(x => s >= x[0]).at(-1)?.[1] || STEPS[0][1]; if (say.textContent !== line) say.textContent = line; if (d.welcome) text.firstChild.textContent = d.welcome.slice(0, still ? undefined : Math.max(0, Math.floor((s - t.end) * 1000 / Math.max(1, print) * d.welcome.length))); if (p >= 1) return end(); raf = requestAnimationFrame(draw); };
    const stop = setTimeout(end, total + 400); draw(began); // a page in the background draws nothing, and still gets there
  });
}
