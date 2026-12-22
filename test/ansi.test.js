// Reading .ANS files. The result is drawn again and compared cell by cell with what the file means.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fillVars, fitVar, fromAns, fromCodes, LETTERS, toAns, toCodes } from '../web/ansi.js';
import { carry } from '../lib/screens.js';
import { fromCp437, paint, safe, toCp437 } from '../lib/term/term.js';
const bytes = (...p) => new Uint8Array(Buffer.concat(p.map(x => typeof x === 'string' ? Buffer.from(x, 'latin1') : Buffer.from(x)))), E = '\x1b[';
const sauce = (w, ice = 0) => { const b = Buffer.alloc(128); b.write('SAUCE00'); b[94] = 1; b[95] = 1; b.writeUInt16LE(w, 96); b[105] = ice; return Buffer.concat([Buffer.from([26]), b]); };
// What a terminal shows: [letter, ink, paper] for each cell. Spaces have no ink.
function show(s) { const g = []; let x = 0, y = 0, f = 7, b = 0, bold = 0; for (const m of s.matchAll(/\x1b\[([\d;]*)m|([^])/gu)) { if (m[1] !== undefined) { for (const v of m[1].split(';').map(Number)) if (!v) { f = 7; b = bold = 0; } else if (v === 1) bold = 8; else if (v >= 40) b = v - 40; else f = v - 30; } else if (m[2] === '\n') { y++; x = 0; } else { (g[y] ||= [])[x++] = m[2] === ' ' ? [' ', 0, b] : [m[2], f + bold, b]; } } return g; }
const trim = g => { const r = Array.from(g, l => { l = Array.from(l || [], c => c || [' ', 0, 0]); while (l.length && l.at(-1)[0] === ' ' && !l.at(-1)[2]) l.pop(); return l; }); while (r.length && !r.at(-1).length) r.pop(); return r; };

test('colours, cursor moves and DOS letters', () => {
  assert.equal(fromAns(bytes(E + '1;33mHi' + E + '0m ' + E + '31m', [0xdb, 0xdf, 1])).text, '|14Hi |04█▀☺'); assert.equal(fromAns(bytes(E + '44mab' + E + '0mc')).text, '|17ab|07c'); assert.equal(fromAns(bytes(E + '1;37;41mX' + E + '40mY')).text, '|15|20X|07|15Y');
  assert.equal(fromAns(bytes(E + '2J' + E + '3;5HX' + E + '1;1HA' + E + '5CB')).text, 'A     B\n\n    X'); assert.equal(fromAns(bytes('a|14b|x')).text, 'a│14b|x', 'bars before a number are not taken for colours');
  assert.equal(fromAns(bytes('x'.repeat(85))).text, 'x'.repeat(80) + '\nxxxxx'); assert.equal(fromAns(bytes('x'.repeat(80), '\r\ny')).text, 'x'.repeat(80) + '\ny'); assert.equal(fromAns(bytes('x'.repeat(50), sauce(40))).text, 'x'.repeat(40) + '\n' + 'x'.repeat(10)); assert.equal(fromAns(bytes(Buffer.from(E + '32m█▄ é'))).text, '|02█▄ é', 'modern text');
});
test('says what could not be kept, and refuses what is no drawing', () => {
  assert.match(fromAns(bytes(E + '5;44mx', sauce(80, 1))).notes.join(), /bright backgrounds/); assert.match(fromAns(bytes(E + '5mx')).notes.join(), /Blinking/); assert.match(fromAns(bytes('x\r\n'.repeat(30))).notes.join(), /30 lines/); assert.match(fromAns(bytes('x'.repeat(132), sauce(132))).notes.join(), /132 columns/); for (const b of [[], [26, 1, 2], [32, 32, 13, 10]]) assert.throws(() => fromAns(bytes(b)), /empty|no drawing/); assert.throws(() => fromAns(new Uint8Array(500)), /not look like/);
});
test('a thousand random drawings come out as they went in', () => {
  let seed = 7; const r = n => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >>> 9) % n;
  for (let k = 0; k < 1000; k++) {
    const want = [], out = []; let x = 0, y = 0, f = 7, b = 0, bold = 0; for (let i = 0; i < 120; i++) {
      if (r(3) === 0) { if (r(4) === 0) { f = 7; b = bold = 0; out.push(E + '0m'); } if (r(2)) { f = r(8); out.push(`${E}${30 + f}m`); } if (r(3) === 0) { b = r(8); out.push(`${E}${40 + b}m`); } if (r(3) === 0) { bold = 8; out.push(E + '1m'); } }
      if (r(12) === 0) { y++; x = 0; out.push('\r\n'); } else if (r(15) === 0) { const n = 1 + r(9); x = Math.min(79, x + n); out.push(`${E}${n}C`); } if (x >= 80) { x = 0; y++; }
      const c = r(4) ? [0xdb, 0xdc, 0xdf, 0xb0, 0xb1, 0x41, 0xc4][r(7)] : 32; out.push([c]); (want[y] ||= [])[x++] = c === 32 ? [' ', 0, b] : [c < 128 ? 'A' : fromCp437([c]), f + bold, b];
    }
    const got = fromAns(bytes(...out)).text; assert.deepEqual(trim(show(paint(got))), trim(want), `drawing ${k}`); // on the sign-in page, colours run on
    assert.deepEqual(trim(show(carry(got).split('\n').map(l => paint(l) + '\x1b[0;37m').join('\n'))), trim(want), `drawing ${k} on a terminal`); // and on a terminal, each line starts afresh
  }
});

