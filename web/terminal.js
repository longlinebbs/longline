// An ANSI terminal drawn on a canvas with a real 8x16 bitmap face.
import { codes, bits } from './font8x16.js';
import { h, toast } from './ui.js';
import { sound } from './sound.js';

const raw = Uint8Array.from(atob(bits), c => c.charCodeAt(0)), glyph = new Map(codes.map((c, i) => [c, i]));
// The nearest of the sixteen colors for one of the 256: a cube of six by six by six, and grays.
export const near = n => { if (n < 16) return n; if (n > 231) return n < 238 ? 0 : n < 246 ? 8 : n < 254 ? 7 : 15; n -= 16; const l = [Math.floor(n / 36), Math.floor(n / 6) % 6, n % 6], m = Math.max(...l); return m ? l.reduce((c, v, i) => c + (v > m / 2 || v === m ? 1 << i : 0), 0) + (m > 4 ? 8 : 0) : 0; };
const PAL = ['#000000', '#aa0000', '#00aa00', '#aa5500', '#0000aa', '#aa00aa', '#00aaaa', '#aaaaaa', '#555555', '#ff5555', '#55ff55', '#ffff55', '#5c5cff', '#ff55ff', '#55ffff', '#ffffff'];
const CW = 8, CH = 16, DENSE = 3; // drawn at three times size, so it stays even at any width
const sheets = new Map(); // colour -> canvas holding every glyph
function sheet(col) {
  let s = sheets.get(col); if (s) return s; s = document.createElement('canvas'); s.width = CW * 64; s.height = CH * Math.ceil(codes.length / 64); const x = s.getContext('2d'); x.fillStyle = col;
  codes.forEach((_, i) => { for (let r = 0; r < 16; r++) { const b = raw[i * 16 + r]; for (let c = 0; c < 8; c++) if (b & (128 >> c)) x.fillRect((i % 64) * CW + c, (i >> 6) * CH + r, 1, 1); } }); sheets.set(col, s); return s;
}
const FG = [30, 34, 32, 36, 31, 35, 33, 37];
// For the drawing tool: the sixteen colours in the order of the | codes, one cell drawn on a canvas, and the dots of a letter.
export const INK = Array.from({ length: 16 }, (_, n) => PAL[FG[n & 7] - 30 + (n > 7 ? 8 : 0)]), CELL = [CW, CH];
export function cellOn(x, col, row, [ch, f, b]) { const X = col * CW, Y = row * CH; x.fillStyle = INK[b]; x.fillRect(X, Y, CW, CH); if (ch === ' ') return; if (ch === '█') { x.fillStyle = INK[f]; x.fillRect(X, Y, CW, CH); return; } const g = glyph.get(ch.codePointAt(0)) ?? glyph.get(63); x.drawImage(sheet(INK[f]), (g % 64) * CW, (g >> 6) * CH, CW, CH, X, Y, CW, CH); }
export const dotsOf = ch => { const g = glyph.get(ch.codePointAt(0)) ?? glyph.get(63); return raw.subarray(g * 16, g * 16 + 16); };
export const pipe = s => s.replace(/\|([01]\d|2[0-3])/g, (_, n) => +n > 15 ? `\x1b[${FG[n - 16] + 10}m` : `\x1b[${+n > 7 ? 1 : 0};${FG[n & 7]}m`).replace(/\r?\n/g, '\r\n');

