import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { board, BIN, sleep, until } from './helpers.js';
let b, boss, ann, bob; const no = (p, re) => assert.rejects(p, e => re.test(e.message) || assert.fail(`wrong refusal: ${e.message}`));
before(async () => { b = await board({ mail_domain: 'bbs.test', signup_limit: 100 }); boss = await b.login('Boss', 'sysop-pass'); ann = await b.join('Ann Lee'); bob = await b.join('Bob'); });
after(() => b.stop());

test('sign-in: cookies, bad passwords, reserved and taken handles', async () => {
  const r = await b.post('/api/login', { name: 'bob', pass: 'caller-pass' }); assert.equal(r.status, 200); assert.match(r.set, /HttpOnly/); assert.match(r.set, /SameSite=Strict/);
  assert.equal((await b.post('/api/login', { name: 'Bob', pass: 'nope-nope' })).status, 401); assert.equal((await b.post('/api/login', { name: 'Nobody', pass: 'nope-nope' })).body.error, 'That username and password do not match.');
  for (const name of ['sysop', 'BOB', 'x', '<b>', 'a'.repeat(30)]) assert.equal((await b.post('/api/signup', { name, pass: 'long-enough' })).status, 400, name); assert.equal((await b.post('/api/signup', { name: 'Shorty', pass: 'short' })).status, 400);
  let last; for (let i = 0; i < 9; i++) last = await b.post('/api/login', { name: 'Ghost', pass: 'guess-' + i }); assert.equal(last.status, 429);
});
test('requests from other sites and strangers are refused', async () => {
  assert.equal((await b.post('/api/login', { name: 'Bob', pass: 'caller-pass' }, null, { origin: 'http://evil.example' })).status, 403); assert.equal((await b.post('/api/upload?name=x', {})).status, 401);
  for (const h of [{ cookie: bob.cookie, origin: 'http://evil.example' }, { origin: b.url }]) await assert.rejects(new Promise((ok, x) => { const w = new WebSocket(b.url.replace('http', 'ws') + '/ws', { headers: h }); w.onopen = ok; w.onerror = () => x(new Error('refused')); }));
  for (const p of ['/..%2flib%2fdb.js', '/%2e%2e/package.json', '/modules/dropfour/..%2findex.js', '/modules/dropfour/..%2f..%2f..%2fpackage.json', '/fonts/..%2f..%2fpackage.json']) { const r = await fetch(b.url + p); assert.ok(!(await r.text()).match(/DatabaseSync|"longline"|winLine/), p); }
});
test('chat carries between browser and Telnet, and whispers stay private', async () => {
  await ann.call('chat.join', { name: 'Main' }); await bob.call('chat.join', { name: 'Main' }); const t = await b.telnet('Boss', 'sysop-pass').catch(async () => { await sleep(1); throw new Error('telnet login failed'); });
  await t.type('H', 'You are in Main'); await ann.call('chat.say', { text: 'hello from a browser' }); await t.expect('Ann Lee: hello from a browser'); await t.type('hello from telnet'); await t.expect('Boss: hello from telnet'); assert.ok(!/\n\s*\nBoss: hello/.test(t.text), 'no blank line above what you say'); assert.equal((await bob.saw('chat', d => d.text === 'hello from telnet')).from, 'Boss');
  await ann.call('chat.say', { text: '/w bob psst' }); await bob.saw('chat', d => d.kind === 'whisper' && d.text === 'psst'); await sleep(100); assert.ok(!t.text.includes('psst')); await bob.call('chat.say', { text: '/ann lee back at you' }); await ann.saw('chat', d => d.text === 'back at you');
  await ann.call('chat.say', { text: '/wave bob' }); await t.expect('Ann Lee waves at Bob.'); await no(ann.call('chat.say', { text: '/kick bob' }), /moderators/); await no(ann.call('chat.say', { text: '/nonsense' }), /no command/);
  await ann.call('chat.say', { text: '\x1b[2J|12fake' }); await t.expect('|12fake'); assert.ok(!t.raw.toString().includes('\x1b[2J|12fake')); t.s.destroy();
});
test('private channels keep people out until invited', async () => {
  await ann.call('chat.join', { name: 'Attic' }); await ann.call('chat.say', { text: '/close' }); await no(bob.call('chat.join', { name: 'Attic' }), /private/); assert.ok(!(await bob.call('chat.list')).some(c => c.name === 'Attic'));
  await ann.call('chat.say', { text: '/invite bob' }); await bob.call('chat.join', { name: 'Attic' }); await ann.call('chat.say', { text: '/kick bob' }); await bob.saw('kicked'); await ann.call('chat.join', { name: 'Main' }); await no(bob.call('chat.join', { name: 'Back Room' }), /private/);
});
test('mail: delivery, unread counts, attachments, privacy, receipts, deletion', async () => {
  const up = await ann.upload('plans.txt', 'secret plans'); await ann.call('mail.send', { to: 'bob', subject: 'Plans', body: 'See attached.', files: [up], receipt: true }); assert.equal((await bob.saw('mail', d => d.subject === 'Plans')).unread, 1);
  const [m] = (await bob.call('mail.list', {})).rows, full = await bob.call('mail.read', { id: m.id }); assert.equal(full.body, 'See attached.'); await ann.saw('notice', d => /opened your mail/.test(d.text)); assert.equal(await (await bob.get(`/att/${full.files[0].id}`)).text(), 'secret plans');
  const eve = await b.join('Eve'); await no(eve.call('mail.read', { id: m.id }), /gone/); assert.equal((await eve.get(`/att/${full.files[0].id}`)).status, 404); await no(eve.call('mail.send', { to: 'everyone', subject: 'x', body: 'x' }), /sysop/); await no(eve.call('mail.send', { to: 'nobody here', body: 'x' }), /no member/i); await no(eve.call('mail.send', { to: 'bob', body: 'x', files: [up] }), /upload/);
  await boss.call('mail.send', { to: 'everyone', subject: 'All hands', body: 'Hi' }); await eve.saw('mail', d => d.subject === 'All hands'); await bob.call('mail.remove', { ids: [m.id] }); assert.equal((await bob.call('mail.read', { id: m.id })).gone, true, 'in the trash'); await ann.call('mail.read', { id: m.id }); await bob.call('mail.remove', { ids: [m.id], forever: true }); await no(bob.call('mail.read', { id: m.id }), /gone/); await ann.call('mail.remove', { ids: [m.id], forever: true }); assert.equal((await bob.get(`/att/${full.files[0].id}`)).status, 404);
});
test('forums: new counts, locks, ownership, moderation, search', async () => {
  const fs = await ann.call('forums.list'), g = fs.find(f => f.name === 'General'), news = fs.find(f => f.name === 'News'); assert.ok(!fs.some(f => f.name === 'Operators')); await no(ann.call('forums.start', { forum: news.id, subject: 'x', body: 'x' }), /not post/);
  const ops = (await boss.call('forums.list')).find(f => f.name === 'Operators'), hid = await boss.call('forums.start', { forum: ops.id, subject: 'Quiet', body: 'xylophone secret' }); await no(ann.call('forums.thread', { id: hid.thread }), /not open/); assert.equal((await ann.call('search.find', { q: 'xylophone' })).forums.length, 0); assert.equal((await boss.call('search.find', { q: 'xylo' })).forums.length, 1);
  const t = await ann.call('forums.start', { forum: g.id, subject: 'Antennas', body: 'Which one for the <script>alert(1)</script> attic?' }); const fresh = async c => (await c.call('forums.list')).find(f => f.id === g.id).fresh; const was = await fresh(bob); await bob.call('forums.thread', { id: t.thread }); assert.equal(await fresh(bob), was - 1); const r = await bob.call('forums.reply', { thread: t.thread, body: 'A dipole.' }); await ann.saw('reply'); assert.equal(await fresh(ann), 1);
  await no(ann.call('forums.edit', { id: r.id, body: 'hacked' }), /not your post/); await no(ann.call('forums.moderate', { id: t.thread, locked: true }), /moderators/); await boss.call('forums.moderate', { id: t.thread, locked: true }); await no(bob.call('forums.reply', { thread: t.thread, body: 'more' }), /locked/); await no(bob.call('forums.edit', { id: r.id, body: 'late' }), /locked/); await boss.call('forums.moderate', { id: t.thread, locked: false });
  await bob.call('forums.edit', { id: r.id, body: 'A longwire.' }); assert.equal((await ann.call('search.find', { q: 'longwire' })).forums.length, 1); assert.equal((await ann.call('search.find', { q: 'dipole' })).forums.length, 0); await ann.call('forums.report', { id: r.id, reason: 'wrong' }); assert.equal((await boss.call('admin.overview')).todo.filter(t => t.title === 'Reported posts').flatMap(t => t.rows).length, 1); await boss.call('forums.remove', { id: r.id }); assert.equal((await ann.call('forums.thread', { id: t.thread })).posts[1].body, ''); await ann.call('forums.catchup', {}); assert.equal(await fresh(ann), 0);
});
test('libraries: approval, rewards, costs charged once, ranges, duplicates', async () => {
  const lib = (await ann.call('libs.list')).find(l => l.name === 'Uploads'), data = 'x'.repeat(5000) + 'END'; const before = (await ann.call('account.get')).credits; const f = await ann.call('libs.add', { lib: lib.id, upload: await ann.upload('../../etc/tool.zip', data), descr: 'A useful tool' }); assert.equal(f.approved, 0);
  assert.equal((await bob.call('libs.files', { lib: lib.id })).rows.length, 0); assert.equal((await bob.get(`/file/${f.id}`)).status, 403); await no(bob.call('libs.approve', { id: f.id }), /moderators/); await boss.call('libs.approve', { id: f.id }); await boss.call('libs.edit', { id: f.id, cost: 40 }); assert.equal((await ann.call('account.get')).credits, before + 25);
  const row = (await bob.call('libs.files', { lib: lib.id })).rows[0]; assert.equal(row.name, 'tool.zip'); const c0 = (await bob.call('account.get')).credits, d = await bob.get(`/file/${f.id}`); assert.match(d.headers.get('content-disposition'), /^attachment/); assert.equal(await d.text(), data); const part = await bob.get(`/file/${f.id}`, { range: 'bytes=5000-' }); assert.equal(part.status, 206); assert.equal(await part.text(), 'END'); assert.equal((await bob.call('account.get')).credits, c0 - 40);
  await no(bob.call('libs.add', { lib: lib.id, upload: await bob.upload('copy.zip', data) }), /already has/); assert.equal((await bob.call('search.find', { q: 'useful' })).libs.length, 1); await no(bob.call('libs.remove', { id: f.id }), /not your file/);
});
test('polls count one vote each', async () => {
  const { id } = await boss.call('admin.save', { e: 'polls', id: null, row: { title: 'Colour?', questions: '? Pick one\nRed\nBlue\n\n= Why?', open: 1, show_results: 1 } }); await no(ann.call('polls.vote', { id, answers: [9, ''] }), /Answer/); const r = await ann.call('polls.vote', { id, answers: [1, 'because'] }); assert.deepEqual(r.results.q[0].counts, [0, 1]); assert.deepEqual(r.results.q[1].text, []); await no(ann.call('polls.vote', { id, answers: [0, ''] }), /already voted/);
});
test('the console is closed to ordinary callers', async () => {
  for (const m of ['admin.schema', 'admin.lines', 'admin.overview']) await no(ann.call(m, {}), /operators/i); for (const [m, a] of [['admin.list', { e: 'users' }], ['admin.save', { e: 'users', id: 1, row: { status: 'suspended' } }], ['admin.delete', { e: 'users', id: 1 }], ['admin.config', { values: { signup: 'closed' } }], ['admin.log', {}], ['admin.modules', {}], ['admin.module', { id: 'wall' }], ['admin.module.save', { id: 'wall', enabled: false }]]) await no(ann.call(m, a), /sysop/i); await no(ann.call('constructor', {}), /No such call/); await no(ann.call('module.call', { id: 'dropfour', fn: 'constructor' }), /No such call/);
  const l = await boss.call('admin.list', { e: 'users', q: '' }); assert.ok(l.rows.every(u => !('pass' in u) && !('totp' in u))); const self = l.rows.find(u => u.name === 'Boss'); await no(boss.call('admin.save', { e: 'users', id: self.id, row: { class: 'MEMBER' } }), /your own sysop/); await no(boss.call('admin.delete', { e: 'users', id: self.id }), /own account/);
});
test('classes and keys take effect at once; suspended callers are cut off', async () => {
  const z = await b.join('Zed'), id = (await boss.call('admin.list', { e: 'users', q: 'Zed' })).rows[0].id; await boss.call('admin.save', { e: 'users', id, row: { class: 'LIMITED' } }); const g = (await z.call('forums.list')).find(f => f.name === 'General'); await no(z.call('forums.start', { forum: g.id, subject: 'x', body: 'x' }), /not post/); await boss.call('admin.save', { e: 'users', id, row: { keys: 'post' } }); await z.call('forums.start', { forum: g.id, subject: 'Now I can', body: 'x' });
  await boss.call('admin.save', { e: 'users', id, row: { status: 'suspended' } }); await z.saw('bye'); assert.equal((await b.post('/api/login', { name: 'Zed', pass: 'caller-pass' })).status, 403); await assert.rejects(b.dial(z.cookie));
});
test('changing a password or signing out closes the other lines', async () => {
  const a = await b.join('Nomad'), a2 = await b.dial(a.cookie), c = await b.login('Nomad', 'caller-pass'); await no(a.call('account.pass', { old: 'wrong-one', pass: 'brand-new-pass' }), /current password/); await a.call('account.pass', { old: 'caller-pass', pass: 'brand-new-pass' }); await c.saw('bye'); await assert.rejects(b.dial(c.cookie)); assert.ok(await a2.call('who.list'));
  await b.post('/api/logout', {}, a.cookie); await a2.saw('bye'); await assert.rejects(b.dial(a.cookie)); assert.equal((await b.post('/api/login', { name: 'Nomad', pass: 'caller-pass' })).status, 401);
});
test('two-step sign-in', async () => {
  const { totpCode } = await import('../lib/core.js'); const t = await b.join('Tess'), { secret } = await t.call('account.totp.start', { pass: 'caller-pass' }); await no(t.call('account.totp.finish', { code: '000000' }), /does not match/); const used = totpCode(secret); await t.call('account.totp.finish', { code: used }); const r = await b.post('/api/login', { name: 'Tess', pass: 'caller-pass' }); assert.equal(r.status, 428); assert.equal((await b.post('/api/login', { name: 'Tess', pass: 'caller-pass', code: used })).status, 428, 'a used code must not work again'); assert.equal((await b.post('/api/login', { name: 'Tess', pass: 'caller-pass', code: totpCode(secret, Math.floor(Date.now() / 30000) + 1) })).status, 200);
});
test('doors get a real terminal, drop files, and no way to inject the handle', async () => {
  await boss.call('admin.save', { e: 'doors', id: null, row: { id: 'probe', name: 'Probe', command: 'test -t 0 && echo IS-A-TTY; stty size; sed -n 6,7p {dir}/DOOR32.SYS; echo "line {node} $LL_USER"; read x; echo "got:$x"', charset: 'cp437', enabled: 1, minutes: 5 } }); await boss.call('admin.save', { e: 'menu', id: null, row: { parent: 0, hotkey: '7', label: 'Probe door', target: 'door:probe', sort: 50 } });
  const t = await b.telnet('Ann Lee', 'caller-pass'); await t.type('7', 'IS-A-TTY'); await t.expect('24 80'); await t.expect('Ann Lee'); t.send('ping\r'); await t.expect('got:ping'); await t.expect('Press a key'); t.send(' '); await t.expect('Main menu>'); t.s.destroy();
});
test('Telnet speaks CP437 to callers who need it', async () => { const t = await b.telnet('Bob', 'caller-pass', { utf8: false }); t.clear(); t.send('/who\r\n'); await until(() => t.raw.includes(0xc4), 'a CP437 line'); t.s.destroy(); });
test('Undertow: two callers share the town', async () => {
  const t = await b.telnet('Ann Lee', 'caller-pass'), u = await b.telnet('Bob', 'caller-pass'); for (const x of [t, u]) { await x.type('G', 'Games>'); await x.type('U', 'The Old Quay'); } await t.type("'mind the gap", 'You say'); await u.expect('Ann Lee says: mind the gap'); await t.type('n', 'Tidewater Market'); await u.expect('Ann Lee leaves north'); await t.type('sell tonic', 'gives you 7 shells'); await t.type('buy jersey', 'You buy'); await t.type('wear jersey', 'You ready'); await t.type('w', 'Lamp and Eel'); await t.type('d', 'Inn Cellar'); await t.type('attack rat', 'You go for'); await until(() => /falls|You go under/.test(t.text), 'the fight to end', 30000); t.s.destroy(); u.s.destroy();
});
test('Drop Four: browser against Telnet', async () => {
  const { winLine } = await import('../modules/dropfour/index.js'); const c = Array(42).fill(0); [35, 29, 23, 17].forEach(i => { c[i] = 2; }); assert.deepEqual(winLine(c).sort((a, z) => a - z), [17, 23, 29, 35]); [6, 7, 8, 9].forEach(i => { c.fill(0); }); [4, 5, 6, 7].forEach(i => { c[i] = 1; }); assert.equal(winLine(c), null, 'a line must not wrap round the edge');
  const call = (fn, args) => ann.call('module.call', { id: 'dropfour', fn, args }), t = await b.telnet('Bob', 'caller-pass'); await t.type('G', 'Games>'); await t.type('D', 'Your rating is'); const g = await call('open'); await t.type(String(g.id), 'Column 1 to 7'); let over; for (let i = 0; i < 8 && !over; i++) { const s = (await call('lobby')).mine; if (!s) break; if (s.names[s.turn] === 'Ann Lee') over = (await call('drop', { id: g.id, col: 0 })).over; else { t.send('3\r\n'); await until(async () => { const n = (await call('lobby')).mine; return !n || n.names[n.turn] === 'Ann Lee'; }, 'Bob to move'); } } await ann.saw('module', d => d.d.table?.over && /wins/.test(d.d.table.over)); const top = (await call('lobby')).top; assert.equal(top.length, 2); assert.ok(top[0].r > 1200 && top[1].r < 1200); t.s.destroy();
});
test('Internet mail goes out through the relay and comes in safely', async () => {
  let got = ''; const relay = net.createServer(s => { let data = false; s.write('220 hi\r\n'); s.on('data', d => { got += d; if (data) { if (String(d).endsWith('\r\n.\r\n')) { data = false; s.write('250 ok\r\n'); } return; } for (const l of String(d).split('\r\n').filter(Boolean)) { if (l === 'DATA') { data = true; s.write('354 go\r\n'); } else s.write('250 ok\r\n'); } }); s.on('error', () => {}); }); await new Promise(r => relay.listen(0, '127.0.0.1', r)); await boss.call('admin.module.save', { id: 'mail', values: { relay: `127.0.0.1:${relay.address().port}` } });
  await no(ann.call('mail.send', { to: 'x@example.org', body: 'hi' }), /NETMAIL/); await boss.call('mail.send', { to: 'x@example.org', subject: 'Grüße', body: 'Hello out there' }); assert.match(got, /MAIL FROM:<boss@bbs\.test>/); assert.match(got, /Subject: =\?utf-8\?B\?/); relay.close();
  const smtp = async lines => { const s = net.connect(b.smtp, '127.0.0.1'); let out = ''; s.on('data', d => { out += d; }); await until(() => out.includes('ready'), 'the banner'); for (const l of lines) { const n = out.length; s.write(l + '\r\n'); await until(() => out.length > n, 'a reply'); } s.destroy(); return out; };
  assert.match(await smtp(['EHLO x', 'MAIL FROM:<a@b.c>', 'RCPT TO:<someone@elsewhere.org>']), /550/); assert.match(await smtp(['EHLO x', 'MAIL FROM:<a@b.c>', 'RCPT TO:<bob@bbs.test>']), /550/);
  const msg = ['From: =?utf-8?Q?Zo=C3=AB?= <zoe@example.org>', 'Subject: Hi', 'Content-Type: multipart/mixed; boundary=XX', '', '--XX', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: quoted-printable', '', 'Caf=C3=A9 at noon?', '..dots', '--XX', 'Content-Type: application/octet-stream; name="a.bin"', 'Content-Transfer-Encoding: base64', '', 'aGVsbG8=', '--XX--', '.'].join('\r\n'); assert.match(await smtp(['EHLO x', 'MAIL FROM:<zoe@example.org>', 'RCPT TO:<boss@bbs.test>', 'DATA', msg]), /250 Delivered/); await boss.saw('mail', d => d.subject === 'Hi'); const m = await boss.call('mail.read', { id: (await boss.call('mail.list', {})).rows[0].id }); assert.equal(m.from, 'zoe@example.org'); assert.equal(m.body, 'Café at noon?\n.dots'); assert.equal(m.files[0].name, 'a.bin');
});
test('hostile WebSocket frames close the line, not the board', async () => {
  const raw = bytes => new Promise(ok => { const s = net.connect(b.http, '127.0.0.1'); s.write(`GET /ws HTTP/1.1\r\nHost: 127.0.0.1:${b.http}\r\nOrigin: ${b.url}\r\nCookie: ${bob.cookie}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n`); s.once('data', d => { assert.match(String(d), /s3pPLMBiTxaQ9kYGzzhZRbK\+xOo=/); s.write(Buffer.from(bytes)); }); s.on('error', () => {}); s.on('close', ok); });
  await raw([0x81, 0x05, 1, 2, 3, 4, 5]); await raw([0x82, 0xff, 0, 0, 0, 0, 0x7f, 0xff, 0xff, 0xff, 0, 0, 0, 0]); await raw([0x80, 0x80, 0, 0, 0, 0]); assert.equal((await fetch(b.url + '/api/health')).status, 200); assert.ok(await bob.call('who.list'));
});
test('backup works while the board is running', () => { const out = path.join(b.dir, 'x.tar.gz'); execFileSync(BIN, ['backup', out], { env: b.env }); const l = String(execFileSync('tar', ['-tzf', out])); assert.match(l, /board\.db/); assert.match(l, /files\//); });
test('the Log tells the sysop what members add, at once, and tells nobody else', async () => {
  const eve = await b.join('Evelyn'), [top] = await boss.call('admin.log', {}); boss.events.length = eve.events.length = 0;
  const f = (await eve.call('forums.list')).find(x => x.write !== false); const { thread } = await eve.call('forums.start', { forum: f.id, subject: 'Log me', body: 'Secret words' }); await boss.call('forums.reply', { thread, body: 'Noted' });
  const lib = (await eve.call('libs.list')).find(x => x.write), up = await eve.upload('log.txt', 'for the log'); await eve.call('libs.add', { lib: lib.id, upload: up, name: 'log.txt' });
  await b.post('/api/logout', {}, eve.cookie); await until(() => boss.events.filter(e => e.ev === 'logged').length >= 4, 'the events');
  const l = await boss.call('admin.log', { after: top.id }), said = l.map(x => `${x.who}: ${x.what}`).reverse(); assert.ok(l.every(x => x.id > top.id));
  for (const [i, re] of [/^Evelyn: Started thread “Log me” in /, /^Boss: Replied in “Log me” in /, /^Evelyn: Uploaded log\.txt to /, /^Evelyn: Signed out$/].entries()) assert.match(said[i], re);
  assert.ok(!said.join().includes('Secret')); assert.ok(!eve.events.some(e => e.ev === 'logged'));
});
test('nothing unexpected reached the log', () => assert.doesNotMatch(b.log, /Error|uncaught|unhandled|at .*\.js:\d+/));

test('an upload from a page that is signed in as somebody else is refused, and says why', async () => {
  const b = await board(); try { const a = await b.join('Vera'), z = await b.join('Dov'), id = (await a.call('account.get')).id, send = (c, as) => fetch(`${b.url}/api/upload?name=x.txt${as}`, { method: 'POST', headers: { cookie: c.cookie }, body: 'hello' }); assert.equal((await send(a, `&as=${id}`)).status, 200); assert.equal((await send(a, '')).status, 200); const r = await send(z, `&as=${id}`); assert.equal(r.status, 409); assert.match((await r.json()).error, /signed in as Dov, in another tab/); } finally { await b.stop(); }
});

test('chat starts empty for whoever comes in, and is erased once they have gone', async () => {
  const b = await board({ signup_limit: 100 }), { DatabaseSync } = await import('node:sqlite'), saw = async (c, name = 'Main') => (await c.call('chat.join', { name })).history.map(m => m.text), db = () => new DatabaseSync(path.join(b.dir, 'board.db'));
  try {
    const ann = await b.join('Ann'), bob = await b.join('Bob'); assert.deepEqual(await saw(ann), []); await ann.call('chat.say', { text: 'before Bob' }); assert.deepEqual(await saw(bob), [], 'nothing from before'); await ann.call('chat.say', { text: 'with Bob' });
    // Opening the page again is the same visit. A second window is too.
    const again = await b.dial(bob.cookie); assert.deepEqual(await saw(again), ['with Bob']); bob.close(); again.close(); await sleep(200); const back = await b.dial(bob.cookie); assert.deepEqual(await saw(back), ['with Bob']);
    // Another channel and back, or signing in anew, is not.
    await saw(back, 'Tech'); assert.deepEqual(await saw(back), []); ann.close(); const ann2 = await b.login('Ann', 'caller-pass'); assert.deepEqual(await saw(ann2), []);
    const t = await b.telnet('Ann', 'caller-pass'); await t.type('H', 'You are in Main'); await sleep(100); assert.ok(!/before Bob|with Bob/.test(t.text)); t.s.destroy();
    // The sysop may want it the other way.
    const boss = await b.login('Boss', 'sysop-pass'); await boss.call('admin.module.save', { id: 'chat', values: { past: true } }); assert.deepEqual(await saw(boss), ['before Bob', 'with Bob']); assert.match((await boss.call('pages.get', { slug: 'privacy' })).body, /keeps its last 200 messages/);
    // What nobody is there for any more goes after an hour, and what someone present heard stays.
    let d = db(); d.exec("UPDATE chatlog SET at=at-7200000 WHERE text='before Bob'"); d.close(); await boss.call('admin.module.save', { id: 'chat', values: { past: false } }); d = db(); assert.deepEqual(d.prepare('SELECT text FROM chatlog').all().map(x => x.text), ['with Bob']); d.close(); assert.match((await boss.call('pages.get', { slug: 'privacy' })).body, /erased within about two hours/);
    const l = (await boss.call('admin.lines'))[0]; assert.ok(l.on >= 0 && l.on < 60000);
  } finally { await b.stop(); }
});

test('a word too long for a row starts where it belongs', async () => {
  const { bare, wrap } = await import('../lib/term/term.js'), j = 'j'.repeat(200), u = 'https://example.org/' + 'a'.repeat(52);
  assert.deepEqual(wrap('|15test2|07: ' + j, 79), ['|15test2|07: ' + 'j'.repeat(72), 'j'.repeat(79), 'j'.repeat(49)]); assert.equal(wrap('ann: ' + u, 75).join(''), 'ann: ' + u); assert.equal(wrap('ann: ' + u, 75)[0].length, 75);
  assert.deepEqual(wrap('these are some ordinary words', 12), ['these are', 'some', 'ordinary', 'words']); assert.deepEqual(wrap('one two three four five six ' + 'x'.repeat(20), 30), ['one two three four five six', 'x'.repeat(20)], 'an ordinary word is not broken');
  for (const w of [10, 33, 79]) for (const s of ['|11a |12' + j + '|07 end', 'x'.repeat(w) + ' ' + j, j, '', ' lead', 'a  b']) { const r = wrap(s, w); assert.ok(r.every(x => bare(x).length <= w), `${w} ${s}`); assert.equal(r.join('').replace(/ /g, ''), s.replace(/ /g, ''), 'nothing is lost, and no colour code is split'); }
  const l = await ann.call('screen', { id: 'chat' }); assert.equal(l.live, true); assert.match(l.body, /In chat now/);
});

test('the drawing in chat counts the people in chat', async () => {
  const b = await board({ signup_limit: 100 }), n = async c => +(await c.call('screen', { id: 'chat' })).body.match(/In chat now: \|15(\d+)/)[1]; try {
    const ann = await b.join('Ann'), bob = await b.join('Bob'), boss = await b.login('Boss', 'sysop-pass'); assert.equal(await n(ann), 1, 'whoever is opening chat counts'); await ann.call('chat.join', { name: 'Main' }); assert.equal(await n(ann), 1); assert.equal(await n(bob), 2); await bob.call('chat.join', { name: 'Tech' }); assert.equal(await n(ann), 2, 'in any channel'); const two = await b.dial(ann.cookie); await two.call('chat.join', { name: 'Main' }); assert.equal(await n(ann), 2, 'a second window is the same person');
    assert.equal((await boss.call('vars')).find(v => v.k === 'in_chat').now, '2', 'the sysop is not in it'); const t = await b.telnet('Boss', 'sysop-pass'); await t.type('H', 'In chat now: 3'); t.s.destroy(); bob.close(); await sleep(150); assert.equal(await n(ann), 1);
  } finally { await b.stop(); }
});
test('over Telnet, a file says all its owner wrote, and nothing is cut without a sign', async () => {
  const words = 'Far Ports 1.3.1, a space trading game for Longline BBS. For sysops who want to add it to their own board; to play it here, open Games and doors. Trade between ports, fight pirates, follow stories, build outposts and race other captains each week, in a browser or a terminal. Free, under the MIT-0 license.', id = await boss.upload('a-rather-long-file-name-for-farports-1.3.1.tar.gz', 'x'.repeat(5000)), lib = (await boss.call('libs.list')).find(x => x.name === 'Uploads'); await boss.call('libs.add', { lib: lib.id, upload: id, descr: words }); const id2 = await boss.upload('diz.txt', 'y'); await boss.call('libs.add', { lib: lib.id, upload: id2, descr: Array.from({ length: 14 }, (_, i) => `line ${i + 1} |04of it`).join('\n') });
  const t = await b.telnet('Boss', 'sysop-pass'); t.clear(); t.send('l\r\n'); await t.expect('Library number'); t.clear(); t.send(`${(await boss.call('libs.list')).findIndex(x => x.name === 'Uploads') + 1}\r\n`); await t.expect('File number'); const flat = t.text.replace(/\s+/g, ' '); assert.ok(flat.includes(words), t.text); assert.match(t.text, /a-rather-long-file-name-for-farports-1\.3\.1\.tar\.gz {2}5 KB/); assert.match(t.text, /line 8 \|04of it/); assert.doesNotMatch(t.text, /line 9 /); assert.match(t.text, /Type \d for the rest/); assert.ok(t.text.split(/\r?\n/).every(l => [...l].length <= 80)); t.s.destroy();
});
