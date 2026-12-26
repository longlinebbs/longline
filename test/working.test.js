// Things that take a while: a removed file goes at once and gives its room back on the side, and nothing is left behind.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sleep, until } from './helpers.js';


test('a removed file is gone from its place at once, and what was left over is cleared away', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'll-w-')), db = await import('../lib/db.js'); db.open(dir); const up = await import('../lib/uploads.js'), gone = () => readdirSync(path.join(dir, 'tmp')).filter(f => f.startsWith('gone-'));
  mkdirSync(path.join(dir, 'files', 'ab'), { recursive: true }); writeFileSync(path.join(dir, 'files', 'ab', 'big'), Buffer.alloc(3e6, 1)); db.run("INSERT INTO uploads(uid,name,size,sha,path,at) VALUES(1,'big.bin',3000000,'x','ab/big',?)", Date.now()); const f = up.row(1), at = up.full(f.path); assert.ok(existsSync(at)); up.dropRow(f); assert.ok(!existsSync(at)); assert.equal(up.row(f.id), undefined); await until(() => !gone().length, 'its room to come back'); up.dropRow(f); up.dropRow(null);
  writeFileSync(path.join(dir, 'tmp', 'gone-left'), 'x'); writeFileSync(path.join(dir, 'tmp', 'other'), 'x'); up.sweep(); await until(() => !gone().length, 'the leftover to go'); assert.ok(existsSync(path.join(dir, 'tmp', 'other')));
});
test('how far something is goes to whoever waits for it, and to nobody else', async () => {
  const { progress, whileWaiting } = await import('../lib/core.js'), a = [], b = [], wait = () => new Promise(ok => setTimeout(ok, 5)); progress('nobody'); const work = async n => { progress(`${n} begins`); await wait(); progress(`${n} ends`, 1); return n; };
  assert.deepEqual(await Promise.all([whileWaiting((...x) => a.push(x), () => work('one')), whileWaiting((...x) => b.push(x), () => work('two'))]), ['one', 'two']); assert.deepEqual(a, [['one begins', undefined], ['one ends', 1]]); assert.deepEqual(b, [['two begins', undefined], ['two ends', 1]]);
});
test('a button waits from the first press until its answer is there, and Enter in a field still goes through', async () => {
  const doc = new EventTarget(), was = globalThis.document, B = n => { const a = new Map(), x = { n, isConnected: true, closest: s => s === 'dialog' || s === 'a[href]' ? null : s.includes('aria-busy') ? a.get('aria-busy') === 'true' ? x : null : x, setAttribute: (k, v) => a.set(k, v), removeAttribute: k => a.delete(k), busy: () => a.has('aria-busy') }; return x; }, one = B(1), two = B(2); globalThis.document = doc;
  try {
    const { working } = await import('../web/ui.js?guard'), click = (el, detail = 1) => { const e = new Event('click', { cancelable: true }); Object.defineProperty(e, 'target', { value: el }); Object.defineProperty(e, 'detail', { value: detail }); return doc.dispatchEvent(e); };
    assert.equal(click(one), true); const a = working(), c = working(); assert.equal(click(one), false); assert.equal(click(two), true, 'another button is free'); doc.activeElement = {}; assert.equal(click(one, 0), true, 'Enter in the field beside it'); doc.activeElement = one; assert.equal(click(one, 0), false, 'the key on the button itself'); a.end(true); assert.ok(one.busy(), 'the other answer is not there yet'); c.end(); assert.ok(!one.busy()); assert.equal(click(one), true);
    await sleep(80); const side = working(); assert.ok(!one.busy(), 'something on the side does not hold the button'); side.end(true);
  } finally { globalThis.document = was; }
});
