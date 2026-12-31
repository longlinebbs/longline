// The packets of FidoNet and its relatives: FTS-0001 with the longer addresses of FSC-0048, and the lines for programs inside a message (FTS-0004, 0009, 4008, 5003).
import { need } from '../../lib/core.js';
import { addr, show } from '../../lib/binkp.js';
import { fromCp437, toCp437 } from '../../lib/term/term.js';
import { said } from '../qwk/packet.js';
import { pale, tint } from '../qwknet/packet.js';
import { artOf } from '../../web/ansi.js';
import { PAGES } from './pages.js';

const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '), p2 = n => String(n).padStart(2, '0'), one = s => String(s ?? '').replace(/[\x00-\x1f\x7f]+/g, ' ').trim(), ascii = s => /^[\n\x20-\x7e]*$/.test(s), Z0 = Buffer.from([0]);
// Whole letters only, when something has to fit.
const cut = (s, n, code) => { let b = code(s); while (b.length > n) { s = [...s].slice(0, -1).join(''); b = code(s); } return b; };
const fits437 = s => fromCp437(toCp437(s)) === s, zone = t => { const z = -new Date(t).getTimezoneOffset(), a = Math.abs(z); return `${z < 0 ? '-' : ''}${p2(Math.floor(a / 60))}${p2(a % 60)}`; };
// What somebody wrote must not look like the lines that programs add at the end.
const tame = s => s.replace(/^---(?=\s|$)/gm, '-+-').replace(/^ \* Origin:/gm, ' + Origin:').replace(/^(SEEN-BY|AREA):/gm, ' $1:');
// The letters a message goes out in: plain ones, those of DOS if they are enough, or else UTF-8. A name has room for 35 bytes and a subject for 71, whatever a letter takes.
const letters = m => { const body = tame(String(m.body).replace(/\r\n?/g, '\n').replace(/[\x00-\x09\x0b-\x1f\x7f]/g, ' ')).trimEnd(), words = [body, m.subject, m.from, m.to, m.foot || ''].join('\n'), [name, code] = ascii(words) ? ['ASCII 1', s => Buffer.from(s)] : fits437(words) ? ['CP437 2', toCp437] : ['UTF-8 4', s => Buffer.from(s)]; return { body, name, code }; };
export const NAME = 35, room = (m, k) => letters(m).code(one(m[k])).length <= NAME;
// messages: [{ area, to, from, dest, subject, body, at, mid, ref, foot }]. One without an area is a letter to `dest`, which the hub passes on.
export function build({ me, hub, pass = '', program, messages, at = new Date() }) {
  const a = addr(me), h = addr(hub), H = Buffer.alloc(58); [a.node, h.node, at.getFullYear(), at.getMonth(), at.getDate(), at.getHours(), at.getMinutes(), at.getSeconds(), 0, 2, a.net, h.net].forEach((x, i) => H.writeUInt16LE(x, i * 2)); H[24] = 0xfe; H[25] = 2; H.write(pass.slice(0, 8).toUpperCase(), 26, 8, 'latin1');
  H.writeUInt16LE(a.zone, 34); H.writeUInt16LE(h.zone, 36); H.writeUInt16BE(1, 40); H.writeUInt16LE(1, 44); H.writeUInt16LE(a.zone, 46); H.writeUInt16LE(h.zone, 48); H.writeUInt16LE(a.point, 50); H.writeUInt16LE(h.point, 52); const parts = [H];
  for (const m of messages) {
    const { body, name, code } = letters(m);
    const d = new Date(m.at), to = m.dest ? addr(m.dest) : h, line = s => Buffer.from(s + '\r', 'latin1'), head = Buffer.alloc(14); [2, a.node, to.node, a.net, to.net, m.area ? 0 : 1, 0].forEach((x, i) => head.writeUInt16LE(x, i * 2)); const z = (s, n) => Buffer.concat([cut(one(s), n, code), Z0]);
    parts.push(head, Buffer.from(`${p2(d.getDate())} ${MON[d.getMonth()]} ${p2(d.getFullYear() % 100)}  ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}\0`), z(m.to, NAME), z(m.from, NAME), z(m.subject, 71));
    if (m.area) parts.push(line(`AREA:${m.area}`)); else { const bare = x => `${x.zone}:${x.net}/${x.node}`; parts.push(line(`\x01INTL ${bare(to)} ${bare(a)}`)); if (a.point) parts.push(line(`\x01FMPT ${a.point}`)); if (to.point) parts.push(line(`\x01TOPT ${to.point}`)); }
    parts.push(line(`\x01MSGID: ${m.mid}`)); if (m.ref) parts.push(line(`\x01REPLY: ${m.ref}`)); parts.push(line(`\x01CHRS: ${name}`), line(`\x01TZUTC: ${zone(m.at)}`), line(`\x01PID: ${program}`), code(body.replace(/\n/g, '\r') + '\r')); 
    if (m.area) { const end = ` (${show(a)})`; parts.push(line(''), line(`--- ${program}`), Buffer.concat([Buffer.from(' * Origin: '), cut(one(m.foot), 79 - 11 - end.length, code), line(end)])); const by = [a, h].filter((x, i) => i || !a.point).filter((x, i, l) => l.findIndex(y => y.net === x.net && y.node === x.node) === i).sort((x, y) => x.net - y.net || x.node - y.node); let last = -1; parts.push(line('SEEN-BY: ' + by.map(x => { const s = x.net === last ? x.node : `${x.net}/${x.node}`; last = x.net; return s; }).join(' '))); if (!a.point) parts.push(line(`\x01PATH: ${a.net}/${a.node}`)); }
    parts.push(Z0);
  }
  parts.push(Buffer.alloc(2)); return Buffer.concat(parts);
}
// Words in the letters that the message names. IBMPC is what old programs call whatever the PC had, and some of them mean something else by it, so there the words decide.
const SETS = { CP866: 'ibm866', CP1251: 'windows-1251', CP1250: 'windows-1250', CP1252: 'windows-1252', 'KOI8-R': 'koi8-r', 'KOI8-U': 'koi8-u', 'LATIN-1': 'windows-1252', LATIN1: 'windows-1252', 'ISO-8859-1': 'windows-1252', 'LATIN-2': 'iso-8859-2', 'LATIN-5': 'iso-8859-9', 'LATIN-9': 'iso-8859-15', '+7_FIDO': 'ibm866', CP437: '' };
function words(b, set) { set = String(set || '').trim().toUpperCase().split(/\s/)[0]; const n = SETS[set], p = PAGES[set.replace(/^(?:IBM|DOS-?)(?=\d{3}$)/, 'CP')]; if (p) return b.toString('latin1').replace(/[\x80-\xff]/g, c => p[c.charCodeAt(0) - 128]); if (n) try { return new TextDecoder(n).decode(b); } catch { /* not in this Node */ } return n === '' && set === 'CP437' ? fromCp437(b) : said(b); }
const when = (s, tz) => { let m = s.match(/^\s*(\d{1,2}) (\w{3}) (\d\d)\s+(\d\d):(\d\d)(?::(\d\d))?/), t; if (m) { const k = MON.findIndex(x => x.toLowerCase() === m[2].toLowerCase()); if (k < 0) return 0; t = [+m[3], k, +m[1], +m[4], +m[5], +(m[6] || 0)]; } else { m = s.match(/^\w{3} +(\d{1,2}) (\w{3}) (\d\d) +(\d\d):(\d\d)/); if (!m) return 0; t = [+m[3], Math.max(0, MON.findIndex(x => x.toLowerCase() === m[2].toLowerCase())), +m[1], +m[4], +m[5], 0]; } t[0] += t[0] < 80 ? 2000 : 1900; const z = String(tz || '').match(/^\s*([+-]?)(\d\d):?(\d\d)/); return z ? Date.UTC(...t) - (z[1] === '-' ? -1 : 1) * (+z[2] * 60 + +z[3]) * 60000 : new Date(...t).getTime(); };
// Gives one message after another: { area, to, from, orig, dest, subject, body, at, mid, ref, again }. `again` is one that was sent once more because somebody asked for older posts.
export function* read(b) {
  need(b.length >= 60 && b.readUInt16LE(18) === 2, 'That is not a packet of FidoNet.'); const from = b.readUInt16LE(46) || b.readUInt16LE(34), to = b.readUInt16LE(48) || b.readUInt16LE(36); let i = 58;
  const str0 = (most, what) => { const e = b.indexOf(0, i); need(e >= 0 && (!most || e - i <= most), `The packet is damaged${what}.`); const x = b.subarray(i, e); i = e + 1; return x; };
  while (i + 2 <= b.length) {
    const t = b.readUInt16LE(i); if (!t) return; need(t === 2 && i + 14 < b.length, 'The packet is damaged.'); const h = b.subarray(i, i + 14); i += 14; const date = b.subarray(i, i + 20).toString('latin1').replace(/\0.*/s, ''); // the date has its place, and some leave out its last sign
    { const e = b.indexOf(0, i); need(e >= 0 && e - i <= 20, 'The packet is damaged.'); i = e + 1; } const TO = str0(200, ''), FR = str0(200, ''), SU = str0(500, ''), T = str0(0, ' at the end'); let raw = T.toString('latin1').replace(/\n/g, ''); const k = {}; let area = '', org = '';
    const m0 = raw.match(/^\x01?AREA:\s*([^\r\x01]+)\r?/); if (m0) { area = one(m0[1]).toUpperCase(); raw = raw.slice(m0[0].length); }
    const full = (a, p) => { const x = addr(a); return x ? show({ ...x, point: Number(p) || x.point }) : ''; }; // a point of 0 is the board itself, and is left out
    raw = raw.split('\r').filter(l => { if (l[0] === '\x01') { const m = l.match(/^\x01([A-Za-z0-9_-]+):? *(.*)/); if (m) k[m[1].toUpperCase()] ??= m[2].trim(); return false; } if (area && /^SEEN-BY:/.test(l)) return false; if (area) { const m = l.match(/^ \* Origin:.*\((?:[^()]*?\s)?(\d+:\d+\/\d+(?:\.\d+)?)(?:@[\w.-]+)?\)\s*$/); if (m) org = full(m[1]); } return true; }).join('\n');
    const set = k.CHRS || k.CHARSET, w = x => words(Buffer.from(x, 'latin1'), set), n = x => h.readUInt16LE(x), intl = (k.INTL || '').match(/^(\S+)\s+(\S+)/);
    yield { area, to: one(w(TO.toString('latin1'))), from: one(w(FR.toString('latin1'))), subject: one(w(SU.toString('latin1'))), at: when(date, k.TZUTC || k.TZUTCINFO), mid: one(k.MSGID).slice(0, 200), ref: one(k.REPLY).slice(0, 200), again: 'RESCANNED' in k,
      orig: area ? org || full((k.MSGID || '').split(' ')[0]) || `${from}:${n(6)}/${n(2)}` : full(intl?.[2], k.FMPT) || full((k.MSGID || '').split(' ')[0]) || `${from}:${n(6)}/${n(2)}`, dest: area ? '' : full(intl?.[1], k.TOPT) || `${to}:${n(8)}/${n(4)}`,
      drawn: area ? artOf(tint(w(raw))) : null, body: pale(w(raw).replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '')).trimEnd() };
  }
}
