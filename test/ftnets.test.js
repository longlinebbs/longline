// A board on several networks like FidoNet at once: each keeps to itself, and the first one stays as it was.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { board } from './helpers.js';
import { hub } from './ftnhub.js';
import { zip } from '../lib/zip.js';
import { build, read } from '../modules/ftnet/packet.js';

const A = '21:3/100', MA = '21:3/280', B = '954:1/1', MB = '954:1/20', C = '21:9/1', MC = '21:9/7'; let serial = 1, a, b2, c3, b, boss, ann, bob;
const packet = (from, to, ms) => build({ me: from, hub: to, program: 'Hub 1', messages: ms.map(m => ({ area: 'CHAT', to: 'All', from: 'Gamgee', subject: 'Hello', body: 'Words', at: Date.now() - 6e4, foot: 'Far', mid: `${from} ${(serial++).toString(16).padStart(8, '0')}`, ...m, ...(m.dest ? { area: '' } : {}) })) });
const sent = h => h.got.splice(0).flatMap(([, x]) => [...read(x)]), go = async id => (await boss.call(`${id}.now`)).text, set = (id, values, enabled) => boss.call('admin.module.save', { id, values, ...(enabled === undefined ? {} : { enabled }) }), forums = async () => (await boss.call('forums.list')).filter(f => f.name === 'CHAT'), rows = async f => (await ann.call('forums.threads', { forum: f })).rows, state = async (id, k) => (await boss.call('admin.module', { id })).state.find(x => x[0] === k)?.[1], inbox = async c => { const r = await c.call('mail.list', { box: 'in' }); return r.rows || r; };
before(async () => { a = await hub(`${A}@fsxnet`); b2 = await hub(`${B}@hobbynet`); c3 = await hub(C); b = await board({ board_name: 'Two Nets', public_url: 'https://two.test', signup_limit: 100 }); boss = await b.login('Boss', 'sysop-pass'); ann = await b.join('Ann'); bob = await b.join('Bob'); });
after(async () => { await b?.stop(); for (const h of [a, b2, c3]) h?.close(); });

