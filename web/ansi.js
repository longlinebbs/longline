// Turns a .ANS file, as drawn in PabloDraw, Moebius or TheDraw, into an ANSI page with | colour codes.
const HI = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ';
const LO = ' ☺☻♥♦♣♠•◘○◙♂♀♪♫☼►◄↕‼¶§▬↨↑↓→←∟↔▲▼';
const PC = [0, 4, 2, 6, 1, 5, 3, 7]; // terminals count colours red first; the | codes, like DOS, count blue first
const two = n => String(n).padStart(2, '0');

// Every letter a drawing may hold: the ones a DOS screen had.
export const LETTERS = new Set([...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), ...HI.slice(0, -1), ...LO.slice(1), '⌂']), LIKE = { '•': 249, '◘': 254, '○': 111, '◙': 254, '♂': 63, '♀': 63, '♪': 14, '→': 62, '←': 60 };
for (const c of Object.keys(LIKE)) LETTERS.delete(c); // their numbers are commands, such as new line and escape, so no .ANS file can hold them
const blank = [' ', 7, 0];
// A variable: {username}, or {username:20} for exactly 20 places, with > to push it to the right and ^ to the middle.
export const VAR = /\{([a-z_]{2,20})(?::(\d{1,3})([<>^]?))?\}/g;
export function fitVar(v, w, how = '<') { const a = [...String(v)]; if (a.length > w) return w > 3 && a.length > w ? a.slice(0, w - 2).join('') + '..' : a.slice(0, w).join(''); const gap = w - a.length, left = how === '>' ? gap : how === '^' ? gap >> 1 : 0; return ' '.repeat(left) + a.join('') + ' '.repeat(gap - left); }
export const fillVars = (text, get) => String(text).replace(VAR, (m, k, w, a) => { const v = get(k); return v === undefined ? m : w ? fitVar(v, +w, a) : v; });
export const varCode = t => `{${t.k}:${t.w}${t.a && t.a !== '<' ? t.a : ''}}`;
// Rows of [letter, ink 0-15, paper 0-7] into lines with | codes. Each line leaves off the empty cells at its end.
function codesOf(grid) {
  let cf = 7, cb = 0; const out = [];
  for (let r = 0; r < grid.length; r++) {
    const cells = Array.from(grid[r] || [], v => v || blank); while (cells.length && cells.at(-1)[0] === ' ' && !cells.at(-1)[2] && !cells.at(-1)[3]) cells.pop(); let s = '';
    cells.forEach(([ch, f, b, tag], i) => {
      if (tag && cells[i - 1]?.[3] === tag) return; // a variable is written once, at its first place
      if (ch === ' ' && !tag) f = cf; // a space shows no ink, so it needs no change of ink
      if (f !== cf || b !== cb) { if (b !== cb && !b && f > 7) { s += '|07'; cf = 7; cb = 0; } if (f !== cf || (!b && cb)) { s += '|' + two(f); cf = f; if (f < 8) cb = 0; } if (b !== cb) { s += '|' + (16 + b); cb = b; } }
      s += tag ? varCode(tag) : ch === '|' && /\d/.test(cells[i + 1]?.[0] || '') ? '│' : ch;
    }); out.push(s);
  } return out;
}
export const toCodes = grid => { const out = codesOf(grid); while (out.length && !out.at(-1)) out.pop(); return out.join('\n'); };
// And back again.
// `show` gives the words to put in a variable's places while it is being drawn. Each place it takes is marked with the same tag.
export function fromCodes(text, show = null) {
  let f = 7, b = 0; return String(text).split('\n').map(ln => { const row = []; for (const m of ln.matchAll(/\|([01]\d|2[0-3])|\{([a-z_]{2,20}):(\d{1,3})([<>^]?)\}|([^])/gu)) if (m[2]) { const w = Math.max(1, Math.min(160, +m[3])), t = { k: m[2], w, a: m[4] || '<' }; if (show) for (const c of fitVar(show(t.k), w, t.a)) row.push([c, f, b, t]); else for (const c of fitVar(t.k, w)) row.push([c, f, b, t]); } else if (m[1]) { const n = +m[1]; if (n > 15) b = n - 16; else { f = n; if (n < 8) b = 0; } } else row.push([m[5] === '\t' ? ' ' : m[5], f, b]); return row; });
}
// A .ANS file as DOS programs read it, with a SAUCE record saying how wide it is and who drew it.
export function toAns(grid, { title = '', who = '' } = {}) {
  const codes = new Map([...HI].map((c, i) => [c, 128 + i])); [...LO].forEach((c, i) => i && codes.set(c, i)); codes.set('⌂', 127); for (const [c, n] of Object.entries(LIKE)) codes.set(c, n); const out = [27, 91, 48, 109], put = s => { for (const c of s) out.push(c.charCodeAt(0)); };
  const rows = grid.map(r => { const c = Array.from(r, v => v || blank); while (c.length && c.at(-1)[0] === ' ' && !c.at(-1)[2]) c.pop(); return c; }); while (rows.length && !rows.at(-1).length) rows.pop(); const cols = Math.max(80, ...rows.map(r => r.length)); let cf = 7, cb = 0;
  for (const r of rows) { for (const [ch, f, b] of r) { if ((f !== cf && ch !== ' ') || b !== cb) { const ink = ch === ' ' ? cf : f; put(`\x1b[${ink > 7 ? 1 : 0};${30 + PC[ink & 7]};${40 + PC[b]}m`); cf = ink; cb = b; } const n = ch.codePointAt(0); out.push(n < 127 ? n : codes.get(ch) ?? 63); } if (cb) { put('\x1b[0m'); cf = 7; cb = 0; } if (r.length < cols) put('\r\n'); } // a full line moves on by itself
  put('\x1b[0m'); const size = out.length, rec = new Uint8Array(129), say = (s, at, n) => { for (let i = 0; i < n; i++) rec[1 + at + i] = i < s.length ? codes.get(s[i]) ?? (s.charCodeAt(i) < 127 ? s.charCodeAt(i) : 63) : 32; }, d = new Date();
  rec[0] = 26; say('SAUCE00', 0, 7); say(title, 7, 35); say(who, 42, 20); say('', 62, 20); say(`${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}`, 82, 8); for (let i = 0; i < 4; i++) rec[91 + i] = size >> (8 * i) & 255; rec[95] = rec[96] = 1; rec[97] = cols & 255; rec[98] = cols >> 8; rec[99] = rows.length & 255; rec[100] = rows.length >> 8; return new Uint8Array([...out, ...rec]);
}

