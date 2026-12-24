// The rules, played without a board. This takes no time, so test every rule here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { No, ROUNDS, game, upgrade } from '../game.js';

function memory() {
  const m = new Map();
  return { get: (k, d = null) => m.has(k) ? JSON.parse(m.get(k)) : d, set: (k, v) => void m.set(k, JSON.stringify(v)), del: k => m.delete(k), list: (p = '') => [...m].filter(([k]) => k.startsWith(p)).map(([k, v]) => [k, JSON.parse(v)]) };
}
// A game with a die that falls the way the test wants.
function table(...dice) { const t = { day: 'Monday', dice }; t.g = game({ store: memory(), today: () => t.day, die: () => t.dice.shift() }); return t; }

test('rolls add up, and banking keeps them', () => {
  const { g } = table(4, 6, 5);
  g.roll(1); g.roll(1);
  assert.equal(g.me(1).now, 10);
  const r = g.bank(1);
  assert.deepEqual([r.won, r.first, r.record], [10, true, true]);
  g.roll(1);
  assert.equal(g.bank(1).record, false);
  assert.deepEqual(g.all(), [{ id: 1, best: 10, total: 15, rounds: 2 }]);
});

test('a one loses the round and nothing else', () => {
  const { g } = table(6, 6, 1);
  g.roll(1); g.bank(1); g.roll(1); g.roll(1);
  const p = g.me(1);
  assert.deepEqual([p.now, p.total, p.left], [0, 6, ROUNDS - 2]);
  assert.throws(() => g.bank(1), No);
});

test('five rounds a day, and five more tomorrow', () => {
  const t = table(...Array(20).fill(3));
  for (let i = 0; i < ROUNDS; i++) { t.g.roll(1); t.g.bank(1); }
  assert.throws(() => t.g.roll(1), No);
  t.day = 'Tuesday';
  t.g.roll(1);
  assert.equal(t.g.me(1).total, 15);
});

test('what a newer version saved is not touched', () => {
  const s = memory();
  upgrade(s); upgrade(s);
  s.set('data', 99);
  assert.throws(() => upgrade(s), /newer version/);
});
