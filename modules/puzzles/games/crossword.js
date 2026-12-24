import { WORDS } from '../data/words.js';
import { clamp, need, shuffle } from '../util.js';
const N = 11, letters = s => String(s ?? '').toUpperCase().replace(/[^A-Z]/g, '');
// Lays words across each other until no more fit. A word may touch another only where they cross.
export function lay(r, list) {
  const g = Array(N * N).fill(''), put = []; const cell = (x, y) => x < 0 || y < 0 || x >= N || y >= N ? '' : g[y * N + x];
  const fits = (w, x, y, d) => { const dx = d ? 0 : 1, dy = d ? 1 : 0; if (x < 0 || y < 0 || x + dx * (w.length - 1) >= N || y + dy * (w.length - 1) >= N || cell(x - dx, y - dy) || cell(x + dx * w.length, y + dy * w.length)) return -1; let n = 0; for (let i = 0; i < w.length; i++) { const a = x + dx * i, b = y + dy * i, c = cell(a, b); if (c) { if (c !== w[i]) return -1; n++; } else if (cell(a + dy, b + dx) || cell(a - dy, b - dx)) return -1; } return n; };
  const place = (e, x, y, d) => { for (let i = 0; i < e.w.length; i++) g[(y + (d ? i : 0)) * N + x + (d ? 0 : i)] = e.w[i]; put.push({ ...e, x, y, d }); };
  place(list[0], Math.floor((N - list[0].w.length) / 2), 5, 0);
  for (const e of list.slice(1)) { if (put.length === 10) break; let best = null; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (const d of [0, 1]) { const n = fits(e.w, x, y, d); if (n > 0) { const v = n * 10 + r() * 5 - Math.abs(x - 4) * .4 - Math.abs(y - 4) * .4; if (!best || v > best.v) best = { v, x, y, d }; } } if (best) place(e, best.x, best.y, best.d); }
  return { g, put };
}
const run = (p, e) => Array.from({ length: e.w.length }, (_, i) => (e.y + (e.d ? i : 0)) * p.w + e.x + (e.d ? 0 : i)), done = (p, s) => p.g.every((c, i) => !c || s.c[i] === c), find = (p, n, d) => { const e = p.words.find(x => x.n === Number(n) && x.d === d); need(e, 'There is no such clue.'); return e; };
export default {
  id: 'crossword', name: 'Little Crossword', about: 'Ten words that cross.', how: 'Fill in every word. Checking your letters costs 5 points, and having a letter shown costs 8.',
  make(r, c) {
    const all = [...WORDS, ...c.words].filter(x => x.w.length >= 4 && x.w.length <= 9), from = c.from(all.length, 24), list = Array.from({ length: 24 }, (_, i) => all[c.order(all.length)[(from + i) % all.length]]); let best = null;
    for (let i = 0; i < 80 && !(best?.put.length === 10); i++) { const t = lay(r, shuffle(r, list)); if (!best || t.put.length > best.put.length) best = t; }
    const x0 = Math.min(...best.put.map(e => e.x)), y0 = Math.min(...best.put.map(e => e.y)), w = Math.max(...best.put.map(e => e.x + (e.d ? 1 : e.w.length))) - x0, h = Math.max(...best.put.map(e => e.y + (e.d ? e.w.length : 1))) - y0, g = Array.from({ length: w * h }, (_, i) => best.g[(y0 + Math.floor(i / w)) * N + x0 + i % w]);
    const words = best.put.map(e => ({ w: e.w, c: e.c, x: e.x - x0, y: e.y - y0, d: e.d })).sort((a, b) => a.y - b.y || a.x - b.x || a.d - b.d); let n = 0, was = -1; for (const e of words) { const i = e.y * w + e.x; if (i !== was) { n++; was = i; } e.n = n; } return { w, h, g, words };
  },
  start: p => ({ c: Array(p.g.length).fill(''), shown: [], wrong: [], checks: 0 }),
  view: (p, s) => ({ w: p.w, h: p.h, cells: p.g.map((c, i) => c ? (s.end ? c : s.c[i] || ' ') : ''), shown: s.shown, wrong: s.wrong, checks: s.checks, clues: p.words.map(e => ({ n: e.n, d: e.d, c: e.c, len: e.w.length, at: e.y * p.w + e.x })) }),
  act(p, s, a) {
    const set = (i, c) => { if (s.shown.includes(i)) return; s.c[i] = c; s.wrong = s.wrong.filter(x => x !== i); }; let say = '';
    if (a.k === 'cell') { const i = Number(a.i); need(p.g[i], 'That is not a square to fill in.'); set(i, letters(a.c).slice(0, 1)); }
    else if (a.k === 'word') { const e = find(p, a.n, a.d ? 1 : 0), w = letters(a.word); need(w.length === e.w.length, `That one has ${e.w.length} letters.`); run(p, e).forEach((i, j) => set(i, w[j])); }
    else if (a.k === 'check') { s.checks++; s.wrong = p.g.map((c, i) => c && s.c[i] && s.c[i] !== c ? i : -1).filter(i => i >= 0); say = s.wrong.length ? `${s.wrong.length} ${s.wrong.length === 1 ? 'letter is' : 'letters are'} wrong.` : 'Everything you have filled in is right.'; }
    else if (a.k === 'hint') { let i = Number(a.i); if (a.n !== undefined) i = run(p, find(p, a.n, a.d ? 1 : 0)).find(j => s.c[j] !== p.g[j]) ?? -1; need(p.g[i] && s.c[i] !== p.g[i], 'Choose a square that is empty or wrong.'); s.c[i] = p.g[i]; s.shown.push(i); s.wrong = s.wrong.filter(x => x !== i); say = `That letter is ${p.g[i]}.`; } else need(false, 'No such move.');
    if (done(p, s)) { s.end = 'won'; return 'Every letter is right.'; } return say || (p.g.every((c, i) => !c || s.c[i]) ? 'It is full, but something is not right yet.' : '');
  },
  points: (p, s) => clamp(100 - 5 * s.checks - 8 * s.shown.length, 10, 100), answer: p => p.words.map(e => `${e.n} ${e.d ? 'down' : 'across'} ${e.w}`).join(', '), share: (p, s) => `${s.checks || 'no'} check${s.checks === 1 ? '' : 's'}, ${s.shown.length || 'no'} letter${s.shown.length === 1 ? '' : 's'} shown`,
  text: { help: 'Type a clue and its word, such as 3A LANTERN or 5D OTTER. CHECK looks your letters over. HINT 3A shows a letter.', prompt: 'Clue and word: ',
    lines: v => { const no = new Map(v.clues.map(c => [c.at, c.n])), o = []; for (let y = 0; y < v.h; y++) { let l = '  '; for (let x = 0; x < v.w; x++) { const i = y * v.w + x, c = v.cells[i]; l += !c ? '    ' : `|08${String(no.get(i) ?? '').padStart(2, ' ')}${v.wrong.includes(i) ? '|12' : v.shown.includes(i) ? '|11' : '|15'}${c === ' ' ? '_' : c} `; } o.push(l); } for (const d of [0, 1]) o.push(`|14${d ? 'Down' : 'Across'}`, ...v.clues.filter(c => c.d === d).map(c => `|15${String(c.n).padStart(3)}|07 ${c.c} |08(${c.len})`)); return o; },
    parse(t) { if (/^check$/i.test(t)) return { k: 'check' }; let m = /^hint\s+(\d+)\s*([ad])/i.exec(t); if (m) return { k: 'hint', n: m[1], d: /d/i.test(m[2]) }; m = /^(\d+)\s*([ad])[a-z]*\s+(.+)$/i.exec(t); return m && { k: 'word', n: m[1], d: /d/i.test(m[2]), word: m[3] }; } },
};
