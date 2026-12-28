// The full-screen editor, seen on a terminal that keeps its screen as a person's does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { board, until } from './helpers.js';
import { screen, Vt } from './screen.js';
import { rowsIn } from '../lib/term/editor.js';
import { Hangup, Term } from '../lib/term/term.js';

const pause = ms => new Promise(r => setTimeout(r, ms)), UP = '\x1b[A', DOWN = '\x1b[B', LEFT = '\x1b[D', HOME = '\x1b[H', END = '\x1b[F', DEL = '\x1b[3~';
async function thread(t, subject) { t.keys('f\r'); await t.see('Forum number'); t.keys('2\r'); await t.see('Thread number'); t.keys('p\r'); await t.see('Subject:'); t.keys(subject + '\r'); await t.see(/Esc: menu/); }
const posts = async (c, subject) => { const f = (await c.call('forums.list')).find(x => x.name === 'General'), th = (await c.call('forums.threads', { forum: f.id })).rows.find(x => x.subject === subject); return (await c.call('forums.thread', { id: th.id })).posts.map(p => p.body); };

test('lines break between words, and the board adds none of its own', () => {
  const one = () => 1, cut = (s, w) => rowsIn([...s], w, one).map(([a, b]) => s.slice(a, b));
  assert.deepEqual(cut('', 10), ['']); assert.deepEqual(cut('one two three', 8), ['one two ', 'three']); assert.deepEqual(cut('abcdefghijkl', 5), ['abcde', 'fghij', 'kl']); assert.deepEqual(cut('one two    three', 7), ['one two    ', 'three']); assert.equal(cut('a b '.repeat(99), 13).join(''), 'a b '.repeat(99));
});

test('writing and answering a post in the full-screen editor', async t => {
  const b = await board({ signup_limit: 100, help_ask: 1 }); t.after(() => b.stop()); const boss = await b.login('Boss', 'sysop-pass'); await b.join('Bob'); await b.join('Eve'); const bob = await screen(b, 'Bob', 'caller-pass');
  await thread(bob, 'First'); assert.match(bob.v.row(0), /^ First .*Line 1 of 1$/); assert.match(bob.v.row(23), /Ctrl-Z: save/); assert.doesNotMatch(bob.v.row(23), /quote/);
  const long = 'This line is long enough that it has to go on in the next row of the screen, where it breaks between two words.';
  bob.keys(`${long}\rthe secnd line`); await bob.see(/^the secnd line$/m); assert.equal(bob.v.row(1), long.slice(0, 77).trimEnd()); assert.equal(bob.v.row(3), 'the secnd line'); assert.deepEqual([bob.v.y, bob.v.x], [3, 14]);
  const was = bob.v.bytes; bob.keys(LEFT.repeat(7)); await until(() => bob.v.x === 7); bob.keys('o'); await bob.see('the second line'); assert.ok(bob.v.bytes - was < 2500, 'a letter is not a whole screen');
  bob.keys(HOME + DEL + 'T' + UP + HOME + '\x1b'); await pause(400); await bob.see('A: discard'); bob.keys('\x1b'); await pause(400); await bob.see('Ctrl-Z'); assert.equal(bob.v.y, 2); bob.keys(UP + HOME + '\r' + UP + 'Top' + END + '\r'); await bob.see(/^Top\n\nThis line/m); bob.keys('\x1bOB\x1bOB\x1bOB\x1b[6~' + END + '\r\r\rgone\x19\x7f\r\x1a'); await bob.see('Posted.');
  assert.deepEqual(await posts(boss, 'First'), [`Top\n\n${long}\nThe second line`]);

  const eve = await screen(b, 'Eve', 'caller-pass', { utf8: false }); eve.keys('f\r'); await eve.see('Forum number'); eve.keys('2\r'); await eve.see('Thread number'); eve.keys('1\r'); await eve.see('Reply'); eve.keys('r'); await eve.see('Ctrl-Q: quote'); assert.match(eve.v.row(0), /^ Re: First/);
  eve.keys('\x11'); await eve.see('The message you are answering'); eve.keys(DOWN + DOWN + '\r'); await eve.see('> This line is long'); eve.keys('\x1b'); await pause(300); eve.keys('I agree.\r/q\r'); await eve.see('Enter: take'); eve.keys(END + 'a'); await eve.see(/^> The second line$/m); eve.keys(Buffer.from('Yes, \x82a.\r/s\r', 'latin1')); await eve.see('Posted.');
  assert.match((await posts(boss, 'First'))[1], /^> This line is long enough[^\n]*\nI agree\.\n> The second line\nYes, éa\.$/);

  // A question, a notice, giving up, and a screen that changes size.
  bob.keys('p\r'); await bob.see('Subject:'); bob.keys('Second\r'); await bob.see('Esc: menu'); bob.keys('one\rtwo'); await bob.see(/^two$/m); await boss.call('admin.announce', { text: 'Supper is ready' }); await bob.see(/Supper is ready/); assert.match(bob.v.row(1), /^one$/); assert.match(bob.v.row(23), /Supper/);
  bob.size(60, 16); await bob.see('Esc: menu').catch(() => {}); bob.keys('!'); await bob.see(/^two!$/m); assert.match(bob.v.row(0), /Second/); assert.notEqual(bob.v.row(15), '');
  const n = (await boss.call('admin.lines')).find(x => x.name === 'Bob' && x.kind === 'telnet').num; { await boss.call('admin.help', { num: n }); await bob.see('Type YES'); assert.doesNotMatch(bob.text, /^two!$/m); bob.keys('no\r'); await bob.see(/^two!$/m); }
  bob.keys('\r/a\r'); await bob.see('Discard this message?'); bob.keys('n'); await bob.see(/Esc: menu|Supper/); bob.keys('/a\r'); await bob.see('Discard this'); bob.keys('y'); await bob.see('Nothing posted'); eve.end(); bob.end(); boss.close();
});

