// A message network: packets between boards, the hub's side of the conversation, and what must never go out.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { board, until } from './helpers.js';
import { build, read } from '../modules/qwknet/packet.js';
import { unzip, zip } from '../lib/zip.js';

// A hub that speaks FTP. `out` holds the packets that wait for the board, and `got` what the board sent.
async function hub() {
  const h = { out: [], got: [], log: [], pass: 'net-pass', drop: '', tries: 0 }; const srv = net.createServer(s => {
    let data = null, buf = '', user = ''; const say = x => s.write(x + '\r\n'); s.on('error', () => {}); say('220-Hello\r\n 220 is not the end\r\n220 Ready.'); s.on('data', async d => {
      buf += d; let i; while ((i = buf.indexOf('\r\n')) >= 0) {
        const [c, ...r] = buf.slice(0, i).split(' '), a = r.join(' '); buf = buf.slice(i + 2); h.log.push(c === 'PASS' ? 'PASS' : `${c} ${a}`.trim());
        if (c === 'USER') { user = a; say('331 Password'); } else if (c === 'PASS') { h.tries++; say(a === h.pass && user === 'LONGLINE' ? '230 In.' : '530 Invalid login.'); } else if (c === 'TYPE') say('200 ok'); else if (c === 'AUTH') say('500 No.'); else if (c === 'QUIT') { say('221 Bye'); s.end(); }
        else if (c === 'PASV') { data = net.createServer(); data.sock = new Promise(ok => data.once('connection', x => { x.on('error', () => {}); ok(x); })); await new Promise(ok => data.listen(0, '127.0.0.1', ok)); const p = data.address().port; say(`227 Entering Passive Mode (10,9,8,7,${p >> 8},${p & 255})`); }
        else if (c === 'STOR') { const x = await data.sock, l = []; say('150 Go'); x.on('data', y => l.push(y)); x.on('end', () => { h.got.push([a, Buffer.concat(l)]); if (h.drop === 'stor') { h.drop = ''; return s.destroy(); } say('226 Done'); }); data.close(); }
        else if (c === 'RETR') { const x = await data.sock; data.close(); if (!h.out.length) { x.destroy(); say('550 No QWK packet created (no new messages)'); } else { const p = h.out.shift(); say('150 Coming'); x.end(h.drop === 'half' ? p.subarray(0, p.length >> 1) : p); if (h.drop) { h.drop = ''; s.destroy(); } else say('226 Done'); } }
        else say('502 What?');
      }
    });
  }); await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); h.port = srv.address().port; h.close = () => srv.close(); return h;
}
// What a hub sends: the same records as a board does, called MESSAGES.DAT, with the way each message came.
const packet = ms => { const f = new Map(unzip(build({ hub: 'VERT', org: 'x', messages: ms.map(m => ({ conf: 2001, to: 'All', from: 'Gamgee', subject: 'Hello', body: 'Words', at: Date.now() - 6e4, ...m })) }), { most: 1e9 })), d = f.get('VERT.MSG'); let i = 128, n = 0, h = f.get('HEADERS.DAT').toString(); for (const m of ms) { const b = Number(d.subarray(i + 116, i + 122)); if (m.priv) d[i] = 0x2a; h = h.replace(`[${i.toString(16)}]\r\n`, `$&SenderNetAddr: ${m.net ?? 'PALANTIR'}\r\n`); i += b * 128; n++; } return zip([['MESSAGES.DAT', d], ['HEADERS.DAT', Buffer.from(h)]]); };
const sent = p => [...read(zip(unzip(p[1], { most: 1e8 }).map(([n, b]) => [n === 'VERT.MSG' ? 'MESSAGES.DAT' : n, b])), { most: 1e8 })];
let h, b, boss, ann, bob, gen; const go = async () => (await boss.call('qwknet.now', { value: 'yes' })).text, set = values => boss.call('admin.module.save', { id: 'qwknet', values }), rows = async (c = ann, f = gen) => (await c.call('forums.threads', { forum: f })).rows, said = async (c, id) => (await c.call('forums.thread', { id })).posts;
before(async () => { h = await hub(); b = await board({ board_name: 'Longline Home Board', public_url: 'https://longline.test', signup_limit: 100 }); boss = await b.login('Boss', 'sysop-pass'); ann = await b.join('Ann'); bob = await b.join('Bob'); });
after(async () => { await b?.stop(); h?.close(); });

