// The packets that boards on a QWK network send each other. They are those of an offline reader, with one file more: HEADERS.DAT, which Synchronet hubs read and write. It has
// what the old format has no room for, such as whole subjects, the number that a message has on every board, and which message it answers.
import { need } from '../../lib/core.js';
import { fromCp437, toCp437 } from '../../lib/term/term.js';
import { artOf } from '../../web/ansi.js';
import { unzip, zip } from '../../lib/zip.js';
import { ends, lines, said, sections } from '../qwk/packet.js';

const BLOCK = 128, END = 0xe3, p2 = n => String(n).padStart(2, '0'), one = s => String(s ?? '').replace(/[\x00-\x1f\x7f]+/g, ' ').trim(), plain = s => /^[\n\x20-\x7e]*$/.test(s);
const dos = s => toCp437(String(s).replace(/π/g, 'pi').replace(/\t/g, '    ').replace(/[\x00-\x09\x0b-\x1f\x7f]/g, ''));
const put = (b, s, at, n) => { const x = dos(one(s)); b.fill(0x20, at, at + n); x.copy(b, at, 0, Math.min(n, x.length)); };
// The time as it is on this board, with how far that is from UTC. Synchronet also wants that as a 16-bit number of minutes.
const stamp = t => { const d = new Date(t), z = -d.getTimezoneOffset(), a = Math.abs(z); return `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}${z < 0 ? '-' : '+'}${p2(Math.floor(a / 60))}${p2(a % 60)}  ${(z & 0xffff).toString(16).padStart(4, '0')}`; };
// messages: [{ conf, to, from, subject, body, at, mid, ref }]. `full` is for a Synchronet hub. Others get only what every QWK hub knows.
export function build({ hub, org, messages, full = true, at = new Date() }) {
  const first = Buffer.alloc(BLOCK, 0x20); put(first, hub, 0, BLOCK); const parts = [first], heads = []; let pos = BLOCK;
  for (const m of messages) {
    const body = lines(String(m.body).replace(/\r\n?/g, '\n')).join('\n') + '\n', wide = full && !plain(body + one(m.subject) + one(m.from) + one(m.to)), text = wide ? Buffer.from(body.replace(/[\x00-\x09\x0b-\x1f\x7f]/g, ' ')) : dos(body); if (!wide) for (let i = 0; i < text.length; i++) if (text[i] === 10) text[i] = END;
    const blocks = 1 + Math.ceil(text.length / BLOCK), b = Buffer.alloc(blocks * BLOCK, 0x20), d = new Date(m.at); text.copy(b, BLOCK);
    put(b, m.conf, 1, 7); put(b, `${p2(d.getMonth() + 1)}-${p2(d.getDate())}-${p2(d.getFullYear() % 100)}${p2(d.getHours())}:${p2(d.getMinutes())}`, 8, 13); put(b, m.to, 21, 25); put(b, m.from, 46, 25); put(b, m.subject, 71, 25); put(b, 0, 108, 8); put(b, blocks, 116, 6); b[122] = 0xe1; b.writeUInt16LE(m.conf, 123); b[127] = 0x2a;
    heads.push(`[${pos.toString(16)}]`, `Utf8 = ${wide}`, 'Format = fixed', ...(m.mid ? [`Message-ID: ${m.mid}`] : []), ...(m.ref ? [`In-Reply-To: ${m.ref}`] : []), `WhenWritten:  ${stamp(m.at)}`, `Sender: ${one(m.from)}`, `Organization: ${one(org)}`, `Subject: ${one(m.subject)}`, `To: ${one(m.to)}`, `Conference: ${m.conf}`, ''); parts.push(b); pos += b.length;
  }
  return zip([[`${hub}.MSG`, Buffer.concat(parts)], ...(full ? [['HEADERS.DAT', Buffer.from(heads.join('\r\n') + '\r\n')]] : [])], at);
}
// Colors: Synchronet's are a byte of 1 and a letter, and Ctrl-A Z ends the text. Others send those of a terminal.
const upTo = b => { const s = b.toString('latin1'), z = s.search(/\x01Z/i); return z >= 0 ? s.slice(0, z) : s; };
const bare = b => { const s = upTo(b); return Buffer.from(s.replace(/\x01./gs, '').replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/[\x00-\x08\x0b-\x1f\x7f]/g, ''), 'latin1'); };
// The same words with those colors and moves kept, all of them as a terminal's, for posts with drawings in them.
const INK = { K: 30, R: 31, G: 32, Y: 33, B: 34, M: 35, C: 36, W: 37 }, SGR = c => INK[c] || (/[0-7]/.test(c) ? 40 + +c : { H: 1, I: 5, N: 0, '-': 0, _: 0 }[c]);
const kept = b => Buffer.from(upTo(b).replace(/\x01(.)/gs, (m, c) => { const n = c.charCodeAt(0), k = c.toUpperCase(), v = SGR(k); return n > 127 ? `\x1b[${n - 127}C` : v !== undefined ? `\x1b[${v}m` : k === 'L' ? '\x1b[2J' : k === "'" ? '\x1b[H' : k === '<' ? '\x1b[D' : k === ']' ? '\n' : ''; }).replace(/[\x00-\x08\x0b-\x1a\x1c-\x1f\x7f]/g, ''), 'latin1');
// Words in UTF-8, where a board on the way may have added its own line in the letters of DOS.
const mixed = b => b.toString('latin1').replace(/[\xc2-\xdf][\x80-\xbf]|[\xe0-\xef][\x80-\xbf]{2}|[\xf0-\xf4][\x80-\xbf]{3}|[\x80-\xff]/g, x => { const y = Buffer.from(x, 'latin1'), z = y.toString('utf8'); return z.includes('\ufffd') && x !== '\xef\xbf\xbd' ? fromCp437(y) : z; });
// Colors as many other programs write them, a line and two digits. A row of a table stays as it is: one with a line at both ends, or one of numbers only. So does a number between two lines anywhere.
const ROW = /^\s*(?:\|.*\|.*\||\d[\d.,:%$€£+\-\s]*(?:\|[\d.,:%$€£+\-\s]*)+)\s*$/, CODE = /\|(?:0\d|1\d|2[0-3])(?![ \t]*\|(?!\d\d))/g;
export const pale = s => s.split('\n').map(l => ROW.test(l) ? l : l.replace(CODE, '')).join('\n');
// And the colors of those programs as a terminal's.
export const tint = s => s.split('\n').map(l => ROW.test(l.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')) ? l : l.replace(CODE, m => { const n = +m.slice(1); return `\x1b[${n > 15 ? 40 + PC[n - 16] : `${n > 7 ? 1 : 22};${30 + PC[n & 7]}`}m`; })).join('\n');
const PC = [0, 4, 2, 6, 1, 5, 3, 7];
const when = s => { const m = String(s || '').match(/^(\d{4})(\d\d)(\d\d)T?(\d\d)(\d\d)(\d\d)(?:(Z)|([+-])(\d\d):?(\d\d))?/i); if (!m) return 0; return m[7] || m[8] ? Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5], m[6]) - (m[8] === '-' ? -1 : 1) * ((m[9] || 0) * 60 + +(m[10] || 0)) * 60000 : new Date(m[1], m[2] - 1, m[3], m[4], m[5], m[6]).getTime(); };
const old = s => { const m = s.match(/^(\d\d).(\d\d).(\d\d)(\d\d).(\d\d)/); return m ? new Date(+m[3] + (m[3] < 80 ? 2000 : 1900), m[1] - 1, m[2], m[4], m[5]).getTime() : 0; };
// Gives one message after another: { conf, priv, from, net, to, subject, body, at, mid, ref }. `net` is the way it came, the board where it was written last.
export function* read(file, { most }) {
  const files = unzip(file, { most, many: 2000 }), b = files.find(([n]) => /^messages\.dat$/i.test(n))?.[1], hd = files.find(([n]) => /^headers\.dat$/i.test(n))?.[1], heads = hd ? sections(hd) : new Map(); need(b, 'There are no messages in that packet.');
  for (let i = BLOCK; i + BLOCK <= b.length;) {
    const h = b.subarray(i, i + BLOCK), at = i, f = (a, n) => one(fromCp437(h.subarray(a, a + n))), n = Number(f(116, 6)); if (h.every(x => x === 0x20 || x === 0)) { i += BLOCK; continue; } need(Number.isInteger(n) && n >= 1 && i + n * BLOCK <= b.length, 'The packet is damaged or cut short.'); i += n * BLOCK; if (n < 2 || h[0] === 0x56) continue; // a vote, which has no words
    const x = heads.get(at) || {}, wide = /^true$/i.test(x.utf8 || ''), body = b.subarray(at + BLOCK, i), raw = wide ? Buffer.from(body) : ends(body, x.utf8 ? 'dos' : 'auto');
    const m = { conf: h.readUInt16LE(123), priv: h[0] === 0x2a || h[0] === 0x2b, to: one(x.to || f(21, 25)), from: one(x.sender || f(46, 25)), subject: one(x.subject || f(71, 25)), at: when(x.whenwritten) || old(f(8, 13)), mid: one(x['message-id']).split(' ')[0], ref: one(x['in-reply-to']).split(' ')[0], net: one(x.sendernetaddr) }; const read1 = f => wide ? mixed(f(raw)) : said(f(raw)).replace(/\r/g, ''); let s = read1(bare); const whole = s;
    // Lines for programs, at the top. Hubs that send no HEADERS.DAT put the same things there.
    for (let k; (k = s.match(/^\s*(?:@(VIA|MSGID|REPLY|TZ|REPLYTO)|(To|Subject)):[ \t]*([^\n]*)\n/)) && (k[1] || (k[2] === 'To' ? m.to : m.subject).length >= 20 && k[3].toLowerCase().startsWith((k[2] === 'To' ? m.to : m.subject).toLowerCase()));) { const v = one(k[3]); if (k[1] === 'VIA') m.net ||= v; else if (k[1] === 'MSGID') m.mid ||= v.split(' ')[0]; else if (k[1] === 'REPLY') m.ref ||= v.split(' ')[0]; else if (k[2] === 'To') m.to = v; else if (k[2]) m.subject = v; s = s.slice(k[0].length); }
    const above = whole.slice(0, whole.length - s.length).split('\n').length - 1; m.drawn = artOf(tint(read1(kept)).split('\n').slice(above).join('\n')); m.subject = pale(m.subject); m.body = pale(s).replace(/^\n+/, '').replace(/[ \t]+$/gm, '').replace(/\s+$/, ''); yield m;
  }
}
