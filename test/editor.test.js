// The full-screen editor, seen on a terminal that keeps its screen as a person's does.
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { board, until } from './helpers.js';
import { screen, Vt } from './screen.js';
import { rowsIn } from '../lib/term/editor.js';
import { homes } from '../modules/homepages/homes.js';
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
  await thread(bob, 'First'); assert.match(bob.v.row(0), /^ First .*Line 1 of 1$/); assert.match(bob.v.row(23), /Esc: menu   Ctrl-Z: save   Ctrl-Q: quote   Ctrl-Y: delete a line$/);
  const long = 'This line is long enough that it has to go on in the next row of the screen, where it breaks between two words.';
  bob.keys(`${long}\rthe secnd line`); await bob.see(/^the secnd line$/m); assert.equal(bob.v.row(1), long.slice(0, 77).trimEnd()); assert.equal(bob.v.row(3), 'the secnd line'); assert.deepEqual([bob.v.y, bob.v.x], [3, 14]);
  const was = bob.v.bytes; bob.keys(LEFT.repeat(7)); await until(() => bob.v.x === 7); bob.keys('o'); await bob.see('the second line'); assert.ok(bob.v.bytes - was < 2500, 'a letter is not a whole screen');
  bob.keys(HOME + DEL + 'T' + UP + HOME + '\x1b'); await pause(400); await bob.see('A: discard'); bob.keys('\x1b'); await pause(400); await bob.see('Ctrl-Z'); assert.equal(bob.v.y, 2); bob.keys(UP + HOME + '\r' + UP + 'Top' + END + '\r'); await bob.see(/^Top\n\nThis line/m); bob.keys('\x1bOB\x1bOB\x1bOB\x1b[6~' + END + '\r\r\rgone\x19\x7f\r\x1a'); await bob.see('Posted.');
  assert.deepEqual(await posts(boss, 'First'), [`Top\n\n${long}\nThe second line`]);

  const eve = await screen(b, 'Eve', 'caller-pass', { utf8: false }); eve.keys('f\r'); await eve.see('Forum number'); eve.keys('2\r'); await eve.see('Thread number'); eve.keys('1\r'); await eve.see('Reply'); eve.keys('r'); await eve.see('Ctrl-Q: quote'); assert.match(eve.v.row(0), /^ Re: First/);
  eve.keys('\x11'); await eve.see('The message you are answering'); eve.keys(DOWN + DOWN + '\r'); await eve.see('> This line is long'); eve.keys('\x1b'); await pause(300); eve.keys('I agree.\r\x11'); await eve.see('Enter: take'); eve.keys(END + 'a'); await eve.see(/^> The second line$/m); eve.keys(Buffer.from('Yes, \x82a.\x1a', 'latin1')); await eve.see('Posted.');
  assert.match((await posts(boss, 'First'))[1], /^> This line is long enough[^\n]*\nI agree\.\n> The second line\nYes, éa\.$/);

  // A question, a notice, giving up, and a screen that changes size.
  bob.keys('p\r'); await bob.see('Subject:'); bob.keys('Second\r'); await bob.see('Esc: menu'); bob.keys('one\rtwo'); await bob.see(/^two$/m); await boss.call('admin.announce', { text: 'Supper is ready' }); await bob.see(/Supper is ready/); assert.match(bob.v.row(1), /^one$/); assert.match(bob.v.row(23), /Supper/);
  bob.size(60, 16); await bob.see('Esc: menu').catch(() => {}); bob.keys('!'); await bob.see(/^two!$/m); assert.match(bob.v.row(0), /Second/); assert.notEqual(bob.v.row(15), '');
  const n = (await boss.call('admin.lines')).find(x => x.name === 'Bob' && x.kind === 'telnet').num; { await boss.call('admin.help', { num: n }); await bob.see('Type YES'); assert.doesNotMatch(bob.text, /^two!$/m); bob.keys('no\r'); await bob.see(/^two!$/m); }
  bob.keys('\x18'); await bob.see(/A:? discard/); bob.keys('a'); await bob.see('Discard this message?'); bob.keys('n'); await bob.see(/Esc: menu|Supper/); bob.keys('\x18'); await bob.see(/A:? discard/); bob.keys('a'); await bob.see('Discard this'); bob.keys('y'); await bob.see('Nothing posted'); eve.end(); bob.end(); boss.close();
});