// The letters and commands of a drawing, `src`, as rows of [letter, ink, paper]. In a post, clearing the screen begins a new one below, so that what was said before it stays.
function paint(src, width, ice, post) {
  const grid = [], row = y => grid[y] ||= []; let x = 0, y = 0, sx = 0, sy = 0, fg = 7, bg = 0, bold = false, blink = false, inv = false, bright = 0, rgb = false, top = 0; const MAX = 1000, clip = () => { x = Math.max(0, Math.min(width - 1, x)); y = Math.max(0, Math.min(MAX - 1, y)); };
  for (let i = 0; i < src.length; i++) {
    const c = src[i], n = c.codePointAt(0);
    if (n === 27 && src[i + 1] === '[') {
      let j = i + 2, p = ''; while (j < src.length && /[\d;?]/.test(src[j])) p += src[j++]; const f = src[j], a = p.replace('?', '').split(';').map(v => +v || 0), k = Math.max(1, a[0]); i = j;
      switch (f) {
        case 'A': y = Math.max(top, y - k); clip(); break; case 'B': y += k; clip(); break; case 'C': x += k; clip(); break; case 'D': x -= k; clip(); break; case 'G': x = k - 1; clip(); break; case 'H': case 'f': y = top + k - 1; x = Math.max(1, a[1] || 1) - 1; clip(); break; case 's': sx = x; sy = y; break; case 'u': x = sx; y = sy; break;
        case 'J': if (a[0] === 2) { if (post) top = grid.length; else grid.length = 0; x = 0; y = top; } break; case 'K': { const r = row(y); if (a[0] === 0) r.length = Math.min(r.length, x); else if (a[0] === 1) for (let q = 0; q <= x && q < r.length; q++) r[q] = undefined; else if (a[0] === 2) r.length = 0; break; } // to the end, up to and with the cursor, or all of it. The cursor stays case 't': rgb = true; break;
        case 'm': for (let q = 0; q < a.length; q++) { const v = a[q]; if (v === 0) { fg = 7; bg = 0; bold = blink = inv = false; } else if (v === 1) bold = true; else if (v === 2 || v === 22) bold = false; else if (v === 5 || v === 6) blink = true; else if (v === 25) blink = false; else if (v === 7) inv = true; else if (v === 27) inv = false; else if (v >= 30 && v < 38) fg = v - 30; else if (v === 39) fg = 7; else if (v >= 40 && v < 48) bg = v - 40; else if (v === 49) bg = 0; else if (v >= 90 && v < 98) fg = v - 82; else if (v >= 100 && v < 108) bg = v - 92; else if (v === 38 || v === 48) { rgb = true; q += a[q + 1] === 5 ? 2 : 4; } }
      }
      continue;
    }
    if (n === 13) { x = 0; continue; } if (n === 10) { if (++y >= MAX) break; continue; } if (n === 9) { x = Math.min(width - 1, (x | 7) + 1); continue; } if (n === 0 || n === 7 || n === 8 || n === 27) continue;
    if (x >= width) { x = 0; if (++y >= MAX) break; } let f = (fg & 7) + (bold || fg > 7 ? 8 : 0), b = bg; if (blink && !ice) bright |= 2; if ((blink && ice) || bg > 7) { bright |= 1; } b &= 7; if (inv) [f, b] = [b, f & 7];
    row(y)[x++] = [n < 32 ? LO[n] : n === 127 ? '⌂' : c, (f & 8) | PC[f & 7], PC[b]];
  }
  return { grid, bright, rgb };
}

