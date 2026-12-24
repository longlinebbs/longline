// The player. There is one for the whole board, and it goes on while somebody looks at other pages. Whatever shows a song asks it what is playing.
import { h, toast } from '/ui.js';
import { call, on } from '/app.js';
import { length } from './lyrics.js';

const remember = (k, v) => { try { localStorage.setItem(k, v); } catch { /* a private window */ } }, recall = k => { try { return localStorage.getItem(k); } catch { return null; } };
export const player = { cur: null, on: false, queue: [], i: 0, shuffle: recall('ll-m-shuffle') === '1', repeat: recall('ll-m-repeat') || '', loud: 1 }; const v0 = Number(recall('ll-m-loud')); if (recall('ll-m-loud') !== null && v0 >= 0 && v0 <= 1) player.loud = v0;
const ears = new Set(); let el = null, want = false, broken = false, told = false, got = 0, last = 0, bad = 0, plan = [], strip = null, shown = 0;
export const hear = f => { ears.add(f); return () => ears.delete(f); }, time = () => el?.currentTime || 0, whole = () => (Number.isFinite(el?.duration) && el.duration) || player.cur?.dur || 0;
const say = () => { for (const f of ears) f(player); bar(); session(); };
const src = s => `/song/${s.id}`, coverOf = s => s.pic ? `/songpic/${s.id}?${s.pic}` : '';
function make() {
  if (el) return; el = new Audio(); el.preload = 'auto'; el.volume = player.loud;
  el.addEventListener('timeupdate', () => { const t = el.currentTime, d = t - last; last = t; if (d > 0 && d < 2) { got += d; bad = 0; } if (!told && player.cur && got >= Math.min(30, whole() / 2)) { told = true; call('music.heard', { id: player.cur.id, secs: got }).catch(() => {}); } for (const f of ears) f(player, true); drawTime(); });
  el.addEventListener('play', () => { want = player.on = true; say(); }); el.addEventListener('pause', () => { if (!el.ended && !el.error) want = false; player.on = false; say(); }); el.addEventListener('durationchange', () => { for (const f of ears) f(player, true); });
  el.addEventListener('ended', () => { if (player.repeat === 'one') { got = 0; told = false; el.currentTime = 0; el.play().catch(() => {}); } else if (!step(1)) { want = player.on = false; el.currentTime = 0; say(); } });
  el.addEventListener('error', () => { if (!player.cur || !el.getAttribute('src')) return; const s = player.cur; toast(`“${s.title}” cannot be played just now.`, 'bad'); broken = true; /* a song that was only put on fails quietly, and nothing begins to play */ if (want && ++bad < 3 && player.queue.length > 1 && step(1)) return; player.on = false; say(); });
}
// With `on` false the song is only put on, and waits: somebody chose another one while the music was paused.
function start(s, on = true) { make(); if (on) dispatchEvent(new CustomEvent('ll-sound', { detail: 'music' })); else if (player.on) el.pause(); player.cur = s; want = player.on = on; broken = false; got = 0; told = false; last = 0; el.src = src(s); if (on) el.play().catch(e => { if (e.name === 'NotAllowedError') { want = player.on = false; say(); } }); say(); }
// The order in which the queue is played: as it is, or mixed, with the song that was chosen first.
const lay = first => { const all = player.queue.map((_, n) => n); if (!player.shuffle) { plan = all; return; } const rest = all.filter(n => n !== first); for (let n = rest.length - 1; n > 0; n--) { const k = Math.floor(Math.random() * (n + 1)); [rest[n], rest[k]] = [rest[k], rest[n]]; } plan = [first, ...rest]; };
// Whoever presses a button wants another try, so what went wrong before does not count.
export function play(rows, n = 0) { bad = 0; const it = rows[n]; if (!it || it.status !== 'ready') return toast(it ? 'That song is not ready yet.' : 'There is nothing to play.', 'bad'); player.queue = rows.filter(s => s.status === 'ready'); const i = player.queue.indexOf(it); player.i = i; lay(i); start(player.queue[i]); }
export function mixed(rows) { player.shuffle = true; remember('ll-m-shuffle', '1'); const l = rows.filter(s => s.status === 'ready'); play(l, Math.floor(Math.random() * l.length)); }
// The rest of a long album arrives while its song plays already.
export function extend(rows) { const l = rows.filter(s => s.status === 'ready'), i = l.findIndex(s => s.id === player.cur?.id); if (i < 0) return; l[i] = player.cur; player.queue = l; player.i = i; lay(i); say(); }
export function jump(n, on = true) { if (!player.queue[n]) return; bad = 0; player.i = n; if (player.shuffle) lay(n); start(player.queue[n], on); }
// Without `on` it plays: that is how one song follows another.
export function step(d, on = true) { const p = plan.indexOf(player.i), k = p + d; let n = plan[k]; if (n === undefined && player.repeat === 'all' && plan.length) n = plan[d > 0 ? 0 : plan.length - 1]; if (n === undefined) return false; player.i = n; start(player.queue[n], on); return true; }
// `want` is what the listener asked for last, to play or to wait. A file that fails does not change it, so whoever paused the music and chooses another song only gets that song put on.
export const going = () => want, skip = d => { const on = going(); bad = 0; return step(d, on); }, back = () => { if (time() > 4 || !skip(-1)) seek(0); }, more = d => { const p = plan.indexOf(player.i) + d; return player.repeat === 'all' && plan.length > 1 || plan[p] !== undefined; };
export function toggle() { if (!player.cur) return; if (player.on) { want = false; el.pause(); } else if (broken) { bad = 0; start(player.cur); } else { dispatchEvent(new CustomEvent('ll-sound', { detail: 'music' })); el.play().catch(e => toast(e.name === 'NotSupportedError' ? 'This song cannot be played just now.' : 'Your browser did not start it. Press Play again.', 'bad')); } }
export function seek(t) { if (!el || !player.cur) return; el.currentTime = Math.max(0, Math.min(t, whole() - .2)); last = el.currentTime; for (const f of ears) f(player, true); drawTime(); }
export function stop() { if (!el) return; player.cur = null; player.queue = []; plan = []; want = false; el.pause(); el.removeAttribute('src'); el.load(); player.on = false; say(); }
export function volume(v) { player.loud = v; if (el) el.volume = v; remember('ll-m-loud', String(v)); }
export function setShuffle(v) { player.shuffle = v; remember('ll-m-shuffle', v ? '1' : ''); lay(player.i); say(); }
export function setRepeat(v) { player.repeat = v; remember('ll-m-repeat', v); say(); }
export function changed(id, d) { for (const s of [player.cur, ...player.queue]) if (s?.id === id) Object.assign(s, d); say(); }
export function gone(id) { const n = player.queue.findIndex(s => s.id === id); if (player.cur?.id === id) { if (player.queue.length < 2) return stop(); if (!step(1, going())) stop(); } if (n >= 0 && player.cur) { player.queue.splice(n, 1); player.i = player.queue.indexOf(player.cur); lay(player.i); say(); } }

