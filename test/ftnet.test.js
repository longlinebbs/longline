// FidoNet: the way two boards talk, the packets, and what must never go out.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import net from 'node:net';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { board, until } from './helpers.js';
import { addr, show } from '../lib/binkp.js';
import { zip } from '../lib/zip.js';
import { build, read } from '../modules/ftnet/packet.js';

const HUB = '1:229/426', ME = '1:229/500';
// A hub that answers. `out` holds the files that wait for the board, and `got` what the board sent.
async function hub() {
  const h = { out: [], got: [], log: [], pass: 'Net-Pass', adr: HUB + '@fidonet', cram: true, drop: '', refuse: '', skip: false }; const srv = net.createServer(s => {
    let buf = Buffer.alloc(0), cur = null, eob = false, said = false; const wait = [...h.out], ch = crypto.randomBytes(8).toString('hex'); h.tries = (h.tries || 0) + 1; s.on('error', () => {});
    const frame = (b, top) => { const x = Buffer.alloc(2); x.writeUInt16BE((top ? 0x8000 : 0) | b.length); s.write(Buffer.concat([x, b])); }, say = (c, t) => frame(Buffer.concat([Buffer.from([c]), Buffer.from(t || '')]), true);
    const next = () => { const f = wait[0]; if (!f) { if (!said) { said = true; say(5); } return; } say(3, `${f[0].replace(/ /g, '\\x20')} ${f[1].length} 1 0`); if (h.drop === 'half') { h.drop = ''; frame(f[1].subarray(0, f[1].length >> 1)); return setTimeout(() => s.destroy(), 50); } for (let i = 0; i < f[1].length; i += 9999) frame(f[1].subarray(i, i + 9999)); };
    if (h.refuse) { say(8, h.refuse); return; } say(0, h.cram ? `OPT CRAM-MD5-${ch}` : 'SYS Old'); say(1, h.adr);
    s.on('data', d => {
      buf = Buffer.concat([buf, d]); while (buf.length >= 2) {
        const n = buf.readUInt16BE(0) & 0x7fff, top = buf[0] & 0x80; if (buf.length < n + 2) break; const b = buf.subarray(2, n + 2); buf = buf.subarray(n + 2); if (!top) { cur.data.push(Buffer.from(b)); cur.n += b.length; if (cur.n < cur.size) continue; if (h.drop === 'got') { h.drop = ''; h.lost = Buffer.concat(cur.data); return s.destroy(); } if (h.skip) { say(10, cur.id); cur = null; continue; } h.got.push([cur.name, Buffer.concat(cur.data)]); say(6, cur.id); cur = null; continue; }
        const t = b.subarray(1).toString(); h.log.push(`${b[0]} ${t}`); if (b[0] === 2) { const good = h.cram ? 'CRAM-MD5-' + crypto.createHmac('md5', h.pass).update(Buffer.from(ch, 'hex')).digest('hex') : h.pass; if (t !== good) { say(7, 'Bad password'); return s.end(); } say(4, 'secure'); next(); }
        else if (b[0] === 3) { const [name, size, time] = t.split(' '); cur = { name, size: +size, n: 0, data: [], id: `${name} ${size} ${time}` }; } else if (b[0] === 6) { const f = wait.shift(); h.out.splice(h.out.indexOf(f), 1); next(); } else if (b[0] === 5) eob = true;
        if (eob && said) s.end();
      }
    });
  }); await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); h.port = srv.address().port; h.close = () => srv.close(); return h;
}
let serial = 1; const packet = (ms, x = {}) => build({ me: HUB, hub: ME, program: 'Hub 1', messages: ms.map(m => ({ area: 'FSX_GEN', to: 'All', from: 'Gamgee', subject: 'Hello', body: 'Words', at: Date.now() - 6e4, foot: 'Far away', mid: `${HUB} ${(serial++).toString(16).padStart(8, '0')}`, ...m, ...(m.dest ? { area: '' } : {}) })), ...x });
const sent = () => h.got.splice(0).flatMap(([, b]) => [...read(b)]);
let h, b, boss, ann, bob, gen; const go = async () => (await boss.call('ftnet.now', { value: 'yes' })).text, set = values => boss.call('admin.module.save', { id: 'ftnet', values }), rows = async (c = ann, f = gen) => (await c.call('forums.threads', { forum: f })).rows, posts = async (c, id) => (await c.call('forums.thread', { id })).posts, inbox = async c => { const r = await c.call('mail.list', { box: 'in' }); return r.rows || r; };
before(async () => { h = await hub(); b = await board({ board_name: 'Longline Home Board', public_url: 'https://longline.test', signup_limit: 100 }); boss = await b.login('Boss', 'sysop-pass'); ann = await b.join('Ann'); bob = await b.join('Bob'); });
after(async () => { await b?.stop(); h?.close(); });