// Gives { text, cols, rows, notes }. Throws an Error with a plain message if it is no drawing.
export function fromAns(bytes) {
  let end = bytes.length, width = 80, notes = [], ice = false;
  if (/^(\x89PNG|GIF8|\xff\xd8\xff|%PDF|PK\x03\x04|RIFF|\x1f\x8b|BM.{4}\0\0)/s.test(String.fromCharCode(...bytes.subarray(0, 8)))) throw new Error('That is a picture or an archive, not an .ANS file.');
  if (end >= 128 && String.fromCharCode(...bytes.subarray(end - 128, end - 123)) === 'SAUCE') { const s = bytes.subarray(end - 128); if (s[94] === 1 && s[95] <= 1) { const w = s[96] | s[97] << 8; if (w >= 1 && w <= 1000) width = w; ice = !!(s[105] & 1); } end -= 128; }
  const eof = bytes.subarray(0, end).indexOf(26); if (eof >= 0) end = eof; bytes = bytes.subarray(0, end); if (!end) throw new Error('That file is empty.');
  // Some programs save modern text instead of the DOS letters. Real DOS drawings are almost never valid UTF-8.
  let src; try { const t = new TextDecoder('utf-8', { fatal: true }).decode(bytes); if (/[^\x00-\x7f]/.test(t)) src = [...t.replace(/^\ufeff/, '')]; } catch { /* DOS letters */ }
  src ||= Array.from(bytes, c => c > 127 ? HI[c - 128] : String.fromCharCode(c)); if (src.includes('\0') && src.filter(c => c === '\0').length > src.length / 20) throw new Error('That does not look like a .ANS file.');
  const { grid, bright, rgb } = paint(src, width, ice);
  const out = codesOf(grid);
  while (out.length && !out.at(-1)) out.pop(); if (!out.length) throw new Error('There is no drawing in that file.');
  const cols = Math.max(...grid.slice(0, out.length).map(g => g?.length || 0));
  if (cols > 80) notes.push(`It is ${cols} columns wide. Most terminals show 80, so the right side may wrap.`); if (out.length > 21) notes.push(`It is ${out.length} lines tall, so people on a terminal see it a screen at a time.`);
  if (bright & 1) notes.push('Its bright backgrounds are shown dark.'); if (bright & 2) notes.push('Blinking is left out.'); if (rgb) notes.push('Its 24-bit or 256 colours are left out.');
  return { text: out.join('\n'), cols, rows: out.length, notes };
}

