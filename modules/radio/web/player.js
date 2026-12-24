// The receiver. It goes on playing while somebody looks at other pages of the board. Nothing sounds before a listener has pressed Listen.
// Every piece of sound says when it is to be heard, on the clock of the board. The receiver is a few seconds behind that clock, so that there is always something in hand.
import { h, toast } from '/ui.js';
import { call as ask, onModule } from '/app.js';
import { RATE, read } from './wave.js';
import { onAir } from './words.js';
export const call = (fn, args = {}) => ask('module.call', { id: 'radio', fn, args }), ears = new Set();
export const radio = { on: false, busy: false, ch: 0, info: null, station: null, loud: .8 }; try { const v = Number(localStorage.getItem('radio-loud')); if (v > 0 && v <= 1) radio.loud = v; } catch { /* a private window */ }
let ctx = null, gain = null, meter = null, B = 0, edge = 0, lag = 7000, list = [], rings = {}, spot = null, turn = 0, tick = 0, pulse = 0, off = 0, dry = 0, playing = []; const say = () => { for (const f of ears) f(radio); bar(); }, clock = () => performance.now() + off, head = () => (ctx.currentTime - B) * 1000, at = t => t / 1000 + B, pad = (n, k) => String(n).padStart(k, '0');
async function tune() {
  const me = turn, a = performance.now(), d = await call('tune', { ch: radio.ch }); if (me !== turn) return; const b = performance.now(), o = d.now - (a + b) / 2; if (!off || b - a < 400) off = off && Math.abs(o - off) < 150 ? off + (o - off) * .2 : o; radio.info = d; radio.station = d.station; rings = d.rings; list = radio.ch ? [{ n: d.rings[radio.ch]?.n || 0, ch: radio.ch, start: 0, end: 0 }] : [...d.list].sort((x, y) => x.start - y.start);
  // Something was cut short, for a live program say. What is in hand of it already stops there.
  for (const p of playing) { const i = list.find(x => x.n === p.n && x.ch === p.ch); if (i?.end && i.end < p.to - 5) { p.to = i.end; try { p.src.stop(Math.max(0, at(i.end))); } catch { /* it is over */ } edge = Math.min(edge, i.end); spot = null; } } say();
}
const stopAll = () => { for (const p of playing) try { p.src.stop(); } catch { /* it is over */ } playing = []; };
const align = () => { B = ctx.currentTime - (clock() - lag) / 1000; }, fall = () => { stopAll(); align(); edge = clock() - lag; spot = null; };
async function piece(ch, n, k) { const r = await fetch(`/onair/${ch}${pad(n, 7)}${pad(k, 5)}`, { cache: 'no-store' }); if (!r.ok) throw new Error('The sound did not arrive.'); const b = await r.arrayBuffer(), len = new DataView(b).getUint16(0); return { ...JSON.parse(new TextDecoder().decode(new Uint8Array(b, 2, len))), data: b.slice(2 + len) }; }
async function sound(p) { if (p.code === 'a') { const f = read(new Uint8Array(p.data)), b = ctx.createBuffer(1, f.length, RATE); b.copyToChannel(f, 0); return { b, from: 0 }; } const b = await ctx.decodeAudioData(p.data); return { b, from: Math.max(0, b.duration - p.ms / 1000) }; } // what leads up to a piece is at its front, and is not heard
async function fill() {
  const me = turn; if (fill.busy) return; fill.busy = true; try {
    if (head() > edge + 300) { if (edge && playing.length) { dry++; if (dry > 2 && lag < 16000) { lag += 3000; dry = 0; } } const t = clock() - lag; if (Math.abs(head() - t) > 1500 || dry) align(); edge = Math.max(edge, clock() - lag); spot = null; }
    while (me === turn && edge < clock() - lag + 11000) {
      const item = list.findLast(x => x.start <= edge + 2 && (!x.end || x.end > edge + 2)); if (!item) { const next = list.find(x => x.start > edge); if (!next) return; edge = next.start; spot = null; align(); continue; } if (item.ch && !rings[item.ch]) return;
      if (!spot || spot.n !== item.n || spot.ch !== item.ch) { const r = item.ch && rings[item.ch], first = r && r.l.find(([, a, m]) => a + m > edge + 5); if (item.ch && !first) return; if (item.ch && radio.ch && r.n !== item.n) item.n = r.n; spot = { n: item.n, ch: item.ch, of: item.ch ? r.n : item.n, k: item.ch ? first[0] : Math.floor((edge - (item.zero ?? item.start)) / 3000), tries: 0 }; }
      const p = await piece(spot.ch, spot.of, spot.k); if (me !== turn) return; if (p.wait) return; if (p.gone || p.over) { if (p.over && item.end) { edge = item.end; spot = null; continue; } spot = null; if (p.gone) { edge = Math.max(edge, clock() - lag); await tune(); } return; }
      if (p.at + p.ms <= edge + 1) { spot.k++; continue; } if (p.at > edge + 20 && !spot.ch && spot.k > 0 && spot.tries++ < 5) { spot.k--; continue; } const s = await sound(p); if (me !== turn) return; const end = Math.min(p.at + p.ms, item.end || Infinity), src = ctx.createBufferSource(); src.buffer = s.b; src.connect(gain); const skip = Math.max(0, edge - p.at, head() + 20 - p.at) / 1000, len = (end - p.at) / 1000 - skip; spot.k++; if (len > .01) { src.start(Math.max(0, at(p.at) + skip), s.from + skip, len); const x = { src, n: item.n, ch: item.ch, to: end }; playing.push(x); src.onended = () => { playing = playing.filter(y => y !== x); }; if (radio.busy) { radio.busy = false; say(); } } edge = Math.max(edge, end);
    }
  } catch (e) { if (me === turn && e.name === 'EncodingError') { spot && spot.k++; edge += 3000; } } finally { fill.busy = false; }
}
export async function start(ch = 0) {
  turn++; const me = turn; radio.on = true; radio.busy = true; radio.ch = ch; radio.station = null; try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* only some phones have it */ }
  if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); gain = ctx.createGain(); meter = ctx.createAnalyser(); meter.fftSize = 256; meter.smoothingTimeConstant = .75; gain.connect(meter).connect(ctx.destination); } gain.gain.value = radio.loud ** 2; stopAll(); list = []; rings = {}; say(); ctx.resume();
  try { await tune(); } catch (e) { if (me === turn) { stop(); toast(e.message, 'bad'); } return; } if (me !== turn) return; dry = 0; fall(); fill(); clearInterval(tick); clearInterval(pulse); tick = setInterval(() => { if (ctx.state === 'suspended') ctx.resume(); fill(); bar(); }, 400); pulse = setInterval(() => tune().catch(() => {}), 8000);
}
export function stop() { turn++; radio.on = radio.busy = false; clearInterval(tick); clearInterval(pulse); stopAll(); fill.busy = false; ctx?.suspend(); say(); call('leave').catch(() => {}); }
export function volume(v) { radio.loud = v; if (gain) gain.gain.setTargetAtTime(v ** 2, ctx.currentTime, .03); try { localStorage.setItem('radio-loud', String(v)); } catch { /* a private window */ } }
const bins = new Uint8Array(128); export const levels = () => { if (!radio.on || !meter) return null; meter.getByteFrequencyData(bins); return bins; };
onModule('radio', d => { if (radio.on && d.news) tune().then(fill).catch(() => {}); });
// What a listener hears now is a few seconds old, so what it is called is as well.
export const heard = () => { const i = radio.info; return !i ? '' : radio.ch ? `${i.station?.name || ''}${radio.station?.title ? `: ${radio.station.title}` : ''}` : onAir(i.on); };
// A small bar for as long as it plays, except on the station's own page. It has a place of its own and lies on top of nothing: on the desktop between the windows and Notices, on a small desktop above the buttons, and elsewhere under the page.
// The pages there do not have the station's own styles, so it brings its few along.
const BAR = { display: 'flex', 'align-items': 'center', gap: '.75rem', 'min-width': 0, background: '#3a230f', color: '#ffd9a0' }, PLACES = { desk: { flex: '0 1 17rem', padding: '0 0 0 .5rem', height: '26px', 'font-size': '13px' }, row: { flex: 'none', padding: '.25rem .25rem .25rem .75rem' }, page: { 'grid-column': '1 / -1', 'grid-row': 20, padding: '.375rem .375rem .375rem 1.25rem' } }; let strip = null, where = '';
function place() { const root = document.querySelector('.ld-root'), under = root?.querySelector('.ld-under'); if (under) return root.classList.contains('compact') ? ['row', root, under] : ['desk', under, under.querySelector('.ld-noteb')?.closest('.ld-under > *') || null]; const shell = document.querySelector('.shell'); return shell ? ['page', shell, null] : null; }
function bar() {
  const at = radio.on && !/^#\/radio(\/|$)/.test(location.hash) && place(); if (!at) { strip?.remove(); strip = null; return; } const [k, home, before] = at, text = heard() || 'Longline Radio'; if (strip && k !== where) { strip.remove(); strip = null; }
  if (!strip) { where = k; strip = h('aside', { class: 'rd-strip', 'aria-label': 'Longline Radio', style: { ...BAR, ...PLACES[k] } }, h('a', { href: '#/radio', style: { flex: k === 'page' ? '0 1 auto' : 1, color: 'inherit', 'min-width': 0, overflow: 'hidden', 'text-overflow': 'ellipsis', 'white-space': 'nowrap' } }), h('button', { type: 'button', onclick: stop, style: { flex: 'none', 'min-height': k === 'desk' ? '26px' : '2.25rem', padding: k === 'desk' ? '0 .625rem' : '0 .875rem', border: 0, 'border-radius': k === 'desk' ? 0 : '5px', background: '#ffd9a0', color: '#1d130b', font: 'inherit', 'font-weight': 650, cursor: 'pointer' } }, 'Stop')); }
  if (strip.parentNode !== home) home.insertBefore(strip, before); if (strip.firstChild.textContent !== text) { strip.firstChild.textContent = text; strip.firstChild.title = text; }
}
addEventListener('hashchange', bar);
export const test = () => ({ edge, lag, head: ctx ? head() : 0, playing: playing.length, dry, clock: clock(), gain, ctx });
