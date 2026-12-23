// Sounds of the desktop, all made from tones and noise. They keep to the board's own sound switch, and to what each member turned off.
import { sound } from '/sound.js';
import { TONES } from './themes.js';
let ac = null, out = null, playing = [], loud = .8, off = new Set();
const PART = { arrive: 'friends', leave: 'friends', sent: 'message' };
let set = ''; // the theme whose sounds are heard, or none for the board's own
export function tune({ volume, quiet }, theme = '') { set = theme; loud = volume; off = new Set(quiet); if (out) out.gain.value = loud; }
const ready = () => { if (!sound.on || document.hidden || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return false; try { if (!ac) { ac = new AudioContext(); out = ac.createGain(); out.gain.value = loud; out.connect(ac.destination); } if (ac.state === 'suspended') ac.resume(); return true; } catch { return false; } };
const keep = n => { playing.push(n); n.onended = () => { playing = playing.filter(x => x !== n); }; return n; };
function tone(f, at, d, v = .1, type = 'sine', to = f) { const t = ac.currentTime + at, o = keep(ac.createOscillator()), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.setValueAtTime(v, t + Math.max(.007, d - .03)); g.gain.linearRampToValueAtTime(.0001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + .02); }
function hiss(at, d, v, f, q = .7) { const t = ac.currentTime + at, n = Math.ceil(ac.sampleRate * Math.min(d, 2)), b = ac.createBuffer(1, n, ac.sampleRate), x = b.getChannelData(0); for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1; const s = keep(ac.createBufferSource()), l = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; s.loop = true; l.type = 'bandpass'; l.frequency.value = f; l.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.setValueAtTime(v, t + d - .02); g.gain.linearRampToValueAtTime(.0001, t + d); s.connect(l).connect(g).connect(out); s.start(t); s.stop(t + d); }
const bell = (f, at, d, v) => { const t = ac.currentTime + at; for (const [m, k] of [[1, 1], [2.01, .3], [3.02, .12]]) { const o = keep(ac.createOscillator()), g = ac.createGain(); o.frequency.value = f * m; g.gain.setValueAtTime(v * k, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d); } };
const KEYS = { 1: [697, 1209], 2: [697, 1336], 3: [697, 1477], 4: [770, 1209], 5: [770, 1336], 6: [770, 1477], 7: [852, 1209], 8: [852, 1336], 9: [852, 1477], 0: [941, 1336] };
// When each part of a call begins, in seconds. The slower modems have less to say to each other, and the fastest the most.
const TALK = { classic: 2.9, 2400: 2.2, 14400: 3.1, 33600: 5, 56000: 6.3 }, digits = n => String(n).replace(/\D/g, '').slice(0, 14);
export const timing = (number, speed) => { const ring = .8 + digits(number).length * .11 + .18, hand = ring + .95; return { ring, hand, end: hand + (TALK[speed] || TALK.classic) }; };
const S = {
  // Dial tone, the digits, a ring, then two modems finding each other. It lasts as long as the pictures do.
  dial({ number = '555-0142', speed = 'classic' } = {}) {
    const { ring, hand: o } = timing(number, speed), shake = at => { for (let i = 0; i < 9; i++) tone(i % 2 ? 1200 : 2400, at + i * .04, .035, .05, 'square'); };
    tone(350, 0, .7, .06); tone(440, 0, .7, .06); [...digits(number)].forEach((k, i) => { for (const f of KEYS[k]) tone(f, .8 + i * .11, .08, .07); }); tone(440, ring, .7, .05); tone(480, ring, .7, .05); tone(2100, o, .5, .06);
    if (speed === '2400') { tone(2225, o + .5, .5, .05); tone(1200, o + 1, 1.1, .035); tone(2400, o + 1.15, .95, .035); hiss(o + 1.5, .6, .08, 2400, 1.2); return; }
    tone(2225, o + .5, .35, .05); tone(1270, o + .65, .3, .05); tone(1650, o + .9, .25, .05, 'square'); shake(o + 1.15); hiss(o + 1.5, .5, .22, 1800, .5); tone(600, o + 1.5, .5, .03, 'sawtooth', 640);
    if (speed === '56000') for (const [at, f] of [[2, 420], [2.3, 380], [2.65, 420], [2.95, 380]]) bell(f, o + at, .3, .16);
    if (speed === '33600' || speed === '56000') { const a = o + (speed === '56000' ? 3.3 : 2); for (const f of [450, 900, 1350, 2100]) tone(f, a, .5, .022); shake(a + .55); hiss(a + .9, .7, .2, 1500, .6); tone(1800, a + .9, .7, .02, 'square', 2300); hiss(a + 1.6, 1.3, .3, 2500, .3); return; }
    hiss(o + 2.05, .85, .3, 2300, .35); tone(1800, o + 2.05, .8, .02, 'square', 1500);
  },
  arrive() { for (let i = 0; i < 5; i++) tone(240 + i * 45, i * .05, .06, .05, 'sawtooth'); bell(1320, .3, .4, .07); },
  leave() { hiss(0, .09, .5, 300, .8); tone(120, 0, .14, .28, 'sine', 60); hiss(.12, .03, .2, 1500); },
  message() { bell(1047, 0, .35, .1); bell(1568, .1, .5, .1); },
  sent() { tone(660, 0, .05, .06, 'triangle'); tone(880, .06, .07, .06, 'triangle'); },
  mail() { bell(784, 0, .5, .1); bell(988, .16, .5, .1); bell(1319, .32, .9, .11); },
  welcome() { [523, 659, 784, 1047].forEach((f, i) => bell(f, i * .11, .9, .07)); },
};
const MUCH = { sent: 0, message: 1, mail: 2, welcome: 3 }, sing = (name, how, theme = set) => TONES[theme] && name in MUCH ? TONES[theme](MUCH[name], { t: tone, b: bell, x: hiss }) : S[name](how);
// `sure` plays one to try it, at a loudness that may not be saved yet.
export function play(name, after = 0, sure = null, how) { if (sure !== null) { if (ready()) { out.gain.value = sure; try { sing(name, null, how?.theme ?? set); } catch { /* as below */ } setTimeout(() => { out.gain.value = loud; }, 1500); } return; } if (off.has(PART[name] || name)) return; const go = () => { if (ready()) try { sing(name, how); } catch { /* a missing sound is no reason to stop */ } }; after ? setTimeout(go, after) : go(); }
export function hush() { for (const n of playing.splice(0)) try { n.stop(); } catch { /* over already */ } }
