// Room under titles and between entries, in every terminal screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { board } from './helpers.js';
import { bare, spaced, Term } from '../lib/term/term.js';
const term = (rows = 24) => { let s = ''; const t = new Term({ write: b => { s += b; }, colour: false, rows }); return { t, get lines() { return bare(s).split('\r\n'); }, get text() { return s; } }; };
test('An empty line stands under a title, and never two', () => {
  let x = term(); x.t.rule('Files'); x.t.say('one'); assert.deepEqual(x.lines.slice(1), ['', 'one', '']); x = term(); x.t.rule('Files'); x.t.say(); x.t.say('one'); x.t.say(); x.t.say(); assert.deepEqual(x.lines.slice(1), ['', 'one', '', '', '']); x = term(); x.t.rule(); x.t.say('one'); assert.equal(x.lines[1], 'one', 'a line without a title is only a line');
});
test('Nobody is stopped for the last few lines', async () => {
  const x = term(12); assert.equal(await x.t.page(Array.from({ length: 13 }, (_, i) => 'row ' + i)), true); assert.doesNotMatch(x.text, /Enter: more/);
});
test('Entries of several lines are set apart, and short lists stay together', () => {
  assert.deepEqual(spaced([['a', 'b'], ['c'], 'd']), ['a', 'b', '', 'c', '', 'd']); assert.deepEqual(spaced([['a'], ['b'], 'c']), ['a', 'b', 'c']); assert.deepEqual(spaced([]), []);
});
test('A title stays on the screen while its list is read', async () => {
  const x = term(12); x.t.say(); x.t.rule('Long'); const p = x.t.page(Array.from({ length: 30 }, (_, i) => 'row ' + i)); await new Promise(r => setTimeout(r, 10)); assert.ok(x.lines.length <= 12, String(x.lines.length)); assert.match(x.text, /Enter: more/); x.t.input('Q'); assert.equal(await p, false);
});
test('A list does not run into the question under it', async () => {
  for (const own of [false, true]) { const x = term(); await x.t.page(['a', 'b']); if (own) x.t.say(); x.t.line('Which: ').catch(() => {}); assert.deepEqual(x.lines.slice(0, 4), ['a', 'b', '', 'Which: ']); }
});
test('On a board: files, forums and search', async () => {
  const b = await board({}); try {
    const boss = await b.login('Boss', 'sysop-pass'); await boss.call('admin.save', { e: 'libs', row: { name: 'Bay', descr: 'Files', reward: 0, approve: 0 } }); const lib = (await boss.call('libs.list')).find(x => x.name === 'Bay').id; for (const n of ['one.txt', 'two.txt']) await boss.call('libs.add', { lib, upload: await boss.upload(n, n), descr: `About ${n}\nand more` });
    const t = await b.telnet('Boss', 'sysop-pass'); await t.type('L', 'Library number'); assert.match(t.text, /── File libraries ─+\r\n\r\n +1 /); await t.type(t.text.match(/(\d+) Bay/)[1], 'to leave:'); assert.match(t.text, /── Bay ─+\r\n\r\n +1 two\.txt.*\r\n +About two\.txt\r\n +and more\r\n\r\n +2 one\.txt.*\r\n +About one\.txt\r\n +and more\r\n\r\nFile number/);
    await t.type('X', 'Library number'); await t.type('X', 'Main menu>'); assert.doesNotMatch(t.text, /\r\n\r\n\r\n\r\n/); await t.type('F', 'Forum number'); assert.match(t.text, /── Forums ─+\r\n\r\n\S/); assert.doesNotMatch(b.log, /Error/); t.s.end();
    const u = await b.telnet('Boss', 'sysop-pass'); assert.ok((await boss.call('admin.log', {})).some(r => /Signed in from .*\(telnet\), and is on elsewhere too/.test(r.what))); u.s.end();
  } finally { await b.stop(); }
});
