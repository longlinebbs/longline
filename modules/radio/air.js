// What is on the air, piece by piece. The station has one clock, which is the board's, so everybody hears the same thing at the same time. Listeners are a few seconds behind it.
// Channel 0 is the station's own music, channel 1 is whoever is live, and an outside station has the number of its entry in the list.
import { PIECE } from './mp3.js';
import { fits, RATE } from './web/wave.js';
export const LIVE = 1; const KEEP = 14;
// The last pieces of something that nobody knows the end of.
export class Ring {
  constructor(now) { Object.assign(this, { now, l: [], n: 0, k: 0, end: 0 }); }
  fresh() { this.n = Math.max(this.n + 1, Math.floor(this.now() / 1000) % 1e7); this.l = []; this.k = 0; this.end = 0; }
  push(p) { const t = this.now(), at = this.end && this.end > t - 1500 ? this.end : t; this.end = at + p.ms; this.l.push({ ...p, k: this.k++, at }); if (this.l.length > KEEP) this.l.shift(); }
}
export function air({ store, st, pieces, now = Date.now, changed = () => {}, listeners = () => 0, relay, ready = () => true }) {
  let cur = store.get('air'), live = null, again = 0, down = null, tried = 0; const past = [], ring = new Ring(now);
  const keyOf = sl => sl ? `${sl.s.id}:${sl.born}` : '', begun = c => c.zero ?? c.start, relayAt = sl => sl?.s.kind === 'relay' && st.relayOf(sl.s.ref) || null;
  // An episode that something else cuts short goes on from there when its program is on again. One that was skipped, or is as good as over, does not.
  const leave = () => { if (cur?.kind === 'episode' && cur.end - now() > 20000) st.keep(cur.t, now() - begun(cur)); };
  const put = x => { if (cur) { leave(); cur.end = Math.min(cur.end || Infinity, now()); past.unshift(cur); past.length = Math.min(past.length, 3); } const n = (store.get('serial', 0) + 1) % 1e7 || 1; store.set('serial', n); cur = x ? { n, start: now(), slot: keyOf(st.slot()), ...x } : null; store.set('air', cur); changed(); };
  // What is cut short makes room at this moment. Otherwise a song begins right where the one before it ended, and not when somebody noticed.
  const play = () => { leave(); const late = cur?.end && cur.kind !== 'live' && cur.kind !== 'relay' ? now() - cur.end : -1, from = late >= 0 && late < 3000 ? cur.end : now(), x = st.next({ ready }); if (!x) { if (cur) put(null); again = now() + 5000; return; } const { offset = 0, ...y } = x; put({ ...y, start: from, end: from + x.secs * 1000 - offset, ...(offset ? { zero: from - offset } : {}) }); };
  const pass = (r, sl) => { const y = relay(r.id); tried = y?.want && y.state === 'off' ? -1 : y?.fails ?? 0; down = null; put({ kind: 'relay', ref: r.id, show: sl.s.title }); };
  // Everything that ends goes through here: first where the guide says that the station has to be, and only then is something chosen from the requests or the collection.
  // After an outside station has failed, its program goes back to it between two songs, once it sends again.
  const onward = () => { const sl = st.slot(), r = relayAt(sl); if (r && (down !== keyOf(sl) || !listeners() || relay(r.id)?.state === 'on')) return pass(r, sl); play(); };
  function tick() {
    const t = now(), sl = st.slot(t), key = keyOf(sl), r = relayAt(sl); if (live && t - live.last > 12000) { stop('The line to the studio was lost.'); }
    if (live) { if (cur?.kind !== 'live') put({ kind: 'live', by: live.by }); return; } if (cur?.kind === 'live') return onward();
    if (cur?.kind === 'relay') { if (r?.id !== cur.ref) return onward(); const y = relay(r.id); if (y?.state === 'off' && (y.fails === undefined || y.fails > tried) && listeners() > 0) { down = key; play(); } return; }
    if (r && down !== key) return pass(r, sl); if (!cur) { if (t >= again) onward(); return; } if (t >= cur.end) return onward();
    if (cur.slot !== key) { if (cur.end - t > 30000 && st.cuts(cur, sl, ready)) return onward(); cur.slot = key; if (cur.kind === 'song') cur.show = sl?.s.title || ''; store.set('air', cur); }
  }
  function stop(why = '') { if (!live) return; live.why = why; live = null; changed(); }
  return {
    tick, cur: () => cur, live: () => live && { by: live.by, title: live.title, since: live.since, mark: live.mark, n: cur?.n }, skip() { if (cur?.kind === 'live' || cur?.kind === 'relay') return; if (cur) cur.end = now(); onward(); },
    // The outside station that this moment belongs to, so that it is tried again after it failed.
    wants: () => live ? 0 : relayAt(st.slot())?.id || 0,
    // What was taken out of the collection stops at once.
    lost(t) { if (cur?.t === t) { cur.end = now(); onward(); } for (const p of past) if (p.t === t) p.gone = true; },
    go(by, title, mark) { live = { by, title, mark, since: now(), last: now() }; ring.fresh(); put({ kind: 'live', by }); }, retitle(mark, title) { if (live?.mark !== mark) return false; live.title = title; changed(); return true; }, stop,
    // Takes a piece from the studio. It says how much sound is in it, and that has to be so.
    feed(mark, data) { if (!live || live.mark !== mark) return false; const n = fits(data); if (n < RATE / 5 || n > RATE * 5) return false; const ms = n / RATE * 1000; if (ring.end > now() + 8000) return true; live.last = now(); ring.push({ ms, lead: 0, code: 'a', data }); return true; },
    // Everything a listener needs to find the right piece: the last few things that were on, each with its beginning and end.
    list: () => [cur, ...past].filter(Boolean).map(c => ({ n: c.n, ch: c.kind === 'live' ? LIVE : c.kind === 'relay' ? c.ref : 0, start: c.start, zero: begun(c), end: c.end || 0 })), ring,
    piece(n, k) { const c = [cur, ...past].find(x => x?.n === n && x.t && !x.gone); if (!c) return { gone: 1 }; const p = pieces(c.t, k); if (!p) return { over: 1 }; const at = begun(c) + p.at; return at >= (c.end || Infinity) ? { over: 1 } : at > now() + PIECE * 2000 ? { wait: 1 } : { ...p, at, ms: p.ms }; },
  };
}