test('Each network has its own settings, and one that is off changes nothing for the first', async () => {
  const field = async () => (await boss.call('admin.schema')).entities.forums.fields.find(f => f.k === 'ftn'); await set('ftnet', { name: 'fsxNet', me: MA, hub: A, host: '127.0.0.1', port: a.port, pass: 'Net-Pass', fixpass: 'FIXA' }, true); assert.equal(await field(), undefined, 'nothing to choose');
  await boss.call('ftnet.add', { value: 'CHAT' }); assert.match(await go('ftnet'), /told which forums/); assert.equal(sent(a)[0].body, '+CHAT');
  await set('ftnet2', { name: 'Hobby, Net', me: MB, hub: B, host: '127.0.0.1', port: b2.port, pass: 'Net-Pass', fixpass: 'FIXB' }, true); assert.equal((await field()).t, 'select:ftnet=fsxNet,ftnet2=Hobby  Net'); await set('ftnet2', { name: 'HobbyNet' });
  assert.match(await go('ftnet2'), /^0 posts sent, 0 new/); assert.equal(sent(b2).length, 0, 'the forum of the first is not asked for here'); await assert.rejects(ann.call('ftnet2.now'), /Only the sysop/);
});
test('Two networks may have a forum of the same name, and its posts stay apart', async () => {
  assert.match((await boss.call('ftnet2.add', { value: 'chat' })).text, /^1 forum added/); await go('ftnet2'); const [m] = sent(b2); assert.deepEqual([m.dest, m.subject, m.body, m.orig], [B, 'FIXB', '+CHAT', MB]); await go('ftnet'); assert.equal(sent(a).length, 0);
  const [x, y] = (await forums()).sort((p, q) => p.id - q.id), same = `${A} 0000beef`; assert.deepEqual([x.grp, y.grp], ['fsxNet', 'HobbyNet']); a.out.push(['a.pkt', packet(A, MA, [{ subject: 'From one', mid: same }])]); b2.out.push(['b.pkt', packet(B, MB, [{ subject: 'From two' }, { subject: 'By both', mid: same }])]); assert.match(await go('ftnet'), / 1 new post /); assert.match(await go('ftnet2'), / 2 new posts /);
  assert.deepEqual((await rows(x.id)).map(t => t.subject), ['From one']); assert.deepEqual((await rows(y.id)).map(t => t.subject).sort(), ['By both', 'From two']); assert.equal((await ann.call('forums.threads', { forum: y.id })).forum.net.name, 'HobbyNet');
  await set('ftnet', { names: 'Ann = Ann One' }); await set('ftnet2', { names: 'Ann = Ann Two' }); const tx = (await rows(x.id))[0], ty = (await rows(y.id)).find(t => t.subject === 'By both'); await ann.call('forums.reply', { thread: tx.id, body: 'To the first' }); await ann.call('forums.reply', { thread: ty.id, body: 'To the second' }); assert.equal(await state('ftnet', 'Waiting to be sent'), '1 post'); assert.equal(await state('ftnet2', 'Waiting to be sent'), '1 post');
  assert.match(await go('ftnet2'), /^1 post sent/); assert.equal(sent(a).length, 0); const [s2] = sent(b2); assert.deepEqual([s2.from, s2.to, s2.ref, s2.orig, s2.mid.split(' ')[0]], ['Ann Two', 'Gamgee', same, MB, MB]); assert.match(s2.body, /\(954:1\/20\)$/); await go('ftnet'); const [s1] = sent(a); assert.deepEqual([s1.from, s1.body.split('\n')[0], s1.orig], ['Ann One', 'To the first', MA]);
});
test('Both can exchange at the same moment, and trouble at one hub is not trouble at the other', async () => {
  a.out.push(['c.pkt', packet(A, MA, Array.from({ length: 150 }, (_, i) => ({ subject: `A ${i}` })))]); b2.out.push(['d.pkt', packet(B, MB, Array.from({ length: 150 }, (_, i) => ({ subject: `B ${i}` })))]); const r = await Promise.all([go('ftnet'), go('ftnet2')]); for (const x of r) assert.match(x, /150 new posts/);
  b2.refuse = 'Later'; assert.match(await go('ftnet2'), /busy: Later/); b2.refuse = ''; assert.doesNotMatch(await state('ftnet', 'Last exchange'), /Later/); await go('ftnet2'); await set('ftnet2', { pass: 'Wrong' }); assert.match(await go('ftnet2'), /Bad password/); assert.match(await state('ftnet2', 'Next exchange'), /none until you change/); assert.doesNotMatch(await state('ftnet', 'Next exchange'), /none/); await set('ftnet2', { pass: 'Net-Pass' });
  b2.out.push(['0000ffb6.MO1', Buffer.from('\x1a\x08packed')], ['info.zip', zip([['x.txt', Buffer.from('x')]])]); assert.match(await go('ftnet2'), /kept as ftn\/ftnet2\/damaged/); assert.deepEqual(readdirSync(path.join(b.dir, 'ftn', 'ftnet2', 'files')), ['info.zip']); assert.ok(!existsSync(path.join(b.dir, 'ftn', 'files')));
});
test('A letter goes by the network that its address belongs to', async () => {
  const letter = to => boss.call('mail.send', { to, subject: 'Letter', body: 'x' }), all = async () => { for (const id of ['ftnet', 'ftnet2']) await go(id); return [sent(a), sent(b2)].map(l => l.map(m => [m.to, m.dest, m.orig])); }; await all();
  await letter(`Sam@21:4/5, Rosie@954:1/3, Bob`); assert.deepEqual(await all(), [[['Sam', '21:4/5', MA]], [['Rosie', '954:1/3', MB]]]); await assert.rejects(letter('Sam@2:5/5'), /None of this board’s networks has boards whose address begins with 2:/);
  b2.out.push(['e.pkt', packet(B, MB, [{ dest: MB, to: 'Bob', subject: 'By the second' }])]); assert.match(await go('ftnet2'), /1 letter received/); assert.equal((await inbox(bob))[0].subject, 'By the second');
  // Two networks with the same first number: the one where that board has been heard goes first, and else the first.
  await set('ftnet3', { name: 'Third', me: MC, hub: C, host: '127.0.0.1', port: c3.port, pass: 'Net-Pass' }, true); await boss.call('ftnet3.add', { value: 'OTHER' }); await go('ftnet3'); sent(c3); c3.out.push(['f.pkt', packet(C, MC, [{ area: 'OTHER' }])]); await go('ftnet3'); await letter(`Pip@${C}, Sam@21:4/5`); await go('ftnet3'); assert.deepEqual(sent(c3).map(m => m.to), ['Pip']); assert.deepEqual((await all())[0].map(m => m[0]), ['Sam']);
  await set('ftnet3', {}, false); await letter(`Pip@${C}`); assert.deepEqual((await all())[0].map(m => m[0]), ['Pip'], 'one that is off takes nothing');
});
test('A forum can move to the other network, and both hubs hear of it', async () => {
  const f = (await forums()).find(x => x.grp === 'fsxNet'); await assert.rejects(boss.call('admin.save', { e: 'forums', id: f.id, row: { ftn: 'ftnet2' } }), /has that name already/); await assert.rejects(boss.call('admin.save', { e: 'forums', id: f.id, row: { ftn: 'nonsense' } }), /must be one of/);
  await boss.call('forums.start', { forum: f.id, subject: 'Waits', body: 'x' }); await boss.call('admin.save', { e: 'forums', id: f.id, row: { echo: 'chat_2', ftn: 'ftnet2' } }); await go('ftnet'); assert.deepEqual(sent(a).map(m => m.body), ['-CHAT']); await go('ftnet2'); assert.deepEqual(sent(b2).map(m => m.body), ['+CHAT_2'], 'what waited for the one does not go to the other'); await assert.rejects(boss.call('admin.save', { e: 'forums', id: f.id, row: { conf: 7 } }), /one network only/);
});
test('Somebody on Telnet who ends a message the way another program does is asked, and loses nothing', async () => {
  const t = await b.telnet('Bob', 'caller-pass'), type = async (s, w) => { t.clear(); t.send(s + '\r\n'); await t.expect(w); }, body = async subject => { const l = (await bob.call('forums.threads', { forum: 2 })).rows.find(x => x.subject === subject); return l && (await bob.call('forums.thread', { id: l.id })).posts[0].body; };
  await type('F', 'Forum number'); await type('2', 'Thread number'); await type('P', 'Subject'); await type('One', 'Type your message'); await type('First line', ': '); await type('', ': '); await type('', '/S'); assert.match(t.text, /Finished\?.*\/S.*(post|send)s your message/); await type('x', 'goes on'); await type('s', 'Thread number'); assert.equal(await body('One'), 'First line');
  // Text that is pasted in may hold such a line. Nothing of it is lost, and the question goes away by itself.
  await type('P', 'Subject'); await type('Two', 'Type your message'); t.clear(); t.send('Before\r\n.\r\nAfter\r\nq\r\n\r\nEnd\r\n'); await t.expect('End'); await type('/?', 'discards the message'); await type('/send', 'Thread number'); assert.equal(await body('Two'), 'Before\n.\nAfter\nq\n\nEnd');
  await type('P', 'Subject'); await type('Three', 'Type your message'); await type('Never', ': '); await type('/quit', 'goes on'); await type('a', 'Thread number'); assert.equal(await body('Three'), undefined); t.close?.();
});
