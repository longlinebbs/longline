// The themes of the desktop: all of them are whole, and all of them can be read.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { LINES, STYLE, TONES } from '../modules/desktop/web/themes.js';
import { pictures, turns } from '../modules/desktop/web/pictures.js';
import { board } from './helpers.js';
const file = f => readFileSync(path.join(import.meta.dirname, '../modules/desktop/web', f), 'utf8'), css = file('desktop.css'), NAMES = ['classic', 'classic95', 'online96', 'midnight', 'amber', 'green', 'platinum', 'neon', 'modern', 'contrast'], WANT = ['face', 'lit', 'dim', 'dark', 'title', 'title-ink', 'title-soft', 'off', 'off-ink', 'lamp', 'glow', 'paper', 'field', 'ink', 'soft', 'line', 'accent', 'accent-ink', 'hover', 'over', 'chip', 'tab', 'mark', 'bg', 'red', 'alert', 'them', 'me', 'act', 'note', 'bad', 'glyph', 'edge', 'star'];
const colors = Object.fromEntries([...css.matchAll(/\[data-look=(\w+)\] \{ ([^}]*--face[^}]*)\}/g)].map(m => [m[1], Object.fromEntries([...m[2].matchAll(/--([\w-]+): (#[0-9a-f]{3,8})\b/gi)].map(x => [x[1], x[2]]))]));
const light = h => { h = h.slice(1); if (h.length === 3) h = [...h].map(c => c + c).join(''); const v = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }, ratio = (a, b) => { a = light(a); b = light(b); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };
test('every theme names every color, and has its pictures', () => {
  assert.deepEqual(Object.keys(colors).sort(), [...NAMES].sort()); for (const t of NAMES) { for (const w of WANT) assert.ok(colors[t][w], `${t} has no --${w}`); assert.ok(STYLE[t], `${t} says nothing about its icons`); assert.ok(file('look.js').includes(`${t}: '`), `${t} has no name to choose it by`); }
  const art = [...file('icons.js').matchAll(/^ {2}([a-z]+): \[\[/gm)].map(m => m[1]); assert.ok(art.length > 35); for (const n of art) assert.equal(LINES[n]?.length, 2, `there is no outline for ${n}`);
});
test('words can be read in every theme', () => {
  const pairs = [...['face', 'field', 'paper', 'hover', 'over', 'chip', 'note', 'mark', 'bad'].map(b => ['ink', b]), ['soft', 'face'], ['soft', 'field'], ['title-ink', 'title'], ['title-soft', 'title'], ['off-ink', 'off'], ['accent', 'field'], ['accent', 'face'], ['accent-ink', 'accent'], ['red', 'face'], ['red', 'field'], ['red', 'bad'], ['them', 'field'], ['me', 'field'], ['act', 'field'], ['alert-ink', 'alert'], ['lamp-ink', 'lamp']];
  for (const t of NAMES) for (const [a, b] of pairs) { const x = colors[t][a] || { 'alert-ink': '#ffffff', 'lamp-ink': '#2b2200' }[a], r = ratio(x, colors[t][b]); assert.ok(r >= 4.5, `${t}: ${a} on ${b} is ${r.toFixed(2)} to 1`); }
});
test('every theme but the board’s own has sounds, and they are short', () => {
  for (const t of NAMES.filter(x => !['classic', 'contrast'].includes(x))) for (const k of [0, 1, 2, 3]) { let end = 0, n = 0, loud = 0; const at = (a, d, v) => { n++; end = Math.max(end, a + d); loud = Math.max(loud, v); }; TONES[t](k, { t: (f, a, d, v = .1) => at(a, d, v), b: (f, a, d, v) => at(a, d, v), x: (a, d, v) => at(a, d, v / 5) }); assert.ok(n > 0 && end < 1.8 && loud <= .13, `${t} ${k}: ${n} sounds, ${end.toFixed(2)} s, ${loud}`); }
});
let b, ann; before(async () => { b = await board({}); ann = await b.join('Ann'); }); after(() => b.stop());
test('the board keeps each of them, and which sounds go with it', async () => { const save = value => ann.call('desktop.save', { part: 'look', value }); for (const t of [...NAMES, 'auto', 'board']) assert.equal((await save({ theme: t, wall: 'theme' })).theme, t); assert.equal((await save({ theme: 'neon', wall: 'theme', tones: 'usual' })).tones, 'usual'); const r = await save({ theme: 'sepia', wall: 'dawn', tones: 'loud' }); assert.deepEqual([r.theme, r.wall, r.tones], ['classic', 'dawn', 'theme']); });
test('a picture that comes late reaches everybody who waits for it, and draws over nothing newer', async () => {
  const asked = []; const get = pictures(url => new Promise((ok, no) => asked.push({ url, ok, no }))), turn = turns(), one = {}, two = {}, drawn = [], paint = (canvas, name, url) => { const still = turn(canvas); if (!url) return drawn.push([name, 'plain']); const p = get(url); if (p.img) return drawn.push([name, p.img]); p.wait.then(ok => ok && still() && paint(canvas, name, url)); };
  paint(one, 'one', '/wall'); paint(two, 'two', '/wall'); assert.equal(asked.length, 1, 'it is fetched once'); asked[0].ok('photo'); await new Promise(setImmediate); assert.deepEqual(drawn, [['one', 'photo'], ['two', 'photo']]);
  drawn.length = 0; paint(one, 'one', '/other'); paint(one, 'one', ''); asked[1].ok('late'); await new Promise(setImmediate); assert.deepEqual(drawn, [['one', 'plain']], 'the newer choice stays'); paint(one, 'one', '/bad'); asked[2].no(new Error('x')); await new Promise(setImmediate); assert.equal(asked.length, 3, 'nothing tries again by itself'); paint(one, 'one', '/bad'); assert.equal(asked.length, 4); asked[3].ok('there'); await new Promise(setImmediate); assert.deepEqual(drawn.at(-1), ['one', 'there']);
});