test('pictures and archives are refused', () => { for (const x of ['\x89PNG\r\n\x1a\n', 'GIF89a', '\xff\xd8\xff\xe0', 'PK\x03\x04', '%PDF-1.4']) assert.throws(() => fromAns(bytes(x + 'abcdefgh')), /picture or an archive/); });

test('letters that share a number with a command never reach a DOS terminal as one', () => { for (let c = 160; c < 65536; c++) for (const n of toCp437(safe(String.fromCharCode(c)))) assert.ok(![0, 7, 8, 9, 10, 11, 12, 13, 26, 27].includes(n), `U+${c.toString(16)} became ${n}`); assert.equal(fromCp437(toCp437(safe('a ←[2J'))), 'a <[2J'); });
test('drawings survive being saved as a page and as a .ANS file', () => {
  const all = [...LETTERS].filter(c => c !== '|'), r = n => Math.floor(Math.random() * n), same = g => { const o = g.map(x => { x = x.map(([c, f, b]) => c === ' ' ? [' ', 0, b] : [c, f, b]); while (x.length && x.at(-1)[0] === ' ' && !x.at(-1)[2]) x.pop(); return x; }); while (o.length && !o.at(-1).length) o.pop(); return o; };
  for (let k = 0; k < 500; k++) { const w = 1 + r(130), g = Array.from({ length: 1 + r(20) }, () => Array.from({ length: w }, () => [r(4) ? all[r(all.length)] : ' ', r(16), r(3) ? 0 : r(8)])); g[0][0] = ['X', 7, 0]; assert.deepEqual(same(fromCodes(toCodes(g))), same(g)); const f = toAns(g, { title: 'Tést', who: 'Vera' }); assert.deepEqual(same(fromCodes(fromAns(f).text)), same(g)); assert.equal(Buffer.from(f.slice(-128, -121)).toString(), 'SAUCE00'); }
});

test('a variable keeps its places, however long what it says is', () => {
  assert.deepEqual([fitVar('Vera', 6), fitVar('Vera', 6, '>'), fitVar('Vera', 7, '^'), fitVar('Vera Lund', 6), fitVar('1234', 3)], ['Vera  ', '  Vera', ' Vera  ', 'Vera..', '123']); const t = '|12Hi |14{username:6}|07! {online:3>} {board_name} {nope:2}', g = fromCodes(t, k => k === 'username' ? 'Bartholomew' : '7'); assert.equal(g[0].length, '[Hi ]'.length - 2 + 6 + 2 + 3 + 1 + 12 + 1 + 2); assert.equal(g[0].map(c => c[0]).join('').slice(0, 10), 'Hi Bart..!'); assert.equal(g[0][3][3], g[0][8][3]); assert.equal(g[0][3][1], 14);
  assert.deepEqual(fromCodes(toCodes(g)).map(r => r.length), [g[0].length]); assert.ok(toCodes(g).includes('|14{username:6}|07!')); assert.equal(fillVars('{a_b:4}|{a_b}|{zz}', k => k === 'a_b' ? 'x' : undefined), 'x   |x|{zz}'); assert.equal(toCodes(fromCodes('{username:5}')), '{username:5}', 'also when it stands alone and is blank');
});
