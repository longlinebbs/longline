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

// Gives { text, cols, rows, notes }. Throws an Error with a plain message if it is no drawing.
export function fromAns(bytes) {
  let end = bytes.length, width = 80, notes = [], ice = false;
  if (/^(\x89PNG|GIF8|\xff\xd8\xff|%PDF|PK\x03\x04|RIFF|\x1f\x8b|BM.{4}\0\0)/s.test(String.fromCharCode(...bytes.subarray(0, 8)))) throw new Error('That is a picture or an archive, not an .ANS file.');
  if (end >= 128 && String.fromCharCode(...bytes.subarray(end - 128, end - 123)) === 'SAUCE') { const s = bytes.subarray(end - 128); if (s[94] === 1 && s[95] <= 1) { const w = s[96] | s[97] << 8; if (w >= 1 && w <= 1000) width = w; ice = !!(s[105] & 1); } end -= 128; }
  const eof = bytes.subarray(0, end).indexOf(26); if (eof >= 0) end = eof; bytes = bytes.subarray(0, end); if (!end) throw new Error('That file is empty.');
  // Some programs save modern text instead of the DOS letters. Real DOS drawings are almost never valid UTF-8.
  let src; try { const t = new TextDecoder('utf-8', { fatal: true }).decode(bytes); if (/[^\x00-\x7f]/.test(t)) src = [...t.replace(/^\ufeff/, '')]; } catch { /* DOS letters */ }
  src ||= Array.from(bytes, c => c > 127 ? HI[c - 128] : String.fromCharCode(c)); if (src.includes('\0') && src.filter(c => c === '\0').length > src.length / 20) throw new Error('That does not look like a .ANS file.');
  const grid = [], row = y => grid[y] ||= []; let x = 0, y = 0, sx = 0, sy = 0, fg = 7, bg = 0, bold = false, blink = false, inv = false, bright = 0, rgb = false; const MAX = 1000, clip = () => { x = Math.max(0, Math.min(width - 1, x)); y = Math.max(0, Math.min(MAX - 1, y)); };
  for (let i = 0; i < src.length; i++) {
    const c = src[i], n = c.codePointAt(0);
    if (n === 27 && src[i + 1] === '[') {
      let j = i + 2, p = ''; while (j < src.length && /[\d;?]/.test(src[j])) p += src[j++]; const f = src[j], a = p.replace('?', '').split(';').map(v => +v || 0), k = Math.max(1, a[0]); i = j;
      switch (f) {
        case 'A': y -= k; clip(); break; case 'B': y += k; clip(); break; case 'C': x += k; clip(); break; case 'D': x -= k; clip(); break; case 'G': x = k - 1; clip(); break; case 'H': case 'f': y = k - 1; x = Math.max(1, a[1] || 1) - 1; clip(); break; case 's': sx = x; sy = y; break; case 'u': x = sx; y = sy; break;
        case 'J': if (a[0] === 2) { grid.length = 0; x = y = 0; } break; case 'K': row(y).length = Math.min(row(y).length, x); break; case 't': rgb = true; break;
        case 'm': for (let q = 0; q < a.length; q++) { const v = a[q]; if (v === 0) { fg = 7; bg = 0; bold = blink = inv = false; } else if (v === 1) bold = true; else if (v === 2 || v === 22) bold = false; else if (v === 5 || v === 6) blink = true; else if (v === 25) blink = false; else if (v === 7) inv = true; else if (v === 27) inv = false; else if (v >= 30 && v < 38) fg = v - 30; else if (v === 39) fg = 7; else if (v >= 40 && v < 48) bg = v - 40; else if (v === 49) bg = 0; else if (v >= 90 && v < 98) fg = v - 82; else if (v >= 100 && v < 108) bg = v - 92; else if (v === 38 || v === 48) { rgb = true; q += a[q + 1] === 5 ? 2 : 4; } }
      }
      continue;
    }
    if (n === 13) { x = 0; continue; } if (n === 10) { if (++y >= MAX) break; continue; } if (n === 9) { x = Math.min(width - 1, (x | 7) + 1); continue; } if (n === 0 || n === 7 || n === 8 || n === 27) continue;
    if (x >= width) { x = 0; if (++y >= MAX) break; } let f = (fg & 7) + (bold || fg > 7 ? 8 : 0), b = bg; if (blink && !ice) bright |= 2; if ((blink && ice) || bg > 7) { bright |= 1; } b &= 7; if (inv) [f, b] = [b, f & 7];
    row(y)[x++] = [n < 32 ? LO[n] : n === 127 ? '⌂' : c, (f & 8) | PC[f & 7], PC[b]];
  }
  const out = codesOf(grid);
  while (out.length && !out.at(-1)) out.pop(); if (!out.length) throw new Error('There is no drawing in that file.');
  const cols = Math.max(...grid.slice(0, out.length).map(g => g?.length || 0));
  if (cols > 80) notes.push(`It is ${cols} columns wide. Most terminals show 80, so the right side may wrap.`); if (out.length > 21) notes.push(`It is ${out.length} lines tall, so people on a terminal see it a screen at a time.`);
  if (bright & 1) notes.push('Its bright backgrounds are shown dark.'); if (bright & 2) notes.push('Blinking is left out.'); if (rgb) notes.push('Its 24-bit or 256 colours are left out.');
  return { text: out.join('\n'), cols, rows: out.length, notes };
}
