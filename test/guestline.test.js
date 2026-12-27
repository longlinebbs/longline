// Guests who come in on a terminal, over Telnet or SSH.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { board, until } from './helpers.js';
let b, boss, ann; const set = values => boss.call('admin.config', { values });
before(async () => { b = await board({ signup_limit: 100 }); boss = await b.login('Boss', 'sysop-pass'); ann = await b.join('Ann'); });
after(() => b.stop());
test('on a terminal, GUEST looks around, and can do no more than in the browser', async () => {
  const gen = (await ann.call('forums.list')).find(f => f.name === 'General'); await ann.call('forums.start', { forum: gen.id, subject: 'Terminal hello', body: 'Come in too' });
  const t = await b.telnet(); assert.match(t.text, /GUEST to look around/); await t.type('guest', 'Press a key'); t.s.write(' '); await t.expect('Main menu>'); assert.match(t.text, /You are a guest/); assert.doesNotMatch(t.text, /\[\w\] (Chat|Mail|Doors|Console)/); const who = t.text.match(/Welcome, (Guest \d+)/)[1];
  await t.type('F', 'Forum number'); await t.type('1', 'to leave:'); assert.doesNotMatch(t.text, /Post a new|ost a new thread/); await t.type('X', 'Forum number'); await t.type('X', 'Main menu>');
  await t.type('/report Ann rude', 'Create an account'); await t.type('/page Ann hi', 'no command'); await t.type('A', 'Create an Account'); assert.doesNotMatch(t.text, /assword/);
  assert.ok((await boss.call('admin.lines')).some(x => x.name === who)); t.s.destroy();
  const d = new DatabaseSync(path.join(b.dir, 'board.db')); await until(() => !d.prepare('SELECT 1 FROM users WHERE name=?').get(who), 'the guest to be forgotten'); d.close();
});
test('a guest on a terminal cannot vote or take files, and can create an account there', async () => {
  const p = await boss.call('admin.save', { e: 'polls', id: null, row: { title: 'Tea?', descr: '', open: 1, show_results: 1, lock: '', questions: '? Tea today\nYes\nNo' } }).catch(e => ({ e })); assert.ok(!p?.e, p?.e?.message);
  const t = await b.telnet(); await t.type('GUEST', 'Press a key'); t.s.write(' '); await t.expect('Main menu>'); await t.type('P', 'Poll number'); await t.type('1', 'Create an account to vote'); t.clear(); t.s.write(' '); await t.expect('Poll number'); await t.type('X', 'Main menu>');
  await t.type('A', 'Create an Account'); t.clear(); t.s.write('A'); await t.expect('Pick a username'); await t.type('Tess', 'Pick a password'); await t.type('tess-pass-1', 'again'); await t.type('tess-pass-1', 'Where are you'); await t.type('', 'accept and join'); await t.type('A', 'is yours, Tess'); t.s.destroy();
  const w = await b.login('Tess', 'tess-pass-1'); assert.equal((await w.call('shell')).me.guest, false); w.ws?.close();
});
test('no GUEST on a terminal where the board takes no guests', async () => {
  await set({ guests: 0 }); const t = await b.telnet(); assert.doesNotMatch(t.text, /GUEST/); await t.type('guest', 'does not take guests'); t.s.destroy(); await set({ guests: 1 });
});
