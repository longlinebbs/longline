// Faults that were found and mended in 2.14.11. Each of these failed before.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { BIN, board, sleep, until } from './helpers.js';
let b, boss, jane; const db = (fn, dir = b.dir) => { const d = new DatabaseSync(path.join(dir, 'board.db')); d.exec('PRAGMA busy_timeout=4000'); try { return fn(d); } finally { d.close(); } };
before(async () => { b = await board({ signup_limit: 100 }); boss = await b.login('Boss', 'sysop-pass'); jane = await b.join('Jane'); await boss.call('admin.module.save', { id: 'forums', values: { rate: 1000 } }); });
after(() => b.stop());
let n = 0; const forum = async (row = {}) => { const name = `Room ${++n}`; await boss.call('admin.save', { e: 'forums', id: null, row: { name, grp: 'T', descr: '', read_lock: '', write_lock: '', mod_lock: '', sort: 90, ...row } }); return (await boss.call('forums.list')).find(f => f.name === name).id; };
const start = (who, f, subject, body = 'x') => who.call('forums.start', { forum: f, subject, body }), rows = async (who, f) => (await who.call('forums.threads', { forum: f })).rows, badge = async (who, f) => (await who.call('forums.list')).find(x => x.id === f).fresh, scan = async (who, f) => (await who.call('forums.scan')).filter(t => t.forum === f);

/* ---------- restore ---------- */
const cli = (env, ...a) => { const r = spawnSync(BIN, a, { env, encoding: 'utf8', timeout: 20000, killSignal: 'SIGKILL' }); return { code: r.status ?? 0, out: r.stdout + r.stderr }; };
for (const [name, spoil] of [['with its socket', null], ['when its folder has a very long name', 'long'], ['when the socket could not be made', 'gone']]) test(`a running board is not restored under its feet, ${name}`, async () => {
  const top = mkdtempSync(path.join(os.tmpdir(), 'll-rs-')), dir = spoil === 'long' ? path.join(top, 'a'.repeat(60), 'b'.repeat(60)) : path.join(top, 'd'), file = path.join(top, 'b.tar.gz'); mkdirSync(dir, { recursive: true });
  const x = await board({ signup_limit: 100 }, { dir }); try {
    const c = await x.login('Boss', 'sysop-pass'); assert.equal(cli(x.env, 'backup', file).code, 0); if (spoil === 'gone') rmSync(path.join(dir, 'board.sock')); if (spoil === 'long') assert.ok(!existsSync(path.join(dir, 'board.sock')));
    const f = (await c.call('forums.list'))[0].id; await c.call('forums.start', { forum: f, subject: 'After the backup', body: 'x' }); const r = cli(x.env, 'restore', file, '--yes'); assert.notEqual(r.code, 0, r.out); assert.match(r.out, /The board is running/); assert.ok(!readdirSync(dir).some(f => /restor/.test(f)), 'nothing was moved');
    const has = async () => (await (await x.login('Boss', 'sysop-pass')).call('forums.threads', { forum: f })).rows.some(t => t.subject === 'After the backup'); assert.ok(await has()); await x.restart(); assert.ok(await has());
    await x.halt(); const ok = cli(x.env, 'restore', file, '--yes'); assert.equal(ok.code, 0, ok.out); await x.restart(true); assert.ok(!await has(), 'an offline restore works');
  } finally { await x.stop(); rmSync(top, { recursive: true, force: true }); }
});
test('two boards do not run on one folder', async () => { for (let i = 0; i < 40; i++) await boss.call('forums.list'); const r = cli({ ...b.env, LONGLINE_LOCK_WAIT: '300' }, 'start', '--http', '127.0.0.1:0', '--telnet', 'off', '--ssh', 'off'); assert.notEqual(r.code, 0); assert.match(r.out, /already using/); });

