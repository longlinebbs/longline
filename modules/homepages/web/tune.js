// Plays a tune, from tones made here. Nothing plays until somebody presses the button.
import { STEPS, pitch } from './looks.js';
let ac = null, now = null;
export function stop(only) { if (!now || only && now !== only) return; const n = now; now = null; clearInterval(n.timer); n.out.gain.cancelScheduledValues(ac.currentTime); n.out.gain.setTargetAtTime(0, ac.currentTime, .03); for (const o of n.all) try { o.stop(ac.currentTime + .15); } catch { /* it has ended */ } n.done?.(); }
export function play(t, done, step) {
  stop(); ac ??= new AudioContext(); ac.resume?.(); const out = ac.createGain(), beat = 60 / t.bpm / 2, t0 = ac.currentTime + .06, all = [], loud = { square: .05, sawtooth: .045, triangle: .16, sine: .16 }[t.voice] || .1; out.gain.value = 1; out.connect(ac.destination);
  const voice = (s, oct, vol, type) => { for (let i = 0; i < STEPS * 2; i++) { const f = pitch(s[i % STEPS]) * oct; if (!f) continue; let len = 1; while (len < 4 && s[(i + len) % STEPS] === '.' && i + len < STEPS * 2) len++; const o = ac.createOscillator(), g = ac.createGain(), a = t0 + i * beat, z = a + len * beat * .92; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(vol, a + .012); g.gain.exponentialRampToValueAtTime(vol * .25, z); g.gain.linearRampToValueAtTime(0, z + .02); o.connect(g).connect(out); o.start(a); o.stop(z + .03); all.push(o); } };
  voice(t.a, 1, loud, t.voice); voice(t.b, .5, loud * .8, t.voice === 'sine' ? 'sine' : 'triangle'); const end = t0 + STEPS * 2 * beat, me = { out, all, done, timer: setInterval(() => { if (now !== me) return; if (ac.currentTime > end + .2) stop(); else step?.(Math.max(0, Math.floor((ac.currentTime - t0) / beat)) % STEPS); }, 60) }; now = me; return me;
}