test('the line editor stays for those who like it, and nothing written is lost with the connection', async t => {
  const b = await board({ signup_limit: 100 }); t.after(() => b.stop()); const boss = await b.login('Boss', 'sysop-pass'); await b.join('Bob'); let bob = await screen(b, 'Bob', 'caller-pass');
  await thread(bob, 'Kept'); bob.keys('Half a thought\rand more'); await bob.see(/^and more$/m); bob.end(); await pause(300);
  bob = await screen(b, 'Bob', 'caller-pass'); bob.keys('m\r'); await pause(400); bob.keys('w\r'); await pause(300); bob.keys('Boss\r'); await pause(200); bob.keys('Hello\r'); await bob.see('Esc: menu'); assert.doesNotMatch(bob.text, /Half a thought/); bob.keys('Hi\x1a'); await bob.see('Sent to Boss'); bob.keys('x\r'); await bob.see('Main menu>');
  bob.keys('f\r'); await bob.see('Forum number'); bob.keys('2\r'); await bob.see('Thread number'); bob.keys('p\r'); await bob.see('Subject:'); bob.keys('Again\r'); await bob.see(/Resume\s+this\s+message\?/); bob.keys('y'); await bob.see(/^and more$/m); await bob.see('Esc: menu');
  bob.keys('\x18'); await bob.see('L: line editor'); bob.keys('l'); await bob.see('  and more'); assert.match(bob.text, /  Half a thought/); bob.keys('line three\r'); await bob.see('line three'); await pause(100); bob.keys('/s\r'); await bob.see('Posted.'); assert.deepEqual(await posts(boss, 'Again'), ['Half a thought\nand more\nline three']); bob.end(); await pause(200);
  bob = await screen(b, 'Bob', 'caller-pass'); bob.keys('f\r'); await bob.see('Forum number'); bob.keys('2\r'); await bob.see('Thread number'); bob.keys('p\r'); await bob.see('Subject:'); bob.keys('Lines\r'); await pause(400); assert.doesNotMatch(bob.text, /Esc: menu/); bob.keys('first\r'); await pause(150); bob.keys('/f\r'); await bob.see('Esc: menu'); await bob.see(/^first$/m); bob.keys('\r日本 ok\x1a'); await bob.see('Posted.'); assert.deepEqual(await posts(boss, 'Lines'), ['first\n日本 ok']); bob.end();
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
  for (const [a, b] of [['Cafe\u0301\x7f', 'Caf'], ['Caf\u00e9\x7f', 'Caf'], ['e\u0301\u0323x\x7f\x7fo', 'o'], ['ae\u0301\x7f', 'a'], ['e\u0301e\x7f', 'e\u0301']]) { assert.equal(await write(a + '\x1a'), b); assert.equal(await write([a + '\r', '/s\r'], {}, t()), b); }
});

test('Enter is Enter however it arrives, and in the full screen a line with a slash is only text', async () => {
  for (const k of ['a\rb\x1a', 'a\nb\x1a', 'a\r\nb\x1a', ['a\r', '\nb', '\x1a']]) { const t = term(); assert.equal(await write(k, {}, t), 'a\nb'); assert.equal(t.q.length, 0, 'and nothing of it is left for the next question'); }
  assert.equal(await write('hello\r/S\r/a\r/q\rmore\x1a', { quote: 'x' }), 'hello\n/S\n/a\n/q\nmore'); assert.equal(await write('a\r\n\r\nb\x1a'), 'a\n\nb');
});