/* ---------- drawings in posts ---------- */
// Words that only make sense in letters of one width: drawings in the blocks and lines of DOS, and columns. Other boards send many of those, and so do their area managers.
const LINED = /[\u2500-\u259f\u25a0].*[\u2500-\u259f\u25a0]/, COLUMNS = /\S {3,}\S|^ {4,}\S|([-=_~*#.+|/\\])(?: ?\1){9,}/;
const signs = x => { const a = x.replace(/\s/g, ''); return a.length > 3 && a.replace(/[^\\/|_()<>=~^`'.,:;#*+-]/g, '').length > a.length * .6; }, odd = x => LINED.test(x) || COLUMNS.test(x) || signs(x);
// Where a drawing that begins at line `i` ends. That is `i` itself when none begins there.
export function drawnTo(lines, i) {
  if (!odd(lines[i])) return i; let j = i, n = 0, dos = false;
  for (; j < lines.length; j++) { const x = lines[j]; if (/^(```|>)/.test(x)) break; if (odd(x)) { n++; dos ||= LINED.test(x); } else if (!(j + 1 < lines.length && odd(lines[j + 1]) && !/^(```|>)/.test(lines[j + 1]) && (!x.trim() || dos))) break; }
  return n >= 3 || dos && n >= 2 ? j : i;
}
// Whether these lines are art, and not only a table or a list in columns.
export const isArt = lines => { const l = lines.filter(x => x.trim()); return l.filter(x => LINED.test(x)).length >= 2 || l.filter(signs).length >= Math.max(3, l.length / 2); };
// Where the lines begin that programs add below a post, such as "--- Mystic BBS" and " * Origin".
export function endOf(lines) { const i = lines.findLastIndex(x => /^---(?: |$)/.test(x)); return i > 0 && lines.length - i <= 8 ? i : lines.length; }
// A post with its colors and moves still in it, as other boards send them, with lines that end in \n. Gives { body, art }: its words where a terminal would put them, and the
// same lines with | codes. Gives null when it is an ordinary post, which is read better without them.
export function artOf(s) {
  if (!s.includes('\x1b[')) return null; const bare = x => x.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '');
  const all = s.split('\n'), end = endOf(all.map(bare)), up = all.slice(0, end), moves = /\x1b\[[0-9;]*[ABCDGHfsu]/.test(s);
  if (!moves) { const l = up.map(bare); let any = false; for (let i = 0; i < l.length && !any; i++) { const j = drawnTo(l, i); any = j > i && isArt(l.slice(i, j)); } if (!any) return null; }
  // Drawings count on a screen of 80 columns. Where nothing does, long lines of words stay whole.
  const wide = x => { let n = 0, most = 0; for (const m of x.matchAll(/\x1b\[([0-9;?]*)([A-Za-z])|[^]/g)) { if (!m[2]) n++; else if (m[2] === 'C') n += +m[1] || 1; else if (m[2] === 'G') n = Math.max(0, (+m[1] || 1) - 1); most = Math.max(most, n); } return most; }, set = /\x1b\[[0-9;]*[ABDHfsu]/.test(s) || up.some(x => wide(x) > 80 && (/\x1b\[\d*[CG]/.test(x) || LINED.test(bare(x))));
  const { grid } = paint([...up.join('\r\n')], set ? 80 : 1000, false, true); if (grid.length >= 1000) return null;
  const codes = codesOf(Array.from(grid)), rows = Array.from(grid, g => Array.from(g || [], v => v ? v[0] : ' ').join('').trimEnd()); while (rows.length && !rows[0] && !codes[0]) { rows.shift(); codes.shift(); } while (rows.length && !rows.at(-1) && !codes.at(-1)) { rows.pop(); codes.pop(); }
  if (!rows.length) return null; const tail = all.slice(end).map(bare), gap = tail.length ? [''] : [];
  return { body: [...rows, ...gap, ...tail].join('\n'), art: codes.join('\n') };
}
