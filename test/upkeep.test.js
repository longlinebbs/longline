// Looking after a board: backups somewhere else, putting one back, alerts for the sysop, and updating.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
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

const fakeTar = (tmp, name, script) => { const d = path.join(tmp, name); mkdirSync(d); if (script) { writeFileSync(path.join(d, 'tar'), `#!/bin/sh\n${script}\n`); chmodSync(path.join(d, 'tar'), 0o755); } return d; }, onlyNode = (env, d, ...a) => { const r = spawnSync(process.execPath, [path.join(import.meta.dirname, '..', 'lib', 'cli.js'), ...a], { env: { ...env, PATH: d }, encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; };
test('a backup that did not work says so, and the one from before is still there', () => {
  const { dir, env } = fresh(), tmp = mkdtempSync(path.join(os.tmpdir(), 'll-bk-')), file = path.join(tmp, 'b.tar.gz'), mark = () => { try { return readFileSync(path.join(dir, 'last-backup'), 'utf8'); } catch { return ''; } };
  try {
    const bad = { missing: '', partial: 'printf partial > "$2"; exit 2', signal: 'printf partial > "$2"; kill -TERM $$', lying: 'printf partial > "$2"; exit 0', one: 'echo "tar: x: Cannot open" >&2; exit 1' }, tools = Object.fromEntries(Object.entries(bad).map(([k, v]) => [k, fakeTar(tmp, k, v)]));
    for (const k of Object.keys(bad)) { const r = onlyNode(env, tools[k], 'backup', file); assert.equal(r.code, 1, `${k}: ${r.out}`); assert.doesNotMatch(r.out, /Saved/); assert.ok(!existsSync(file)); assert.equal(mark(), ''); } let c = run(env, 'check').out; assert.match(c, /never been backed up/); assert.match(c, /FIX\s+The last backup failed: /); assert.doesNotMatch(c, /Last backup:/);
    assert.equal(run(env, 'backup', file).code, 0); const was = readFileSync(file), at = mark(); assert.ok(at); assert.doesNotMatch(run(env, 'check').out, /last backup failed/);
    for (const k of Object.keys(bad)) { assert.equal(onlyNode(env, tools[k], 'backup', file).code, 1); assert.ok(readFileSync(file).equals(was), `${k}: the older copy is as it was`); assert.equal(mark(), at); } assert.deepEqual(readdirSync(tmp).filter(f => f.startsWith('.')), [], 'nothing is left lying about');
    execFileSync(BIN, ['setup', 'Zed'], { env: { ...env, LONGLINE_PASSWORD: 'other-pass' } }); assert.equal(run(env, 'backup', file).code, 0); execFileSync(BIN, ['setup', 'Yan'], { env: { ...env, LONGLINE_PASSWORD: 'other-pass' } }); assert.equal(run(env, 'restore', file, '--yes').code, 0); assert.equal(sysops(env), 'Boss, Zed', 'the newer one took its place');
    for (let i = 0; i < 3; i++) assert.equal(run(env, 'restore', file, '--yes').code, 0, 'again within the same second'); assert.match(run(env, 'backup', path.join(tmp, 'nowhere', 'b.tar.gz')).out, /no folder/); const r = run(env, 'backup', path.join(tmp, 'gone'), '--keep', '14'); assert.equal(r.code, 1); assert.match(r.out, /not a folder/); assert.ok(!existsSync(path.join(tmp, 'gone'))); assert.equal(run(env, 'backup', file, '--keep', '14').code, 1); assert.equal(run(env, 'backup', tmp, '--keep', 'x').code, 1);
  } finally { rmSync(dir, { recursive: true, force: true }); rmSync(tmp, { recursive: true, force: true }); }
});
test('only the board’s account can read a backup, whatever the machine is used to', () => {
  const { dir, env } = fresh(), tmp = mkdtempSync(path.join(os.tmpdir(), 'll-bk-')); try { for (const m of ['0022', '0027', '0077', '0000']) for (const kind of [[], ['--database']]) { const f = path.join(tmp, `${m}${kind}.tar.gz`), r = spawnSync('sh', ['-c', `umask ${m}; exec "$0" "$@"`, BIN, 'backup', f, ...kind], { env }); assert.equal(r.status, 0); assert.equal(statSync(f).mode & 0o777, 0o600); } } finally { rmSync(dir, { recursive: true, force: true }); rmSync(tmp, { recursive: true, force: true }); }
});
test('each board clears away its own old backups, and nobody else’s', () => {
  const a = fresh(), b = fresh(), tmp = mkdtempSync(path.join(os.tmpdir(), 'll-bk-')), all = kind => readdirSync(tmp).filter(f => f.includes(`-${kind}-`)).sort(), day = n => new Date(Date.UTC(2020, 0, n)).toISOString().slice(0, 10), save = (x, ...o) => { const r = run(x.env, 'backup', tmp, '--here', ...o); assert.equal(r.code, 0, r.out); return r.out.match(/Saved (\S+)/)[1]; }, age = (f, n) => { const to = f.replace(/\d{4}-\d\d-\d\d(-\d+)?/, day(n)); renameSync(f, to); return to; };
  try {
    run(a.env, 'config', 'board_name', 'Alpha'); run(b.env, 'config', 'board_name', 'Beta'); const old = age(save(a), 1), theirs = age(save(a, '--database'), 1); save(b, '--keep', '1'); save(b, '--database', '--keep', '1'); assert.ok(existsSync(old) && existsSync(theirs), 'the other board’s are left alone');
    writeFileSync(path.join(tmp, 'gamma-board-2019-01-01.tar.gz'), 'not a backup'); save(a, '--keep', '1'); assert.ok(!existsSync(old), 'one it made itself, known by what is in it, goes'); assert.ok(existsSync(path.join(tmp, 'gamma-board-2019-01-01.tar.gz')), 'what it does not know stays');
    // The same name for both, on the same day.
    run(b.env, 'config', 'board_name', 'ALPHA!'); const one = all('board').find(f => f.startsWith('alpha')), was = readFileSync(path.join(tmp, one)), two = save(b); assert.notEqual(path.basename(two), one); assert.ok(readFileSync(path.join(tmp, one)).equals(was)); assert.equal(save(b), two, 'and again on the same day takes its own place');
    // Fifteen nights keep fourteen, under two names.
    const c = fresh(), at = mkdtempSync(path.join(os.tmpdir(), 'll-bk-')); try { for (let n = 1; n <= 15; n++) { if (n === 8) run(c.env, 'config', 'board_name', 'New name'); const r = run(c.env, 'backup', at, '--database', '--keep', '14'); assert.equal(r.code, 0, r.out); if (n < 15) age(r.out.match(/Saved (\S+)/)[1], n); } const l = readdirSync(at); assert.equal(l.length, 14, l.join(' ')); assert.ok(!l.some(f => f.includes(day(1)))); assert.ok(l.some(f => f.includes(day(2)))); } finally { rmSync(c.dir, { recursive: true, force: true }); rmSync(at, { recursive: true, force: true }); }
  } finally { for (const x of [a.dir, b.dir, tmp]) rmSync(x, { recursive: true, force: true }); }
});
test('the installer makes the folder for backups, and leaves a file that is in its place', () => {
  const s = readFileSync(path.join(import.meta.dirname, '..', 'install.sh'), 'utf8'), lines = s.split('\n'); assert.ok(lines.some(l => /^install -d .*"\$BACKUPS"$/.test(l)), 'on a line of its own'); for (const l of lines) assert.doesNotMatch(l, /\s#.*(install -d|systemctl|chown )/, 'no command is behind a #: ' + l.slice(0, 80));
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'll-in-')), file = path.join(tmp, 'backups'); try { writeFileSync(file, 'words'); const guard = lines.find(l => l.startsWith('[ ! -e "$BACKUPS" ]')), go = () => spawnSync('sh', ['-euc', `BACKUPS="${file}"; die() { echo "$*" >&2; exit 1; }; ${guard}`], { encoding: 'utf8' }); assert.equal(go().status, 1); assert.equal(readFileSync(file, 'utf8'), 'words'); rmSync(file); assert.equal(go().status, 0); mkdirSync(file); assert.equal(go().status, 0); } finally { rmSync(tmp, { recursive: true, force: true }); }
});
test('a file that a database backup left out is missed politely, and a full one brings it back', async () => {
  const x = await board(), y = await board(), tmp = mkdtempSync(path.join(os.tmpdir(), 'll-bk-')), full = path.join(tmp, 'f.tar.gz'), small = path.join(tmp, 'd.tar.gz'); try {
    const a = await x.join('Aria'), r = await x.join('Rowan'); await a.call('mail.send', { to: 'Rowan', subject: 'S', body: 'hello', files: [await a.upload('agenda.txt', 'Picnic at noon')] }); assert.equal(run(x.env, 'backup', full).code, 0); assert.equal(run(x.env, 'backup', small, '--database').code, 0);
    for (const [file, code] of [[small, 404], [full, 200]]) { await y.halt(); assert.equal(run(y.env, 'restore', file, '--yes').code, 0); await y.restart(true); const c = await y.login('Rowan', 'caller-pass'), m = await c.call('mail.read', { id: (await c.call('mail.list', {})).rows[0].id }), g = await c.get('/att/' + m.files[0].id), t = await g.text(); assert.equal(g.status, code); assert.equal(m.body, 'hello'); code === 200 ? assert.equal(t, 'Picnic at noon') : assert.match(t, /itself is missing/); const o = await y.login('Boss', 'sysop-pass'); assert.equal((await o.get('/att/' + m.files[0].id)).status, 404); }
  } finally { await x.stop(); await y.stop(); rmSync(tmp, { recursive: true, force: true }); }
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