test('the line editor stays for those who like it, and nothing written is lost with the connection', async t => {
  const b = await board({ signup_limit: 100 }); t.after(() => b.stop()); const boss = await b.login('Boss', 'sysop-pass'); await b.join('Bob'); let bob = await screen(b, 'Bob', 'caller-pass');
  await thread(bob, 'Kept'); bob.keys('Half a thought\rand more'); await bob.see(/^and more$/m); bob.end(); await pause(300);
  bob = await screen(b, 'Bob', 'caller-pass'); bob.keys('m\r'); await pause(400); bob.keys('w\r'); await pause(300); bob.keys('Boss\r'); await pause(200); bob.keys('Hello\r'); await bob.see('Esc: menu'); assert.doesNotMatch(bob.text, /Half a thought/); bob.keys('Hi\x1a'); await bob.see('Sent to Boss'); bob.keys('x\r'); await bob.see('Main menu>');
  bob.keys('f\r'); await bob.see('Forum number'); bob.keys('2\r'); await bob.see('Thread number'); bob.keys('p\r'); await bob.see('Subject:'); bob.keys('Again\r'); await bob.see(/Resume\s+this\s+message\?/); bob.keys('y'); await bob.see(/^and more$/m); await bob.see('Esc: menu');
  bob.keys('\x18'); await bob.see('L: line editor'); bob.keys('l'); await bob.see('  and more'); assert.match(bob.text, /  Half a thought/); bob.keys('line three\r/s\r'); await bob.see('Posted.'); assert.deepEqual(await posts(boss, 'Again'), ['Half a thought\nand more\nline three']); bob.end(); await pause(200);
  bob = await screen(b, 'Bob', 'caller-pass'); bob.keys('f\r'); await bob.see('Forum number'); bob.keys('2\r'); await bob.see('Thread number'); bob.keys('p\r'); await bob.see('Subject:'); bob.keys('Lines\r'); await pause(400); assert.doesNotMatch(bob.text, /Esc: menu/); bob.keys('first\r/f\r'); await bob.see('Esc: menu'); await bob.see(/^first$/m); bob.keys('\r日本 ok\x1a'); await bob.see('Posted.'); assert.deepEqual(await posts(boss, 'Lines'), ['first\n日本 ok']); bob.end();
  const small = await screen(b, 'Boss', 'sysop-pass', { cols: 80, rows: 9 }); small.keys('f\r'); await small.see('Forum number').catch(() => small.keys('q')); small.end(); boss.close();
});

