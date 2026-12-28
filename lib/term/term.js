// A character terminal: colour codes, line editing, paging, and notices that do not trample what you are typing.
import { clean, edit, MARK } from './editor.js';

export class Hangup extends Error {}

const HI = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0';
export const LOW = '\0☺☻♥♦♣♠•◘○◙♂♀♪♫☼►◄↕‼¶§▬↨↑↓→←∟↔▲▼';
const TO = new Map([...HI].map((c, i) => [c, 128 + i])); [...LOW].forEach((c, i) => i && TO.set(c, i));
// These share their number with bell, backspace, tab, new line, clear screen and escape. Sent as they are they would be commands, and ← would let anybody write escape codes, so a near likeness goes instead.
for (const [c, n] of Object.entries({ '•': 249, '◘': 254, '○': 111, '◙': 254, '♂': 63, '♀': 63, '♪': 14, '→': 62, '←': 60 })) TO.set(c, n);
const ALT = { '“': '"', '”': '"', '‘': "'", '’': "'", '–': '-', '—': '-', '…': '...', '©': '(c)', '™': '(tm)', '×': 'x' };
export function toCp437(s) { const out = []; for (const ch of s) { const c = ch.codePointAt(0); if (c < 127) out.push(c); else if (TO.has(ch)) out.push(TO.get(ch)); else if (ALT[ch]) for (const a of ALT[ch]) out.push(a.charCodeAt(0)); else { const base = ch.normalize('NFD')[0]; out.push(base.charCodeAt(0) < 127 ? base.charCodeAt(0) : 63); } } return Buffer.from(out); }
export const fromCp437 = b => { let s = ''; for (const c of b) s += c < 128 ? String.fromCharCode(c) : HI[c - 128]; return s; };

// The names of the keys that only the full-screen editor uses. The second row is what programs of the DOS days send.
const KEYS = { H: 'HOME', F: 'END', '1~': 'HOME', '7~': 'HOME', '4~': 'END', '8~': 'END', '2~': 'INS', '3~': 'DEL', '5~': 'PGUP', '6~': 'PGDN', cC: 'WORDR', cD: 'WORDL', cH: 'TOP', cF: 'BOTTOM', A: 'UP', B: 'DOWN', C: 'RIGHT', D: 'LEFT',
  K: 'END', V: 'PGUP', U: 'PGDN', '@': 'INS', L: 'INS' };