test('A packet for a hub has what each kind of hub reads', () => {
  const ms = [{ conf: 2001, to: 'Gamgee', from: 'Ann', subject: 'Re: A subject that goes on for longer than the header', body: 'Café ✓\n\nSecond', at: 1.7e12, mid: '<1@x>', ref: '<0@y>' }, { conf: 2002, to: 'All', from: 'Bob', subject: 'Plain', body: 'Only letters', at: 1.7e12, mid: '<2@x>' }], z = unzip(build({ hub: 'VERT', org: 'B', messages: ms }), { most: 1e6 });
  assert.deepEqual(z.map(x => x[0]), ['VERT.MSG', 'HEADERS.DAT']); assert.equal(z[0][1].subarray(0, 128).toString().trim(), 'VERT'); assert.match(z[1][1].toString(), /^\[80\]\r\nUtf8 = true\r\n/); assert.equal(z[0][1].subarray(129, 133).toString(), '2001');
  const back = [...read(zip([['MESSAGES.DAT', z[0][1]], z[1]]), { most: 1e6 })]; assert.deepEqual(back.map(({ conf, to, from, subject, body, at, mid, ref }) => ({ conf, to, from, subject, body, at, mid, ref })), ms.map(m => ({ ref: '', ...m })));
  const old = unzip(build({ hub: 'HUB', org: 'B', messages: ms, full: false }), { most: 1e6 }); assert.deepEqual(old.map(x => x[0]), ['HUB.MSG']); const [o] = read(zip([['MESSAGES.DAT', old[0][1]]]), { most: 1e6 }); assert.equal(o.body, 'Café √\n\nSecond'.replace('√', o.body[5])); assert.equal(o.subject, 'Re: A subject that goes o');
  const k = Buffer.from(old[0][1]); k.write('@VIA: HUB/FAR\xe3@MSGID: <9@z>\xe3Hi\x01rRed\x01n\xe3'.padEnd(128), 128 * 2, 'latin1'); const [v] = read(zip([['MESSAGES.DAT', k]]), { most: 1e6 }); assert.deepEqual([v.net, v.mid, v.body], ['HUB/FAR', '<9@z>', 'HiRed']);
  for (let i = 0; i < 300; i++) { const x = Buffer.from(z[0][1]), y = Buffer.from(z[1][1]); for (let j = 0; j < 9; j++) { x[Math.floor(Math.random() * x.length)] = Math.random() * 256; y[Math.floor(Math.random() * y.length)] = Math.random() * 256; } try { [...read(zip([['MESSAGES.DAT', x], ['HEADERS.DAT', y]]), { most: 1e6 })]; } catch (e) { assert.equal(e.constructor.name, 'Fail', e.stack); } }
});
test('It is off until the sysop turns it on, and says what is missing', async () => {
  assert.equal((await boss.call('admin.module', { id: 'qwknet' })).enabled, false); await assert.rejects(ann.call('qwknet.now'), /./); await boss.call('admin.module.save', { id: 'qwknet', enabled: true, values: { host: '127.0.0.1', port: h.port, id: 'LONGLINE', older: 200 } }); await assert.rejects(go(), /needs the password/); await assert.rejects(ann.call('qwknet.now'), /Only the sysop/); await assert.rejects(ann.call('qwknet.dove', { value: 'ALL' }), /Only the sysop/);
  await set({ pass: 'net-pass' }); await assert.rejects(go(), /a forum with a number/); await assert.rejects(boss.call('qwknet.dove', { value: 'what' }), /numbers of the forums/); assert.match((await boss.call('qwknet.dove', { value: '2001' })).text, /1 forum added/); assert.match((await boss.call('qwknet.dove', { value: '2001' })).text, /already/); gen = (await ann.call('forums.list')).find(f => f.name === 'DOVE-Net General').id;
  await assert.rejects(boss.call('admin.save', { e: 'forums', id: 3, row: { conf: 2001 } }), /has that number already/); assert.ok(!JSON.stringify(await boss.call('admin.module', { id: 'qwknet' })).includes('net-pass'));
});
test('A new forum asks for older messages, and those are not news to anybody', async () => {
  h.out.push(packet([{ mid: '<a1@p>', subject: 'First talk', body: 'Start' }, { mid: '<a2@p>', ref: '<a1@p>', from: 'Digital Man', net: 'HUB/VERTR', subject: 'Re: First talk', body: 'An answer' }, { mid: '<a3@p>', conf: 2005, body: 'Not a forum here' }, { mid: '<a4@p>', priv: true, body: 'Private' }])); assert.equal(await go(), '0 posts sent, 2 new posts received.');
  const [n, p] = h.got.pop(), [ctl] = sent([n, p]); assert.equal(n, 'VERT.REP'); assert.deepEqual([ctl.to, ctl.subject, ctl.conf], ['SBBS', 'ADD -200', 2001]); const [t] = await rows(); assert.equal(t.subject, 'First talk'); assert.deepEqual((await said(ann, t.id)).map(x => [x.who, x.body]), [['Gamgee@PALANTIR', 'Start'], ['Digital Man@VERTR', 'An answer']]); assert.equal((await ann.call('forums.list')).find(f => f.id === gen).fresh, 0);
  assert.ok(!h.log.some(x => /net-pass/.test(x))); assert.equal((await rows()).length, 1); assert.equal(await go(), '0 posts sent, 0 new posts received.'); assert.equal(h.got.length, 0, 'nothing to say, so nothing sent');
});
test('What members write goes out once, as it is by then, and never what was taken back', async () => {
  const [t] = await rows(), d = await ann.call('forums.threads', { forum: gen }); assert.deepEqual(d.forum.net, { name: 'DOVE-Net', hours: 6 }); assert.equal((await ann.call('forums.threads', { forum: 2 })).forum.net, undefined); await ann.call('forums.start', { forum: 2, subject: 'At home', body: 'Stays here' });
  await ann.call('forums.reply', { thread: t.id, body: '> Start\n\nTo the first' }); await bob.call('forums.reply', { thread: t.id, body: 'To the last' }); const x = await bob.call('forums.start', { forum: gen, subject: 'Oops', body: 'Never mind' }); await bob.call('forums.remove', { id: x.id }); const y = await bob.call('forums.start', { forum: gen, subject: 'Changed', body: 'Before' }); await bob.call('forums.edit', { id: y.id, body: 'After' }); const z = await bob.call('forums.start', { forum: gen, subject: 'Moved', body: 'Away' }); await boss.call('forums.moderate', { id: z.thread, forum: 2 });
  h.drop = 'stor'; assert.match(await go(), /closed the connection/); const lost = sent(h.got.pop()); assert.equal(await go(), '3 posts sent, 0 new posts received.'); const ms = sent(h.got.pop()); assert.deepEqual(ms.map(m => m.mid), lost.map(m => m.mid), 'the same numbers, so that the hub knows them'); 
  assert.deepEqual(ms.map(m => [m.from, m.to, m.subject, m.ref]), [['Ann', 'Gamgee', 'Re: First talk', '<a1@p>'], ['Bob', 'Ann', 'Re: First talk', ms[0].mid], ['Bob', 'All', 'Changed', '']]); assert.match(ms[2].body, /^After\n\n--- Longline BBS [\d.]+\n \* Longline Home Board - longline\.test$/); assert.match(ms[0].mid, /@longline\.test>$/); assert.equal(await go(), '0 posts sent, 0 new posts received.');
  h.out.push(packet([{ mid: ms[0].mid, net: 'LONGLINE', from: 'Ann' }, { mid: '<b1@p>', ref: ms[0].mid, subject: 'Re: First talk', body: 'Welcome, Ann' }])); assert.match(await go(), /1 new post /); await ann.saw('reply', r => r.who === 'Gamgee@PALANTIR'); assert.equal((await said(ann, t.id)).at(-1).body, 'Welcome, Ann'); assert.equal((await bob.call('forums.list')).find(f => f.id === gen).fresh >= 1, true);
});
test('A message is taken once, and one that stopped halfway is asked for again', async () => {
  const p = packet([{ mid: '<c1@p>', subject: 'Once' }]); h.out.push(p, p); await go(); await go(); assert.equal((await rows()).filter(t => t.subject === 'Once').length, 1); const q = packet([{ mid: '<c2@p>', subject: 'Halfway', body: 'Long words. '.repeat(400) }]); h.drop = 'half'; h.out.push(q); assert.match(await go(), /halfway/); h.out.push(q); assert.match(await go(), /1 new post/);
  h.drop = 'end'; h.out.push(packet([{ mid: '<c3@p>', subject: 'No goodbye' }])); assert.match(await go(), /1 new post/, 'whole, though the hub never said so');
  const plain = unzip(packet([{ subject: 'Old kind', body: 'No numbers' }, { subject: 'RE: Once', body: 'Same thread' }]), { most: 1e6 }).filter(x => x[0] === 'MESSAGES.DAT'); h.out.push(zip(plain), zip(plain)); await go(); await go(); const all = await rows(); assert.equal(all.filter(t => t.subject === 'Old kind').length, 1); assert.equal(all.find(t => t.subject === 'Once').posts, 2);
});
test('The sysop can leave people and boards out, and letters reach the one they are for', async () => {
  await set({ skip: 'Troll\n@NOISE\nPat@HERE' }); h.out.push(packet([{ mid: '<d1@p>', from: 'troll' }, { mid: '<d2@p>', net: 'HUB/NOISE' }, { mid: '<d3@p>', from: 'Pat', net: 'HERE' }, { mid: '<d4@p>', from: 'Pat', net: 'THERE', subject: 'From Pat' }, { mid: '<d5@p>', from: 'Mo', net: 'mo@example.org', subject: 'From Mo' }, { conf: 0, mid: '<d6@p>', to: 'LONGLINE', from: 'Digital Man', net: '', subject: 'Your account', body: 'Ready' }, { conf: 0, mid: '<d7@p>', to: 'Bob', net: 'THERE', subject: 'Hi Bob' }]));
  assert.match(await go(), /2 new posts received, 2 letters, 3 posts left out/); const all = await rows(); assert.equal(all.find(t => t.subject === 'From Mo').who, 'Mo@VERT'); assert.ok(all.some(t => t.who === 'Pat@THERE')); assert.equal((await boss.call('mail.list')).rows[0].from_name, 'Digital Man@VERT'); assert.equal((await bob.call('mail.list')).rows[0].subject, 'Hi Bob');
});
test('Guests and the assistant do not write to other boards, and a page cannot be tricked by a name', async () => {
  const [t] = await rows(); h.out.push(packet([{ mid: '<e1@p>', from: '<b>Boss</b>', subject: '<i>x</i>', body: '<script>1</script>' }])); await go(); const x = (await rows()).find(r => r.subject === '<i>x</i>'); assert.equal(x.who, '<b>Boss</b>@PALANTIR'); await assert.rejects(ann.call('forums.edit', { id: (await said(ann, x.id))[0].id, body: 'mine' }), /not your post/);
  const g = await b.dial((await b.post('/api/guest', {})).cookie); await assert.rejects(g.call('forums.reply', { thread: t.id, body: 'x' }), /./); const src = (await import('node:fs')).readFileSync(new URL('../modules/qwknet/service.js', import.meta.url), 'utf8'); assert.match(src, /l\.user\.id !== assistant\(\)/);
});
test('A wrong password is not tried again by itself, and other trouble shows after a while', async () => {
  await set({ pass: 'wrong' }); const n = h.tries; assert.match(await go(), /did not accept that name and password/); assert.equal(h.tries, n + 1); const st = async () => new Map((await boss.call('admin.module', { id: 'qwknet' })).state); assert.match((await st()).get('Next one'), /not before the name or password/); await set({ pass: 'net-pass' }); assert.doesNotMatch((await st()).get('Next one'), /not before/);
  await set({ port: 1 }); for (let i = 0; i < 3; i++) assert.match(await go(), /could not be reached/); assert.ok((await boss.call('admin.overview')).todo.some(x => x.title === 'DOVE-Net')); await set({ port: h.port, secure: 'must' }); const k = h.tries; assert.match(await go(), /does not offer encryption/); assert.equal(h.tries, k, 'the password was not sent'); await set({ secure: 'try' }); assert.match(await go(), /received/); assert.match((await st()).get('Connection'), /not encrypted/);
});
test('Somebody new does not find years of posts waiting, and a closed account sends nothing more', async () => {
  const cy = await b.join('Cy'); assert.equal((await cy.call('forums.list')).find(f => f.id === gen).fresh, 0); await cy.call('forums.start', { forum: gen, subject: 'Last words', body: 'Bye' }); await cy.call('account.close', { pass: 'caller-pass' }); assert.match(await go(), /0 posts sent/); assert.equal(h.got.length, 0);
});
test('In a terminal it says so before somebody writes', async () => {
  const t = await b.telnet('Bob', 'caller-pass'), key = t.text.match(/\[(.)\] Forums/)[1]; await t.type(key, 'to leave:'); const n = t.text.match(/(\d+)\s+DOVE-Net General/)[1]; t.clear(); await t.type(n, 'to leave:'); t.clear(); await t.type('P', 'Subject:'); await t.type('Over Telnet', 'cannot be taken back'); assert.match(t.text.replace(/\s+/g, ' '), /Shared by DOVE-Net\. What you write here goes to every board/); t.s.end();
});
test('A packet that was fetched just before the board stopped is not lost, and leaving a forum tells the hub', async () => {
  await b.halt(); mkdirSync(b.dir + '/net', { recursive: true }); writeFileSync(b.dir + '/net/incoming.qwk', packet([{ mid: '<f1@p>', subject: 'Kept' }])); await b.restart(true); boss = await b.login('Boss', 'sysop-pass'); ann = await b.login('Ann', 'caller-pass'); assert.match(await go(), /1 new post/); assert.ok(!existsSync(b.dir + '/net/incoming.qwk')); assert.ok((await rows()).some(t => t.subject === 'Kept'));
  await boss.call('admin.save', { e: 'forums', id: gen, row: { conf: 0 } }); await go(); const [c] = sent(h.got.pop()); assert.deepEqual([c.to, c.subject, c.conf], ['SBBS', 'DROP', 2001]); await ann.call('forums.start', { forum: gen, subject: 'Alone', body: 'x' }); await b.halt(); const db = new DatabaseSync(b.dir + '/board.db'); assert.equal(db.prepare("SELECT COUNT(*) n FROM netmsgs WHERE state='wait'").get().n, 0); db.close(); await b.restart(true); assert.doesNotMatch(b.log, /message network:|TypeError/);
});
