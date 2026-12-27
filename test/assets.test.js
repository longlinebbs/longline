// The big files of modules: into assets.db and out again, whole and in parts, through an update, a removal, a backup and a restore.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import zlib from 'node:zlib';
import { openModule } from '../lib/pack.js';
import { BIN, board, until } from './helpers.js';

const at = mkdtempSync(path.join(os.tmpdir(), 'll-assets-')), MB = 1048576, LEVEL = crypto.randomBytes(3 * MB + 12345), WASM = Buffer.from('\0asm code '.repeat(60000)); let b, boss;
const index = v => `let api; export default { api: 6, name: 'Big One', version: '${v}', descr: 'x', web: 'client.js', init(a) { api = a; } };\n`;
const put = (name, files) => { for (const [f, body] of Object.entries(files)) { const p = path.join(at, name, f); mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, body); } return path.join(at, name); };
const game = (v, more = {}) => ({ 'index.js': index(v), 'web/client.js': 'export function mount(root, host) { root.append(host.asset("level one.pck")); }', 'module.json': JSON.stringify({ version: v }), 'assets/level one.pck': LEVEL, 'assets/deep/engine.wasm': WASM, 'assets/empty.dat': '', ...more });
const cli = (...a) => { const r = spawnSync(BIN, a, { env: b.env, encoding: 'utf8', timeout: 120000 }); return { code: r.status, out: r.stdout + r.stderr }; }, add = (f, ...more) => cli('module', 'add', f, '--yes', ...more), info = () => boss.call('module.info', { id: 'bigone' });
const get = (u, h) => fetch(b.url + u, { headers: h }), bytes = async r => Buffer.from(await r.arrayBuffer()), url = async f => { const i = await info(); return `/assets/bigone@${i.a}/${f}`; };
const packs = () => { const d = new DatabaseSync(path.join(b.dir, 'assets.db'), { readOnly: true }); try { return d.prepare('SELECT module,version,state,key,(SELECT COUNT(*) FROM files f WHERE f.pack=p.key) n FROM packs p ORDER BY at').all(); } finally { d.close(); } };
// As it is on the line, without fetch opening it first.
const raw = (u, headers) => new Promise((ok, no) => http.get(b.url + u, { headers }, r => { const l = []; r.on('data', c => l.push(c)); r.on('end', () => ok({ status: r.statusCode, headers: r.headers, body: Buffer.concat(l) })); r.on('error', no); }).on('error', no));
before(async () => { b = await board({ signup_limit: 100 }); boss = await b.login('Boss', 'sysop-pass'); });
after(async () => { await b?.stop(); rmSync(at, { recursive: true, force: true }); });

