// QWK, the packet that offline readers have used since 1987: a zip with every message in records of 128 bytes, and one like it that brings the replies back.
import { need } from '../../lib/core.js';
import { fromCp437, toCp437 } from '../../lib/term/term.js';
import { unzip, zip } from '../../lib/zip.js';

const BLOCK = 128, END = 0xe3, p2 = n => String(n).padStart(2, '0'), day = d => `${p2(d.getMonth() + 1)}-${p2(d.getDate())}-${p2(d.getFullYear() % 100)}`, clock = d => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
// The byte for π means the end of a line in a packet, so it is spelled out.
const dos = s => toCp437(String(s).replace(/π/g, 'pi').replace(/\r\n?/g, '\n').replace(/\t/g, '    ').replace(/[\x00-\x09\x0b-\x1f\x7f]/g, ''));
const put = (b, s, at, n) => { const x = Buffer.isBuffer(s) ? s : dos(String(s).replace(/\n/g, ' ')); b.fill(0x20, at, at + n); x.copy(b, at, 0, Math.min(n, x.length)); };
// Lines of 76, for readers that cut off what is longer. A word that is longer than that, such as an address on the web, is left whole.
export const lines = s => String(s).split('\n').flatMap(l => { if (l.length <= 78) return [l]; const mark = l.match(/^(>+ ?)/)?.[1] || '', out = []; let x = ''; for (const w of l.slice(mark.length).split(' ')) { if (x && mark.length + x.length + 1 + w.length > 76) { out.push(mark + x); x = w; } else x = x ? x + ' ' + w : w || ' '; } out.push(mark + x); return out; });
// m: { conf, id, at, to, from, subject, ref, body, priv, seen }
export function record(m) {
  const long = dos(m.subject).length > 25 ? [`Subject: ${m.subject}`, ''] : [], text = dos([...long, ...lines(m.body)].join('\n')), body = Buffer.concat([text, Buffer.from('\n')]); for (let i = 0; i < body.length; i++) if (body[i] === 10) body[i] = END;
  const blocks = 1 + Math.ceil(body.length / BLOCK), b = Buffer.alloc(blocks * BLOCK, 0x20), d = new Date(m.at); body.copy(b, BLOCK);
  b[0] = (m.priv ? m.seen ? '+' : '*' : m.seen ? '-' : ' ').charCodeAt(0); put(b, m.id, 1, 7); put(b, day(d), 8, 8); put(b, clock(d), 16, 5); put(b, m.to, 21, 25); put(b, m.from, 46, 25); put(b, m.subject, 71, 25); put(b, m.ref || 0, 108, 8); put(b, blocks, 116, 6); b[122] = 0xe1; b.writeUInt16LE(m.conf, 123); return b;
}
// The old BASIC way of writing a number, which the indexes use.
export function msbin(n) { const b = Buffer.alloc(4); if (!n) return b; const e = Math.floor(Math.log2(n)), m = Math.round((n / 2 ** e - 1) * 2 ** 23); b[0] = m & 255; b[1] = m >> 8 & 255; b[2] = m >> 16 & 127; b[3] = e + 129; return b; }
// board: { id, name, city, sysop, version }, confs: [{ id, name }]
export function pack({ board, user, confs, messages, hello, at = new Date() }) {
  const first = Buffer.alloc(BLOCK, 0x20); put(first, `Produced by Longline BBS ${board.version}`, 0, BLOCK); const dat = [first], ndx = new Map(), mine = []; let block = 2;
  messages.forEach((m, i) => { const r = record(m), e = Buffer.concat([msbin(block), Buffer.from([m.conf & 255])]); r.writeUInt16LE(i + 1 & 0xffff, 125); dat.push(r); block += r.length / BLOCK; if (!ndx.has(m.conf)) ndx.set(m.conf, []); ndx.get(m.conf).push(e); if (m.to.toLowerCase() === user.toLowerCase()) mine.push(e); });
  const text = a => Buffer.concat([dos(a.map(x => String(x).replace(/\n/g, ' ')).join('\n')), Buffer.from('\n')]).toString('latin1').replace(/\n/g, '\r\n'), bytes = a => Buffer.from(text(a), 'latin1');
  return zip([['CONTROL.DAT', bytes([board.name, board.city, '', `${board.sysop}, Sysop`, `00000,${board.id}`, `${p2(at.getMonth() + 1)}-${p2(at.getDate())}-${at.getFullYear()},${clock(at)}:${p2(at.getSeconds())}`, user, '', '0', messages.length, confs.length - 1, ...confs.flatMap(c => [c.id, c.name]), 'HELLO', 'NEWS', 'GOODBYE'])], ['DOOR.ID', bytes(['DOOR = Longline', `VERSION = ${board.version}`, `SYSTEM = Longline BBS ${board.version}`, 'CONTROLNAME = LONGLINE', 'MIXEDCASE = YES'])], ['HELLO', bytes(hello)], ['MESSAGES.DAT', Buffer.concat(dat)], ...[...ndx].map(([c, l]) => [`${String(c).padStart(3, '0')}.NDX`, Buffer.concat(l)]), ...(mine.length ? [['PERSONAL.NDX', Buffer.concat(mine)]] : [])], at);
}
// Words from a reader, in the letters of DOS or in UTF-8. Ordinary text in the one is hardly ever right in the other.
export const said = b => { const s = b.toString('utf8'); return s.includes('\ufffd') ? fromCp437(b) : s; };
// The ends of lines. In UTF-8 the byte for them also begins a letter of three bytes, such as every one in Japanese kana. Where nobody says which it is, only kana counts,
// and only if the whole text is right in UTF-8: a drawing in the letters of DOS often has two blocks at the start of a line, which look like a rare letter.
export function ends(b, how) {
  const cut = letter => { const x = Buffer.from(b); for (let k = 0; k < x.length; k++) if (x[k] === END) { if (letter(x[k + 1], x[k + 2])) k += 2; else x[k] = 10; } return x; }, more = c => (c & 0xc0) === 0x80;
  if (how === 'utf8') return cut((c, d) => more(c) && more(d)); if (how !== 'dos') { const x = cut((c, d) => c >= 0x80 && c <= 0x83 && more(d)); if (!x.toString('utf8').includes('\ufffd')) return x; } return cut(() => false);
}
// HEADERS.DAT, which newer programs add: more about each message, under the place where it begins.
export function sections(b) {
  const all = new Map(); let s = null; for (let l of b.toString('latin1').split(/\r?\n/)) { l = said(Buffer.from(l, 'latin1')); const h = l.match(/^\s*\[([0-9a-f]+)\]\s*$/i); if (h) { all.set(parseInt(h[1], 16), s = {}); continue; } const m = s && l.match(/^([A-Za-z0-9-]+)\s*[:=]\s*(.*?)\s*$/); if (m && !(m[1].toLowerCase() in s)) s[m[1].toLowerCase()] = m[2]; } return all;
}
const field = (b, at, n, read = said) => read(b.subarray(at, at + n)).replace(/[\x00-\x1f\x7f]/g, ' ').trim();
// The line that a program signs with. What somebody wrote, and the tagline they chose, stay.
const unsigned = s => s.replace(/\s+$/, '').replace(/\n(?:---|___)(?: [^\n]*)?(?:\n *[*■þ√¯-][^\n]*)?$/, '').replace(/\s+$/, '');
// `letters` is how the words are read: 'dos', 'utf8', or 'auto' to go by what they look like. A packet that says so itself comes first.
// Gives { id, messages: [{ conf, ref, to, from, subject, body, priv, date }] }.
export function unpack(file, { most = 16 * 1048576, many = 200, letters = 'auto' } = {}) {
  const files = unzip(file, { most }), f = files.find(([n]) => /\.msg$/i.test(n)); need(f, files.some(([n]) => /^messages\.dat$/i.test(n)) ? 'That is the packet that you got from a board. Send the one with your replies, which ends in .REP.' : 'There are no replies in that file. It should be the one that ends in .REP.');
  const b = f[1], out = [], hd = files.find(([n]) => /^headers\.dat$/i.test(n))?.[1], heads = hd ? sections(hd) : new Map(), utf8 = x => x.toString('utf8'); need(b.length >= BLOCK, 'That file is damaged or cut short.'); const id = field(b, 0, BLOCK).split(/\s/)[0];
  for (let i = BLOCK; i + BLOCK <= b.length;) {
    const h = b.subarray(i, i + BLOCK), n = Number(field(h, 116, 6)); if (h.every(x => x === 0x20 || x === 0 || x === 0x1a)) break; need(Number.isInteger(n) && n >= 1 && i + n * BLOCK <= b.length + BLOCK - 1, 'That file is damaged or cut short.'); need(out.length < many, `There are more than ${many} replies in it. Send fewer at once.`);
    const told = heads.get(i)?.utf8, how = /^true$/i.test(told) ? utf8 : /^false$/i.test(told) ? fromCp437 : letters === 'dos' ? fromCp437 : letters === 'utf8' ? utf8 : said, raw = ends(b.subarray(i + BLOCK, i + n * BLOCK), how === utf8 ? 'utf8' : how === said ? 'auto' : 'dos'); i += n * BLOCK;
    const m = { conf: Number(field(h, 1, 7)), ref: Number(field(h, 108, 8)) || 0, to: field(h, 21, 25, how), from: field(h, 46, 25, how), subject: field(h, 71, 25, how), priv: h[0] === 0x2a || h[0] === 0x2b, date: field(h, 8, 8) + ' ' + field(h, 16, 5) }; if (!Number.isInteger(m.conf) || m.conf < 0) m.conf = h.readUInt16LE(123);
    let s = how(raw).replace(/\r/g, '').replace(/[\0\x1a]/g, ' ');
    // What did not fit in the header stands before the words. It counts only if it goes on from what the header has.
    for (let x; (x = s.match(/^\s*(subject|to|from): *([^\n]*)\n/i)) && m[x[1].toLowerCase()].length >= 20 && x[2].toLowerCase().startsWith(m[x[1].toLowerCase()].toLowerCase());) { m[x[1].toLowerCase()] = x[2].trim(); s = s.slice(x[0].length).replace(/^\n/, ''); }
    m.body = unsigned(s); out.push(m);
  }
  return { id, messages: out };
}
