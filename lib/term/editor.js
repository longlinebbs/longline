// The full-screen editor: the message fills the screen, and the arrow keys go anywhere in it. For terminals that can move their cursor; the others write a line at a time (term.js, lines).
// A line is what stands between two Enters. One that is too wide goes on in the next row, and moves back when there is room again, so no line breaks are added that the writer did not type.
import { bare, Hangup, paint, toCp437, wrap } from './term.js';

const LIMIT = 120000, QUOTE = /^\s{0,3}(?:[\p{L}\d]{0,3}>)/u;
export const clean = s => String(s).replace(/\r\n?/g, '\n').replace(/\t/g, '    ').replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f\u200b\u2028\u2029\u202a-\u202e\u2066-\u2069\ufeff]/g, '');
// How many places a character takes. A code page has one place for each; elsewhere marks go on the letter before them, and signs of East Asia and pictures take two.
export const MARK = /^[\p{M}\u200c\u200d\ufe0e\ufe0f]/u, WIDE = /^[\u1100-\u115f\u2e80-\u303e\u3041-\u33ff\u3400-\u4dbf\u4e00-\u9fff\ua000-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]|^\p{Emoji_Presentation}/u;

// Where a line breaks into rows of w places: [from, to) for each. A space at the end of a row stays there, out of sight if need be.
export function rowsIn(c, w, width) {
  const out = []; let from = 0, at = 0, n = 0, gap = -1;
  while (at < c.length) {
    const k = width(c[at]); if (n + k > w && c[at] !== ' ') { const to = gap > from ? gap : at; out.push([from, to]); from = to; gap = -1; n = 0; for (let i = from; i < at; i++) n += width(c[i]); continue; }
    n += k; at++; if (c[at - 1] === ' ') gap = at;
  }
  out.push([from, c.length]); return out;
}

