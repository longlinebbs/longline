// Making a module and putting it on a board: longline module new, check, try, add and remove, and the api's number.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import net from 'node:net'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib';
import { BIN, board, sleep, until } from './helpers.js';
import { readModule } from '../lib/pack.js';

// Some places that run tests do not let a program make a socket file. A board there still runs, and cannot be asked to take a module on.
const noSocket = await new Promise(ok => { const d = mkdtempSync(path.join(os.tmpdir(), 'll-so-')), s = net.createServer().once('error', e => ok(`this place does not allow socket files (${e.code})`)).listen(path.join(d, 's'), () => s.close(() => ok(false))); });
let at; const env = { ...process.env, LONGLINE_DATA: '' }; delete env.LONGLINE_DATA;
before(() => { at = mkdtempSync(path.join(os.tmpdir(), 'll-kit-')); }); after(() => rmSync(at, { recursive: true, force: true }));
const kit = (...a) => { const r = spawnSync(BIN, ['module', ...a], { cwd: at, env, input: '', encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; };
const put = (name, files) => { for (const [f, body] of Object.entries(files)) { mkdirSync(path.dirname(path.join(at, name, f)), { recursive: true }); writeFileSync(path.join(at, name, f), body); } return name; };
const mod = extra => `let api;\nexport default {\n  api: 1, name: 'Thing', version: '1.0', descr: 'A thing.',\n  init(a) { api = a; a.menuItem({ keys: 'T', label: 'Thing', descr: 'x' }); },\n  async terminal(l, t) { t.say('hello'); },\n  ${extra || ''}\n};\n`;

// If this fails because something is missing, modules people wrote will break: put it back, or raise API and OLDEST in lib/modules.js and say so in docs/MODULES.md.
test('module api 1 holds what it promised', async () => {
  const name = put('promise', { 'index.js': mod(`rpc: { what: () => ({ keys: Object.keys(api).sort(), store: Object.keys(api.store).sort(), version: api.version }) }, async terminal(l, t, ui) { t.say(['say', 'line', 'pick', 'yes', 'pause', 'cls', 'rule', 'page', 'notify', 'sound'].filter(k => typeof t[k] !== 'function').concat(['safe', 'pad', 'wrap'].filter(k => typeof ui[k] !== 'function')).join() + ' all there'); },`) }); const b = await withModule(name);
  try { const ann = await b.join('Ann'), r = await ann.call('module.call', { id: name, fn: 'what', args: {} }); assert.ok(r.version >= 1); for (const k of ['id', 'cfg', 'store', 'tell', 'broadcast', 'notify', 'isOnline', 'userByName', 'charge', 'award', 'need', 'now', 'str', 'onOffline', 'onRemoved', 'personal', 'dir', 'menuItem', 'every', 'assistant']) assert.ok(r.keys.includes(k), k); assert.deepEqual(r.store, ['del', 'get', 'list', 'set']);
    const key = (await ann.call('shell')).menu.flatMap(m => m.items || []).find(m => m.target === 'module:' + name).hotkey, t = await b.telnet('Ann', 'caller-pass'); await t.type('G', 'Games>'); await t.type(key, 'all there'); assert.match(t.text, /^ ?all there/m, t.text); t.s.destroy();
  } finally { await b.stop(); }
});
async function withModule(name) { const b = await board({ signup_limit: 100 }); const r = spawnSync(BIN, ['module', 'add', path.join(at, name), '--yes'], { env: b.env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr + r.stdout); await b.restart(); return b; }

test('a new module works as it is, with either side or both', () => {
  assert.match(kit('new', 'lucky-bell').out, /Made .*lucky-bell/); assert.match(kit('new', 'lucky-bell').out, /already something/); for (const [n, f] of [['words-only', '--terminal'], ['page-only', '--browser']]) assert.equal(kit('new', n, f).code, 0);
  for (const n of ['lucky-bell', 'words-only', 'page-only']) { const r = kit('check', n); assert.equal(r.code, 0, r.out); assert.doesNotMatch(r.out, /FIX|look/); assert.match(r.out, /Ready to use/); } assert.ok(!existsSync(path.join(at, 'words-only/web'))); assert.doesNotMatch(readFileSync(path.join(at, 'page-only/index.js'), 'utf8'), /terminal\(/);
  for (const [n, re] of [['chat', /part of the board/], ['admin', /part of the board/], ['../x', /will not do/], ['9lives', /will not do/]]) { const r = kit('new', n); assert.equal(r.code, 1); assert.match(r.out, re); } assert.match(kit().out, /longline module new NAME/); assert.equal(kit('nonsense').code, 1); assert.match(kit('check').out, /Say which/);
});
test('check finds mistakes and says where they are', () => {
  for (const [name, files, re] of [
    ['m-syntax', { 'index.js': 'export default {\n  name: "x",\n  oops oops\n};\n' }, /FIX .*index\.js, line 3/],
    ['m-web', { 'index.js': mod("web: 'client.js', rpc: {},"), 'web/client.js': 'export function mount( {\n' }, /FIX .*web\/client\.js, line \d/],
    ['m-crash', { 'index.js': 'const a = 1;\n\nnowhere();\nexport default { name: "x" };\n' }, /nowhere is not defined \(index\.js, line 3\)/],
    ['m-init', { 'index.js': mod('').replace('api = a;', 'api = a; a.nothing();') }, /It does not start: .*not a function/],
    ['m-none', { 'index.js': 'export const x = 1;\n' }, /export default/], ['m-exit', { 'index.js': 'process.exit(0);\n' }, /stopped the program/],
    ['m-typo', { 'index.js': mod('gess: 1, hourley() {},') }, /hourley\.\n\s+Did you mean hourly\?/], ['m-set', { 'index.js': mod("config: { a: [5, 'A', { max: 3 }], b: 7, c: ['x', 'C', { type: 'colour' }] },") }, /a does not accept its own default[^]*b is not written properly[^]*type colour/],
    ['m-file', { 'index.js': mod("web: 'clent.js',"), 'web/client.js': 'export const mount = () => {};' }, /clent\.js, and there is no such file/], ['m-mount', { 'index.js': mod("web: 'client.js',"), 'web/client.js': 'const mount = () => {};' }, /does not export mount/],
    ['m-press', { 'index.js': mod("rpc: { reset() {} }, actions: [{ label: 'Wipe', call: 'm-press.rest', ask: 'Sure?' }],") }, /FIX .*button Wipe calls m-press\.rest, and rpc has none/], ['m-short', { 'index.js': mod("rpc: { reset() {} }, actions: [{ label: 'Wipe', call: 'reset', ask: 'Sure?' }],") }, /look .*before 2\.11\.6/],
    ['m-list', { 'index.js': mod("lists: { treasures: { title: 'T', one: 't', fields: [] } },") }, /needs a table/], ['m-guest', { 'index.js': mod("guest: ['lok'], rpc: { look() {} },") }, /guest names the call lok/], ['m-fn', { 'index.js': mod('home: 5,') }, /home should be a function/],
  ]) { const r = kit('check', put(name, files)); assert.equal(r.code, ['m-typo', 'm-short'].includes(name) ? 0 : 1, `${name}: ${r.out}`); assert.match(r.out, re, name); }
  assert.match(kit('check', put('m-old', { 'index.js': mod().replace('api: 1, ', '') })).out, /does not say which module api/); assert.match(kit('check', put('m-new', { 'index.js': mod().replace('api: 1', 'api: 99') })).out, /look .*newer Longline BBS/); assert.match(kit('check', 'nothing-here').out, /nothing at/); mkdirSync(path.join(at, 'empty')); assert.match(kit('check', 'empty').out, /no index\.js/);
  assert.deepEqual(readdirSync(os.tmpdir()).filter(f => /^longline-module-\w{6}$/.test(f)), [], 'nothing is left behind');
});
// `news` and `scoreboards` were in the guide, and check said that the board does not look at them.
test('check knows everything that docs/MODULES.md offers', () => {
  const part = readFileSync(path.join(import.meta.dirname, '../docs/MODULES.md'), 'utf8').split('## Joining in')[1].split('\n## ')[0], names = [...part.matchAll(/^\| `([a-z]+)[(:`]/gm)].map(m => m[1]); assert.ok(names.length > 15 && names.includes('news') && names.includes('scoreboards'));
  const plain = names.filter(n => new RegExp(`^\\| \`${n}\\(`, 'm').test(part)), r = kit('check', put('m-all', { 'index.js': mod(plain.map(n => `${n}() { return null; },`).join(' ')) })); assert.equal(r.code, 0, r.out); assert.doesNotMatch(r.out, /does not look at/);
  const known = readFileSync(path.join(import.meta.dirname, '../lib/kit.js'), 'utf8').match(/KNOWN = \[([^\]]+)\]/)[1]; for (const n of names) assert.ok(known.includes(`'${n}'`), n);
});

/* ---------- archives ---------- */
const tar = (files, kind = '0') => { const out = []; for (const [n, body] of files) { const h = Buffer.alloc(512), b = Buffer.from(body); h.write(n, 0); h.write('0000644\0', 100); h.write(b.length.toString(8).padStart(11, '0') + '\0', 124); h.write(kind, 156); h.write('ustar\x0000', 257); out.push(h, b, Buffer.alloc((512 - b.length % 512) % 512)); } return zlib.gzipSync(Buffer.concat([...out, Buffer.alloc(1024)])); };
test('a module comes as a folder, a .tar.gz, a .zip or one file', () => {
  put('wares-2.0', { 'index.js': mod(), 'web/a.css': 'x', '.git/config': 'secret' }); const f = n => path.join(at, n), keys = m => [...m.files.keys()].sort(); execFileSync('tar', ['-czf', f('wares-2.0 (1).tar.gz'), '-C', at, 'wares-2.0']); execFileSync('tar', ['-czf', f('flat-1.1.tgz'), '-C', f('wares-2.0'), '.']); execFileSync('python3', ['-c', 'import shutil,sys; shutil.make_archive(sys.argv[1],"zip",sys.argv[2],"wares-2.0")', f('packed'), at]);
  for (const [n, id] of [['wares-2.0 (1).tar.gz', 'wares'], ['packed.zip', 'wares'], ['flat-1.1.tgz', 'flat']]) { const m = readModule(f(n)); assert.equal(m.id, id); assert.deepEqual(keys(m), ['index.js', 'web/a.css'], n); assert.equal(m.files.get('index.js').toString(), mod()); } assert.equal(readModule(f('packed.zip'), 'mine').id, 'mine');
  writeFileSync(f('solo.js'), mod()); assert.equal(readModule(f('solo.js')).id, 'solo'); assert.throws(() => readModule(f('wares-2.0/index.js')), /--name/); assert.deepEqual(keys(readModule(f('wares-2.0/index.js'), 'lone')), ['index.js'], 'and nothing beside it');
  const long = 'deep/' + 'x'.repeat(120) + '.txt'; put('longname', { 'index.js': mod(), [long]: 'y' }); for (const fmt of ['gnu', 'pax']) { execFileSync('tar', [`--format=${fmt}`, '-czf', f('long.tar.gz'), '-C', at, 'longname']); assert.deepEqual(keys(readModule(f('long.tar.gz'))), [long, 'index.js'].sort(), fmt); }
});
test('a hostile or broken archive is refused', () => {
  const f = path.join(at, 'evil.tar.gz'), no = (b, re) => { writeFileSync(f, b); assert.throws(() => readModule(f), re); };
  no(tar([['evil/index.js', 'x'], ['evil/../../up.js', 'x']]), /outside its own folder/); no(tar([['/etc/x', 'x'], ['index.js', 'x']]), /outside its own folder/); no(tar([['evil/index.js', '']], '2'), /holds a link/); no(tar([['a/index.js', ''], ['b/index.js', '']]), /holds 2 modules/); no(tar([['a/b/index.js', '']]), /no index\.js/);
  no(tar([['index.js', 'x'.repeat(5000)]]).subarray(0, 60), /damaged/); no(zlib.gzipSync(Buffer.alloc(80 * 1048576)), /too big/); no(Buffer.from('hello there, this is not an archive'), /A module is a folder/); no(Buffer.from('PK\x03\x04garbage garbage garbage garbage'), /damaged/); no(Buffer.from('x'), /A module is|damaged/);
  put('linked', { 'index.js': mod() }); symlinkSync('/etc/hostname', path.join(at, 'linked/secret.txt')); assert.match(kit('check', 'linked').out, /link to another file/);
});

test('adding, replacing and removing on a board', { skip: noSocket }, async () => {
  const b = await board({ signup_limit: 100 }), run = (...a) => { const r = spawnSync(BIN, ['module', ...a], { cwd: at, env: b.env, input: '', encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; }, flat = m => m.flatMap(x => [x, ...(x.items || [])]);
  try {
    kit('new', 'bell'); let r = run('add', 'bell'); assert.equal(r.code, 1); assert.match(r.out, /reach everything[^]*--yes/); assert.ok(!existsSync(path.join(b.dir, 'modules/bell'))); r = run('add', 'bell', '--yes'); assert.equal(r.code, 0, r.out); assert.match(r.out, /Bell 1\.0 is added\.\nIt is on the board now\. Nobody was disconnected\./); await b.restart();
    let ann = await b.join('Ann'), bob = await b.join('Bob'); assert.ok(flat((await ann.call('shell')).menu).some(m => m.target === 'module:bell')); const rung = bob.saw('module', d => d.id === 'bell'); await ann.call('module.call', { id: 'bell', fn: 'ring', args: {} }); assert.deepEqual((await rung).d, { rings: 1, who: 'Ann' });
    const t = await b.telnet('Bob', 'caller-pass'); await t.type('G', 'Games>'); const key = flat((await ann.call('shell')).menu).find(m => m.target === 'module:bell').hotkey; await t.type(key, 'R to ring it'); assert.match(t.text, /Rings so far: 1\. The last was by Ann/); t.s.write('R\r\n'); await t.expect('That makes 2'); await ann.call('module.call', { id: 'bell', fn: 'ring', args: {} }); await t.expect('That was Ann.'); t.s.destroy();
    // A newer one takes its place and what was saved stays. A broken one changes nothing.
    const src = readFileSync(path.join(at, 'bell/index.js'), 'utf8'); writeFileSync(path.join(at, 'bell/index.js'), src.replace("'1.0'", "'1.1'").replace('api: 1,', 'api: 99,')); r = run('add', 'bell', '--yes'); assert.match(r.out, /Bell 1\.1 has taken the place of the old one/); writeFileSync(path.join(at, 'bell/index.js'), 'broken('); r = run('add', 'bell', '--yes'); assert.equal(r.code, 1); assert.match(r.out, /not added\. Nothing was changed/); assert.deepEqual(readdirSync(path.join(b.dir, 'modules')), ['bell']);
    await b.restart(); ann = await b.login('Ann', 'caller-pass'); assert.equal((await ann.call('module.call', { id: 'bell', fn: 'look', args: {} })).rings, 3); const boss = await b.login('Boss', 'sysop-pass'), m = (await boss.call('admin.modules')).find(x => x.id === 'bell'); assert.equal(m.version, '1.1'); assert.match(m.note, /newer Longline BBS/); assert.ok((await boss.call('admin.check')).some(x => /Bell may not suit/.test(x.what)));
    assert.match(b.log, /Module bell: It was written for a newer/); assert.ok((await boss.call('admin.modules')).every(x => x.id === 'bell' || !x.note));
    // Taken off and put back, it remembers. Forgotten, it does not.
    writeFileSync(path.join(at, 'bell/index.js'), src); assert.match(run('remove', 'nope', '--yes').out, /no added module called nope\. There is: bell/); assert.match(run('remove', 'chat', '--yes').out, /part of the board/); { const o = run('remove', 'bell', '--yes').out; assert.match(o, /bell is removed/); } await b.restart(); ann = await b.login('Ann', 'caller-pass'); assert.ok(!flat((await ann.call('shell')).menu).some(m => m.target === 'module:bell'));
    run('add', 'bell', '--yes'); await b.restart(); ann = await b.login('Ann', 'caller-pass'); assert.equal((await ann.call('module.call', { id: 'bell', fn: 'look', args: {} })).rings, 3); assert.match(run('remove', 'bell', '--yes', '--forget').out, /with everything it saved\. Nobody was disconnected/); run('add', 'bell', '--yes'); await b.restart(); ann = await b.login('Ann', 'caller-pass');
    assert.equal((await ann.call('module.call', { id: 'bell', fn: 'look', args: {} })).rings, 0); assert.ok(flat((await ann.call('shell')).menu).some(m => m.target === 'module:bell'), 'and it is on the menu again'); assert.deepEqual(readdirSync(path.join(b.dir, 'modules')), ['bell']);
  } finally { await b.stop(); }
});

test('the practice board starts again with each change, and cleans up', { timeout: 90000 }, async () => {
  kit('new', 'fresh'); const f = path.join(at, 'fresh/index.js'), src = readFileSync(f, 'utf8'); let out = ''; const p = spawn(BIN, ['module', 'try', 'fresh', '--telnet', 'off'], { cwd: at, env }); p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  try {
    await until(() => /In a browser/.test(out), 'the practice board', 30000).catch(e => { throw new Error(e.message + '\n' + out); }); const url = out.match(/http:\/\/localhost:(\d+)\/#\/module\/fresh/); assert.ok(url, out); const u = `http://127.0.0.1:${url[1]}`; assert.match(out, /demo-pass/); assert.doesNotMatch(out, /Error|Browser  http/);
    const names = async () => { const r = await fetch(u + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Sysop', pass: 'demo-pass' }) }); return r.status; }; assert.equal(await names(), 200); writeFileSync(f, src.replace("name: 'Fresh'", "name: 'Fresher'")); await until(() => /Running your change/.test(out), 'the change', 20000); assert.equal(await names(), 200, 'the members are still there');
    out = ''; writeFileSync(f, src + '\n}'); await until(() => /FIX .*line \d+[^]*last version that worked is still running/.test(out), 'the mistake', 20000); assert.equal(await names(), 200); out = ''; writeFileSync(f, src.replace('api = a;', "api = a; console.log('printed by me');")); await until(() => /printed by me[^]*Running your change/.test(out), 'the fix', 20000);
    const done = new Promise(r => p.on('close', r)); p.kill('SIGINT'); await done; assert.match(out, /practice board is gone/); await assert.rejects(fetch(u + '/api/health')); assert.deepEqual(readdirSync(os.tmpdir()).filter(x => /^longline-module-\w{6}$/.test(x)), []);
  } finally { p.kill('SIGKILL'); }
});

test('modules come, change and go while people are on', { timeout: 60000, skip: noSocket }, async () => {
  const b = await board({ signup_limit: 100 }), run = (...a) => { const r = spawnSync(BIN, ['module', ...a, '--yes'], { cwd: at, env: b.env, input: '', encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; }, flat = m => m.flatMap(x => [x, ...(x.items || [])]), on = async c => flat((await c.call('shell')).menu).find(m => m.target === 'module:live');
  // One that ticks, keeps its version in a file of its own, and says when it is stopped.
  const make = v => put('live', { 'index.js': `import { v } from './inner.js'; let api;\nexport default { api: 1, name: 'Live', version: v, descr: 'x', web: 'client.js', rpc: { v: () => v, n: () => { api.store.set('n', api.store.get('n', 0) + 1); return api.store.get('n'); } },\n init(a) { api = a; a.menuItem({ keys: 'Z', label: 'Live', descr: 'x' }); a.every(100, () => a.broadcast({ v })); a.onRemoved(() => a.store.set('heard', [...a.store.get('heard', []), v])); }, stop() { api.store.set('stopped', v); },\n async terminal(l, t) { try { for (;;) { await t.line('version ' + v + '> '); } } finally { api.store.set('left', v); } } };\n`, 'inner.js': `export const v = '${v}';\n`, 'web/client.js': `export function mount(r, h) { r.append('${v}'); }\n` });
  try {
    const ann = await b.join('Ann'), boss = await b.login('Boss', 'sysop-pass'), t = await b.telnet('Ann', 'caller-pass'); let gone = 0; ann.ws.addEventListener('close', () => gone++); boss.ws.addEventListener('close', () => gone++); assert.equal(statSync(path.join(b.dir, 'board.sock')).mode & 0o777, 0o600); const say = fn => ann.call('module.call', { id: 'live', fn, args: {} }), web = async () => { const m = (await ann.call('shell')).mods.find(x => x.id === 'live'); return (await ann.get(`/modules/live${m.v ? '@' + m.v : ''}/client.js`)).text(); };
    make('1.0'); let r = run('add', 'live'); assert.match(r.out, /Live 1\.0 is added\.\nIt is on the board now\. Nobody was disconnected/); const item = await on(ann); assert.ok(item); assert.equal(await say('v'), '1.0'); await say('n'); assert.match(await web(), /'1\.0'/); await ann.saw('module', d => d.d.v === '1.0');
    await t.type('G', 'Games>'); await t.type(item.hotkey, 'version 1.0>'); t.clear();
    // A newer one: its own files are read afresh, the old one's timers and ears are gone, and whoever was in it is back at the menu, still connected.
    make('1.1'); r = run('add', 'live'); assert.match(r.out, /Live 1\.1 has taken the place of the old one\.\nIt is on the board now\. Nobody was disconnected, and anybody who had it open/); await t.expect('has just been changed'); await t.expect('Games>'); assert.equal(await say('v'), '1.1'); assert.equal(await say('n'), 2, 'what it saved is kept'); assert.match(await web(), /'1\.1'/);
    ann.events.length = 0; await ann.saw('module', d => d.d.v === '1.1'); await sleep(300); assert.ok(!ann.events.some(e => e.ev === 'module' && e.d.d.v === '1.0'), 'the old one is quiet'); const zed = (await b.join('Zed'), (await boss.call('admin.list', { e: 'users', q: 'Zed' })).rows[0]); await boss.call('admin.delete', { e: 'users', id: zed.id });
    const db = new (await import('node:sqlite')).DatabaseSync(path.join(b.dir, 'board.db')), kept = k => { const x = db.prepare("SELECT v FROM moddata WHERE module='live' AND k=?").get(k); return x && JSON.parse(x.v); }; assert.deepEqual([kept('heard'), kept('stopped'), kept('left')], [['1.1'], '1.0', '1.0']); await t.type(item.hotkey, 'version 1.1>');
    // A broken one is turned away and the one that works stays.
    put('live', { 'inner.js': 'export const w = 1;\n' }); r = run('add', 'live'); assert.equal(r.code, 1); assert.equal(await say('v'), '1.1'); assert.ok(readdirSync(path.join(b.dir, 'live')).length === 1, 'and no old copies are left');
    t.clear(); r = run('remove', 'live', '--forget'); assert.match(r.out, /gone from the board, with everything it saved\. Nobody was disconnected/); await t.expect('has just been taken away'); await t.expect('Games>'); assert.equal(await on(ann), undefined); await assert.rejects(say('v'), /No such module/); assert.equal(kept('n'), undefined); assert.equal(kept('left'), undefined); assert.equal(db.prepare("SELECT COUNT(*) n FROM menu WHERE target='module:live'").get().n, 0); db.close();
    make('2.0'); run('add', 'live'); run('add', 'live'); for (const re of [/^Module Live 1\.0 added$/, /^Module Live 1\.1 replaced Live 1\.0$/, /^Module Live 2\.0 replaced the same version$/]) assert.ok((await boss.call('admin.log', {})).some(x => re.test(x.what)), String(re)); assert.equal(await say('n'), 1); assert.equal(gone, 0, 'nobody was disconnected'); await t.type('x', 'Main menu>'); t.s.destroy(); assert.ok((await boss.call('admin.log', {})).some(x => /Module Live 2\.0 added/.test(x.what))); await b.restart(); const again = await b.login('Ann', 'caller-pass'); assert.equal(await again.call('module.call', { id: 'live', fn: 'v', args: {} }), '2.0', 'and it is there after a restart'); assert.ok(!existsSync(path.join(b.dir, 'live')));
    assert.doesNotMatch(b.log, /uncaught|unhandled|module live:/);
  } finally { await b.stop(); }
});
test('without a running board, a module waits for the next start', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'll-off-')), e = { ...env, LONGLINE_DATA: dir, LONGLINE_PASSWORD: 'sysop-pass' }; try { execFileSync(BIN, ['setup', 'Boss'], { env: e }); kit('new', 'waits'); const run = (...a) => spawnSync(BIN, ['module', ...a, '--yes'], { cwd: at, env: e, input: '', encoding: 'utf8' }).stdout; assert.match(run('add', 'waits'), /No board is running here\. It takes effect when one starts/); assert.ok(existsSync(path.join(dir, 'modules/waits/index.js'))); assert.match(run('remove', 'waits', '--forget'), /No board is running here/); assert.ok(existsSync(path.join(dir, 'modules/.forget-waits'))); } finally { rmSync(dir, { recursive: true, force: true }); }
});