test('a post the board does not take can be gone on with, and pasted text stays whole', async t => {
  const b = await board({ signup_limit: 100 }); t.after(() => b.stop()); const boss = await b.login('Boss', 'sysop-pass'); await b.join('Bob'); const bob = await screen(b, 'Bob', 'caller-pass');
  const text = Array.from({ length: 120 }, (_, i) => i === 60 ? '/s' : i % 9 ? `row ${i} with some words in it` : ''); text.unshift('start'); text.push('end'); await thread(bob, 'Paste'); bob.keys(text.join('\r\n')); await bob.see(/^end$/m); assert.match(bob.v.row(0), /Line 122 of 122/); assert.equal(bob.v.scrolled > 0 && bob.v.row(0).startsWith(' Paste'), true); bob.keys('\x1b[1;5H'); await bob.see(/^start$/m); bob.keys('\x1a'); await bob.see('Posted.'); assert.deepEqual(await posts(boss, 'Paste'), [text.join('\n')]);
  // The forum is closed while somebody writes: the words are there for the next try.
  await pause(200); bob.keys('p\r'); await bob.see('Subject:'); bob.keys('Refused\r'); await bob.see('Esc: menu'); bob.keys('my words'); const f = (await boss.call('forums.list')).find(x => x.name === 'General'), row = (await boss.call('admin.list', { e: 'forums' })).rows.find(x => x.id === f.id); await boss.call('admin.save', { e: 'forums', id: f.id, row: { ...row, write_lock: 'SYSOP', post_lock: 'SYSOP' } }); bob.keys('\x1a'); await bob.see('What you wrote is kept'); await boss.call('admin.save', { e: 'forums', id: f.id, row }); bob.keys('\r'); await bob.see('Forum number'); bob.keys('2\r'); await bob.see('Post a new thread'); bob.keys('p\r'); await bob.see('Subject:'); bob.keys('Taken\r'); await bob.see(/Resume\s+this\s+message\?/); bob.keys('y'); await bob.see('Esc: menu'); await bob.see(/^my words$/m); bob.keys('\x13'); await bob.see('Posted.'); assert.deepEqual(await posts(boss, 'Taken'), ['my words']);
  bob.end(); boss.close();
});

// The editors on their own, without a board around them.
const turn = () => new Promise(r => setImmediate(r)), DAY = 86400000;
function term(o = {}) { const t = new Term({ write: b => { t.seen += b; }, ...o }); t.seen = ''; t.sees = true; return t; }
async function write(keys, o = {}, t = term()) { const r = t.compose(o.quote, o); await turn(); for (const k of [].concat(keys)) { t.input(k); await turn(); } return r; }

test('a deleted line goes back to where it was', async () => {
  assert.equal(await write('one\rtwo\x19\x15\x1a'), 'one\ntwo'); assert.equal(await write('Hi\x19\x15!\x1a'), 'Hi!'); assert.equal(await write(`one\rtwo\rthree${UP}\x19${UP}\x19\x15\x15\x1a`), 'one\ntwo\nthree', 'two of them');
  assert.equal(await write(`one\rtwo${UP}${END}${LEFT}\x19\x15X\x1a`), 'onXe\ntwo', 'the cursor too'); assert.equal(await write('Hi\x19new\x15\x1a'), 'Hi\nnew', 'nothing written since is lost'); assert.equal(await write('\x19\x15\x15ok\x1a'), 'ok');
});

test('Backspace takes a letter with its accents, in both editors', async () => {
  const t = () => { const x = term(); x.oneline = true; return x; };
  for (const [a, b] of [['Cafe\u0301\x7f', 'Caf'], ['Caf\u00e9\x7f', 'Caf'], ['e\u0301\u0323x\x7f\x7fo', 'o'], ['ae\u0301\x7f', 'a'], ['e\u0301e\x7f', 'e\u0301']]) { assert.equal(await write(a + '\x1a'), b); assert.equal(await write(a + '\r/s\r', {}, t()), b); }
});

test('/S saves however Enter arrives, and is text in the middle of what is pasted', async () => {
  for (const k of ['hello\r/S\r', 'hello\n/S\n', 'hello\r\n/S\r\n', ['hello\r', '\n/S\r', '\n'], ['hello\r\n/S', '\r\n']]) { const t = term(); assert.equal(await write(k, {}, t), 'hello'); assert.deepEqual(t.q, [], 'and nothing of it is left for the next question'); }
  assert.equal(await write('hello\r\n/S\r\nmore\x1a'), 'hello\n/S\nmore'); assert.equal(await write('a\r\n\r\nb\x1a'), 'a\n\nb');
});

test('the line editor never sends by itself, and a full message can still be changed', async () => {
  const init = Array(1000).fill('test').join('\n'), t = term(); t.oneline = true; let done = false; const r = t.compose('', { init }).then(x => { done = true; return x; }); await turn(); t.input('another\r'); await turn(); assert.equal(done, false); assert.match(t.seen, /not added/); t.input('/d\rlast\r/s\r'); assert.equal(await r, init.slice(0, -4) + 'last');
  const long = Array(1500).fill('x').join('\n'), u = term(); u.oneline = true; const v = u.compose('', { init: long, quote: 'q' }); await turn(); u.input('no\r/q\r/s\r'); assert.equal(await v, long, 'a longer one from the full screen stays whole');
});