// A terminal of today paints the sixteen old colors as its theme likes, so dark blue on black can come out as pale blue on gray. It knows 256 colors too, and those stay as they are.
// The terminals of the BBS days, and the one in the browser, have the old colors as they were.
const EXACT = { 3: 37, 7: 248, 8: 243, 11: 87, 14: 227, 15: 231, 17: 19, 19: 37 };
// Gives back the text, null when it was given up, or { swap: text } to go on a line at a time.
export async function edit(t, { quote = '', title = '', init = '', does = 'save', most = 60000 } = {}) {
  const exact = t.charset === 'utf8' && !t.cells, BASE = exact ? '\x1b[0;38;5;231;48;5;16m' : '\x1b[0m', ink = x => exact ? x.replace(/\|(\d\d)/g, (_, c) => `\x1b[${+c > 15 ? 48 : 38};5;${EXACT[+c]}m`) : paint(x, true);
  const width = t.charset !== 'utf8' || t.cells ? () => 1 : ch => MARK.test(ch) ? 0 : WIDE.test(ch) ? 2 : 1, glyph = ch => { if (t.charset === 'utf8') return ch; const b = toCp437(ch); return b.length === 1 ? ch : String.fromCharCode(b[0]); }, face = c => c.map(glyph).join('');
  const L = clean(init).split('\n').map(s => ({ c: [...s] })), source = quote ? wrap(clean(quote).replace(/\s+$/, ''), 70).slice(0, 1000) : []; let y = L.length - 1, x = L[y].c.length, want = null, top = 0, over = false, panel = null, menu = '', note = '', noteAt = 0, cuts = [], shown = [], dims = '', style = '';
  const size = l => l.n ??= l.c.join('').length, total = () => L.reduce((n, l) => n + size(l), L.length - 1), limit = Math.max(LIMIT, most), // counted as the board counts, where a picture sign takes two
    text = () => L.map(l => l.c.join('')).join('\n').trimEnd(), any = () => L.some(l => l.c.some(ch => ch !== ' '));
  const W = () => Math.min(t.cols, 80) - 1, rows = l => l.w === W() && l.r ? l.r : (l.w = W(), l.r = rowsIn(l.c, l.w, width)), touch = l => { l.r = null; l.n = undefined; }, wide = (c, a, b) => { let n = 0; for (let i = a; i < b; i++) n += width(c[i]); return n; };
  const panelRows = () => panel ? Math.min(Math.max(4, Math.floor((t.rows - 2) / 2)), source.length + 1) : 0, H = () => t.rows - 2 - panelRows();
  // Every row there is, and which one the cursor is in.
  const all = () => L.flatMap((l, i) => rows(l).map(([a, b], n, r) => ({ i, a, b, last: n === r.length - 1 }))), here = r => { for (let i = r.length - 1; i >= 0; i--) if (r[i].i === y && r[i].a <= x) return i; return 0; };

  /* ---------- the picture: only what changed goes over the line ---------- */
  const put = (r, s, col = '|15') => { // `s` is plain text, and `col` holds for the whole row
    const key = col + s, was = shown[r]; if (was === key) return; let from = 0; const a = [...s]; if (was?.startsWith(col)) { const b = [...was.slice(col.length)]; while (from < a.length && from < b.length && a[from] === b[from]) from++; if (from && MARK.test(a[from] || '')) from = 0; }
    t.text(`\x1b[${r + 1};${1 + wide(a, 0, from)}H`); if (style !== col) { t.text(BASE); t.text(ink(col)); style = col; } t.text(a.slice(from).join('')); if (/\|(1[6-9]|2\d)/.test(col)) { t.text(BASE); style = ''; } t.text('\x1b[K'); shown[r] = key;
  };
  const bar = (r, left, right = '') => { const w = t.cols - 1; if (right.length + 2 >= w) right = ''; const a = [...clean(` ${left}`).replaceAll('\n', ' ')], n = w - (right ? right.length + 2 : 0); while (wide(a, 0, a.length) > n) a.pop(); put(r, face(a) + ' '.repeat(Math.max(0, w - wide(a, 0, a.length) - (right ? right.length + 1 : 0))) + (right ? right + ' ' : ''), '|17|15'); };
  const newest = () => { const h = t.held.at(-1); if (!h || (typeof h !== 'string' && t.helper)) return ''; return bare(typeof h === 'string' ? h : h.s).replace(/\s+/g, ' ').trim(); };
  const helpRow = () => { const l = menu || note || (panel ? ['Enter: take this line   A: quote from here   Esc: go back to writing', 'Enter: take   A: rest   Esc: back'] : [`Esc: menu   Ctrl-Z: ${does}   ${quote ? 'Ctrl-Q: quote   ' : ''}Ctrl-Y: delete a line${quote ? '' : '   or type /S to ' + does}`, `Esc: menu   ${quote ? 'Ctrl-Q: quote   ' : ''}/S: ${does}`]); return Array.isArray(l) ? l.find(s => s.length < t.cols - 2) || l.at(-1) : l; };
  function draw(fresh) {
    if (t.dead || t.asking) return; const d = `${t.cols}x${t.rows}`; if (fresh || d !== dims) { dims = d; shown = []; style = ''; t.text(BASE + '\x1b[2J\x1b[H'); }
    t.text('\x1b[?25l'); const r = all(), at = here(r), h = H(), p = panelRows(); if (at < top) top = at; if (at >= top + h) top = at - h + 1; top = Math.max(0, Math.min(top, r.length - 1));
    bar(0, t.helper ? `${t.helper.name} sees this. ${title}` : title || 'Your message', `${total() > most ? `Too long by ${total() - most}   ` : ''}${over ? 'Overwrite   ' : ''}Line ${at + 1} of ${r.length}`);
    if (panel) { bar(1, 'The message you are answering', `${panel.at + 1} of ${source.length}`); const n = p - 1; if (panel.at < panel.top) panel.top = panel.at; if (panel.at >= panel.top + n) panel.top = panel.at - n + 1; for (let i = 0; i < n; i++) { const s = source[panel.top + i]; put(2 + i, s === undefined ? '' : face([...` ${s}`].slice(0, W())), panel.top + i === panel.at ? '|19|15' : '|03'); } }
    for (let i = 0; i < h; i++) { const q = r[top + i]; if (!q) { put(1 + p + i, ''); continue; } const c = L[q.i].c.slice(q.a, q.b); while (c.length && wide(c, 0, c.length) > W()) c.pop(); put(1 + p + i, face(c), QUOTE.test(L[q.i].c.slice(0, 8).join('')) ? '|03' : '|15'); }
    bar(t.rows - 1, helpRow()); if (style) { t.text(BASE); style = ''; } const q = r[at], col = Math.min(W(), wide(L[y].c, q.a, x)); if (!menu) t.text(`\x1b[${1 + p + at - top + 1};${col + 1}H`); else t.text(`\x1b[${t.rows};${Math.min(t.cols - 1, menu.length + 2)}H`); t.text('\x1b[?25h');
  }

  /* ---------- changing the text ---------- */
  const room = n => { if (n <= 0 || total() + n <= limit) return true; note = 'Message limit reached. Delete text to make room.'; noteAt = Date.now(); t.text('\x07'); return false; };
  const type = ch => { const l = L[y]; const on = over && x < l.c.length; if (!room(ch.length - (on ? l.c[x].length : 0))) return; l.c.splice(x, on ? 1 : 0, ch); x++; touch(l); }, enter = () => { if (!room(1)) return; const l = L[y]; L.splice(y + 1, 0, { c: l.c.splice(x) }); touch(l); y++; x = 0; };
  const join = i => { const a = L[i], b = L[i + 1]; if (!b) return; a.c.push(...b.c); touch(a); L.splice(i + 1, 1); };
  const back = () => { if (x) { const c = L[y].c; let from = x - 1; while (from && MARK.test(c[from])) from--; c.splice(from, x - from); x = from; touch(L[y]); } else if (y) { y--; x = L[y].c.length; join(y); } }, del = () => { if (x < L[y].c.length) { L[y].c.splice(x, 1); while (MARK.test(L[y].c[x] || '')) L[y].c.splice(x, 1); touch(L[y]); } else join(y); };
  // A deleted line goes back to where it was, with the cursor where that was. Several come back one by one, the last first.
  const drop = () => { const only = L.length === 1; if (only && !L[0].c.length) return; cuts.push({ c: L[y].c, y, x, only }); if (cuts.length > 100) cuts.shift(); if (only) L[0] = { c: [] }; else L.splice(y, 1); if (y >= L.length) y = L.length - 1; x = 0; };
  const putback = () => { const k = cuts.at(-1); if (!k) return; const over_ = k.only && L.length === 1 && !L[0].c.length; if (!room(k.c.join('').length + (over_ ? 0 : 1))) return; cuts.pop(); y = Math.min(k.y, L.length); L.splice(y, over_ ? 1 : 0, { c: k.c }); x = k.x; };
  const move = n => { const r = all(), i = here(r), to = Math.max(0, Math.min(r.length - 1, i + n)); want ??= wide(L[y].c, r[i].a, x); if (to === i) { if (n < 0) x = r[i].a; else x = r[i].b; return; } const q = r[to], c = L[q.i].c; y = q.i; x = q.a; let w = 0; while (x < (q.last ? q.b : q.b - 1) && w + width(c[x]) <= want) w += width(c[x++]); };
  const word = d => { const c = () => L[y].c; if (d < 0) { if (!x) { if (y) { y--; x = c().length; } return; } while (x && c()[x - 1] === ' ') x--; while (x && c()[x - 1] !== ' ') x--; } else { if (x >= c().length) { if (y < L.length - 1) { y++; x = 0; } return; } while (x < c().length && c()[x] !== ' ') x++; while (x < c().length && c()[x] === ' ') x++; } };
  // Quoted lines go where the cursor is, each as a line of its own, and the cursor ends up under them.
  const take = l => { const c = [...`> ${l}`]; if (!room(c.join('').length + 1)) return; if (L[y].c.length) { y++; L.splice(y, 0, { c: [] }); } L.splice(y, 0, { c }); y++; x = 0; };
  const openQuote = () => { if (!source.length) { note = 'There is no message to quote.'; noteAt = Date.now(); return; } panel ??= { at: 0, top: 0 }; };

  /* ---------- questions in the bottom row ---------- */
  const ask = async (q, keys) => { menu = q; draw(); try { for (;;) { const k = await t.key(); t.onKey?.(); const u = k.toUpperCase(); if (keys.includes(u)) return u; } } finally { menu = ''; } };
  const KEYS = [['Arrow keys', 'move through your message'], ['Home, End', 'to the start or the end of a row (Ctrl-A, Ctrl-E)'], ['Page Up, Page Down', 'a screen at a time (Ctrl-P, Ctrl-N)'], ['Ctrl-Left, Ctrl-Right', 'a word at a time'], ['Backspace, Delete', 'take away a letter'], ['Insert or Ctrl-V', 'switch between insert and overwrite'], ['Ctrl-Y', 'delete a line'], ['Ctrl-U', 'restore the deleted line'], ...(quote ? [['Ctrl-Q or /Q', 'quote the message you are answering']] : []), ['Ctrl-L', 'draw the screen again'], ['Ctrl-Z or /S', `${does} your message`], ['Esc or Ctrl-X', 'the menu, also to discard']];
  async function help() { t.text(BASE + '\x1b[2J\x1b[H'); const n = t.cols < 70 ? 0 : 25; const o = ['|11Keys in the editor', '', ...KEYS.map(([a, b]) => n ? `|14${a.padEnd(n)}|07${b}` : `|14${a}|07: ${b}`), '', ...wrap('|07/S, /A and /Q work on a line of their own, with Enter after them.', t.cols - 1), '', ...wrap('|07If your connection ends, the board keeps up to five unfinished messages for up to 24 hours. Restarting the board clears them.', t.cols - 1)].flatMap(x => wrap(x, t.cols - 1)); while (o.length) { for (const x of o.splice(0, Math.max(3, t.rows - 3))) t.text(ink('|07' + x) + '\r\n'); t.text(ink('\r\n|08[ Press a key ]')); if (await t.key() === '\x1b') break; t.text('\x1b[2J\x1b[H'); } draw(true); }
  // 'save', 'swap', 'quit', or nothing to go on.
  async function choose() {
    const q = !!source.length, long = `S: ${does}   A: discard   ${q ? 'Q: quote   ' : ''}L: line editor   H: help   Esc: resume`, short = `S ${does}, A discard, L lines, H help`; const k = await ask(long.length < t.cols - 3 ? long : short, ['S', 'A', 'L', 'H', '?', '\x1b', '\r', ...(q ? ['Q'] : [])]);
    if (k === 'S') return 'save'; if (k === 'L') return 'swap'; if (k === 'Q') openQuote(); else if (k === 'H' || k === '?') await help(); else if (k === 'A' && (!any() || await ask('Discard this message? Y or N', ['Y', 'N', '\x1b']) === 'Y')) return 'quit';
  }

  t.redraw = () => draw(true); t.poke = () => { if (!menu) { const s = newest(); if (s) { note = s; noteAt = Date.now(); } } draw(); }; t.full = true; if (t.cells) t.text('\x1b[?7717h');
  try {
    draw(true); let began = 0;
    for (;;) {
      if (!t.q.length) draw(); const k = await t.key(); t.onKey?.(); if (note && Date.now() - noteAt > 4000) note = ''; let act = '';
      if (panel) { // choosing what to quote
        const n = panelRows() - 2, go = d => { panel.at = Math.max(0, Math.min(source.length - 1, panel.at + d)); };
        if (k === 'UP') go(-1); else if (k === 'DOWN') go(1); else if (k === 'PGUP' || k === '\x10') go(-n); else if (k === 'PGDN' || k === '\x0e') go(n); else if (k === 'HOME') panel.at = 0; else if (k === 'END') panel.at = source.length - 1; else if (k === '\r' || k === '\n' || k === ' ') { take(source[panel.at]); if (panel.at === source.length - 1) panel = null; else panel.at++; } else if (k === 'a' || k === 'A') { for (const s of source.slice(panel.at)) take(s); panel = null; } else if (['\x1b', '\x11', '\x1a', 'q', 'Q', 'x', 'X'].includes(k)) panel = null; continue;
      }
      if (!['UP', 'DOWN', 'PGUP', 'PGDN', '\x10', '\x0e'].includes(k)) want = null;
      if (k === 'PASTED') enter();
      else if (k === '\r' || k === '\n') {
        // A command on a line of its own. Not in text that is pasted in: a terminal can say so, or else more comes right behind it. A whole line within a moment was not typed by hand, so it is worth waiting for that.
        const s = L[y].c.join('').trim().toUpperCase(), is = x === L[y].c.length && s.match(/^\/(S|X|EX|EXIT|SAVE|SEND|POST|DONE|A|ABORT|CANCEL|QUIT|Q|QUOTE|\?|H|HELP)$/)?.[1], whole = t.lump > s.length && t.lump < 40, c = is && !(t.q.length || Date.now() - began < 60 && !whole && await t.follows()) && is;
        if (!c) enter(); else { L[y].c = []; touch(L[y]); x = 0; if (/^A/.test(c) || c === 'CANCEL' || c === 'QUIT') act = !any() || await ask('Discard this message? Y or N', ['Y', 'N', '\x1b']) === 'Y' ? 'quit' : ''; else if (c[0] === 'Q') openQuote(); else if (c[0] === 'H' || c === '?') await help(); else act = 'save'; }
      }
      else if (k === 'UP') move(-1); else if (k === 'DOWN') move(1); else if (k === 'PGUP' || k === '\x10') move(1 - H()); else if (k === 'PGDN' || k === '\x0e') move(H() - 1);
      else if (k === 'LEFT') { if (x) { do x--; while (x && MARK.test(L[y].c[x])); } else if (y) { y--; x = L[y].c.length; } } else if (k === 'RIGHT') { if (x < L[y].c.length) { do x++; while (MARK.test(L[y].c[x] || '')); } else if (y < L.length - 1) { y++; x = 0; } }
      else if (k === 'WORDL') word(-1); else if (k === 'WORDR') word(1); else if (k === 'TOP') y = x = 0; else if (k === 'BOTTOM') { y = L.length - 1; x = L[y].c.length; }
      else if (k === 'HOME' || k === '\x01') { const r = all(); x = r[here(r)].a; } else if (k === 'END' || k === '\x05') { const r = all(), q = r[here(r)]; x = q.last ? q.b : q.b - 1; }
      else if (k === '\b' || (k === '\x7f' && !t.delkey)) back(); else if (k === 'DEL' || k === '\x7f' || k === '\x04') del(); // a terminal that sends 8 for Backspace sends 127 for Delete
      else if (k === 'INS' || k === '\x16') over = !over; else if (k === '\t') { for (let i = 4 - x % 4; i; i--) type(' '); } else if (k === '\x19' || k === '\x0b') drop(); else if (k === '\x15') putback(); else if (k === '\x0c' || k === '\x12') draw(true);
      else if (k === '\x11') openQuote(); else if (k === '\x1a' || k === '\x13') act = 'save'; else if (k === '\x1b' || k === '\x18' || k === '\x03') act = await choose() || '';
      else if ([...k].length === 1 && k >= ' ' && clean(k)) { if (!x) began = Date.now(); type(k); }
      if (act === 'save') { const n = text().length - most; if (n <= 0) return any() ? text() : null; note = `Too long by ${n}. Delete that much to ${does} it.`; noteAt = Date.now(); t.text('\x07'); } if (act === 'swap') return { swap: text() }; if (act === 'quit') return null;
    }
  } catch (e) { if (e instanceof Hangup) t.cut(text()); throw e; }
  finally { t.full = false; t.redraw = t.poke = null; if (!t.dead) { if (t.cells) t.text('\x1b[?7717l'); t.text('\x1b[0m\x1b[2J\x1b[H'); } }
}
