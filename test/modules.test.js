// Every part of the board is a module: each can be set up, switched off and locked without harming the rest.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import os from 'node:os';
import path from 'node:path';
import { BIN, board, sleep } from './helpers.js';

let b, boss, ann, all; const no = (p, re) => assert.rejects(p, e => { assert.match(e.message, re); return true; });
const set = (id, a) => boss.call('admin.module.save', { id, ...a }), flat = m => m.flatMap(x => [x, ...(x.items || [])]);
before(async () => { b = await board({ signup_limit: 100 }); boss = await b.login('Boss', 'sysop-pass'); ann = await b.join('Ann'); all = await boss.call('admin.modules');
  const raw = ann.call; ann.call = async (...a) => { for (;;) try { return await raw(...a); } catch (e) { if (!/Too many requests/.test(e.message)) throw e; await sleep(1000); } }; });
after(() => b?.stop());

test('everything is a module, described and with settings of its own', async () => {
  const ids = all.map(m => m.id); assert.deepEqual([...ids].sort(), readdirSync(path.join(import.meta.dirname, '..', 'modules')).sort()); for (const id of ['chat', 'mail', 'forums', 'libs', 'videos', 'polls', 'registry', 'who', 'search', 'doors', 'pages', 'terminal', 'account', 'home', 'casino', 'mud', 'ashreach']) assert.ok(ids.includes(id), id);
  for (const m of all) { assert.equal(m.error, '', m.id); assert.ok(m.name && m.descr, m.id); const d = await boss.call('admin.module', { id: m.id }); assert.ok(d.config.length, `${m.id} has no settings`); for (const s of d.config) { assert.ok(s.label, s.k); assert.deepEqual(s.v, s.def, `${m.id}.${s.k}`); if (s.t === 'select') assert.ok(s.options.some(o => o[0] === s.v), `${m.id}.${s.k}`); } }
  const { menu } = await ann.call('shell'); assert.ok(flat(menu).length > 10); assert.ok(!flat(menu).some(m => m.target === 'admin')); assert.ok(flat((await boss.call('shell')).menu).some(m => m.target === 'admin'));
});
test('every setting takes its own default, and the defaults can be saved', async () => { for (const m of all) { const d = await boss.call('admin.module', { id: m.id }); await set(m.id, { values: Object.fromEntries(d.config.map(s => [s.k, s.v])) }); await set(m.id, { reset: true }); } });
test('settings are checked, kept, and belong to the sysop', async () => {
  await no(ann.call('admin.module.save', { id: 'chat', values: { history: 50 } }), /sysop/); await no(set('chat', { values: { nonsense: 1 } }), /no setting/); await no(set('chat', { values: { history: 5 } }), /whole number from 10 to/); await no(set('chat', { values: { history: '' } }), /whole number/); await no(set('chat', { values: { history: 50, first: '<b>' } }), /channel name/); await no(set('mail', { values: { relay: 'a b' } }), /host:port/); await no(set('terminal', { values: { speed: '999' } }), /choices/); await no(set('registry', { values: { fields: 'x=1\nx=2' } }), /name=Label/); await no(set('constructor', {}), /No such module/);
  assert.equal((await boss.call('admin.module', { id: 'chat' })).config.find(s => s.k === 'history').v, 200, 'a refused save changes nothing'); let d = await set('chat', { values: { history: '50', whispers: false } }); assert.equal(d.config.find(s => s.k === 'history').v, 50); assert.equal(d.config.find(s => s.k === 'whispers').v, false);
  const out = k => execFileSync(BIN, ['config', k], { env: b.env }).toString().trim(); assert.match(out('chat.history'), /50/); d = await set('chat', { reset: true }); assert.equal(d.config.find(s => s.k === 'history').v, 200); assert.ok((await boss.call('admin.log', {})).some(r => /Chat/.test(r.what)));
});
test('settings take hold at once', async () => {
  await set('casino', { values: { start: 5000, bingo: false } }); const v = await ann.call('module.call', { id: 'casino', fn: 'enter', args: { room: 'bingo' } }); assert.notEqual(v.room, 'bingo'); assert.ok(!('bingo' in v.counts)); assert.equal(v.me.chips ?? v.me.wallet?.chips ?? v.chips, 5000);
  await set('home', { values: { greeting: 'Mind the step.', callers: 0 } }); const h = await ann.call('home.get'); assert.equal(h.greeting, 'Mind the step.'); assert.equal(h.callers.length, 0);
  await set('search', { values: { letters: 5 } }); await no(ann.call('search.find', { q: 'four' }), /at least 5/); await set('who', { values: { idle: false } }); assert.equal((await ann.call('who.list')).idle, false); await set('terminal', { values: { link: false, idle_bar: 9 } }); assert.deepEqual((await ann.call('shell')).terminal, { link: false, speed: 0, fade: 9000 });
  await set('registry', { values: { fields: 'town=Home town' } }); await ann.call('registry.save', { profile: { town: 'Duluth', about: 'x' } }); assert.equal((await ann.call('registry.mine')).profile.town, 'Duluth'); assert.deepEqual((await ann.call('registry.mine')).fields.map(f => f[1]), ['Home town']);
  await set('account', { values: { theme: 'dark', signature: 0 } }); assert.equal((await ann.call('shell')).theme, 'dark'); assert.equal((await ann.call('account.get')).signature, 0); for (const id of ['casino', 'home', 'search', 'who', 'terminal', 'registry', 'account']) await set(id, { reset: true });
});
// What a caller does most, with one module missing each time.
const CALLS = { chat: ['chat.list', {}], mail: ['mail.list', {}], forums: ['forums.list', {}], libs: ['libs.list', {}], videos: ['videos.list', {}], polls: ['polls.list', {}], registry: ['registry.list', {}], who: ['who.list', {}], search: ['search.find', { q: 'welcome' }], pages: ['pages.get', { slug: 'bulletin' }], doors: ['doors.list', {}], home: ['home.get', {}], account: ['account.get', {}], terminal: ['terminal.info', {}] };
test('any module can be switched off and the rest carries on', async () => {
  await set('search', { values: { per_minute: 600 } });
  for (const [m, [fn, a]] of Object.entries(CALLS)) await ann.call(fn, a).catch(e => { throw new Error(`${m}: ${e.message}`); });
  for (const { id, name, required } of all) {
    if (required) { await no(set(id, { enabled: false }), /cannot be turned off/); await no(set(id, { lock: 'VIP' }), /open to everyone/); continue; } await set(id, { enabled: false }); const s = await ann.call('shell');
    assert.ok(!s.mods.some(m => m.id === id), id); assert.ok(!flat(s.menu).some(m => m.target === 'module:' + id), `${id} is still on the menu`); assert.ok(!flat(s.menu).some(m => m.target === 'menu' && !m.items.length), 'an empty submenu shows'); await no(ann.call('module.info', { id }), new RegExp(`${name} is turned off`)); if (CALLS[id]) await no(ann.call(...CALLS[id]), /is turned off/);
    for (const [k, [fn, a]] of Object.entries(CALLS)) if (k !== id) await ann.call(fn, a).catch(e => { throw new Error(`with ${id} off, ${fn}: ${e.message}`); }); for (const fn of ['admin.overview', 'admin.lines', 'admin.schema']) await boss.call(fn, {}); const l = (await boss.call('admin.schema')).entities; assert.ok(l.channels && l.forums && l.pages, 'lists of a module that is off can still be set up');
    if (all.findIndex(m => m.id === id) % 2) { const t = await b.telnet('Ann', 'caller-pass'); assert.ok(!t.text.includes('not available')); t.s.destroy(); } /* every other one, because an address may connect only 20 times a minute */ await set(id, { enabled: true });
  }
  assert.deepEqual(all.map(m => m.id).filter(id => id !== 'cosysop').sort(), (await ann.call('shell')).mods.map(m => m.id).sort(), 'everything but the co-sysop is open to members');
});
test('a key closes a module to everyone without it', async () => {
  await set('forums', { lock: 'VIP' }); await no(ann.call('forums.list'), /not open to you/); assert.ok(!flat((await ann.call('shell')).menu).some(m => m.target === 'module:forums')); assert.ok(!('forums' in await ann.call('search.find', { q: 'welcome' }))); assert.ok((await boss.call('forums.list')).length); await set('forums', { lock: '' }); await ann.call('forums.list');
});
test('with the terminal module off the browser gets none, and Telnet still works', async () => {
  const tryTerm = () => new Promise(r => { const ws = new WebSocket(b.url.replace('http', 'ws') + '/term?cols=80&rows=25', { headers: { cookie: ann.cookie, origin: b.url } }); let got = ''; ws.binaryType = 'arraybuffer'; ws.onmessage = e => { got += (typeof e.data === 'string' ? e.data : Buffer.from(e.data).toString('latin1')).replace(/\x1b\[[\d;?]*[A-Za-z]/g, ''); if (/menu>|any key|a key|turned off/i.test(got)) { r(!/turned off/.test(got)); ws.close(); } }; ws.onclose = () => r(false); setTimeout(() => r('silent after: ' + got.slice(-300)), 8000).unref(); }); assert.equal(await tryTerm(), true); await set('terminal', { enabled: false }); assert.equal(await tryTerm(), false); const t = await b.telnet('Ann', 'caller-pass'); t.s.destroy(); await set('terminal', { enabled: true });
});
test('the sysop can change modules over Telnet', async () => {
  const t = await b.telnet('Boss', 'sysop-pass'), key = flat((await boss.call('shell')).menu).find(m => m.target === 'admin').hotkey; await t.type(key, 'Operator console'); await t.expect('leaves:'); await t.type('m', 'Chat'); await t.expect('Casino'); await t.expect('Enter: more'); t.s.write('\r\n'); await t.expect('to leave:');
  const n = await t.text.match(/(\d+) +on +The Wall/)[1]; await t.type(n, 'Notes that stay on the wall'); await t.expect('to go back:'); await t.type('1', 'Notes that stay on the wall:'); t.clear(); t.s.write('\x7f\x7f9\r\n'); await t.expect('Saved.'); await t.expect('to go back:'); assert.equal((await boss.call('admin.module', { id: 'wall' })).config[0].v, 9); await t.type('1', 'Notes that stay on the wall:'); t.clear(); t.s.write('99\r\n'); await t.expect('from 1 to 200'); await t.expect('to go back:'); await t.type('t', 'Saved.'); assert.equal((await boss.call('admin.module', { id: 'wall' })).enabled, false); await t.expect('to go back:'); await t.type('t', 'Saved.'); await set('wall', { reset: true }); t.s.destroy();
});
test('a module dropped into the data folder gets its own settings page', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'll-mod-')), env = { ...process.env, LONGLINE_DATA: dir, LONGLINE_PASSWORD: 'sysop-pass' }; try {
    execFileSync(BIN, ['setup', 'Boss'], { env }); cpSync(path.join(import.meta.dirname, '..', 'modules', 'wall'), path.join(dir, 'modules', 'wall2'), { recursive: true }); mkdirSync(path.join(dir, 'modules', 'broken')); writeFileSync(path.join(dir, 'modules', 'broken', 'index.js'), 'export default { name: ');
    const list = execFileSync(BIN, ['config'], { env, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); assert.match(list, /wall2\.keep/); execFileSync(BIN, ['config', 'wall2.keep', '7'], { env, stdio: 'ignore' }); assert.match(execFileSync(BIN, ['config', 'wall2.keep'], { env, stdio: ['ignore', 'pipe', 'ignore'] }).toString(), /7/); assert.match(execFileSync(BIN, ['config', 'wall.keep'], { env, stdio: ['ignore', 'pipe', 'ignore'] }).toString(), /20/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('a board from before version 2 keeps its settings, keys and menu', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'll-old-')), env = { ...process.env, LONGLINE_DATA: dir, LONGLINE_PASSWORD: 'sysop-pass' }; try {
    execFileSync(BIN, ['setup', 'Boss'], { env }); const file = path.join(dir, readdirSync(dir).find(f => f.endsWith('.db') || f.endsWith('.sqlite'))), db = new DatabaseSync(file); // put it back to how 1.7 left it
    db.exec(`ALTER TABLE doors DROP COLUMN runs; ALTER TABLE doors DROP COLUMN scores; ALTER TABLE doors DROP COLUMN score_unit; DROP TABLE modconf; DELETE FROM modules; UPDATE menu SET target=substr(target,8) WHERE target IN ('module:chat','module:mail','module:forums','module:libs','module:videos','module:polls','module:registry','module:who','module:search','module:account'); UPDATE menu SET label='Teleconference', hotkey='T' WHERE target='chat'; DROP TABLE complaints; DROP TABLE emails; DROP TABLE tickets; DROP TABLE pushes; DROP TABLE waiting; DROP TABLE thread_follow; DELETE FROM menu WHERE target='module:art'; DROP TABLE art; DROP TABLE art_reports; DROP TABLE video_channels; DROP TABLE video_follows; DROP TABLE playlists; DROP TABLE playlist_videos; DROP TABLE subtitles; DROP TABLE screens; DROP TABLE bounty_marks; DROP TABLE bounties; UPDATE menu SET label='Who is on', descr='Every line, right now' WHERE target='who'; UPDATE pages SET body=replace(body, 'Come on in.', 'Pick up a line.') WHERE slug='welcome'; UPDATE pages SET body='Hello. Everything here works two ways: in this browser, and over Telnet from anything that can show 80 columns. My own words.' WHERE slug='bulletin'; PRAGMA user_version=2`);
    const put = db.prepare('INSERT INTO config(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v'); for (const [k, v] of Object.entries({ chat_history: '77', mail_domain: 'old.example', video_lock: 'VIP', video_approve: '0', max_upload_mb: '9', board_name: 'Old Board' })) put.run(k, v); db.close();
    const get = k => execFileSync(BIN, ['config', k], { env }).toString(); assert.match(get('chat.history'), /77/); assert.match(get('mail_domain'), /old\.example/); assert.match(get('videos.approve'), /no|false|0/i); for (const m of ['mail', 'forums', 'libs']) assert.match(get(m + '.max_mb'), /\b9\b/); assert.match(get('board_name'), /Old Board/);
    const d2 = new DatabaseSync(file); assert.equal(d2.prepare(`SELECT lock FROM modules WHERE id='videos'`).get().lock, 'VIP'); const chat = d2.prepare(`SELECT label,hotkey FROM menu WHERE target='module:chat'`).get(); assert.deepEqual([chat.label, chat.hotkey], ['Chat', 'H']); assert.equal(d2.prepare(`SELECT label FROM menu WHERE target='module:who'`).get().label, 'Who is online'); assert.match(d2.prepare(`SELECT body FROM pages WHERE slug='welcome'`).get().body, /Come on in\. Somebody/); assert.equal(d2.prepare(`SELECT body FROM pages WHERE slug='bulletin'`).get().body, 'Hello. Everything here works two ways: in these pages, and in the terminal, for people who like their boards 80 columns wide.{telnet} My own words.'); assert.ok(!d2.prepare(`SELECT 1 FROM menu WHERE target IN ('chat','mail','forums','libs')`).get()); d2.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('nothing unexpected reached the log', () => assert.doesNotMatch(b.log, /Error|at .*\.js:\d+/));
