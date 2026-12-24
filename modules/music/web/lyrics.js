// Reads lyrics. Lines may begin with their time, as in [0:12.50] or 0:12, and then they follow the music. A line can have several times.
const AT = /^\s*(?:\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]|(\d{1,3}):(\d{2})(?=\s))/, HEAD = /^\s*\[(ti|ar|al|au|by|re|ve|tool|length|offset|la|id):.*\]\s*$/i;
export function read(raw) {
  const out = []; let timed = 0, words = 0; for (const ln of String(raw || '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').split('\n')) {
    if (HEAD.test(ln)) continue; let t = ln, m; const at = []; while ((m = t.match(AT))) { at.push((m[1] ?? m[4]) * 60 + +(m[2] ?? m[5]) + (m[3] ? +m[3].padEnd(3, '0') / 1000 : 0)); t = t.slice(m[0].length); }
    t = t.replace(/<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g, '').trim(); if (t) words++; if (at.length) { if (t) timed++; for (const a of at) out.push({ a, t }); } else out.push({ a: null, t });
  }
  const sync = timed > 0 && timed >= words * .6; if (sync) { let last = 0; for (const l of out) if (l.a === null) { l.a = last; l.gap = !l.t; } else last = l.a; out.sort((x, y) => x.a - y.a); } else for (const l of out) l.a = null; while (out.length && !out[0].t) out.shift(); while (out.length && !out.at(-1).t && !sync) out.pop(); return { sync, lines: out };
}
export const length = s => { s = Math.round(s || 0); const p = n => String(n).padStart(2, '0'); return s >= 3600 ? `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`; };
export const RIGHTS = { own: 'I made it myself', allowed: 'Whoever made it lets this board share it', free: 'It has a license that allows this', old: 'It is in the public domain' }, SAYS = { own: 'Made by the member who added it', allowed: 'Shared with permission', free: 'Under a free license', old: 'In the public domain' };
