// A small terminal for the tests: it keeps the screen as a person would see it, and answers when the board asks where the cursor is.
import net from 'node:net';
import { until } from './helpers.js';
import { fromCp437 } from '../lib/term/term.js';

export class Vt {
  constructor(cols = 80, rows = 24, reply = () => {}) { Object.assign(this, { cols, rows, reply, y: 0, x: 0, bg: 40, rest: '', wide: /^[\u3041-\u33ff\u4e00-\u9fff]/u }); this.g = this.empty(); this.scrolled = 0; this.bytes = 0; }
  empty() { return Array.from({ length: this.rows }, () => Array(this.cols).fill(' ')); }
  write(s) {
    this.bytes += s.length; s = this.rest + s; this.rest = ''; const down = () => { if (this.y < this.rows - 1) this.y++; else { this.g.shift(); this.g.push(Array(this.cols).fill(' ')); this.scrolled++; } };
    for (let i = 0; i < s.length;) {
      if (s[i] === '\x1b') { const m = s.slice(i).match(/^\x1b\[([?\d;]*)([@-~])/) || s.slice(i).match(/^\x1b\][^\x07]*\x07/); if (!m) { this.rest = s.slice(i); return; } i += m[0].length; if (m[2]) this.csi(m[1], m[2]); continue; }
      const c = String.fromCodePoint(s.codePointAt(i)); i += c.length;
      if (c === '\r') this.x = 0; else if (c === '\n') down(); else if (c === '\b') this.x = Math.max(0, this.x - 1); else if (c < ' ') continue;
      else if (/^\p{M}/u.test(c)) this.g[this.y][this.x - 1] += c; else { if (this.x >= this.cols) { this.x = 0; down(); } this.g[this.y][this.x++] = c; if (this.wide.test(c)) this.g[this.y][this.x++] = ''; }
    }
  }
  csi(p, f) {
    const a = p.split(';').map(Number), n = Math.max(1, a[0] || 0), fit = () => { this.x = Math.max(0, Math.min(this.cols - 1, this.x)); this.y = Math.max(0, Math.min(this.rows - 1, this.y)); };
    if (f === 'H') { this.y = n - 1; this.x = Math.max(1, a[1] || 1) - 1; fit(); } else if (f === 'A') { this.y -= n; fit(); } else if (f === 'J') { if (a[0] === 2) { this.g = this.empty(); } else { this.g[this.y].fill(' ', this.x); for (let r = this.y + 1; r < this.rows; r++) this.g[r].fill(' '); } } else if (f === 'K') this.g[this.y].fill(' ', this.x); else if (f === 'n') this.reply(`\x1b[${this.y + 1};${Math.min(this.cols, this.x + 1)}R`);
  }
  row(n) { return this.g[n].join('').trimEnd(); }
  get text() { return this.g.map((_, i) => this.row(i)).join('\n'); }
}
// Signs in over Telnet with such a terminal. `keys` sends keys, and `see` waits until a text is on the screen.
export async function screen(b, name, pass, { cols = 80, rows = 24, utf8 = true } = {}) {
  const s = net.connect(b.telnetPort, '127.0.0.1'), v = new Vt(cols, rows, x => s.write(x)), dec = new TextDecoder(); s.on('error', () => {}); if (!utf8) v.reply = x => s.write(x);
  s.on('data', d => { const o = []; for (let i = 0; i < d.length; i++) if (d[i] === 255) i += 2; else o.push(d[i]); v.write(utf8 ? dec.decode(Buffer.from(o), { stream: true }) : fromCp437(Buffer.from(o))); });
  const t = { s, v, get text() { return v.text; }, keys: x => s.write(x), size(c, r) { v.cols = c; v.rows = r; v.g = v.empty(); v.x = v.y = 0; s.write(Buffer.from([255, 250, 31, c >> 8, c & 255, r >> 8, r & 255, 255, 240])); }, async see(x) { try { await until(() => x instanceof RegExp ? x.test(v.text) : v.text.includes(x), `“${x}” on the screen`); } catch (e) { throw new Error(`${e.message}\n${v.text}`); } return v; }, end: () => s.destroy() };
  await t.see('Your username'); t.keys(name + '\r'); await t.see('Password'); t.keys(pass + '\r'); await t.see(/Press a key|Main menu>/); if (/Press a key/.test(t.text)) t.keys(' '); await t.see('Main menu>'); return t;
}
