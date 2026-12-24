// The whole game on a real board, from a browser's place and from a terminal at once.
import test from 'node:test';
import assert from 'node:assert/strict';
const { practice } = await import(process.env.LONGLINE_KIT);

// Rolls until there is something to bank. The die is a real one here.
async function round(b, who) { for (;;) { const d = await b.call(who, 'roll'); if (d.me.now) return d.me.now; if (!d.me.left) return 0; } }

test('both sides play the same game, and a restart keeps it', async () => {
  const b = await practice(import.meta.dirname + '/..');
  try {
    let ann = await b.join('Ann');
    const bob = await b.join('Bob');
    const now = await round(b, ann);
    const t = await b.terminal('Ann');
    await t.open('{{Title}}');
    await t.expect('This round');
    if (now) {
      assert.ok(t.text.includes(`This round: ${now}`), 'the terminal goes on with the round from the browser');
      await t.key('b', 'points are safe');
      assert.equal((await b.call(bob, 'look')).table[0].name, 'Ann');
      await bob.saw('module', m => m.id === b.id); // Bob's page was told
    }
    await assert.rejects(b.call(ann, 'bank'), /Roll first/);
    t.close();

    const before = (await b.call(ann, 'look')).table;
    ann.close(); bob.close();
    await b.restart();
    ann = await b.login('Ann', 'caller-pass');
    assert.deepEqual((await b.call(ann, 'look')).table, before);

    const guest = await b.dial((await b.post('/api/guest', {})).cookie);
    assert.equal((await b.call(guest, 'look')).me, null);
    await assert.rejects(b.call(guest, 'roll'));
    guest.close(); ann.close();
    assert.ok(!new RegExp(`${b.id}[:,]|TypeError`).test(b.log), b.log);
  } finally { await b.stop(); }
});