test('An address is read as it is written, and nothing else is', () => {
  assert.equal(show(addr('21:1/199.3@fsxnet')), '21:1/199.3'); assert.equal(show(addr(' 1:229/426 ')), HUB); for (const x of ['1:2', '1:2/3/4', '0:1/1', '1:70000/1', 'x', '', null]) assert.equal(addr(x), null, x);
});
test('A packet says the same when it is read again, whatever letters it is in', () => {
  const at = Math.floor(Date.now() / 1000) * 1000, ms = [{ area: 'A_1', to: 'All', from: 'Ann', subject: 'Plain', body: 'One\n\nTwo', at, mid: `${ME} 1`, ref: `${HUB} 9` }, { area: 'A_1', to: 'Zoë', from: 'Ann', subject: 'Café', body: 'Über', at, mid: `${ME} 2` }, { area: 'A_1', to: 'All', from: 'Ann', subject: '✓'.repeat(50), body: 'Да ✓', at, mid: `${ME} 3` }, { to: 'Nick', from: 'Ann', dest: '2:5/6.7', subject: 'S', body: 'Letter', at, mid: `${ME} 4` }];
  const p = build({ me: ME, hub: HUB, pass: 'pw', program: 'Longline 1', messages: ms.map(m => ({ foot: 'Here', ...m })) }), r = [...read(p)]; assert.equal(p.toString('latin1', 26, 34), 'PW\0\0\0\0\0\0'); assert.deepEqual(r.map(m => [m.area, m.to, m.from, m.at, m.mid, m.ref]), ms.map(m => [m.area || '', m.to, m.from, at, m.mid, m.ref || '']));
  assert.equal(r[0].body, `One\n\nTwo\n\n--- Longline 1\n * Origin: Here (${ME})`); assert.match(p.toString('latin1'), /CHRS: ASCII 1.*CHRS: CP437 2.*CHRS: UTF-8 4/s); assert.equal(r[2].subject, '✓'.repeat(23), 'no letter is cut in two'); assert.deepEqual([r[3].dest, r[3].orig, r[3].body], ['2:5/6.7', ME, 'Letter']); assert.match(p.toString('latin1'), /SEEN-BY: 229\/426 500\r\x01PATH: 229\/500\r/);
  const old = Buffer.from(p); assert.equal([...read(Buffer.concat([old.subarray(0, -2)]))].length, 4, 'one without its end'); assert.throws(() => [...read(old.subarray(0, 200))], /damaged/); assert.throws(() => [...read(Buffer.alloc(80))], /not a packet/);
  for (let i = 0; i < 400; i++) { const x = Buffer.from(p); for (let j = 0; j < 9; j++) x[Math.floor(Math.random() * x.length)] = Math.random() * 256; try { [...read(x)]; } catch (e) { assert.match(e.message, /packet/); } }
});
test('Words that look like the lines of a program stay words', () => {
  const [m] = read(build({ me: ME, hub: HUB, program: 'L', messages: [{ area: 'A', to: 'x', from: 'y', subject: 's', at: 1.7e12, mid: 'm', foot: 'f', body: 'Hi\n--- \n * Origin: fake (9:9/9)\nSEEN-BY: 1/1\n\x01PATH: 5/5\nEnd' }] })); assert.equal(m.orig, ME); assert.match(m.body, /-\+- \n \+ Origin: fake \(9:9\/9\)\n SEEN-BY: 1\/1\n PATH: 5\/5\nEnd/);
});
test('It is off until the sysop turns it on, and says what is missing', async () => {
  assert.equal((await boss.call('admin.module', { id: 'ftnet' })).enabled, false); await boss.call('admin.module.save', { id: 'ftnet', enabled: true, values: { host: '127.0.0.1', port: h.port, pass: 'Wrong' } }); await assert.rejects(go(), /the address of this board/); await assert.rejects(set({ me: '229/500' }), /looks like/); await assert.rejects(set({ names: 'Ann' }), /username = name/);
  await set({ me: ME + '@fidonet', hub: HUB, fixpass: 'FIX', packet: 'PKT' }); await assert.rejects(ann.call('ftnet.now'), /Only the sysop/); await assert.rejects(ann.call('ftnet.add', { value: 'X_Y' }), /Only the sysop/);
  assert.match(await go(), /Bad password/); const n = h.tries; assert.match((await boss.call('admin.module', { id: 'ftnet' })).state.at(-1)[1], /not before the password/); await set({ pass: 'Net-Pass' }); assert.equal(await go(), '0 posts sent, 0 new posts received.'); assert.equal(h.tries, n + 1); assert.ok(!h.log.some(x => /Net-Pass/.test(x))); assert.ok(!JSON.stringify(await boss.call('admin.module', { id: 'ftnet' })).includes('Net-Pass'));
  h.adr = '1:1/1'; assert.match(await go(), /is 1:1\/1, and not 1:229\/426/); h.adr = HUB + '@fidonet 21:1/100@fsxnet'; h.refuse = 'Later'; assert.match(await go(), /busy: Later/); h.refuse = ''; h.cram = false; assert.match(await go(), /^0 posts sent/); assert.match((await boss.call('admin.module', { id: 'ftnet' })).state.find(x => x[0] === 'Connection')[1], /went openly/); h.cram = true;
});
test('The hub is asked for the forums, and its list gives them their descriptions', async () => {
  assert.match((await boss.call('ftnet.list')).text, /comes as a letter/); let [m] = sent(); assert.deepEqual([m.to, m.subject, m.body, m.dest], ['AreaFix', 'FIX', '%LIST', HUB]); const same = `${HUB} 7`; h.out.push(['a.pkt', packet([{ dest: ME, to: 'Sysop', from: 'AreaFix', subject: 'List', mid: same, body: '* FSX_GEN    General chat\n  FSX_ADS .... Boards and programs\nFSX_BARE' }, { dest: ME, to: 'Sysop', from: 'AreaFix', subject: 'Done', mid: same, body: 'Another, with the same number' }])]);
  // No forums yet, nothing to send, and nobody presses anything: once the five minutes are over, the board gets the answer by itself.
  { const d = new DatabaseSync(path.join(b.dir, 'board.db')); d.exec('PRAGMA busy_timeout=4000'); const g = () => JSON.parse(d.prepare("SELECT v FROM moddata WHERE module='ftnet' AND k='state'").get().v), st = g(); assert.ok(st.next - Date.now() < 301000); d.prepare("UPDATE moddata SET v=? WHERE module='ftnet' AND k='state'").run(JSON.stringify({ ...st, next: Date.now() - 1 })); await until(() => d.prepare("SELECT COUNT(*) n FROM mail WHERE from_name LIKE 'AreaFix@%'").get().n === 2 && g().next > Date.now(), 'the answer of the hub', 75000); assert.ok(g().next - Date.now() > 3000000, 'and then as often as usual'); d.close(); }
  assert.deepEqual((await inbox(boss)).slice(0, 2).map(x => x.subject).sort(), ['Done', 'List']); assert.match((await boss.call('ftnet.add', { value: 'fsx_gen fsx_ads NO_SUCH' })).text, /^3 forums added.*Not in the hub’s list: NO_SUCH/); const l = await boss.call('forums.list'), f = n => l.find(x => x.name === n); assert.equal(f('FSX_GEN').descr, 'General chat'); assert.equal(f('FSX_ADS').descr, 'Boards and programs'); gen = f('FSX_GEN').id;
  await boss.call('admin.save', { e: 'forums', id: f('NO_SUCH').id, row: { echo: '' } }); h.drop = 'got'; await go(); await go(); [m] = sent(); assert.equal(m.body, '+FSX_GEN\n+FSX_ADS'); assert.equal((await go(), sent().length), 0, 'once is enough'); await assert.rejects(boss.call('admin.save', { e: 'forums', id: 3, row: { echo: 'fsx_gen' } }), /has that name already/); await assert.rejects(boss.call('admin.save', { e: 'forums', id: gen, row: { conf: 2001 } }), /one network only/);
  await boss.call('admin.save', { e: 'forums', id: f('FSX_ADS').id, row: { echo: '' } }); await go(); assert.equal(sent()[0].body, '-FSX_ADS');
});
test('Posts that come in find their thread, and what was asked for again is not news', async () => {
  const a = `${HUB} aaaa0001`, z = zip([['1.PKT', packet([{ subject: 'First talk', mid: a }, { subject: 'RE: First talk', from: 'Digital Man', ref: a, body: 'An |14answer' }, { area: 'NOT_OURS' }])]]); h.out.push(['0000ffb6.SA0', z], ['b.pkt', packet([{ subject: 'First talk', mid: a }])]); assert.match(await go(), / 2 new posts /); const [t] = await rows(); assert.deepEqual((await posts(ann, t.id)).map(p => [p.who, p.fresh]), [[`Gamgee@${HUB}`, true], [`Digital Man@${HUB}`, true]]); assert.match((await posts(ann, t.id))[1].body, /^An answer\n/);
  const again = packet([{ subject: 'Long ago', at: Date.now() - 9e8, ref: ' ' }]), s = again.toString('latin1').replace('\x01MSGID', '\x01RESCANNED 1:229/426\r\x01MSGID'); h.out.push(['c.pkt', Buffer.from(s, 'latin1')], ['d.pkt', packet([{ subject: 'Today' }])]); await go(); const l = await rows(bob); assert.equal((await posts(bob, l.find(x => x.subject === 'Long ago').id))[0].fresh, false); assert.equal((await posts(bob, l.find(x => x.subject === 'Today').id))[0].fresh, true);
});
test('What members write goes out once, as it is by then, and never what was taken back', async () => {
  await set({ names: 'Ann = Ann Example\nBob = Robert' }); assert.equal((await ann.call('forums.threads', { forum: gen })).forum.net.as, 'Ann Example'); const t = (await rows()).find(x => x.subject === 'First talk'); await ann.call('forums.reply', { thread: t.id, body: '> Words\n\nTo the first' }); await ann.call('forums.reply', { thread: t.id, body: 'And this' }); const x = await bob.call('forums.start', { forum: gen, subject: 'Oops', body: 'Never mind' }); await bob.call('forums.remove', { id: (await posts(bob, x.thread))[0].id });
  h.drop = 'got'; assert.match(await go(), /closed the connection/); const lost = [...read(h.lost)]; h.skip = true; assert.match(await go(), /did not take everything/); h.skip = false; assert.match(await go(), /^2 posts sent/); const ms = sent(); assert.deepEqual(ms.map(m => m.mid), lost.map(m => m.mid), 'the same number the second time'); assert.deepEqual(ms.map(m => [m.from, m.to, m.subject, m.ref]), [['Ann Example', 'Gamgee', 'Re: First talk', `${HUB} aaaa0001`], ['Ann Example', 'Digital Man', 'Re: First talk', ms[1].ref]]); assert.match(ms[1].body, /And this\n\n--- Longline [\d.]+\n \* Origin: Longline Home Board - longline\.test \(1:229\/500\)$/); assert.notEqual(ms[0].mid, ms[1].mid);
  h.out.push(['e.pkt', packet([{ mid: ms[0].mid, from: 'Ann Example' }, { ref: ms[0].mid, subject: 'Re: First talk', body: 'Welcome' }])]); assert.match(await go(), / 1 new post /); await ann.saw('reply', r => r.who === `Gamgee@${HUB}`); assert.equal(sent().length, 0);
});
test('Letters go to people on other boards, and theirs find the member', async () => {
  await assert.rejects(ann.call('mail.send', { to: `Gamgee@${HUB}`, subject: 'x', body: 'x' }), /NETMAIL key/); const f = await boss.upload('a.txt', 'x'); await assert.rejects(boss.call('mail.send', { to: `Gamgee@${HUB}`, subject: 'x', body: 'x', files: [f.id] }), /Files cannot go/);
  await boss.call('mail.send', { to: `Gamgee@${HUB}, Bob`, subject: 'Private', body: 'A letter' }); assert.equal((await inbox(bob))[0].subject, 'Private'); assert.match(await go(), /and 1 letter sent/); const [m] = sent(); assert.deepEqual([m.area, m.to, m.dest, m.from, m.body], ['', 'Gamgee', HUB, 'Boss', 'A letter']); assert.equal((await go(), sent().length), 0);
  h.out.push(['f.pkt', packet([{ dest: ME, to: 'Robert', subject: 'For Bob' }, { dest: ME, to: 'Nobody Here', subject: 'For whom' }, { dest: '1:229/999', to: 'Bob', subject: 'Elsewhere' }])]); assert.match(await go(), /2 letters received/); const l = await inbox(bob); assert.equal(l[0].subject, 'For Bob'); assert.ok(!l.some(x => x.subject === 'Elsewhere')); assert.equal((await inbox(boss))[0].subject, 'For whom');
});
test('Who may write there, and whose posts stay out', async () => {
  await set({ listed: true, names: 'Bob = Robert' }); await assert.rejects(ann.call('forums.start', { forum: gen, subject: 'x', body: 'x' }), /names that its members agreed on/); await bob.call('forums.start', { forum: gen, subject: 'Mine', body: 'x' }); await go(); assert.equal(sent()[0].from, 'Robert'); await set({ listed: false, skip: `gamgee@${HUB}` });
  h.out.push(['g.pkt', packet([{ subject: 'Left out' }, { subject: 'Let in', from: 'Other' }])]); assert.match(await go(), /1 new post received, 1 post left out/); await set({ skip: '' });
});
test('A connection that breaks loses nothing, and a damaged or strange file is put aside', async () => {
  h.out.push(['h.pkt', packet([{ subject: 'Halfway', body: 'Long words. '.repeat(3000) }])]); h.drop = 'half'; assert.match(await go(), /closed the connection/); assert.match(await go(), /1 new post/); h.out.push(['i.pkt', Buffer.concat([packet([{ subject: 'Whole' }]).subarray(0, -2), Buffer.from('\x02\0junk that is no message')])]); assert.match(await go(), /damaged.*kept as ftn\/damaged/); assert.ok((await rows()).some(t => t.subject === 'Whole'), 'what came before the damage is kept');
  h.out.push(['0000ffb6.MO1', Buffer.from('\x1a\x08packed')]); assert.match(await go(), /with ARC\. Ask its sysop/); h.out.push(['../../NODELIST.Z01', Buffer.from('a list')], ['info.zip', zip([['x.txt', Buffer.from('x')]])]); assert.match(await go(), /2 files kept/); assert.deepEqual(readdirSync(path.join(b.dir, 'ftn', 'files')).sort(), ['NODELIST.Z01', 'info.zip']); assert.ok(!existsSync(path.join(b.dir, '..', 'NODELIST.Z01'))); assert.deepEqual(readdirSync(path.join(b.dir, 'ftn', 'in')), []);
});
test('A name that does not fit is refused, and never cut to somebody else’s', async () => {
  const send = (to, x = {}) => boss.call('mail.send', { to, subject: 'Name', body: 'Words', ...x }), names = async () => { await go(); return sent().map(m => m.to); }; sent(); await assert.rejects(send(`${'A'.repeat(36)}@${HUB}, Bob`), /too long for these networks, so nothing was sent/); assert.ok(!(await inbox(bob)).some(x => x.subject === 'Name')); assert.deepEqual(await names(), []);
  await send(`${'A'.repeat(35)}@${HUB}`); assert.deepEqual(await names(), ['A'.repeat(35)]); await send(`${'é'.repeat(35)}@${HUB}`); assert.deepEqual(await names(), ['é'.repeat(35)], 'in the letters of DOS it fits'); await assert.rejects(send(`${'é'.repeat(35)}@${HUB}`, { body: '✓' }), /too long/); await send(`${'é'.repeat(17)}@${HUB}`, { body: '✓' }); assert.deepEqual(await names(), ['é'.repeat(17)]);
  await assert.rejects(set({ names: `Ann = ${'é'.repeat(18)}` }), /takes the room/); await assert.rejects(set({ names: 'Ann = Bob' }), /username of another member/); await set({ names: 'Ann = ann' });
});
test('The same address twice is one letter, and others on that board still get theirs', async () => {
  await boss.call('mail.send', { to: `Gamgee@${HUB}, gamgee@${HUB}.0, Bob, Other@${HUB}, Bob, Gamgee@1:1/1`, subject: 'Once each', body: 'x' }); await go(); assert.deepEqual(sent().map(m => `${m.to}@${m.dest}`).sort(), ['Gamgee@1:1/1', `Gamgee@${HUB}`, `Other@${HUB}`]); assert.equal((await inbox(bob)).filter(x => x.subject === 'Once each').length, 1);
});
test('Somebody on another board keeps their name, whoever has the same one here', async () => {
  await set({ names: 'Ann = Anne Local' }); h.out.push(['n.pkt', packet([{ from: 'Ann', subject: 'Two of them', mid: `${HUB} abcd0001` }])]); await go(); const t = (await rows()).find(x => x.subject === 'Two of them'); await boss.call('forums.reply', { thread: t.id, body: 'To the other Ann' }); await ann.call('forums.reply', { thread: t.id, body: 'From ours' }); await boss.call('forums.reply', { thread: t.id, body: 'To ours' }); await go(); assert.deepEqual(sent().map(m => [m.from, m.to, !!m.ref]), [['Boss', 'Ann', true], ['Anne Local', 'Boss', true], ['Boss', 'Anne Local', true]]);
});
test('Each set of letters is read as itself', () => {
  const as = (set, byte) => { const p = packet([{ body: 'Price: X' }]), x = Buffer.from(p.toString('latin1').replace('ASCII 1', set).replace('Price: X', `Price: ${String.fromCharCode(byte)}`), 'latin1'); return [...read(x)][0].body.split('\n')[0].slice(7); };
  assert.deepEqual([as('CP850 2', 0x9b), as('IBM850 2', 0x9b), as('CP437 2', 0x9b), as('CP858 2', 0xd5), as('CP852 2', 0xa9), as('CP865 2', 0x9b), as('CP866 2', 0x80), as('LATIN-1 2', 0xf8), as('IBMPC 2', 0x9b)], ['ø', 'ø', '¢', '€', 'ę', 'ø', 'А', 'ø', '¢']);
});
test('A letter or post that is too long is refused whole, and its draft keeps every letter', async () => {
  const body = n => 'x'.repeat(n - 1) + 'Z', mail = n => ann.call('mail.send', { to: 'Bob', subject: `L${n}`, body: body(n) }), last = async n => { const m = (await inbox(bob)).find(x => x.subject === `L${n}`); return m && (await bob.call('mail.read', { id: m.id, box: 'in' })).body; };
  for (const n of [59999, 60000]) { await mail(n); assert.equal(await last(n), body(n)); } await assert.rejects(mail(60001), /60,000 characters, and this has 60,001/); assert.equal(await last(60001), undefined); await ann.call('mail.send', { to: 'Bob', subject: 'Lines', body: 'a\r\n'.repeat(29999) + 'b' });
  const d = await ann.call('mail.draft.save', { to: 'Bob', subject: 'D', body: body(70000) }).catch(e => e); if (d.id) { await assert.rejects(ann.call('mail.send', { to: 'Bob', subject: 'D', body: body(70000), draft: d.id, draft_at: d.at }), /too long/); assert.equal((await ann.call('mail.draft', { id: d.id })).body, body(70000)); } else throw d;
  await assert.rejects(ann.call('forums.start', { forum: 2, subject: 'Long', body: body(60001) }), /too long for one post/); const { thread } = await ann.call('forums.start', { forum: 2, subject: 'Long', body: body(60000) }); await assert.rejects(ann.call('forums.reply', { thread, body: body(60001) }), /too long/); const [p] = await posts(ann, thread); assert.equal(p.body.length, 60000); await assert.rejects(ann.call('forums.edit', { id: p.id, body: body(60001) }), /too long/);
});