test('A board without big files has no database for them', () => { assert.ok(!existsSync(path.join(b.dir, 'assets.db'))); });
test('They go into assets.db, and come out as they were', async () => {
  const r = add(put('bigone', game('1.0'))); assert.equal(r.code, 0, r.out); assert.match(r.out, /Its big files take 3\.5 MB|Its big files take 3\.6 MB/); assert.match(r.out, /It is on the board now/);
  assert.deepEqual(readdirSync(path.join(b.dir, 'modules/bigone')).sort(), ['index.js', 'module.json', 'web'], 'not on the disk a second time'); const [p] = packs(); assert.deepEqual([p.version, p.state, p.n], ['1.0', 1, 3]);
  let x = await get(await url('level%20one.pck')); assert.equal(x.status, 200); assert.ok((await bytes(x)).equals(LEVEL)); assert.match(x.headers.get('cache-control'), /immutable/); assert.equal(x.headers.get('content-type'), 'application/octet-stream'); assert.equal((await bytes(await get(await url('empty.dat')))).length, 0);
  assert.ok((await bytes(await get('/assets/bigone/level%20one.pck'))).equals(LEVEL)); assert.equal((await get('/assets/bigone/level%20one.pck')).headers.get('cache-control'), 'no-cache', 'without a key it may be another one tomorrow');
  const m = await boss.call('admin.module', { id: 'bigone' }); assert.deepEqual(m.big, { n: 3, size: LEVEL.length + WASM.length });
});
test('A browser gets the smaller copy, if there is one', async () => {
  const u = await url('deep/engine.wasm'), z = await raw(u, { 'accept-encoding': 'gzip, br' }); assert.equal(z.headers['content-encoding'], 'gzip'); assert.ok(z.body.length < WASM.length / 10); assert.equal(Number(z.headers['content-length']), z.body.length); assert.ok(zlib.gunzipSync(z.body).equals(WASM)); assert.equal(z.headers['content-type'], 'application/wasm');
  const p = await raw(u, {}); assert.equal(p.headers['content-encoding'], undefined); assert.ok(p.body.equals(WASM)); assert.notEqual(p.headers.etag, z.headers.etag); const l = await raw(await url('level%20one.pck'), { 'accept-encoding': 'gzip' }); assert.equal(l.headers['content-encoding'], undefined, 'this one does not get smaller');
  assert.equal((await raw(u, { 'if-none-match': p.headers.etag })).status, 304); const part = await raw(u, { 'accept-encoding': 'gzip', range: 'bytes=10-19' }); assert.equal(part.headers['content-encoding'], undefined); assert.ok(part.body.equals(WASM.subarray(10, 20)));
});
test('Any part of one can be asked for', async () => {
  const u = await url('level%20one.pck'), n = LEVEL.length, P = 262144;
  for (const [ask, a, z] of [['0-0', 0, 0], ['5-', 5, n - 1], [`${P - 3}-${P + 2}`, P - 3, P + 2], [`${P}-${2 * P - 1}`, P, 2 * P - 1], [`${P + 1}-${3 * P + 7}`, P + 1, 3 * P + 7], ['-100', n - 100, n - 1], [`${n - 1}-${n + 50}`, n - 1, n - 1], [`-${n + 9}`, 0, n - 1]]) { const r = await get(u, { range: 'bytes=' + ask }); assert.equal(r.status, 206, ask); assert.equal(r.headers.get('content-range'), `bytes ${a}-${z}/${n}`); assert.ok((await bytes(r)).equals(LEVEL.subarray(a, z + 1)), ask); }
  for (const bad of [`${n}-`, '9-3']) assert.equal((await get(u, { range: 'bytes=' + bad })).status, 416, bad); assert.equal((await get(u, { range: 'bytes=0-9', 'if-range': '"other"' })).status, 200); const h = await fetch(b.url + u, { method: 'HEAD' }); assert.equal(Number(h.headers.get('content-length')), n);
});
test('What is not there, or not on, is not found', async () => {
  for (const u of [await url('nothing'), '/assets/bigone@0000/empty.dat', '/assets/chat/empty.dat', '/assets/nobody/x', await url('..%2f..%2fboard.db'), await url('%E0%A4%A')]) assert.equal((await get(u)).status, 404, u);
  const u = await url('empty.dat'); await boss.call('admin.module.save', { id: 'bigone', enabled: false }); assert.equal((await get(u)).status, 404); await boss.call('admin.module.save', { id: 'bigone', enabled: true }); assert.equal((await get(u)).status, 200);
});
test('A new version takes over in one go, and whoever has the old one open keeps it', async () => {
  const old = await url('level%20one.pck'), slow = await get(old), rd = slow.body.getReader(), first = (await rd.read()).value; const LATER = crypto.randomBytes(MB); execFileSync('tar', ['-czf', path.join(at, 'bigone-1.1.tar.gz'), '-C', path.dirname(put('two/bigone', game('1.1', { 'assets/level one.pck': LATER, 'assets/new.txt': 'new '.repeat(999) }))), 'bigone']);
  const r = add(path.join(at, 'bigone-1.1.tar.gz')); assert.equal(r.code, 0, r.out); const now = await url('level%20one.pck'); assert.notEqual(now, old); assert.ok((await bytes(await get(now))).equals(LATER)); assert.equal((await bytes(await get(await url('new.txt')))).length, 3996);
  const l = [first]; for (;;) { const { value, done } = await rd.read(); if (done) break; l.push(value); } assert.ok(Buffer.concat(l).equals(LEVEL), 'what was on its way arrives whole'); assert.ok((await bytes(await get(old))).equals(LEVEL)); assert.deepEqual(packs().map(p => [p.version, p.state]), [['1.0', 2], ['1.1', 1]]);
});
test('A zip and a folder give the same, and a version without them takes them away', async () => {
  const dir = put('three/bigone', game('1.2')); execFileSync('python3', ['-c', 'import shutil,sys; shutil.make_archive(sys.argv[1],"zip",sys.argv[2],"bigone")', path.join(at, 'zipped'), path.dirname(dir)]); const r = add(path.join(at, 'zipped.zip')); assert.equal(r.code, 0, r.out); assert.ok((await bytes(await get(await url('level%20one.pck')))).equals(LEVEL)); assert.ok((await bytes(await get(await url('deep/engine.wasm')))).equals(WASM));
  const bare = put('four/bigone', { 'index.js': index('1.3'), 'web/client.js': 'export const mount = () => {};' }); assert.equal(add(bare).code, 0); assert.equal((await info()).a, undefined); assert.equal((await get('/assets/bigone/empty.dat')).status, 404); assert.ok(packs().every(p => p.state === 2)); assert.equal(add(path.join(at, 'bigone')).code, 0); assert.ok((await info()).a);
});
test('The sysop says how much a module may bring', async () => {
  const before = await info(), set = n => boss.call('admin.config', { values: { assets_mb: n } }); await set(2); let r = add(path.join(at, 'bigone')); assert.equal(r.code, 1); assert.match(r.out, /Its big files are 3\.\d MB together, and this board takes 2 MB from one module/); r = add(path.join(at, 'bigone-1.1.tar.gz')); assert.equal(r.code, 0, r.out);
  await set(0); r = add(path.join(at, 'bigone')); assert.match(r.out, /It takes none/); assert.equal(add(path.join(at, 'four/bigone')).code, 0, 'one without them is still fine'); await set(250); assert.equal(add(path.join(at, 'bigone')).code, 0); assert.ok(before.a); assert.deepEqual(readdirSync(os.tmpdir()).concat(readdirSync('/var/tmp')).filter(f => /^longline-(module|unpack)-\w{6}$/.test(f)), [], 'nothing is left behind');
});
test('An archive that says less than it holds is refused', async () => {
  const f = path.join(at, 'liar.zip'); execFileSync('python3', ['-c', `import zipfile,sys
z=zipfile.ZipFile(sys.argv[1],"w",zipfile.ZIP_DEFLATED); z.writestr("liar/index.js",sys.argv[2]); z.writestr("liar/assets/a.bin",b"x"*3000000); z.close()`, f, index('1')]); const d = readFileSync(f); let i = 0; while ((i = d.indexOf(Buffer.from('PK\x01\x02', 'latin1'), i)) >= 0) { if (d.readUInt32LE(i + 24) === 3000000) d.writeUInt32LE(1000, i + 24); i += 4; } writeFileSync(f, d); const r = add(f); assert.equal(r.code, 1); assert.match(r.out, /damaged/); assert.ok(!existsSync(path.join(b.dir, 'modules/liar')));
  const cut = path.join(at, 'cut.tar.gz'), whole = readFileSync(path.join(at, 'bigone-1.1.tar.gz')); writeFileSync(cut, whole.subarray(0, whole.length - 5000)); assert.match(add(cut).out, /damaged/);
  const bomb = path.join(at, 'bomb-1.0.tar.gz'); writeFileSync(bomb, zlib.gzipSync(Buffer.alloc(90 * MB))); await assert.rejects(openModule(bomb, undefined, { most: MB }), /big files|too big/);
});
test('Big files in the web folder are not kept in memory either', async () => {
  const dir = put('heavy', { 'index.js': index('1').replace('Big One', 'Heavy'), 'web/client.js': 'export const mount = () => {};', 'web/song.ogg': LEVEL }); assert.equal(add(dir).code, 0); const i = await boss.call('module.info', { id: 'heavy' }), u = `/modules/heavy@${i.v}/song.ogg`; const r = await get(u, { range: 'bytes=7-70' }); assert.equal(r.status, 206); assert.ok((await bytes(r)).equals(LEVEL.subarray(7, 71))); const w = await get(u); assert.ok((await bytes(w)).equals(LEVEL)); assert.equal((await get(u, { 'if-none-match': w.headers.get('etag') })).status, 304);
});
test('A full backup has them, a copy of the database has not, and a restore brings them back', async () => {
  const full = path.join(at, 'full.tar.gz'), small = path.join(at, 'small.tar.gz'), list = f => execFileSync('tar', ['-tzf', f], { encoding: 'utf8' }).split('\n'); let r = cli('backup', full); assert.equal(r.code, 0, r.out); assert.equal(cli('backup', small, '--database').code, 0); assert.ok(list(full).includes('assets.db')); assert.ok(!list(small).includes('assets.db'));
  assert.equal(add(path.join(at, 'four/bigone')).code, 0); assert.equal((await info()).a, undefined); boss.close(); await b.halt(); r = cli('restore', full); assert.equal(r.code, 0, r.out); await b.restart(true); boss = await b.login('Boss', 'sysop-pass'); assert.ok((await bytes(await get(await url('level%20one.pck')))).equals(LEVEL)); const key = (await info()).a;
  boss.close(); await b.halt(); r = cli('restore', small); assert.equal(r.code, 0, r.out); await b.restart(true); boss = await b.login('Boss', 'sysop-pass'); assert.equal((await info()).a, key, 'the ones that are here stay'); assert.ok((await bytes(await get(await url('level%20one.pck')))).equals(LEVEL));
});
test('Removing a module takes them away, and the room comes back', async () => {
  const f = path.join(b.dir, 'assets.db'), size = () => statSync(f).size; const was = size(); assert.ok(was > 3 * MB); const u = await url('empty.dat'); assert.equal(cli('module', 'remove', 'bigone', '--yes').code, 0); await until(() => packs().length === 0, 'the packs to go', 15000); assert.equal((await get(u)).status, 404); await until(() => size() < 200000, `the file to get smaller than ${size()}`, 15000);
  const d = new DatabaseSync(f, { readOnly: true }); assert.deepEqual([d.prepare('SELECT COUNT(*) n FROM pieces').get().n, d.prepare('SELECT COUNT(*) n FROM files').get().n, d.prepare('PRAGMA integrity_check').get().integrity_check], [0, 0, 'ok']); d.close();
});
test('What a program that was cut short left behind goes, and a module whose folder is gone too', async () => {
  assert.equal(add(path.join(at, 'bigone')).code, 0); boss.close(); await b.halt(); rmSync(path.join(b.dir, 'modules/bigone'), { recursive: true }); const d = new DatabaseSync(path.join(b.dir, 'assets.db')); d.prepare("INSERT INTO packs VALUES('half','x','',0,?)").run(Date.now() - 25 * 3600000); d.prepare("INSERT INTO packs VALUES('fresh','y','',0,?)").run(Date.now()); d.prepare("UPDATE packs SET at=1 WHERE state=2").run(); d.close(); await b.restart(true); boss = await b.login('Boss', 'sysop-pass');
  await until(() => !packs().some(p => p.key === 'half'), 'the old half', 15000); assert.deepEqual(packs().map(p => [p.key === 'fresh', p.state]), [[true, 0], [false, 2]].sort((x, y) => packs().findIndex(p => (p.key === 'fresh') === x[0]) - packs().findIndex(p => (p.key === 'fresh') === y[0]))); assert.doesNotMatch(b.log, /big files of modules:/);
});
