// Looking after a board: backups somewhere else, putting one back, alerts for the sysop, and updating.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { BIN, board } from './helpers.js';

const fresh = () => { const dir = mkdtempSync(path.join(os.tmpdir(), 'll-keep-')), env = { ...process.env, LONGLINE_DATA: dir, LONGLINE_PASSWORD: 'sysop-pass' }; execFileSync(BIN, ['setup', 'Boss'], { env }); return { dir, env }; };
const run = (env, ...a) => { const r = spawnSync(BIN, a, { env, encoding: 'utf8' }); return { code: r.status, out: (r.stdout + r.stderr).split('\n').filter(l => !/ExperimentalWarning|trace-warnings/.test(l)).join('\n') }; };
// The same, without stopping this process, for when it is also the web server the command talks to.
const runAsync = (env, ...a) => new Promise(ok => execFile(BIN, a, { env, encoding: 'utf8' }, (e, so, se) => ok({ code: e ? e.code ?? 1 : 0, out: (so + se).split('\n').filter(l => !/ExperimentalWarning|trace-warnings/.test(l)).join('\n') })));
const sysops = env => run(env, 'hassysop').out.trim();

test('a backup goes back in place, and what was there is kept beside it', () => {
  const { dir, env } = fresh(), tmp = mkdtempSync(path.join(os.tmpdir(), 'll-bk-')), file = path.join(tmp, 'b.tar.gz');
  try {
    assert.equal(run(env, 'backup', file).code, 0); execFileSync(BIN, ['setup', 'Zed'], { env: { ...env, LONGLINE_PASSWORD: 'other-pass' } }); assert.equal(sysops(env), 'Boss, Zed');
    const r = run(env, 'restore', file, '--yes'); assert.equal(r.code, 0, r.out); assert.match(r.out, /back as it was/); assert.equal(sysops(env), 'Boss');
    const kept = readdirSync(dir).find(f => f.startsWith('before-restore-')); assert.ok(kept && existsSync(path.join(dir, kept, 'board.db')), 'the board as it was is kept');
    writeFileSync(path.join(tmp, 'x.txt'), 'x'); execFileSync('tar', ['-czf', path.join(tmp, 'x.tar.gz'), '-C', tmp, 'x.txt']); assert.match(run(env, 'restore', path.join(tmp, 'x.tar.gz'), '--yes').out, /not a Longline backup/);
    assert.match(run(env, 'restore', path.join(tmp, 'none.tar.gz'), '--yes').out, /There is no file/);
  } finally { rmSync(dir, { recursive: true, force: true }); rmSync(tmp, { recursive: true, force: true }); }
});

test('a running board is not restored under its feet', async () => {
  const b = await board(), tmp = mkdtempSync(path.join(os.tmpdir(), 'll-bk-')), file = path.join(tmp, 'b.tar.gz');
  try { assert.equal(run(b.env, 'backup', file).code, 0); const r = run(b.env, 'restore', file, '--yes'); assert.notEqual(r.code, 0); assert.match(r.out, /The board is running/); }
  finally { await b.stop(); rmSync(tmp, { recursive: true, force: true }); }
});

test('backups can go to another place too, and the Checkup says how that went', { skip: spawnSync('rclone', ['version']).status === 0 ? false : 'rclone is not installed' }, () => {
  const { dir, env } = fresh(), tmp = mkdtempSync(path.join(os.tmpdir(), 'll-off-')), there = path.join(tmp, 'there'), e = { ...env, RCLONE_CONFIG: path.join(tmp, 'rclone.conf') };
  try {
    assert.match(run(e, 'check').out, /Backups stay on this server/); assert.match(run(e, 'offsite', 'not a place').out, /Write it as/); assert.match(run(e, 'offsite', 'nowhere:x').out, /no remote called nowhere/);
    execFileSync('rclone', ['config', 'create', 'spare', 'local'], { env: e, stdio: 'ignore' }); execFileSync('mkdir', ['-p', there]);
    const r = run(e, 'offsite', `spare:${there}`); assert.equal(r.code, 0, r.out); assert.ok(existsSync(path.join(there, 'longline-test.txt'))); assert.ok(existsSync(path.join(dir, 'offsite', 'rclone.conf')), 'the board keeps its own copy of the settings');
    assert.equal(run({ ...env }, 'backup', path.join(tmp, 'b.tar.gz'), '--database').code, 0); assert.ok(existsSync(path.join(there, 'b.tar.gz'))); assert.match(run(env, 'check').out, /Backups are also sent to spare:/);
    execFileSync('rclone', ['config', 'create', 'broken', 'local'], { env: { ...env, RCLONE_CONFIG: path.join(dir, 'offsite', 'rclone.conf') }, stdio: 'ignore' }); run(env, 'config', 'backup_to', 'broken:/proc/nope');
    assert.notEqual(run(env, 'backup', path.join(tmp, 'c.tar.gz'), '--database').code, 0); assert.match(run(env, 'check').out, /FIX\s+The last backup did not reach broken:/); assert.ok(existsSync(path.join(tmp, 'c.tar.gz')), 'the copy here is still made');
    assert.equal(run(env, 'offsite', 'off').code, 0); assert.match(run(env, 'check').out, /Backups stay on this server/);
  } finally { rmSync(dir, { recursive: true, force: true }); rmSync(tmp, { recursive: true, force: true }); }
});

