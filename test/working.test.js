// Things that take a while: a removed file goes at once and gives its room back on the side, and nothing is left behind.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { until } from './helpers.js';

test('a removed file is gone from its place at once, and what was left over is cleared away', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'll-w-')), db = await import('../lib/db.js'); db.open(dir); const up = await import('../lib/uploads.js'), gone = () => readdirSync(path.join(dir, 'tmp')).filter(f => f.startsWith('gone-'));
  mkdirSync(path.join(dir, 'files', 'ab'), { recursive: true }); writeFileSync(path.join(dir, 'files', 'ab', 'big'), Buffer.alloc(3e6, 1)); db.run("INSERT INTO uploads(uid,name,size,sha,path,at) VALUES(1,'big.bin',3000000,'x','ab/big',?)", Date.now()); const f = up.row(1), at = up.full(f.path); assert.ok(existsSync(at)); up.dropRow(f); assert.ok(!existsSync(at)); assert.equal(up.row(f.id), undefined); await until(() => !gone().length, 'its room to come back'); up.dropRow(f); up.dropRow(null);
  writeFileSync(path.join(dir, 'tmp', 'gone-left'), 'x'); writeFileSync(path.join(dir, 'tmp', 'other'), 'x'); up.sweep(); await until(() => !gone().length, 'the leftover to go'); assert.ok(existsSync(path.join(dir, 'tmp', 'other')));
});
test('how far something is goes to whoever waits for it, and to nobody else', async () => {
  const { progress, whileWaiting } = await import('../lib/core.js'), a = [], b = [], wait = () => new Promise(ok => setTimeout(ok, 5)); progress('nobody'); const work = async n => { progress(`${n} begins`); await wait(); progress(`${n} ends`, 1); return n; };
  assert.deepEqual(await Promise.all([whileWaiting((...x) => a.push(x), () => work('one')), whileWaiting((...x) => b.push(x), () => work('two'))]), ['one', 'two']); assert.deepEqual(a, [['one begins', undefined], ['one ends', 1]]); assert.deepEqual(b, [['two begins', undefined], ['two ends', 1]]);
});
