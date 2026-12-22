// Things to do on a quiet board: the computer at Drop Four, the question of the day, bounties for any game, and @mentions.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { board, until, sleep } from './helpers.js';
import { choose, winLine } from '../modules/dropfour/index.js';

let b, boss, ann, bob; const no = (p, re) => assert.rejects(p, e => re.test(e.message) || assert.fail(`wrong refusal: ${e.message}`));
before(async () => { b = await board({ signup_limit: 100 }); boss = await b.login('Boss', 'sysop-pass'); ann = await b.join('Ann'); bob = await b.join('Vera Lund'); }); after(() => b?.stop());

test('the computer takes a win, and stops one', () => {
  const B = () => Array(42).fill(0), at = (x, y, v, b) => { b[(5 - y) * 7 + x] = v; };
  for (const level of ['easy', 'medium', 'hard']) {
    let x = B(); at(0, 0, 2, x); at(1, 0, 2, x); at(2, 0, 2, x); at(6, 0, 1, x); at(6, 1, 1, x); if (level !== 'easy') assert.equal(choose(x, 1, level), 3, `${level} blocks`);
    x = B(); at(0, 0, 1, x); at(1, 0, 1, x); at(2, 0, 1, x); at(6, 0, 2, x); at(6, 1, 2, x); assert.equal(choose(x, 1, level, () => 0.9), 3, `${level} wins`);
  }
  const full = Array(42).fill(0).map((_, i) => 1 + ((i + Math.floor(i / 7)) % 2)); full[3] = 0; assert.equal(choose(full, 1, 'hard'), 3, 'the only column left'); assert.equal(winLine(Array(42).fill(0)), null);
});

test('a member plays the computer, and ratings stay as they are', async () => {
  const t = await ann.call('dropfour.computer', { level: 'easy' }); assert.match(t.names.join(), /Computer \(easy\)/); assert.ok(t.friendly);
  await no(ann.call('dropfour.computer', { level: 'hard' }), /already have a game/);
  const me = t.names.indexOf('Ann'); const mine = async () => (await ann.call('dropfour.lobby')).mine;
  let g = await until(async () => { const x = await mine(); return x.turn === me && x; }, 'my turn', 5000); const n = g.board.filter(Boolean).length;
  const col = [3, 2, 4, 1, 5, 0, 6].find(c => !g.board[c]); await ann.call('dropfour.drop', { id: t.id, col });
  g = await until(async () => { const x = await mine(); return (x.over || (x.turn === me && x.board.filter(Boolean).length === n + 2)) && x; }, 'the computer to answer', 5000); assert.ok(g.over || g.board.filter(Boolean).length === n + 2);
  if (!g.over) await ann.call('dropfour.resign', { id: t.id }); const r = (await ann.call('dropfour.lobby')).me; assert.deepEqual([r.r, r.w, r.l], [1200, 0, 0]);
});

test('everybody gets the same question of the day, and answers it once', async () => {
  const q = await ann.call('trivia.daily'); assert.equal(q.a.length, 4); assert.equal(q.pick, undefined); assert.equal((await bob.call('trivia.daily')).q, q.q);
  const r = await ann.call('trivia.daily.answer', { i: 0 }); assert.equal(r.pick, 0); assert.equal(r.n, 1); assert.equal(typeof r.ok, 'boolean'); assert.equal(r.ok, r.right === 0); assert.equal(r.streak, r.ok ? 1 : 0);
  await no(ann.call('trivia.daily.answer', { i: 1 }), /Come back tomorrow/); const r2 = await bob.call('trivia.daily.answer', { i: r.right }); assert.ok(r2.ok); assert.equal(r2.n, 2); assert.equal(r2.pct, r.ok ? 100 : 50);
  assert.ok((await ann.call('home.get')).panels.some(p => p.id === 'trivia' && p.data.q === q.q), 'it is on the main menu page');
  await boss.call('admin.module.save', { id: 'trivia', values: { daily: false } }); assert.ok(!(await ann.call('home.get')).panels.some(p => p.id === 'trivia')); await boss.call('admin.module.save', { id: 'trivia', values: { daily: true } });
});

test('a bounty can be for any game that keeps a score', async () => {
  const s = await boss.call('admin.schema'), games = s.entities.bounties.fields.find(f => f.k === 'game').t; for (const g of ['Casino', 'Drop Four', 'Trivia', 'Undertow', 'Ashreach', 'Candlemark']) assert.ok(games.includes(g), `${g} in ${games}`);
  await boss.call('admin.save', { e: 'bounties', row: { title: 'Drop Four week', game: 'Drop Four', prize: 50, ends: Date.now() + 2 * 864e5 } }); await sleep(5500); // it starts counting from here
  const t = await ann.call('dropfour.open'); await bob.call('dropfour.join', { id: t.id }); const g = (await ann.call('dropfour.lobby')).mine, first = g.names[0] === 'Ann' ? ann : bob, second = first === ann ? bob : ann;
  for (let i = 0; i < 3; i++) { await first.call('dropfour.drop', { id: t.id, col: 0 }); await second.call('dropfour.drop', { id: t.id, col: 1 }); } const end = await first.call('dropfour.drop', { id: t.id, col: 0 }); assert.match(end.over, /wins/);
  const bt = (await ann.call('bounties.list')).find(x => x.title === 'Drop Four week'); assert.equal(bt.unit, 'wins'); assert.deepEqual(bt.top.map(x => [x.name, x.n]), [[g.names[0], 1]]);
});

test('an @name in a post or in chat reaches that member, wherever they are', async () => {
  const forum = (await ann.call('forums.list')).find(f => f.write).id, had = bob.events.length;
  await ann.call('forums.start', { forum, subject: 'Antennas', body: 'What do you think, @vera lund?' }); await until(() => bob.events.slice(had).some(e => e.ev === 'notice' && /Ann mentioned you in “Antennas”/.test(e.d.text)), 'the forum mention');
  await ann.call('chat.join', { name: 'Main' }); const h2 = bob.events.length; await ann.call('chat.say', { text: 'Anyone seen @Vera Lund today?' }); await until(() => bob.events.slice(h2).some(e => e.ev === 'notice' && /mentioned you in Chat, in Main/.test(e.d.text)), 'the chat mention');
  const h3 = bob.events.length; await ann.call('chat.say', { text: 'mail me at x@vera.example' }); await sleep(300); assert.ok(!bob.events.slice(h3).some(e => e.ev === 'notice'), 'an address is no mention');
  await bob.call('account.settings', { ignore: ['Ann'] }); const h4 = bob.events.length; await ann.call('chat.say', { text: '@Vera Lund?' }); await sleep(300); assert.ok(!bob.events.slice(h4).some(e => e.ev === 'notice'), 'not from somebody ignored');
});

test('nothing unexpected reached the log', () => { assert.doesNotMatch(b.log, /Error|at .*\.js:\d+/, b.log.slice(-1500)); });