/* ---------- forums ---------- */
test('a new thread is new, though an older one was removed', async () => {
  const f = await forum(), a = await start(boss, f, 'First'), keep = await start(boss, f, 'Kept'); await jane.call('forums.thread', { id: keep.thread }); const last = await start(boss, f, 'Last'); await jane.call('forums.thread', { id: last.thread }); assert.equal(await badge(jane, f), 1); await jane.call('forums.thread', { id: a.thread });
  await boss.call('forums.remove', { id: last.id }); const t = await start(boss, f, 'Replacement'); assert.ok(t.id > last.id && t.thread > last.thread, 'numbers are not used again'); assert.equal((await rows(jane, f)).find(x => x.id === t.thread).fresh, 1); assert.equal(await badge(jane, f), 1); assert.equal((await scan(jane, f)).length, 1);
  await jane.call('forums.thread', { id: t.thread }); assert.equal(await badge(jane, f), 0); assert.equal((await scan(jane, f)).length, 0); assert.ok((await rows(jane, f)).every(x => !x.fresh), 'what was read stays read');
  const u = await start(boss, f, 'Caught up'); await jane.call('forums.catchup', { forum: f }); assert.equal(await badge(jane, f), 0); await boss.call('forums.remove', { id: u.id }); await start(boss, f, 'After that'); assert.equal(await badge(jane, f), 1); assert.equal((await scan(jane, f)).length, 1); await jane.call('forums.catchup', { forum: f }); assert.equal(await badge(jane, f), 0);
});
test('an older board is brought up to date without losing what was read', async () => {
  const x = await board({ signup_limit: 100 }); try {
    let c = await x.login('Boss', 'sysop-pass'), j = await x.join('Jane'); const f = (await c.call('forums.list')).find(x => x.name === 'General').id, a = await c.call('forums.start', { forum: f, subject: 'A', body: 'x' }); await j.call('forums.thread', { id: a.thread }); const r = await j.call('forums.reply', { thread: a.thread, body: 'y' }); await x.halt();
    db(d => { d.exec(`DROP TRIGGER IF EXISTS post_gone; DROP TRIGGER IF EXISTS thread_gone; DROP TABLE IF EXISTS tops; DROP INDEX IF EXISTS threads_recent; PRAGMA user_version=${d.prepare('PRAGMA user_version').get().user_version - 1}`); d.prepare('UPDATE posts SET deleted=1 WHERE id=?').run(r.id); d.prepare('UPDATE read_forum SET upto=0').run(); d.prepare('INSERT INTO read_forum VALUES(2,?,50)').run(f); d.prepare('INSERT INTO read_thread VALUES(2,40,45)').run(); }, x.dir);
    await x.restart(true); c = await x.login('Boss', 'sysop-pass'); j = await x.login('Jane', 'caller-pass'); assert.equal((await c.call('forums.threads', { forum: f })).rows[0].last_who, 'Boss', 'a removed reply is put right'); const t = await c.call('forums.start', { forum: f, subject: 'B', body: 'x' }); assert.ok(t.id > 50 && t.thread > 40); assert.equal((await j.call('forums.threads', { forum: f })).rows.find(q => q.id === t.thread).fresh, 1); assert.equal((await j.call('forums.threads', { forum: f })).rows.find(q => q.id === a.thread).fresh, 0);
  } finally { await x.stop(); }
});
test('new posts are found however many threads are newer', async () => {
  const f = await forum(), shut = await forum({ read_lock: 'SYSOP' }), t = await start(boss, f, 'The old one'); const many = (where, uid) => db(d => { const p = d.prepare('INSERT INTO posts(thread,forum,uid,who,body,at) VALUES(?,?,?,?,?,?)'), h = d.prepare('INSERT INTO threads(forum,subject,uid,who,at,last_at,last_who,posts) VALUES(?,?,?,?,1,1,?,1)'), u = d.prepare('UPDATE threads SET last_post=? WHERE id=?'); d.exec('BEGIN'); for (let i = 0; i < 2000; i++) { const x = h.run(where, 'n' + i, uid, 'z', 'z').lastInsertRowid; u.run(p.run(x, where, uid, 'z', 'x', 1).lastInsertRowid, x); } d.exec('COMMIT'); });
  const uid = db(d => d.prepare(`SELECT id FROM users WHERE name='Jane'`).get().id); many(f, uid); many(shut, 1); assert.equal(await badge(jane, f), 1); let s = await scan(jane, f); assert.deepEqual(s.map(x => [x.subject, x.fresh]), [['The old one', 1]]); assert.ok(!(await jane.call('forums.scan')).some(x => x.forum === shut), 'a closed forum is not shown');
  await jane.call('forums.thread', { id: t.thread }); assert.equal((await scan(jane, f)).length, 0); const all = await boss.call('forums.scan'); assert.equal(all.length, 100, 'and no more than a hundred at once');
});
test('a removed reply does not go on being the latest', async () => {
  const f = await forum(), a = await start(boss, f, 'A'), at = (await rows(boss, f))[0].last_at; await sleep(20); const b_ = await start(boss, f, 'B'); await sleep(20); const r1 = await jane.call('forums.reply', { thread: a.thread, body: '1' }), r2 = await boss.call('forums.reply', { thread: a.thread, body: '2' }), r3 = await jane.call('forums.reply', { thread: a.thread, body: '3' }), top = async () => { const r = await rows(boss, f), t = r.find(x => x.id === a.thread); return [r[0].subject, t.last_who, t.last_post, t.posts]; };
  assert.deepEqual(await top(), ['A', 'Jane', r3.id, 4]); await jane.call('forums.remove', { id: r1.id }); assert.deepEqual(await top(), ['A', 'Jane', r3.id, 3]); await jane.call('forums.remove', { id: r3.id }); assert.deepEqual(await top(), ['A', 'Boss', r2.id, 2]); await boss.call('forums.remove', { id: r2.id }); assert.deepEqual(await top(), ['B', 'Boss', a.id, 1]); assert.ok(Math.abs((await rows(boss, f)).find(x => x.id === a.thread).last_at - at) < 50);
  const w = await b.join('Wipe'); await w.call('forums.reply', { thread: b_.thread, body: 'w' }); const only = await start(w, f, 'Only mine'); await boss.call('admin.delete', { e: 'users', id: (await boss.call('admin.list', { e: 'users' })).rows.find(u => u.name === 'Wipe').id, wipe: true }); const r = await rows(boss, f); assert.ok(!r.some(x => x.id === only.thread)); assert.deepEqual(r.filter(x => x.id === b_.thread).map(x => [x.last_who, x.last_post, x.posts]), [['Boss', b_.id, 1]]);
});