test('unfinished messages are kept until they are saved, discarded or a day old', async () => {
  const end = async (t, o, keys) => { const r = t.compose('', o); r.catch(() => {}); await turn(); t.input(keys); await turn(); t.kill(); await assert.rejects(r, Hangup); return t.saves; }, next = saves => { const t = term(); t.saves = saves; return t; };
  let t = term(); t.oneline = true; let s = await end(t, {}, 'first\rsecond'); assert.equal(s[0].text, 'first\nsecond'); t = term(); t.oneline = true; assert.equal((await end(t, {}, 'only'))[0].text, 'only'); t = term(); t.oneline = true; assert.equal((await end(t, {}, 'one\r'))[0].text, 'one'); t = term(); t.oneline = true; assert.equal((await end(t, {}, 'one\r/s'))[0].text, 'one', 'not a command');
  const at = s[0].at = Date.now() - 5000; t = next(s); await end(t, {}, ''); assert.deepEqual([t.kept.text, t.kept.at], ['first\nsecond', at], 'gone at the question'); await end(next(s), {}, 'y'); assert.deepEqual([s.length, s[0].text, s[0].at], [1, 'first\nsecond', at], 'gone right after it'); await end(next(s), {}, 'y!'); assert.deepEqual([s.length, s[0].text], [1, 'first\nsecond!'], 'and gone on with');
  assert.equal(await write(['n', 'n', 'new\x1a'], {}, next(s)), 'new'); assert.equal(s.length, 1, 'neither resumed nor discarded'); assert.equal(await write(['n', 'y', 'new\x1a'], {}, next(s)), 'new'); assert.equal(s.length, 0, 'discarded');
  // A text that was there already: its changes are offered with it, and nowhere else.
  s = []; await end(next(s), { init: 'original', about: 'draft 1' }, ' plus'); assert.equal(await write('\x1a', { init: 'other', about: 'draft 2' }, next(s)), 'other'); assert.equal(await write('hi\x1a', {}, next(s)), 'hi'); assert.equal(s.length, 1); assert.equal(await write(['y', '\x1a'], { init: 'original', about: 'draft 1' }, next(s)), 'original plus'); assert.equal(s.length, 0);
  s = [{ text: 'old', place: '', about: '', at: Date.now() - DAY }]; assert.equal(await write('new\x1a', {}, next(s)), 'new'); assert.equal(s.length, 0, 'a day is over');
  t = next([]); const r = t.line('Password: ', { mask: true }); r.catch(() => {}); t.input('secret'); await turn(); t.kill(); await assert.rejects(r, Hangup); assert.equal(t.saves.length, 0, 'nothing but messages');
});

test('the rows at the bottom fit, from 40 columns up', async () => {
  for (const cols of [40, 60, 80, 120]) { const t = term({ cols, rows: 24 }), r = t.compose('one\ntwo', { title: 'A title' }); await turn(); const row = () => { const v = new Vt(cols, 24); v.write(t.seen); return v.row(23); }, all = [row()]; t.input('\x11'); await turn(); all.push(row()); t.input('q'); t.input('\x18'); await turn(); all.push(row()); t.input('a'); await r; assert.match(all[0], /save$|line$/, `${cols}: ${all[0]}`); assert.match(all[1], /(back|writing)$/); assert.match(all[2], /(help|resume)$/); assert.ok(all.every(x => x.length < cols)); }
});

test('a draft changed over Telnet: the changes come back with that draft, also after a second lost connection', async t => {
  const b = await board({ signup_limit: 100 }); t.after(() => b.stop()); const bob = await b.join('Bob'); await bob.call('mail.draft.save', { to: 'Boss', subject: 'Plans', body: 'original' }); let s;
  const open = async () => { s = await screen(b, 'Bob', 'caller-pass'); s.keys('m\r'); await s.see('Number to read'); s.keys('d\r'); await s.see('Plans'); s.keys('1\r'); await s.see('dd to it'); s.keys('a'); }, body = async () => (await bob.call('mail.draft', { id: (await bob.call('mail.folder', { folder: 'drafts' })).rows[0].id })).body;
  await open(); await s.see('Esc: menu'); s.keys(' plus edits'); await s.see('plus edits'); s.end(); await pause(300); assert.equal(await body(), 'original', 'the draft is as it was'); await open(); await s.see('Resume this message?'); s.end(); await pause(300); await open(); await s.see('Resume this message?'); s.keys('y'); await s.see('original plus edits'); await s.see('Esc: menu'); s.keys('\x1a'); await s.see('Saved.'); assert.equal(await body(), 'original plus edits'); s.end(); bob.close();
});