test('the line editor never sends by itself, and a full message can still be changed', async () => {
  const init = Array(1000).fill('test').join('\n'), t = term(); t.oneline = true; let done = false; const r = t.compose('', { init }).then(x => { done = true; return x; }); await turn(); t.input('another\r'); await turn(); assert.equal(done, false); assert.match(t.seen, /not added/); t.input('/d\r'); await pause(120); t.input('last\r'); await turn(); t.input('/s\r'); assert.ok(await r === init.slice(0, -4) + 'last');
  const long = Array(1500).fill('x').join('\n'), u = term(); u.oneline = true; const v = u.compose('', { init: long, quote: 'q' }); await turn(); for (const k of ['no\r', '/q\r', '/s\r']) { u.input(k); await pause(120); } assert.ok(await v === long, 'a longer one from the full screen stays whole');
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
  for (const cols of [40, 60, 80, 120]) { const t = term({ cols, rows: 24 }), r = t.compose('one\ntwo', { title: 'A title' }); await turn(); const row = () => { const v = new Vt(cols, 24); v.write(t.seen); return v.row(23); }, all = [row()]; t.input('\x11'); await turn(); all.push(row()); t.input('q'); t.input('\x18'); await turn(); all.push(row()); t.input('a'); await r; assert.match(all[0], /(save|quote|line)$/, `${cols}: ${all[0]}`); assert.match(all[1], /(back|writing)$/); assert.match(all[2], /(help|resume)$/); assert.ok(all.every(x => x.length < cols)); }
});

test('a draft changed over Telnet: the changes come back with that draft, also after a second lost connection', async t => {
  const b = await board({ signup_limit: 100 }); t.after(() => b.stop()); const bob = await b.join('Bob'); await bob.call('mail.draft.save', { to: 'Boss', subject: 'Plans', body: 'original' }); let s;
  const open = async () => { s = await screen(b, 'Bob', 'caller-pass'); s.keys('m\r'); await s.see('Number to read'); s.keys('d\r'); await s.see('Plans'); s.keys('1\r'); await s.see('dd to it'); s.keys('a'); }, body = async () => (await bob.call('mail.draft', { id: (await bob.call('mail.folder', { folder: 'drafts' })).rows[0].id })).body;
  await open(); await s.see('Esc: menu'); s.keys(' plus edits'); await s.see('plus edits'); s.end(); await pause(300); assert.equal(await body(), 'original', 'the draft is as it was'); await open(); await s.see('Resume this message?'); s.end(); await pause(300); await open(); await s.see('Resume this message?'); s.keys('y'); await s.see('original plus edits'); await s.see('Esc: menu'); s.keys('\x1a'); await s.see('Saved.'); assert.equal(await body(), 'original plus edits'); s.end(); bob.close();
});