/* ---------- mail ---------- */
const relay = async (mode = 'ok') => { const got = []; const s = net.createServer(c => { let data = '', on = false; c.on('error', () => {}); c.write('220 hi\r\n'); c.on('data', d => { if (on) { data += d; if (data.endsWith('\r\n.\r\n')) { on = false; if (mode === 'vanish') return c.destroy(); got.push(data); c.write('250 ok\r\n'); } return; } for (const l of String(d).split('\r\n').filter(Boolean)) if (l === 'DATA') { on = true; data = ''; c.write('354 go\r\n'); } else if (mode === 'refuse' && l.startsWith('RCPT')) c.write('550 no such person\r\n'); else c.write('250 ok\r\n'); }); }); await new Promise(r => s.listen(0, '127.0.0.1', r)); await boss.call('admin.module.save', { id: 'mail', values: { domain: 'bbs.test', relay: `127.0.0.1:${s.address().port}` } }); return { got, close: () => s.close() }; };
const stat = () => db(d => d.prepare('SELECT COALESCE(SUM(mail),0) n FROM stats').get().n), stranded = () => db(d => d.prepare(`SELECT COUNT(*) n FROM uploads u WHERE kind='mail' AND NOT EXISTS (SELECT 1 FROM mail WHERE batch=u.ref)`).get().n), sent = async who => (await who.call('mail.list', { box: 'out' })).rows;
test('Internet mail that was refused can be sent again with the same file', async () => {
  const id = await boss.upload('note.txt', 'attached words'), a = { to: 'x@example.org', subject: 'With a file', body: 'hi', files: [id] }, bad = await relay('refuse'), was = stat(); await assert.rejects(boss.call('mail.send', a), /no such person/); assert.equal(stranded(), 0); assert.equal(stat(), was, 'one that failed is not counted'); bad.close(); await assert.rejects(boss.call('mail.send', a), /could not be reached/); assert.equal(stranded(), 0); await assert.rejects(jane.call('mail.send', { to: 'Boss', body: 'mine now', files: [id] }), /did not finish/, 'nobody else can take it');
  const lost = await relay('vanish'); await assert.rejects(boss.call('mail.send', a), /may have arrived/); assert.equal(stranded(), 0); lost.close();
  const good = await relay(); await boss.call('mail.send', a); assert.equal(good.got.length, 1); assert.equal(good.got[0].split('filename*=').length, 2); assert.equal((await sent(boss)).filter(m => m.subject === 'With a file').length, 1); assert.equal((await sent(boss))[0].att, 1); assert.equal(stat(), was + 1); good.close();
});
test('each person a letter goes to is counted once', async () => { const g = await relay(); let was = stat(); const more = async to => { await boss.call('mail.send', { to, body: 'x' }); const now = stat(), d = now - was; was = now; return d; }; assert.equal(await more('Jane'), 1); assert.equal(await more('y@example.org'), 1); assert.equal(await more('Jane, y@example.org'), 2); g.close(); });
test('a letter to yourself has two copies, and each is deleted by itself', async () => {
  const up = () => boss.upload('f.txt', 'words'), one = async (who, s) => (await who.call('mail.list', {})).rows.find(m => m.subject === s), out = async s => (await sent(boss)).find(m => m.subject === s), link = async (who, m, box) => (await who.get(`/att/${(await who.call('mail.read', { id: m.id, box })).files[0].id}`)).status;
  for (const [s, to, order] of [['In first', 'Boss, Jane', ['in', 'out']], ['Out first', 'Boss, Jane', ['out', 'in']], ['Everyone', 'everyone', ['in', 'out']]]) {
    await boss.call('mail.send', { to, subject: s, body: 'x', files: [await up()] }); const got = await one(boss, s), had = await out(s); assert.ok(got && had); assert.equal((await boss.call('mail.read', { id: got.id, box: 'in' })).mine, false); assert.equal((await boss.call('mail.read', { id: had.id, box: 'out' })).mine, true);
    await boss.call('mail.remove', { ids: [order[0] === 'in' ? got.id : had.id], box: order[0] }); assert.equal(!!await one(boss, s), order[0] !== 'in'); assert.equal(!!await out(s), order[0] !== 'out'); const j = await one(jane, s); assert.equal(await link(jane, j, 'in'), 200);
    await boss.call('mail.remove', { ids: [order[1] === 'in' ? got.id : had.id], box: order[1] }); assert.ok(!await one(boss, s) && !await out(s)); assert.equal(await link(jane, j, 'in'), 200); const at = db(d => d.prepare(`SELECT COUNT(*) n FROM uploads WHERE name='f.txt'`).get().n); await jane.call('mail.remove', { ids: [j.id], box: 'in' }); if (to !== 'everyone') assert.equal(db(d => d.prepare(`SELECT COUNT(*) n FROM uploads WHERE name='f.txt'`).get().n), at - 1, 'the file goes with the last copy');
  }
  await boss.call('mail.send', { to: 'Boss', subject: 'Old page', body: 'x' }); await boss.call('mail.remove', { ids: [(await one(boss, 'Old page')).id] }); assert.ok(!await one(boss, 'Old page') && await out('Old page'), 'a page from before the change deletes the one received');
  await boss.call('mail.send', { to: 'Jane', subject: 'Not hers', body: 'x' }); const m = await out('Not hers'); await jane.call('mail.remove', { ids: [m.id], box: 'out' }); assert.ok(await out('Not hers')); await assert.rejects(jane.call('mail.read', { id: m.id, box: 'out' }), /gone/);
});