// One thing sounds at a time: the radio, a video or a showing makes the music wait, and the music makes the radio stop.
addEventListener('ll-sound', e => { if (e.detail === 'music') return; want = false; if (player.on) el.pause(); });
document.addEventListener('play', e => { if (e.target instanceof HTMLMediaElement && e.target !== el && !e.target.muted) { want = false; if (player.on) el.pause(); } }, true);
// The buttons on headphones, a keyboard or the locked screen of a phone.
function session() {
  const m = navigator.mediaSession; if (!m || !globalThis.MediaMetadata) return; const s = player.cur; m.playbackState = !s ? 'none' : player.on ? 'playing' : 'paused'; if (!s) { m.metadata = null; shown = 0; return; } if (shown === s.id) return; shown = s.id; m.metadata = new MediaMetadata({ title: s.title, artist: s.artist || s.who, album: s.album, artwork: s.pic ? [{ src: new URL(coverOf(s), location.origin).href, sizes: '600x600', type: 'image/jpeg' }] : [] });
  const set = (k, f) => { try { m.setActionHandler(k, f); } catch { /* not every browser has all of them */ } }; set('play', () => { if (!player.on) toggle(); }); set('pause', () => { if (player.on) toggle(); }); set('previoustrack', back); set('nexttrack', () => skip(1)); set('seekto', d => seek(d.seekTime)); set('stop', stop);
}

