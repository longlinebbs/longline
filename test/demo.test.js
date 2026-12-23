// `longline demo` is the first thing that somebody new types.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { BIN, until } from './helpers.js';
const free = () => new Promise(ok => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
test('the demo starts, twice, and lets its people in', { timeout: 60000 }, async () => {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'll-demo-')), env = { ...process.env, TMPDIR: tmp }; delete env.LONGLINE_DATA; try {
    for (const again of [false, true]) { const http = await free(); let log = ''; const p = spawn(BIN, ['demo', '--http', `127.0.0.1:${http}`, '--telnet', 'off', '--ssh', 'off'], { env }); p.stdout.on('data', d => { log += d; }); p.stderr.on('data', d => { log += d; });
      try { await until(() => /Browser +http/.test(log) || p.exitCode !== null, 'the demo', 20000); assert.equal(p.exitCode, null, log); assert.match(log, /demo-pass/); const url = `http://127.0.0.1:${http}`; for (const name of ['Sysop', 'Kit Arroyo']) { const r = await fetch(url + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json', origin: url }, body: JSON.stringify({ name, pass: 'demo-pass' }) }); assert.equal(r.status, 200, `${name} ${again}`); } } finally { const gone = new Promise(r => p.on('exit', r)); if (p.exitCode === null) { p.kill(); await gone; } } }
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});