export class Screen {
  constructor(cols = 80, rows = 25, label = 'Terminal') { this.cols = cols; this.rows = rows; this.el = h('canvas', { class: 'screen', width: cols * CW * DENSE, height: rows * CH * DENSE, role: 'img', 'aria-label': label }); this.x = this.el.getContext('2d'); this.x.setTransform(DENSE, 0, 0, DENSE, 0, 0); this.x.imageSmoothingEnabled = false; this.back = []; this.scroll = 0; this.reset(); this.state = ''; this.cursor = true; this.paint(); }
  reset() { this.editing = this.brackets = false; this.fg = 7; this.bg = 0; this.bold = this.inv = this.blink = false; this.grid = Array.from({ length: this.rows }, () => this.blank()); this.cx = this.y = 0; this.save = [0, 0]; }
  blank() { return Array.from({ length: this.cols }, () => [32, 7, 0]); }
  write(s) { s = this.state + s; this.state = ''; let i = 0; while (i < s.length) { const c = s[i]; if (c === '\x1b') { if (s[i + 1] === ']') { const end = s.slice(i, i + 300).search(/\x07|\x1b\\/); if (end < 0) { if (s.length - i < 300) { this.state = s.slice(i); break; } i += 2; continue; } const fx = s.slice(i, i + end).match(/^\x1b\]7717;([a-z]+)$/); if (fx) this.onsound?.(fx[1]); i += end + (s[i + end] === '\x07' ? 1 : 2); continue; } const rest = s.slice(i, i + 64), m = rest.match(/^\x1b\[([\d;?]*)([@-~])/) || rest.match(/^\x1b([()][A-Z0-9]|[=>78cM])/); if (!m) { if (rest.length < 64 && /^\x1b(\[[\d;?]*|[()]?)$/.test(rest)) { this.state = s.slice(i); break; } i++; continue; } i += m[0].length; if (m[2]) this.csi(m[1], m[2]); else if (m[1] === '7') this.save = [this.cx, this.y]; else if (m[1] === '8') [this.cx, this.y] = this.save; else if (m[1] === 'c') this.reset(); continue; } const cp = s.codePointAt(i); i += cp > 65535 ? 2 : 1; this.put(cp); } this.scroll = 0; this.dirty(); }
  put(c) {
    if (c === 13) { this.cx = 0; return; } if (c === 10) return this.down(); if (c === 8) { if (this.cx) this.cx--; return; } if (c === 9) { this.cx = Math.min(this.cols - 1, (this.cx | 7) + 1); return; } if (c === 7) { this.onbell?.(); return; } if (c < 32 || c === 127) return;
    if (this.cx >= this.cols) { this.cx = 0; this.down(); } let f = this.fg < 8 && this.bold ? this.fg + 8 : this.fg, b = this.bg; if (this.inv) [f, b] = [b, f]; this.grid[this.y][this.cx++] = [c, f, b];
  }
  down() { if (this.y < this.rows - 1) this.y++; else { this.back.push(this.grid.shift()); if (this.back.length > 1000) this.back.shift(); this.grid.push(this.blank()); } }
  csi(p, f) {
    const priv = p[0] === '?', a = p.replace('?', '').split(';').map(n => +n || 0), n = Math.max(1, a[0]); const clip = () => { this.cx = Math.max(0, Math.min(this.cols - 1, this.cx)); this.y = Math.max(0, Math.min(this.rows - 1, this.y)); };
    switch (f) {
      case 'A': this.y -= n; clip(); break; case 'B': this.y += n; clip(); break; case 'C': this.cx += n; clip(); break; case 'D': this.cx -= n; clip(); break; case 'G': this.cx = n - 1; clip(); break; case 'd': this.y = n - 1; clip(); break; case 'H': case 'f': this.y = n - 1; this.cx = Math.max(1, a[1] || 1) - 1; clip(); break;
      case 'J': if (a[0] === 2 || a[0] === 3) { this.grid = this.grid.map(() => this.blank()); this.cx = this.y = 0; } else if (a[0] === 1) { for (let r = 0; r < this.y; r++) this.grid[r] = this.blank(); this.wipe(0, this.cx + 1); } else { this.wipe(this.cx, this.cols); for (let r = this.y + 1; r < this.rows; r++) this.grid[r] = this.blank(); } break;
      case 'K': a[0] === 2 ? this.wipe(0, this.cols) : a[0] === 1 ? this.wipe(0, this.cx + 1) : this.wipe(this.cx, this.cols); break; case 'X': this.wipe(this.cx, Math.min(this.cols, this.cx + n)); break;
      case 'L': for (let i = 0; i < Math.min(n, this.rows); i++) { this.grid.splice(this.y, 0, this.blank()); this.grid.pop(); } break; case 'M': for (let i = 0; i < Math.min(n, this.rows); i++) { this.grid.splice(this.y, 1); this.grid.push(this.blank()); } break;
      case 'P': this.grid[this.y].splice(this.cx, n); while (this.grid[this.y].length < this.cols) this.grid[this.y].push([32, 7, 0]); break; case '@': for (let i = 0; i < Math.min(n, this.cols); i++) this.grid[this.y].splice(this.cx, 0, [32, 7, 0]); this.grid[this.y].length = this.cols; break;
      case 's': this.save = [this.cx, this.y]; break; case 'u': [this.cx, this.y] = this.save; break; case 'h': case 'l': if (priv && a[0] === 25) this.cursor = f === 'h'; if (priv && a[0] === 7717) this.editing = f === 'h'; if (priv && a[0] === 2004) this.brackets = f === 'h'; break; case 'n': if (a[0] === 6) this.onreply?.(`\x1b[${this.y + 1};${Math.min(this.cols, this.cx + 1)}R`); break;
      case 'm': for (let i = 0; i < a.length; i++) { const v = a[i]; if (v === 0) { this.fg = 7; this.bg = 0; this.bold = this.inv = false; } else if (v === 1) this.bold = true; else if (v === 22) this.bold = false; else if (v === 7) this.inv = true; else if (v === 27) this.inv = false; else if (v >= 30 && v < 38) this.fg = v - 30; else if (v === 39) this.fg = 7; else if (v >= 40 && v < 48) this.bg = v - 40; else if (v === 49) this.bg = 0; else if (v >= 90 && v < 98) this.fg = v - 82; else if (v >= 100 && v < 108) this.bg = v - 92; else if (v === 38 || v === 48) { if (a[i + 1] === 5) { const c = near(a[i + 2] || 0); v === 38 ? this.fg = c : this.bg = c; i += 2; } else i += 4; } } break;
    }
  }
  wipe(a, b) { for (let i = a; i < b; i++) this.grid[this.y][i] = [32, 7, this.bg]; }
  dirty() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.paint(); }); }
  paint() {
    const x = this.x, rows = this.scroll ? [...this.back, ...this.grid].slice(-this.rows - this.scroll, -this.scroll || undefined).slice(0, this.rows) : this.grid; x.fillStyle = PAL[0]; x.fillRect(0, 0, this.cols * CW, this.rows * CH);
    rows.forEach((row, r) => { for (let c = 0; c < this.cols; c++) { const [ch, f, b] = row[c]; if (b) { x.fillStyle = PAL[b]; x.fillRect(c * CW, r * CH, CW, CH); } if (ch === 32) continue; let g = glyph.get(ch); if (ch === 0x2588) { x.fillStyle = PAL[f]; x.fillRect(c * CW, r * CH, CW, CH); continue; } if (g === undefined) g = glyph.get(63); x.drawImage(sheet(PAL[f]), (g % 64) * CW, (g >> 6) * CH, CW, CH, c * CW, r * CH, CW, CH); } });
    if (this.cursor && !this.scroll && !this.still) { x.fillStyle = PAL[7]; x.fillRect(Math.min(this.cx, this.cols - 1) * CW, this.y * CH + 13, CW, 2); }
  }
  lines() { return this.grid.map(r => String.fromCodePoint(...r.map(c => c[0])).trimEnd()); }
}
// A still picture of an ANSI page.
export function still(text, label) { const src = text.replace(/\s+$/, ''), n = src.split('\n').length, w = Math.max(40, ...src.split('\n').map(l => [...l.replace(/\|\d\d/g, '')].length + 1)); const s = new Screen(Math.min(w, 132), n, label); s.still = true; s.el.style.width = s.cols * CW + 'px'; s.write(pipe(src)); return h('div', { class: 'ansi' }, s.el); }

