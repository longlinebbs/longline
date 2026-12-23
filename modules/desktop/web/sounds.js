// Sounds of the desktop, all made from tones and noise. They keep to the board's own sound switch, and to what each member turned off.
import { sound } from '/sound.js';
let ac = null, out = null, playing = [], loud = .8, off = new Set();
const PART = { arrive: 'friends', leave: 'friends', sent: 'message' };
export function tune({ volume, quiet }) { loud = volume; off = new Set(quiet); if (out) out.gain.value = loud; }
const ready = () => { if (!sound.on || document.hidden || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return false; try { if (!ac) { ac = new AudioContext(); out = ac.createGain(); out.gain.value = loud; out.connect(ac.destination); } if (ac.state === 'suspended') ac.resume(); return true; } catch { return false; } };
const keep = n => { playing.push(n); n.onended = () => { playing = playing.filter(x => x !== n); }; return n; };
function tone(f, at, d, v = .1, type = 'sine', to = f) { const t = ac.currentTime + at, o = keep(ac.createOscillator()), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.setValueAtTime(v, t + Math.max(.007, d - .03)); g.gain.linearRampToValueAtTime(.0001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + .02); }
function hiss(at, d, v, f, q = .7) { const t = ac.currentTime + at, n = Math.ceil(ac.sampleRate * Math.min(d, 2)), b = ac.createBuffer(1, n, ac.sampleRate), x = b.getChannelData(0); for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1; const s = keep(ac.createBufferSource()), l = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; s.loop = true; l.type = 'bandpass'; l.frequency.value = f; l.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.setValueAtTime(v, t + d - .02); g.gain.linearRampToValueAtTime(.0001, t + d); s.connect(l).connect(g).connect(out); s.start(t); s.stop(t + d); }
const bell = (f, at, d, v) => { const t = ac.currentTime + at; for (const [m, k] of [[1, 1], [2.01, .3], [3.02, .12]]) { const o = keep(ac.createOscillator()), g = ac.createGain(); o.frequency.value = f * m; g.gain.setValueAtTime(v * k, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d); } };
const KEYS = { 1: [697, 1209], 2: [697, 1336], 4: [770, 1209], 5: [770, 1336], 0: [941, 1336] };
const S = {
  // Dial tone, seven digits, a ring, then two modems finding each other. It lasts as long as the pictures do.
  dial() {
    tone(350, 0, .7, .06); tone(440, 0, .7, .06); [...'5550142'].forEach((k, i) => { for (const f of KEYS[k]) tone(f, .8 + i * .11, .08, .07); }); tone(440, 1.75, .7, .05); tone(480, 1.75, .7, .05);
    tone(2100, 2.7, .5, .06); tone(2225, 3.2, .35, .05); tone(1270, 3.35, .3, .05); tone(1650, 3.6, .25, .05, 'square'); for (let i = 0; i < 9; i++) tone(i % 2 ? 1200 : 2400, 3.85 + i * .04, .035, .05, 'square'); hiss(4.2, .5, .22, 1800, .5); tone(600, 4.2, .5, .03, 'sawtooth', 640); hiss(4.75, .85, .3, 2300, .35); tone(1800, 4.75, .8, .02, 'square', 1500);
  },
  arrive() { for (let i = 0; i < 5; i++) tone(240 + i * 45, i * .05, .06, .05, 'sawtooth'); bell(1320, .3, .4, .07); },
  leave() { hiss(0, .09, .5, 300, .8); tone(120, 0, .14, .28, 'sine', 60); hiss(.12, .03, .2, 1500); },
  message() { bell(1047, 0, .35, .1); bell(1568, .1, .5, .1); },
  sent() { tone(660, 0, .05, .06, 'triangle'); tone(880, .06, .07, .06, 'triangle'); },
  mail() { bell(784, 0, .5, .1); bell(988, .16, .5, .1); bell(1319, .32, .9, .11); },
  welcome() { [523, 659, 784, 1047].forEach((f, i) => bell(f, i * .11, .9, .07)); },
};
// `sure` plays one to try it, at a loudness that may not be saved yet.
export function play(name, after = 0, sure = null) { if (sure !== null) { if (ready()) { out.gain.value = sure; try { S[name](); } catch { /* as below */ } setTimeout(() => { out.gain.value = loud; }, 1500); } return; } if (off.has(PART[name] || name)) return; const go = () => { if (ready()) try { S[name](); } catch { /* a missing sound is no reason to stop */ } }; after ? setTimeout(go, after) : go(); }
export function hush() { for (const n of playing.splice(0)) try { n.stop(); } catch { /* over already */ } }
