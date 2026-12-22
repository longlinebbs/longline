// ANSI art: keeping, sharing and showing drawings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { board } from './helpers.js';
const no = (p, re) => assert.rejects(p, e => re.test(e.message) || assert.fail(`wrong refusal: ${e.message}`));

test('drawings are private until they are shared, and only their owner changes them', async () => {
  const b = await board({ 'art.most': 3 }); try {
    const boss = await b.login('Boss', 'sysop-pass'), ann = await b.join('Ann'), bob = await b.join('Bob'), body = '|14Hi |17there|07\n  ▀▄█ \x1b[2J\u009b2J ← → 漢';
    const { id } = await ann.call('art.save', { title: 'Boat', body }), a = await ann.call('art.get', { id }); assert.equal(a.body, '|14Hi |17there|07\n  ▀▄█ [2J?2J ? ? ?'); assert.ok(!/[\x00-\x09\x0b-\x1f\x7f-\x9f]/.test(a.body)); assert.deepEqual([a.rows, a.shared, a.mine], [2, false, true]);
    await no(bob.call('art.get', { id }), /gone/); assert.equal((await bob.call('art.list')).rows.length, 0); assert.equal((await bob.call('art.list', { who: 'Ann' })).rows.length, 0); assert.equal((await ann.call('art.list', { who: 'Ann' })).rows.length, 1);
    await no(bob.call('art.share', { id, on: true }), /gone/); await ann.call('art.share', { id, on: true }); assert.equal((await bob.call('art.list')).rows[0].title, 'Boat'); await no(bob.call('art.save', { id, title: 'Mine', body: 'x' }), /not your drawing/); await no(bob.call('art.share', { id, on: false }), /not your drawing/); await no(bob.call('art.remove', { id }), /not your drawing/);
    await no(ann.call('art.save', { title: '', body: 'x' }), /name/); await no(ann.call('art.save', { title: 'x', body: ' \n ' }), /nothing/); await no(ann.call('art.save', { title: 'x', body: 'x'.repeat(161) }), /160/); await no(ann.call('art.save', { title: 'x', body: 'x\n'.repeat(500) + 'x' }), /too large/); await ann.call('art.save', { title: 'Two', body: 'x' }); await ann.call('art.save', { title: 'Three', body: 'x' }); await no(ann.call('art.save', { title: 'Four', body: 'x' }), /keep 3/);
    await bob.call('art.report', { id, reason: 'Rude' }); assert.ok(JSON.stringify(await boss.call('admin.overview')).includes('Rude')); const t = await b.telnet('Bob', 'caller-pass'); await t.type('D', 'Boat'); await t.type('1', '“Boat” by Ann'); assert.ok(t.text.includes('▀▄█')); t.s.destroy();
    await boss.call('art.share', { id, on: false }); await no(bob.call('art.get', { id }), /gone/); await boss.call('art.remove', { id }); assert.ok(!JSON.stringify(await boss.call('admin.overview')).includes('Rude')); assert.deepEqual((await (await ann.get('/api/mydata')).json()).drawings.map(d => d.title), ['Two', 'Three']); await ann.call('account.close', { pass: 'caller-pass' }); assert.doesNotMatch(b.log, /TypeError|SQLITE|uncaught|unhandled/);
  } finally { await b.stop(); }
});