/* ---------- pictures ---------- */
const NS = 'http://www.w3.org/2000/svg', PATHS = { play: 'M7 4.500v15l12.500-7.500z', pause: 'M6.500 4.500h4v15h-4zM13.500 4.500h4v15h-4z', next: 'M5 5v14l10-7zM16 5h3v14h-3z', back: 'M19 5v14L9 12zM5 5h3v14H5z', shuffle: 'M3 6h4l9.500 12H21M3 18h4l2.500-3.200M13.500 9.200L16.500 6H21M18.500 3.500L21 6l-2.500 2.500M18.500 15.500L21 18l-2.500 2.500', repeat: 'M4 11V8.500a2 2 0 0 1 2-2h13M16.500 4L19 6.500 16.500 9M20 13v2.500a2 2 0 0 1-2 2H5M7.500 20L5 17.500 7.500 15', close: 'M6 6l12 12M18 6L6 18' }, LINES = new Set(['shuffle', 'repeat', 'close']);
export function pic(name) { const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'mu-i'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', PATHS[name]); if (LINES.has(name)) { p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '2'); } else p.setAttribute('fill', 'currentColor'); s.append(p); return s; }
const hue = s => [...`${s.album || ''}${s.artist || s.who || s.title}`.toLowerCase()].reduce((a, c) => (a * 31 + c.codePointAt(0)) % 360, 11);
// A song without a cover is a record, with a label whose color goes by the artist and the album.
export const cover = s => h('span', { class: 'mu-cover' }, s?.pic ? h('img', { src: coverOf(s), alt: '', loading: 'lazy' }) : h('span', { class: 'mu-disc', style: { '--hue': hue(s || { title: '' }) } }));

/* ---------- the bar ---------- */
// It shows on every page but that of the song itself, and makes room for the bar of the radio while the music waits. On the desktop it lies above the windows and under the menus, and has to be inside the desktop for that.
let line = null; const drawTime = () => { if (line && player.cur) line.style.width = `${whole() ? Math.min(100, time() / whole() * 100) : 0}%`; };
function bar() {
  const s = player.cur, here = s && location.hash.replace(/^#\/song\/(\d+).*/, '$1') === String(s.id) || !player.on && !!document.querySelector('.rd-strip'); document.documentElement.classList.toggle('mu-on', !!s && !here); if (!s || here) { strip?.remove(); strip = null; line = null; return; }
  const desk = document.querySelector('.ld-root'), home = desk || document.body, key = `${s.id}:${s.title}:${s.artist}:${s.pic}:${player.on}:${player.queue.length > 1}:${more(1)}`;
  if (!strip) { strip = h('aside', { class: 'mu-bar', 'aria-label': 'Music' }); strip.dataset.k = ''; }
  if (strip.dataset.k !== key) {
    const held = strip.contains(document.activeElement) && document.activeElement.dataset.b; strip.dataset.k = key; line = h('i', { class: 'mu-line' }); const b = (k, label, f, x = {}) => h('button', { type: 'button', class: 'mu-b', 'aria-label': label, title: label, 'data-b': k, onclick: f, ...x }, pic(k === 'toggle' ? player.on ? 'pause' : 'play' : k));
    strip.replaceChildren(line, h('a', { href: `#/song/${s.id}`, title: s.artist ? `${s.title}, by ${s.artist}` : s.title }, cover(s), h('span', {}, h('b', {}, s.title), h('small', {}, s.artist || s.who))), ...(player.queue.length > 1 ? [b('back', 'Previous song', back)] : []), b('toggle', player.on ? 'Pause' : 'Play', toggle), ...(player.queue.length > 1 ? [b('next', 'Next song', () => skip(1), { disabled: !more(1) })] : []), b('close', 'Close the player', stop)); if (held) strip.querySelector(`[data-b=${held}]`)?.focus();
  }
  if (strip.parentNode !== home) { strip.style.zIndex = desk ? 2 : 3; home.append(strip); } drawTime();
}
addEventListener('hashchange', bar); setInterval(() => { if (player.cur) bar(); }, 700); // the desktop and the bar of the radio come and go without telling anybody
export { length };