const count = n => `${n.toLocaleString('en')} character${n === 1 ? '' : 's'}`;
const HARD = 120000, MOST = 1000, LONGEST = 60000; // lines in the line editor, and characters in a message, as in core.js
// What the line editor does on a line of its own, and how messages end in other programs.
const COMMAND = /^\/(S|X|EX|EXIT|SAVE|SEND|POST|DONE|A|ABORT|CANCEL|L|D|Q|\?|H|HELP|F|FULL)$/i, ENDS = /^([XSQZ.]|EX|EXIT|QUIT|SAVE|SEND|END|DONE|:WQ?|:X|:Q!?|\/Q|\/QUIT)$/i;
const FG = [30, 34, 32, 36, 31, 35, 33, 37];
// |00-|15 set the foreground, |16-|23 the background, |CR is not supported on purpose: pages hold real newlines.
export const paint = (s, colour = true) => s.replace(/\|([01]\d|2[0-3])/g, (_, n) => { if (!colour) return ''; n = +n; return n > 15 ? `\x1b[${FG[n - 16] + 10}m` : `\x1b[${n > 7 ? 1 : 0};${FG[n & 7]}m`; }).replace(/\x01/g, '');
// Text from callers: no escape sequences, and no colour codes they could use to disguise things.
export const safe = s => String(s ?? '').replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f]/g, '').replace(/\|(?=\d)/g, '|\x01');
export const bare = s => s.replace(/\|([01]\d|2[0-3])/g, '').replace(/\x01/g, '').replace(/\x1b\[[\d;?]*[A-Za-z]/g, '');
// What stands at the right is a number, and one that is cut off is another number, so it is never cut.
export const pad = (s, n, right) => { s = String(s ?? ''); const l = bare(s).length; if (l > n && right) return s; if (l > n) return s === bare(s) ? s.slice(0, n) : s; return right ? ' '.repeat(n - l) + s : s + ' '.repeat(n - l); };
// The first n letters of a word and the rest, with colour codes kept whole.
const cut = (word, n) => { let i = 0, seen = 0; while (i < word.length) { const code = word.slice(i).match(/^(?:\|(?:[01]\d|2[0-3])|\x01)/); if (code) { i += code[0].length; continue; } if (seen === n) break; const c = word.codePointAt(i) > 0xffff ? 2 : 1; if (seen + c > n && seen) break; seen += c; i += c; } return [word.slice(0, i), word.slice(i)]; };
// Breaks at spaces. A word too long for any row starts on the row it belongs to and runs on, and so does one that would leave a row nearly empty, such as a web address after a name.
export function wrap(s, w) {
  const out = []; for (const para of String(s).split('\n')) {
    let ln = ''; for (let word of para.split(' ')) {
      const at = bare(ln).length, long = bare(word).length;
      if (at + (ln ? 1 : 0) + long > w && (long > w || (at > 0 && at < w / 3)) && w - at - 1 > 3) { const [head, rest] = cut(word, w - at - (ln ? 1 : 0)); out.push(ln ? ln + ' ' + head : head); ln = ''; word = rest; }
      while (bare(word).length > w) { if (ln) { out.push(ln); ln = ''; } const [head, rest] = cut(word, w); out.push(head); word = rest; }
      if (bare(ln).length + bare(word).length + (ln ? 1 : 0) > w) { out.push(ln); ln = word; } else ln = ln ? ln + ' ' + word : word || (para.startsWith(' ') ? ' ' : '');
    } out.push(ln);
  } return out;
}

// One line as the rows it takes on a screen this wide, each with the colours that hold there.
export function rowsOf(s, cols) {
  s = String(s); if (!s.includes('\n') && bare(s).length <= cols) return [s]; let fg = '', bg = ''; const out = [];
  for (const line of s.split('\n')) for (const row of bare(line).length > cols ? wrap(line, cols - 1) : [line]) { out.push(bg + fg + row); for (const [code, n] of row.matchAll(/\|([01]\d|2[0-3])/g)) if (+n > 15) bg = code; else fg = code; }
  return out;
}
// A list as lines. An entry that is itself a list of lines is kept together, and when any entry has more than one line, an empty line stands between them all,
// so that it is plain where one ends and the next begins. A list with one line for each stays close together.
export const spaced = entries => entries.some(x => Array.isArray(x) && x.length > 1) ? entries.flatMap((x, i) => i ? ['', ...[].concat(x)] : [].concat(x)) : entries.flat();

// Keys that wait. Taking the first one away costs the same however many there are, which an array cannot do.
class Keys {
  constructor() { this.all = []; this.head = 0; }
  get length() { return this.all.length - this.head; }
  set length(n) { if (n === 0) { this.all = []; this.head = 0; } }
  push(k) { this.all.push(k); }
  shift() { if (!this.length) return undefined; const k = this.all[this.head]; this.all[this.head++] = undefined; if (this.head === this.all.length) this.length = 0; return k; }
  join(s) { return this.all.slice(this.head).join(s); }
}

export class Term {
  constructor({ write, charset = 'utf8', cols = 80, rows = 24, colour = true }) { this._write = write; this.charset = charset; this.cols = cols; this.rows = rows; this.colour = colour; this.q = new Keys(); this.hows = new Keys(); this.served = 0; this.wait = null; this.edit = null; this.dead = false; this.raw = null; this.held = []; this.evicted = ''; this.asking = null; this.helper = null; this.waits = ''; this.wire = null; this.moving = null; this.gap = this.blank = this.shown = false; this.full = this.oneline = false; this.tail = ''; this.redraw = this.poke = this.where = null; this.saves = []; this.going = null; this.about = ''; this.wrote = ''; this.cr = false; this.writing = this.pasting = false; this.base = ''; this.batch = 0; this.when = 0; this.last = null; this.how = null; this.spilled = 0; this.place = () => ''; this.delkey = false; }
  bytes(b) { if (!this.dead) this._write(b); }
  text(s) { this.gap = this.blank = false; this.bytes(this.charset === 'utf8' ? Buffer.from(s) : toCp437(s)); this.helper?.show(s); }
  out(s) { this.text(paint(s, this.colour).replace(/\r?\n/g, '\r\n')); }
  say(s = '') { s = String(s); if (!s && this.gap) { this.gap = false; return; } this.out((bare(s).length > this.cols ? wrap(s, this.cols - 1).join('\n') : s) + '|07\n'); this.blank = !s; }
  // A named effect in the browser's terminal. Over Telnet, the moments worth hearing ring the bell if the member asked for it.
  sound(name) { if (this.fx) this.text(`\x1b]7717;${name}\x07`); else if (this.bell && ['turn', 'level', 'tide', 'down', 'win', 'big', 'jackpot', 'call', 'hurt'].includes(name)) this.text('\x07'); }
  cls() { this.text(this.colour ? '\x1b[0m\x1b[2J\x1b[H' : '\r\n\r\n'); }
  // A title, with an empty line under it. Whoever asks for one there too does not get a second.
  rule(title) { if (title && this.helper) title += `|08, |12${safe(this.helper.name)} sees this`; const w = Math.min(this.cols, 80) - 1; if (!title) return this.say('|03' + '─'.repeat(w)); this.say(`|03──|11 ${title} |03${'─'.repeat(Math.max(0, w - bare(title).length - 4))}`); this.say(); this.gap = this.shown = true; }
  kill() { this.dead = true; const w = this.wait; this.wait = null; w?.no(new Hangup()); this.raw?.(null); this.moving?.stop(); this.asking?.done(null); }

  /* input arrives as text, already decoded */
  input(s) {
    if (this.asking) return this.#answer(s); if (this.helper?.end && s === '\x1b') { this.helper.end(); if (!this.raw) return; }
    if (this.raw) return this.raw(s);
    if (this.full || this.writing) { // a key can arrive in two pieces, and Esc alone is a key too
      s = this.tail + s; this.tail = ''; clearTimeout(this.tailing); const m = s.match(/\x1b(?:O|\[[\d;]*)?$/); if (m) { this.tail = m[0]; s = s.slice(0, m.index); this.tailing = setTimeout(() => { const [a, ...b] = this.tail; this.tail = ''; for (const c of [a, ...b]) if (c) this.#give(c); }, 150); }
    }
    this.batch++; this.when = Date.now();
    for (let i = 0; i < s.length; i++) {
      let c = s[i];
      if (c === '\n' && this.cr) { this.cr = false; continue; } this.cr = c === '\r'; // the two together are one Enter, also when they arrive apart
      if (c === '\x1b' && s[i + 1] === '[') { const m = s.slice(i, i + 40).match(/^\x1b\[([\d;]*)([@A-Za-z~])/); if (m) { i += m[0].length - 1; if (m[2] === 'R' && this.where) this.where(m[1]); if (this.writing && m[0] === '\x1b[200~') this.pasting = true; if (m[0] === '\x1b[201~') this.pasting = false; if (this.pasting) continue; c = (this.full && KEYS[m[2] === '~' ? parseInt(m[1]) + '~' : (/;[3-6]$/.test(m[1]) ? 'c' : '') + m[2]]) || { A: 'UP', B: 'DOWN', C: 'RIGHT', D: 'LEFT' }[m[2]] || ''; if (!c) continue; } }
      else if (c === '\x1b' && this.full && s[i + 1] === 'O' && KEYS[s[i + 2]]) { c = KEYS[s[i + 2]]; i += 2; }
      else if (c >= '\ud800' && c <= '\udbff') { c += s[++i] || ''; }
      if (this.pasting) { if (c === '\r' || c === '\n') c = 'PASTED'; else if (c < ' ' && c !== '\t' || c === '\x7f') continue; } // what is pasted is text, and no key in it does anything
      this.#give(c);
    }
  }
  // With each key goes how it came: in which piece of what arrived, when, and whether it was pasted.
  #give(c) {
    if (c === '\b') this.delkey = true; const how = { batch: this.batch, at: this.when, pasted: this.pasting }; if (this.wait) { const w = this.wait; this.wait = null; this.last = how; w.ok(c); return; }
    if (this.q.length < (this.full || this.writing ? 400000 : 4096)) { this.q.push(c); this.hows.push(how); } else this.spilled++;
  }
  // Puts a question to somebody whatever they are doing, and gives them back what they were typing when they have answered it. The whole word has to be typed, so that
  // nobody says yes by going on with what they were at. True, false, or null when they did not answer.
  question(s, ms) {
    return new Promise(ok => {
      const done = v => { if (!this.asking) return; clearTimeout(timer); this.asking = null; if (!this.dead) { this.say(); if (!v) this.again(); } ok(v); }, timer = setTimeout(() => done(null), ms); this.asking = { buf: '', done }; if (this.full) this.cls(); else if (this.edit || this.waits) this.text('\r\n'); this.say(); this.sound('call'); for (const x of s.split('\n')) this.say(x); this.#ask();
    });
  }
  #ask() { this.out('|03Type |14YES|03 and press Enter to allow it, or |14NO|03: |15'); }
  #answer(s) { for (const c of s.replace(/\x1b\[[\d;]*[A-Za-z~]/g, '')) { const a = this.asking; if (!a) return; if (c === '\r') { const w = a.buf.trim(); a.buf = ''; this.text('\r\n'); if (/^yes$/i.test(w)) a.done(true); else if (/^no?$/i.test(w)) a.done(false); else this.#ask(); } else if (c === '\b' || c === '\x7f') { if (a.buf) { a.buf = a.buf.slice(0, -1); this.text('\b \b'); } } else if (c >= ' ' && a.buf.length < 40) { a.buf += c; this.text(c); } } }
  // Shows again what they were being asked before something else took the screen.
  again() { if (this.redraw) return this.redraw(); const e = this.edit; if (e) { e.echo = ''; this.out(e.pr() + '|15'); this.text(e.mask ? '*'.repeat(e.buf.length) : e.buf.join('')); } else if (this.waits) this.out(this.waits); this.drain(true); }
  // Ends whatever this person is doing, as if they had disconnected, and sends them back to the menu with a word of why.
  evict(why) { this.evicted = why; this.flush(); const w = this.wait; this.wait = null; w?.no(new Hangup()); this.raw?.(null); this.moving?.stop('stopped'); }
  // The next key. Now and then, in a long run of them, everybody else gets a turn first.
  key() { if (this.dead || this.evicted) return Promise.reject(new Hangup()); if (this.q.length) { this.last = this.hows.shift() || null; const k = this.q.shift(); return ++this.served % 1000 ? Promise.resolve(k) : new Promise(ok => setImmediate(ok, k)); } return new Promise((ok, no) => { this.wait = { ok, no }; }); }
  flush() { this.q.length = this.hows.length = 0; }

  // What was shown under a title, or a list, does not run into the question after it.
  #apart() { if (this.shown && !this.blank) this.say(); this.shown = false; }
  async line(prompt = '', { max = 200, mask = false, init = '', left, whole = false, tabs = false } = {}) { // `left` hears what was typed when the connection ends in the middle of it. With `whole`, what is too long is not cut: it stays there to be shortened. `tabs` go to the next fourth place
    this.#apart(); this.wrote = '';
    const pr = () => typeof prompt === 'function' ? prompt() : prompt; const e = this.edit = { pr, buf: [...init], mask, echo: '' }, came = e.buf.map(() => null), room = whole ? Math.max(max, HARD) : max; let first = null; this.out(pr() + '|15'); if (init) this.text(init); this.drain();
    const pop = () => { e.buf.pop(); came.pop(); }, shown = () => { const s = e.echo; e.echo = ''; if (s) this.text(s); }, echo = s => { e.echo += s; if (!this.q.length || e.echo.length > 2000) shown(); }; // what comes in one go is shown in one go
    try {
      for (;;) {
        const k = await this.key(); this.onKey?.();
        first ??= this.last; if (k === '\r' || k === '\n' || k === 'PASTED' || k === '\b' || k === '\x7f' || k === '\x15') shown();
        if (k === '\r' || k === '\n' || k === 'PASTED') {
          this.text('\r\n'); this.out('|07'); const s = e.buf.join(''); if (whole && s.length > max) { this.say(`|12That is ${count(s.length - max)} too long. |07It can have ${max.toLocaleString('en')}. Backspace takes some away, and Ctrl-U all of it.`); this.out(pr() + '|15'); this.text(s); continue; }
          this.how = { first: first?.batch, batch: this.last?.batch, at: this.last?.at, pasted: k === 'PASTED' || came.some(x => x?.pasted) }; return s;
        }
        if (k === '\b' || k === '\x7f') { if (e.buf.length) { while (e.buf.length > 1 && MARK.test(e.buf.at(-1))) pop(); pop(); this.text('\b \b'); } } else if (k === '\x15') { while (e.buf.length) { pop(); this.text('\b \b'); } }
        else if (k === '\t' && !mask) for (let i = tabs ? 4 - e.buf.length % 4 : 1; i && e.buf.length < room; i--) { e.buf.push(' '); came.push(this.last); echo(' '); }
        else if ([...k].length === 1 && k >= ' ') { if (e.buf.length < room) { e.buf.push(k); came.push(this.last); echo(mask ? '*' : k); } else this.spilled++; }
      }
    } catch (x) { if (x instanceof Hangup) left?.(e.buf.join('')); throw x; } finally { this.edit = null; }
  }
  // Takes away a line just typed, and its prompt, over as many rows as it filled. For when it is about to be shown again another way.
  unline(prompt, typed) { if (this.colour) this.text(`\x1b[${Math.max(1, Math.ceil((bare(prompt).length + [...typed].length) / this.cols))}A\r\x1b[J`); }
  // One key from a set, without Enter.
  async pick(prompt, keys) { this.#apart(); this.wrote = ''; this.out(prompt); this.waits = prompt; this.drain(); for (;;) { const k = (await this.key()).toUpperCase(); this.waits = ''; this.onKey?.(); if (k === '\r' && keys.includes('\r')) { this.say(); return k; } if (keys.includes(k)) { this.say('|15' + k); return k; } this.waits = prompt; } }
  async yes(prompt) { return await this.pick(`|03${prompt} |11(Y/N) `, ['Y', 'N']) === 'Y'; }
  async pause() { this.#apart(); this.out(this.waits = '|08[ Press a key ]|07'); this.drain(); await this.key(); this.waits = ''; this.text('\r                 \r'); }
  // Show lines a screen at a time, as `spaced` sets them out. What counts is the rows they take, so a long line counts for all of its own. Under a title it leaves room for that too, so that it does not run off the top. Nobody is stopped for the last three lines. Returns false if the member stopped.
  async page(lines) {
    lines = (typeof lines === 'string' ? lines.split('\n') : spaced(lines)).flatMap(x => rowsOf(x, this.cols)); const h = Math.max(5, this.rows - 2); let n = this.gap ? Math.min(3, h - 3) : 0, all = false; if (this.gap && lines[0] === '') lines = lines.slice(1);
    for (const [i, ln] of lines.entries()) { this.say(ln); if (++n >= h && !all && lines.length - i > 4) { this.out('|08[ Enter: more, C: continue, Q: stop ]|07'); const k = (await this.key()).toUpperCase(); this.text('\r                                     \r'); if (k === 'Q') return false; if (k === 'C') all = true; n = 0; } } if (lines.length > 1) this.shown = true; return true;
  }
  // Something happened elsewhere. Print it above the line being typed; hold it while a door has the screen.
  // `secret` is for words that somebody who helps them, and sees their screen, should not see.
  notify(s, secret) { if (this.raw && !this.moving) return; if (secret) s = { s }; if (this.asking || !this.edit) { this.held.push(s); if (this.held.length > 50) this.held.shift(); if (!this.asking) this.poke?.(); return; } this.#over(s); }
  #hush(s, fn) { if (typeof s === 'string') return fn(s); const h = this.helper; this.helper = null; try { fn(s.s); } finally { this.helper = h; } }
  #over(s) { if (typeof s !== 'string') return this.#hush(s, x => this.#over(x)); const e = this.edit, up = Math.ceil((bare(e.pr()).split('\n').pop().length + e.buf.length) / this.cols) - 1; this.text(!this.colour ? '\r\n' : up > 0 ? `\x1b[${up}A\r\x1b[J` : '\r\x1b[K'); this.say(s); e.echo = ''; this.out(e.pr() + '|15'); this.text(e.mask ? '*'.repeat(e.buf.length) : e.buf.join('')); }
  // Prints what was held. A blank line sets it apart from what came before, unless `close` is true.
  drain(close) { const h = this.held.splice(0); if (!h.length) return; if (this.edit) for (const s of h) this.#over(s); else { if (!close) this.say(); for (const s of h) this.#hush(s, x => this.say(x)); } }
  // Whether the full-screen editor can be used here: the terminal has to say where its cursor is, and that also tells how large it really is. Asked once.
  async fits() {
    if (!this.colour || this.oneline) return false;
    if (this.sees === undefined) { this.text('\x1b[999;999H\x1b[6n'); const at = await new Promise(ok => { const tm = setTimeout(() => ok(''), 1500); this.where = s => { clearTimeout(tm); ok(s); }; }); this.where = null; const [r, c] = at.split(';').map(Number); this.sees = r > 1 && c > 1; if (this.sees) { this.rows = Math.min(200, r); this.cols = Math.min(400, c); } else this.text('\r\n'); if (this.dead || this.evicted) throw new Hangup(); }
    return this.sees && this.rows >= 10 && this.cols >= 40;
  }
  // Somebody writes a message. `quote` is the one they answer, `title` says what it is, and `init` is text to go on with. Null when they give up.
  async compose(quote = '', { title = '', init = '', about = '', does = 'save', most = LONGEST } = {}) { // `about` tells apart what is changed here, such as one draft from another. `does` is what the line editor calls saving: save, send or post. `most` is how long it can be
    this.about = about; this.base = clean(init).trimEnd(); const rec = await this.#recover(init); let spare = rec?.spare || []; if (rec) init = rec.text; this.going = rec;
    let marks = false; this.writing = true;
    try {
      for (;;) {
        const full = await this.fits(); if (!marks && this.colour && (this.sees || this.sees === undefined && this.charset === 'utf8')) { marks = true; this.text('\x1b[?2004h'); } // asks the terminal to say what is pasted
        const r = full ? await edit(this, { quote, title, init: [init, ...spare].join('\n'), most }) : await this.lines(quote, init, { does, most, spare }); if (typeof r?.swap !== 'string') { this.flush(); this.forget(rec); this.drain(); this.wrote = r || ''; return r; }
        this.oneline = full; this.prefers?.(this.oneline); init = r.swap; spare = [];
      }
    } finally { this.going = null; this.writing = this.pasting = false; if (marks && !this.dead) this.text('\x1b[?2004l'); }
  }
  // What somebody was writing when the connection ended, or what the board did not take, waits in `saves`, for a day. It is offered when they write in the same part of the board again, and for a
  // text that was there already, only with that text. Not elsewhere: a letter is not for whoever is watching a forum. It stays there until they save it, discard it or its time is up, so a second lost connection takes nothing.
  get kept() { this.saves.splice(0, this.saves.length, ...this.saves.filter(k => Date.now() - k.at < 86400000)); return this.saves.at(-1) || null; }
  async #recover(init) {
    if (!this.kept) return null; const here = this.place(), about = this.about;
    for (const k of this.saves.filter(k => k.place === here && k.about === about).reverse()) {
      if (k.text === this.base) { this.forget(k); continue; } // it says nothing that is not saved
      this.say(`|07${init ? 'You have changes to this text that were not saved' : 'A message you were writing was not sent'}: |15“${safe(k.text.replace(/\s+/g, ' ').trim().slice(0, 40))}...”`); if (await this.yes('Resume this message?')) return k;
      if (await this.yes('Discard the recovered copy?')) this.forget(k); else this.say('|07You can resume this copy later in this section.');
    }
    return null;
  }
  forget(k) { const i = this.saves.indexOf(k); if (i >= 0) this.saves.splice(i, 1); }
  lost(text, spare = []) { // the last one that was worked on is at the end, and when there are more than five the first one goes
    let k = this.going; if (k && this.saves.includes(k)) { if (k.text !== text || spare.join('\n') !== (k.spare || []).join('\n')) { this.forget(k); Object.assign(k, { text, spare, at: Date.now() }); this.saves.push(k); } } else { k = { text, place: this.place(), about: this.about, at: Date.now(), ...(spare.length ? { spare } : {}) }; this.saves.push(k); if (this.saves.length > 5) this.saves.shift(); } this.unsent?.(k); return k;
  }
  cut(text, spare = []) { if (text.trim() && (this.going || spare.length || clean(text).trimEnd() !== this.base)) this.lost(text, spare); } // the connection ended. What is as it was before needs no keeping
  // Whether more text comes right behind a line. Then it was not typed by hand, and a command in it is only text.
  async follows() { if (!this.q.length) await new Promise(r => setTimeout(r, 80)); return this.q.length > 0; }
  untaken() { const s = this.wrote; this.wrote = ''; if (s) this.lost(s); return !!s; }
  // Multi-line message editor in the old style.
  async lines(quote, init = '', { does = 'save', most = LONGEST, spare = [] } = {}) { // `spare` are lines that wait until there is room for them
    const out = init ? init.split('\n') : []; spare = [...spare]; try { return await this.#lines(quote, out, { does, most, spare, left: half => { if (half.trim() && !COMMAND.test(half.trim())) (out.length < MOST ? out : spare).push(half); } }); } catch (e) { if (e instanceof Hangup) this.cut(out.join('\n').trimEnd(), spare); throw e; }
  }
  async #lines(quote, out, { does, most, spare, left }) {
    const does_ = `${does}s`; this.say(`|08Type your message. On a new line: |07/S|08 ${does_} it, |07/A|08 discards it, |07/L|08 lists, |07/D|08 deletes the last line` + (quote ? ', |07/Q|08 quotes' : '') + '.');
    const full = this.colour && this.sees !== false; if (out.length) for (const x of out) this.say('  ' + safe(x)); const any = () => out.some(x => x.trim()); let empty = 0, told = false, next = null, by = null, warned = false; this.spilled = 0;
    // Every line goes in here, so there are never more than there can be. `by` is how the last one came.
    const add = s => { if (out.length < MOST) { out.push(s); by = this.how; return true; } this.say(`|12That line was not added. |07A message can have ${MOST} lines here: |14/S|07 ${does_} it, |14/D|07 deletes the last line, |14/A|07 discards it.`); return false; };
    const wait = () => this.say(`|14${spare.length === 1 ? 'A line that you were typing does not fit' : `${spare.length} lines do not fit`}: |15“${safe(spare[0].trim().slice(0, 40))}”|07. A message can have ${MOST} lines here. |14/D|07 deletes the last line, and then it is added${full ? '. |14/F|07 opens the full-screen editor, where it fits' : ''}.`); if (spare.length) wait();
    // Did somebody type this line on purpose? Not when it was pasted, when it came in one piece with the text before it, or when it came right after that faster than fingers go, and not when more comes right behind it.
    const typed = async s => { const h = this.how; return !h?.pasted && !(by && (h?.first === by.batch || h?.first !== h?.batch && h?.at - by.at < 40 * (s.length + 1))) && !await this.follows(); };
    const done = () => { if (spare.length && !warned) { warned = true; wait(); this.say(`|07Or type |14/S|07 again to leave it out.`); return; } if (!any()) return { text: null }; const s = out.join('\n').trimEnd(), n = s.length - most; if (n <= 0) return { text: s }; this.say(`|12This is ${n.toLocaleString('en')} character${n === 1 ? '' : 's'} too long. |07Delete lines with |14/D|07${full ? ', or change it in the full-screen editor with |14/F|07' : ''}.`); };
    for (;;) {
      const again = next !== null, s = next ?? await this.line('|03: ', { max: HARD, tabs: true, left }), c = s.trim().toUpperCase(); next = null;
      if (this.spilled) { this.say(`|12${count(this.spilled)} did not fit and ${this.spilled === 1 ? 'was' : 'were'} left out.`); this.spilled = 0; }
      // Nothing is sent, thrown away or changed by a line in the middle of what somebody pastes.
      const text = (COMMAND.test(c) || any() && ENDS.test(c)) && !again && !await typed(s);
      if (text) { if (COMMAND.test(c) && add(s)) this.say(`|08${safe(s.trim())} was added as text, because it came together with other text. |07/D|08 takes it out again. |07/S|08 on its own ${does_} your message.`); else if (!COMMAND.test(c)) add(s); continue; }
      if (/^\/(S|X|EX|EXIT|SAVE|SEND|POST|DONE)$/.test(c)) { const r = done(); if (r) return r.text; continue; } if (/^\/(A|ABORT|CANCEL)$/.test(c)) return null; if (c === '/L') { out.forEach(x => this.say('  ' + safe(x))); continue; } if (c === '/D') { out.pop(); warned = false; if (spare.length && out.length < MOST) { const x = spare.shift(); add(x); this.say(`  ${safe(x)}`); } continue; }
      if (c === '/Q' && quote) { for (const q of wrap(quote, 70).slice(0, 20)) { if (!add('> ' + q)) break; this.say('  > ' + safe(q)); } continue; } if (/^\/(\?|H|HELP)$/.test(c)) { this.say(`|07/S|08 ${does_} your message, |07/A|08 discards the message, |07/L|08 lists what you wrote, |07/D|08 deletes the last line` + (quote ? ', |07/Q|08 quotes the message you answer' : '') + (full ? ', |07/F|08 opens the full-screen editor' : '') + '.'); continue; }
      if (/^\/(F|FULL)$/.test(c)) { if (full) return { swap: [...out, ...spare].join('\n') }; this.say('|07This terminal cannot show the full-screen editor.'); continue; }
      // Every program ends a message in its own way. Somebody who tries another one's way is asked. The answer is a whole line, so that nothing of it is lost when it was meant as text.
      if (any() && ENDS.test(c)) {
        const asked = this.how;
        const a = await this.line(`|03Finished? |14S|03 ${does_} your message, |14A|03 discards it, |14Enter|03 goes on: |15`, { max: HARD, tabs: true }), k = a.trim().toUpperCase().replace(/^\//, ''), more = /^[SA]$/.test(k) && (this.how.first === asked.batch || !await typed(a)); if (k === 'S' && !more) { const r = done(); if (r) return r.text; continue; } if (k === 'A' && !more) return null; if (!c.startsWith('/')) add(s); if (more) add(a); else if (k) next = a; continue;
      }
      if (c) empty = 0; else if (++empty === 2 && !told && any()) { told = true; this.say(`|08Finished? |07/S|08 ${does_} your message. |07/?|08 shows what else you can type.`); }
      add(s);
    }
  }
}