export const SPEEDS = [[0, 'Full speed'], [28800, '28.8k'], [14400, '14.4k'], [2400, '2400'], [300, '300 baud']];
export function terminal({ go = '', speed = 0, fade = 2000, onspeed, onclose } = {}) {
  const cols = innerWidth < 700 && !/^(door|dial):/.test(go) ? 46 : 80; // doors expect 80 columns; the board itself adapts
  const s = new Screen(cols, 25, 'Terminal. The latest text is also available to screen readers.'), live = h('div', { class: 'sr', 'aria-live': 'polite' }), dec = new TextDecoder(); let ws, queue = '', timer, liveT, closed = false;
  const send = t => { if (ws?.readyState === 1) ws.send(t); }; s.onreply = send; s.onsound = n => sound.play(n); s.onbell = () => sound.play('bell');
  const read = () => { clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = s.lines().filter(Boolean).slice(-6).join('\n'); }, 500); };
  const pump = () => { if (!speed) { if (queue) { s.write(queue); queue = ''; read(); } return; } clearInterval(timer); timer = setInterval(() => { const n = Math.max(1, Math.round(speed / 10 * 0.033)); if (queue) { s.write(queue.slice(0, n)); queue = queue.slice(n); read(); } }, 33); };
  const type = h('input', { class: 'termkeys', 'aria-label': 'Type to the terminal', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'send' });
  const KEYS = { Enter: '\r', Backspace: '\x7f', Tab: '\t', Escape: '\x1b', ArrowUp: '\x1b[A', ArrowDown: '\x1b[B', ArrowRight: '\x1b[C', ArrowLeft: '\x1b[D', Home: '\x1b[H', End: '\x1b[F', Delete: '\x1b[3~' };
  const EDIT = { PageUp: '\x1b[5~', PageDown: '\x1b[6~', Insert: '\x1b[2~', ArrowLeft: '\x1b[D', ArrowRight: '\x1b[C', Home: '\x1b[H', End: '\x1b[F', cArrowLeft: '\x1b[1;5D', cArrowRight: '\x1b[1;5C', cHome: '\x1b[1;5H', cEnd: '\x1b[1;5F' }; // while the full-screen editor is open
  type.addEventListener('keydown', e => { if (e.isComposing) return; if (full) el.classList.add('idle'); if (s.editing && EDIT[e.key]) { send(e.ctrlKey && EDIT['c' + e.key] || EDIT[e.key]); return e.preventDefault(); } if (e.key === 'PageUp' || e.key === 'PageDown') { s.scroll = Math.max(0, Math.min(s.back.length, s.scroll + (e.key === 'PageUp' ? 12 : -12))); s.dirty(); return e.preventDefault(); } if (e.key === 'Tab' && !e.ctrlKey) return; if (KEYS[e.key]) { send(KEYS[e.key]); e.preventDefault(); } else if (e.ctrlKey && !e.altKey && /^[a-z]$/i.test(e.key) && !/^[cv]$/i.test(e.key)) { send(String.fromCharCode(e.key.toUpperCase().charCodeAt(0) - 64)); e.preventDefault(); } else if (e.ctrlKey && !e.altKey && e.key === ']') { send('\x1d'); e.preventDefault(); } });
  // Phones often send no key event for Backspace, so one invisible character stays in the box: losing it means Backspace.
  const REST = '\u200b', rest = () => { type.value = REST; }; rest(); type.addEventListener('input', e => { if (e.isComposing) return; send(type.value ? type.value.replaceAll(REST, '') : '\x7f'); rest(); }); type.addEventListener('compositionend', () => { send(type.value.replaceAll(REST, '')); rest(); }); type.addEventListener('paste', e => { e.preventDefault(); const x = e.clipboardData.getData('text').replace(/\r?\n/g, '\r').replaceAll('\x1b', ''); if (x.length > 200000) return toast(`That is ${x.length.toLocaleString('en')} characters. Paste up to 200,000 at a time. Nothing was pasted.`, 'bad'); send(s.brackets ? `\x1b[200~${x}\x1b[201~` : x); });
  s.el.addEventListener('wheel', e => { s.scroll = Math.max(0, Math.min(s.back.length, s.scroll - Math.sign(e.deltaY) * 3)); s.dirty(); e.preventDefault(); }, { passive: false });
  const again = h('button', { class: 'btn primary', hidden: true, onclick: () => dial() }, 'Connect again');
  const pick = h('select', { 'aria-label': 'Text speed', onchange: () => { speed = +pick.value; clearInterval(timer); if (!speed) pump(); else pump(); onspeed?.(speed); } }, SPEEDS.map(([v, l]) => h('option', { value: v, selected: v === speed }, l)));
  function dial() { again.hidden = true; s.reset(); s.dirty(); ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/term?cols=${cols}&rows=25${go ? '&go=' + encodeURIComponent(go) : ''}`); ws.binaryType = 'arraybuffer'; ws.onmessage = e => { queue += dec.decode(e.data, { stream: true }); pump(); }; ws.onclose = () => { if (closed) return; queue += '\r\n\x1b[0;36mLine closed.\x1b[0m\r\n'; pump(); again.hidden = false; wake(); onclose?.(); }; type.focus({ preventScroll: true }); }
  // Fullscreen. The whole page goes fullscreen with the terminal laid over it, so notices still show. Where a browser
  // will not allow that (iPhones), the terminal fills the window instead, and everything else works the same.
  let full = false, real = false; const hushed = [], page = document.documentElement, big = h('button', { class: 'btn', onclick: () => setFull(!full) }, 'Fullscreen');
  function setFull(on) {
    if (on === full) return; full = on; el.classList.toggle('full', on); big.textContent = on ? 'Exit fullscreen' : 'Fullscreen'; hint.hidden = !on; look.hidden = on;
    if (on) { for (let n = el; n.parentElement && n !== document.body; n = n.parentElement) for (const s of n.parentElement.children) if (s !== n && !s.inert && s.id !== 'toasts' && !s.matches('.dropped, dialog, script')) { s.inert = true; hushed.push(s); } document.addEventListener('keydown', esc, true); document.addEventListener('fullscreenchange', change); wake(); page.requestFullscreen?.({ navigationUI: 'hide' })?.then(() => { real = true; if (!full) document.exitFullscreen().catch(() => {}); }, () => {}); }
    else { clearTimeout(idleT); el.classList.remove('idle'); for (const s of hushed.splice(0)) s.inert = false; document.removeEventListener('keydown', esc, true); document.removeEventListener('fullscreenchange', change); if (real && document.fullscreenElement) document.exitFullscreen().catch(() => {}); real = false; }
    if (!closed) type.focus({ preventScroll: true });
  }
  // The bar fades after a moment. Moving the mouse, a tap, or tabbing to it brings it back; typing sends it away.
  let idleT, seen = ''; const settle = () => { clearTimeout(idleT); if (full) idleT = setTimeout(() => { if (bar.contains(document.activeElement) || !again.hidden) return settle(); el.classList.add('idle'); }, fade); }, wake = () => { if (!full) return; el.classList.remove('idle'); settle(); };
  const esc = e => { if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return; e.preventDefault(); e.stopImmediatePropagation(); setFull(false); }, change = () => { if (!document.fullscreenElement) setFull(false); };
  const hint = h('span', { class: 'termhint', role: 'status', hidden: true }, 'Press ESC to exit fullscreen'), look = h('span', { class: 'quiet hint' }, 'Page Up looks back.');
  const bar = h('div', { class: 'row termbar', onfocusin: wake, onchange: () => { if (full) type.focus({ preventScroll: true }); } }, h('label', { class: 'inline' }, 'Text speed ', pick), look, sound.toggle(h), big, hint, again);
  const el = h('div', { class: 'termwrap', onpointerdown: wake, onpointermove: e => { const at = `${e.screenX},${e.screenY}`; if (at !== seen) { const first = !seen; seen = at; if (!first) wake(); } } }, h('div', { class: 'glass', onclick: () => { if (!String(getSelection())) type.focus(); } }, s.el, type), live, bar);
  dial(); el.stop = () => { closed = true; setFull(false); clearInterval(timer); clearTimeout(liveT); ws.close(); }; el.focusKeys = () => type.focus(); return el;
}
