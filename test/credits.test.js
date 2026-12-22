import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os'; import path from 'node:path';
import * as db from '../lib/db.js'; import * as core from '../lib/core.js'; import { seed } from '../lib/seed.js';
test('credits, daily time, expiry and reserved lines', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'll-unit-')); db.open(dir); core.loadConfig(); core.loadClasses(); seed(); const heard = []; const line = () => new core.Line({ kind: 'telnet', ip: 'x', onEvent: (ev, d) => heard.push([ev, d.text]), hangup() {} });
  db.run(`UPDATE classes SET rate=10 WHERE name='MEMBER'`); db.run(`UPDATE classes SET daily_min=3 WHERE name='LIMITED'`); core.loadClasses(); const u = await core.createUser({ name: 'Meter', pass: 'metered-1', credits: 25 }); let l = line(); l.login(u);
  core.minute(); assert.equal(l.user.credits, 15); core.minute(); assert.equal(l.user.credits, 5); core.minute(); assert.equal(l.user.credits, 0); assert.equal(l.user.class, 'LIMITED', 'falls back when credits run out'); assert.equal(l.closed, false); core.minute(); assert.equal(l.closed, true, 'hung up at the daily limit'); assert.ok(heard.some(([e, t]) => e === 'bye' && /time for today/.test(t)));
  l = line(); assert.throws(() => l.login(core.userById(u.id)), /minutes for today/); l.close();
  const s = await core.createUser({ name: 'Patron', pass: 'patron-pw', cls: 'SUPPORTER' }); db.run('UPDATE users SET class_until=? WHERE id=?', Date.now() - 1000, s.id); l = line(); l.login(core.userById(s.id)); assert.equal(l.user.class, 'MEMBER', 'an expired class falls back'); l.close();
  core.setConfig('max_lines', 3); core.setConfig('reserved_lines', 1); const boss = await core.createUser({ name: 'Boss', pass: 'bossy-boots', cls: 'SYSOP' }), ls = [line(), line(), line()]; const m = await core.createUser({ name: 'Late', pass: 'late-again' }); assert.throws(() => ls[2].login(m), /board is full/); ls[2].login(boss); assert.throws(line, /The board is full/); ls.forEach(x => x.close()); assert.equal(core.lines.size, 0); db.close(); rmSync(dir, { recursive: true });
});
test('one-time codes match the RFC 6238 vector', () => assert.equal(core.totpCode('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 1), '287082'));