test('a command in the middle of what is pasted is text, in the line editor too', async () => {
  const line = () => { const t = term(); t.oneline = true; return t; }, wait = ms => new Promise(r => setTimeout(r, ms));
  for (const c of ['/S', '/send', '/A', '/abort', '/D', '/L', '/X', '/Done', '/F', '/?', 'x', '.', 'quit', ':wq']) {
    const all = `first\n${c}\nlast`, cr = all.replaceAll('\n', '\r') + '\r'; let t = line(), done = false; let r = t.compose().then(x => { done = true; return x; }); await turn(); t.input(cr); await wait(200); assert.equal(done, false, c); t.input('/s\r'); assert.equal(await r, all, c); assert.equal(t.q.length, 0);
    t = line(); done = false; r = t.compose().then(x => { done = true; return x; }); await turn(); t.input(cr.slice(0, 7 + c.length)); await wait(15); t.input(cr.slice(7 + c.length)); await wait(200); assert.equal(done, false, c + ', in two pieces'); t.input('/s\r'); assert.equal(await r, all);
    t = line(); done = false; r = t.compose().then(x => { done = true; return x; }); await turn(); t.input(`\x1b[200~first\r${c}\r`); await wait(200); t.input('last\r\x1b[20'); await wait(5); t.input('1~'); await wait(120); assert.equal(done, false, c + ', slowly, from a terminal that says so'); t.input('/s\r'); assert.equal(await r, all);
  }
  const t = line(), r = t.compose(); await turn(); t.input('.\r'); await wait(120); t.input('hello\r'); await wait(20); t.input('x\r'); await wait(120); t.input('/S\r'); assert.equal(await r, '.\nhello', 'on its own it still works, also as the answer'); assert.match(t.seen, /\x1b\[\?2004h[^]*\x1b\[\?2004l/);
  const long = Array.from({ length: 400 }, (_, i) => `line ${i} ${'word '.repeat(i % 50)}`.trimEnd()).join('\n') + '\n' + 'y'.repeat(3000), u = line(), v = u.compose(); await turn(); u.input(long.replaceAll('\n', '\r') + '\r'); await wait(100); u.input('/s\r'); assert.equal(await v, long, 'a long one stays whole');
  const f = term(), g = f.compose(); await turn(); f.input('\x1b[200~one\r/S\r'); await wait(120); f.input('two\x1a\x1b[A\x1b[201~!'); await turn(); f.input('\x1a'); assert.equal(await g, 'one\n/S\ntwo!', 'the full screen, and no key in it does anything');
});

test('a message is as long as the board takes, or it is not saved', async () => {
  const t = term({ cols: 80, rows: 24 }), r = t.compose('', { init: 'a'.repeat(9), most: 10, does: 'send' }); await turn(); t.input('\u{1f600}\x1a'); await turn(); assert.match(t.seen, /Too long by 1\. Delete that much to save it/); t.input('\x7f\x7f\u{1f600}\x1a'); assert.equal(await r, 'a'.repeat(8) + '\u{1f600}');
  const u = term(); u.oneline = true; const v = u.compose('', { most: 5 }); await turn(); u.input('abc\r'); u.input('defg\r'); await turn(); u.input('/s\r'); await pause(150); assert.match(u.seen, /3 characters too long/); u.input('/d\r'); await pause(120); u.input('x\r'); await turn(); u.input('/s\r'); assert.equal(await v, 'abc\nx');
  assert.equal((await write('\x19\x15\x1a', { init: 'a'.repeat(59999) })).length, 59999); assert.equal((await write(`${LEFT}\x19\x15\x7f!\x1a`, { init: 'b'.repeat(60000) })).slice(-2), '!b', 'a line at the limit comes back, with the cursor'); const w = term(), z = w.compose('', { init: 'c'.repeat(120000) }); await turn(); w.input('d'); await turn(); assert.match(w.seen, /Message limit reached/); w.kill(); await assert.rejects(z, Hangup); assert.equal(w.saves.length, 0, 'nothing was changed');
  const m = new Map(), hs = homes({ store: { get: (k, d) => m.get(k) ?? d, set: (k, x) => m.set(k, x) }, people: {} }), me = { id: 1, name: 'Pat' }; hs.save(me, { about: 'a'.repeat(8000) }); assert.throws(() => hs.save(me, { about: 'b'.repeat(8001) }), /8,000 characters, and this has 1 more/); assert.equal(hs.edit.length >= 0 && hs.get(1).about, 'a'.repeat(8000), 'what was there stays'); assert.throws(() => hs.write(me, { body: 'c'.repeat(20001) }), /too long/); assert.equal(hs.raw(me, hs.write(me, { body: '\u{1f600}'.repeat(10000) })).body.length, 20000);
});

test('what is kept: no copy that says nothing new, words that begin with a slash, and the five worked on last', async () => {
  const end = async (saves, o, keys, line) => { const t = term(); t.saves = saves; t.oneline = !!line; const r = t.compose('', o); r.catch(() => {}); await turn(); for (const k of [].concat(keys)) { t.input(k); await turn(); } t.kill(); await assert.rejects(r, Hangup); return saves; }, o = { init: 'Old\ttext  ', about: 'draft 9' };
  for (const line of [false, true]) assert.equal((await end([], o, '', line)).length, 0, 'unchanged'); assert.equal((await end([{ text: 'Old    text', place: '', about: 'draft 9', at: Date.now() }], o, '')).length, 0, 'one that was saved since');
  const s = await end([], o, ' mine'); let t = term(); t.saves = s; assert.equal(await write(['n', 'n', '!\x1a'], o, t), 'Old    text  !'); assert.deepEqual(s.map(k => k.text), ['Old    text   mine'], 'another change to it stays');
  for (const [half, kept] of [['/home', 'Path:\n/home'], ['/usr', 'Path:\n/usr'], ['/Sam', 'Path:\n/Sam'], ['/S', 'Path:'], ['/abort', 'Path:']]) assert.equal((await end([], {}, ['Path:\r', half], true))[0].text, kept);
  const five = [1, 2, 3, 4, 5].map(i => ({ text: `note ${i}`, place: '', about: '', at: Date.now() - 9000 + i * 1000 })); await end(five, {}, [...'nnnnnnnn', 'y', '!']); assert.equal(five.at(-1).text, 'note 1!'); await end(five, { about: 'other' }, 'note 6'); assert.deepEqual(five.map(k => k.text), ['note 3', 'note 4', 'note 5', 'note 1!', 'note 6']);
});

test('the colors stay as they are drawn, whatever the theme of the terminal', async () => {
  const shown = async o => { const t = term(o), r = t.compose('one\ntwo', { title: 'A title' }); await turn(); t.input('\x11'); await turn(); t.input('\r'); await turn(); t.input('q\x18'); await turn(); t.input('h'); await turn(); t.input(' '); await turn(); t.input('hi\x1a'); await r; return t.seen; };
  const now = await shown({ charset: 'utf8' }); for (const c of ['48;5;19m', '48;5;16m', '48;5;37m', '38;5;231', '38;5;37m', '38;5;87m']) assert.ok(now.includes(c), c); assert.doesNotMatch(now, /undefined|NaN|\x1b\[4[0-7]m|\x1b\[[01];3\dm/); assert.match(now, /\x1b\[0m\x1b\[2J\x1b\[H(\x1b\[\?2004l)?$/, 'and afterwards the terminal has its own again');
  const old = await shown({ charset: 'cp437' }); assert.match(old, /\x1b\[44m/); assert.doesNotMatch(old, /[34]8;5;/, 'not for the terminals of then'); const near = new Function(`return ${readFileSync(new URL('../web/terminal.js', import.meta.url), 'utf8').match(/export const near = (.*);\n/)[1]}`)(); // how the sysop sees them who helps somebody
  assert.deepEqual([19, 37, 231, 16, 248, 243, 87, 227, 5, 15].map(near), [4, 6, 15, 0, 7, 8, 14, 11, 5, 15]);
});

test('a paste that stalls, or ends in a command, sends and discards nothing', async () => {
  const line = () => { const t = term(); t.oneline = true; return t; }, open = async (t, o = {}) => { const r = t.compose('', o); let done = false; r.then(() => { done = true; }, () => {}); await turn(); return { r, get done() { return done; } }; };
  for (const c of ['/S', '/A', '/D', '/F']) for (const ms of [20, 70, 90, 300]) { // the terminal does not say that it is a paste
    let t = line(), m = await open(t); t.input(`one\r${c}\r`); await pause(ms); assert.equal(m.done, false); t.input('two\r'); await pause(100); t.input('/s\r'); assert.equal(await m.r, `one\n${c}\ntwo`, `${c}, ${ms} ms`); assert.equal(t.q.length, 0);
    t = line(); m = await open(t); for (const k of `one\r${c}\r`) { t.input(k); await pause(4); } await pause(ms); assert.equal(m.done, false, 'one letter at a time'); t.input('two\r'); await pause(100); t.input('/s\r'); assert.equal(await m.r, `one\n${c}\ntwo`);
  }
  for (const c of ['/A', '/S', '/D']) for (const text of [`${c}\rone\rtwo`, `one\r${c}\rtwo`, `one\rtwo\r${c}`]) { const t = line(), m = await open(t); t.input(`\x1b[200~${text}\x1b[201~`); await pause(20); t.input('\r'); await pause(120); assert.equal(m.done, false); t.input('/s\r'); assert.equal(await m.r, text.replaceAll('\r', '\n'), 'a last Enter by hand changes nothing'); }
  let t = line(), m = await open(t); t.input('\x1b[200~/A\x1b[201~'); await turn(); t.input('\x7f\x7f'); t.input('ok\r'); await pause(100); for (const k of '/s') { t.input(k); await pause(60); } t.input('\r'); assert.equal(await m.r, 'ok', 'typed by hand, after what was pasted is taken away'); // as people type
  t = line(); m = await open(t); t.input('one\r/S\r'); await pause(120); assert.match(t.seen, /was added as text[^]*takes it out\s+again/); t.input('/d\r'); await pause(120); t.input('/s\r'); assert.equal(await m.r, 'one');
});

test('columns keep their distance, and what does not fit is said', async () => {
  const line = async (keys, o = {}) => { const t = term(); t.oneline = true; const r = t.compose('', o); await turn(); for (const k of keys) { t.input(k); await pause(100); } return [await r, t.seen]; };
  assert.equal((await line(['June\t42\rab\tc\r', '/s\r']))[0], 'June    42\nab  c'); assert.equal(await write('June\t42\x1a'), 'June    42'); assert.equal((await line(['\tabc\r', '/s\r', '/d\r', 'abc\r', '/s\r'], { most: 5 }))[0], 'abc', 'and they count');
  const t = term(), r = t.compose(); await turn(); t.input('a'.repeat(120050)); while (t.q.length) await pause(10); await pause(50); assert.match(t.seen, /Message limit reached/); t.kill(); await assert.rejects(r, Hangup);
  const p = term(), q = p.line('Words: ', { max: 5, whole: true }); p.input('abc\u{1f600}!\r'); await turn(); assert.match(p.seen, /1 character too long/); p.input('\x7f\r'); assert.equal(await q, 'abc\u{1f600}'); const s = term(), v = s.line('Subject: ', { max: 5 }); s.input('a\tbcdefg\r'); assert.equal(await v, 'a bcd', 'a short field ends where it ends, as one sees');
});

test('a line that was cut off in a full message waits until there is room', async () => {
  const init = Array(1000).fill('hi').join('\n'), saves = [], go = async (o, keys) => { const t = term(); t.saves = saves; t.oneline = !o.full; const r = t.compose('', o.init ? { init } : {}); r.catch(() => {}); await turn(); for (const k of keys) { t.input(k); await pause(100); } if (o.kill) { t.kill(); await assert.rejects(r, Hangup); return t.seen; } return [await r, t.seen]; };
  await go({ init: true, kill: true }, ['extra']); assert.deepEqual([saves[0].text.length, saves[0].spare], [init.length, ['extra']]); saves[0].about = ''; assert.match(await go({ kill: true }, ['y', 'more']), /does not fit/); assert.deepEqual(saves[0].spare, ['extra', 'more']);
  const [a, seen] = await go({}, ['y', '/s\r', '/d\r', '/d\r', '/s\r']); assert.equal(a.split('\n').length, 1000); assert.ok(a.endsWith('hi\nextra\nmore') || a.endsWith('hi\nmore'), a.slice(-20)); assert.match(seen, /\/S.* again to leave/);
  await go({ init: true, kill: true }, ['extra']); saves[0].about = ''; const [b] = await go({ full: true }, ['y', '\x1a']); assert.ok(b.endsWith('hi\nextra') && b.split('\n').length === 1001, 'it fits in the full screen'); assert.equal(saves.length, 0);
});

test('the guestbook over Telnet: too long is not signed, and can be shortened', async t => {
  const b = await board({ signup_limit: 100 }); t.after(() => b.stop()); const ann = await b.join('Ann'), bob = await b.join('Bob'); await ann.call('homepages.save', { aud: 'members', title: 'Hers' }); const s = await screen(b, 'Bob', 'caller-pass'); s.keys(`${/([A-Z0-9])\W+Homepages/.exec(s.text)[1]}\r`); await s.see('to visit');
  s.keys('Ann\r'); await s.see('ign,'); s.keys('s\r'); await s.see('What to write'); s.keys('x'.repeat(500) + '!\r'); await s.see('1 character too long'); assert.equal((await ann.call('homepages.visit', { name: 'Ann' })).book.rows.length, 0); s.keys('\x7f\r'); await s.see('Signed.'); assert.equal((await ann.call('homepages.visit', { name: 'Ann' })).book.rows[0].text.length, 500); s.end();
});

test('a large paste does not hold up the board', async () => {
  for (const oneline of [false, true]) { const t = term(), text = Array.from({ length: 900 }, (_, i) => `row ${i} ` + 'words '.repeat(20)).join('\r'); t.oneline = oneline; const r = t.compose('', { most: 200000 }); await turn(); let worst = 0, last = performance.now(); const beat = setInterval(() => { const n = performance.now(); worst = Math.max(worst, n - last); last = n; }, 5), at = performance.now(); t.input(text + '\r'); while (t.q.length) await pause(10); await pause(100); clearInterval(beat); t.input(oneline ? '/s\r' : '\x1a'); const s = await r; assert.equal(s.split('\n').length, 900); assert.ok(worst < 400, `${worst} ms`); assert.ok(performance.now() - at < 5000); }
});