test('the sysop hears of a crash, once, and of heavy use of the monthly allowance', async () => {
  const { dir, env } = fresh(), log = () => { const { DatabaseSync } = process.getBuiltinModule('node:sqlite'), d = new DatabaseSync(path.join(dir, 'board.db')); const r = d.prepare(`SELECT what FROM audit WHERE what LIKE 'Told the sysop%' ORDER BY id`).all().map(x => x.what); d.close(); return r; };
  try {
    const db = await import('../lib/db.js'), core = await import('../lib/core.js'), alerts = await import('../lib/alerts.js');
    db.open(dir); core.loadConfig(); core.loadClasses(); alerts.started(); assert.equal(log().length, 0, 'a first start is no crash'); alerts.started(); assert.match(log()[0], /stopped unexpectedly/); alerts.stopped(); alerts.started(); assert.equal(log().length, 1, 'a clean stop is no crash');
    if (alerts.counted() !== null) {
      core.setConfig('transfer_gb', 1); const s = JSON.parse(readFileSync(path.join(dir, 'alerts.json'), 'utf8')); writeFileSync(path.join(dir, 'alerts.json'), JSON.stringify({ ...s, month: new Date().toISOString().slice(0, 7), used: 0.96e9, counter: alerts.counted(), warned: 0 }));
      // the module keeps what it read in memory; start from the file again
      const again = await import('../lib/alerts.js?again'); again.look(); assert.ok(log().some(x => /95% of its monthly data allowance/.test(x)), log().join('\n')); const n = log().length; again.look(); assert.equal(log().length, n, 'told once');
    }
    alerts.stopped(); db.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('update says what is out, and will not install a download that does not match', async () => {
  const { dir, env } = fresh(), pkg = Buffer.from('not really a package'), sum = createHash('sha256').update(pkg).digest('hex'); let list = {};
  const srv = http.createServer((q, s) => { if (q.url === '/latest.json') { s.setHeader('content-type', 'application/json'); return s.end(JSON.stringify(list)); } if (q.url === '/longline-99.0.0.tar.gz') return s.end(pkg); s.statusCode = 404; s.end(); }); await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${srv.address().port}/latest.json`, { VERSION } = await import('../lib/core.js'), { newer } = await import('../lib/update.js');
  try {
    assert.ok(newer('2.13.10', '2.13.9') && newer('3.0.0', '2.99.99') && !newer('2.13.0', '2.13.0') && !newer('2.12.9', '2.13.0'));
    list = { version: VERSION, file: `longline-${VERSION}.tar.gz`, sha256: sum }; assert.match((await runAsync(env, 'update', '--update-url', url)).out, /is the newest version/);
    list = { version: '99.0.0', file: 'longline-99.0.0.tar.gz', sha256: sum }; assert.match((await runAsync(env, 'update', '--check', '--update-url', url)).out, /Longline BBS 99\.0\.0 is out\..*\n.*sudo longline update/);
    list = { version: '99.0.0', file: '../../etc/passwd', sha256: sum }; assert.match((await runAsync(env, 'update', '--check', '--update-url', url)).out, /not readable/);
    if (process.getuid?.() === 0) { list = { version: '99.0.0', file: 'longline-99.0.0.tar.gz', sha256: '0'.repeat(64) }; const r = await runAsync({ ...env, LONGLINE_UPDATE_ANYWAY: '1' }, 'update', '--yes', '--update-url', url); assert.notEqual(r.code, 0); assert.match(r.out, /does not match its SHA-256/); }
  } finally { srv.close(); rmSync(dir, { recursive: true, force: true }); }
});
