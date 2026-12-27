// Files over Telnet and SSH by ZMODEM. The other end is the same code, a Telnet program of our own, and lrzsz where the machine has it.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { board, sleep, until } from './helpers.js';
import { crc16, hexHeader, Reader, Stopped, Zmodem } from '../lib/term/zmodem.js';
import { Filter } from '../lib/term/telnet.js';

let b, boss, tmp; const has = c => { try { execFileSync('which', [c], { stdio: 'ignore' }); return true; } catch { return false; } };
// Everything that a line, Telnet or ZMODEM could mistake for something else.
const NASTY = Buffer.concat([Buffer.from(Array.from({ length: 65536 }, (_, i) => i % 256)), Buffer.from('@\r\0@\r\n\r\0\xff\xff\xff\x18\x18\x18\x18\x18\x18**\x18B00\x11\x13'.repeat(300), 'latin1'), crypto.randomBytes(300000)]);
const write = (n, d) => { const p = path.join(tmp, n); writeFileSync(p, d); return { name: n, path: p, size: statSync(p).size, at: 1.7e12 }; };
before(async () => { tmp = mkdtempSync(path.join(os.tmpdir(), 'll-z-')); b = await board({}, { ssh: true }); boss = await b.login('Boss', 'sysop-pass'); });
after(async () => { await b?.stop(); rmSync(tmp, { recursive: true, force: true }); });

/* ---------- the protocol by itself ---------- */
// Two ends joined by a line that can spoil bytes on the way.
function pair(spoil = x => x, escape = false) { const ends = []; const link = i => ({ write(d) { d = Buffer.from(d); setImmediate(() => { d = i ? d : spoil(d); for (let k = 0; k < d.length; k += 777) ends[1 - i].feed(d.subarray(k, k + 777)); }); }, room: () => sleep(1), escape }); ends.push(new Zmodem(link(0)), new Zmodem(link(1))); return ends; }
const keep = (got, no) => f => { const c = [], n = f.name.toString(); if (no?.(n)) return null; return { write(d) { c.push(d); }, end() { got[n] = Buffer.concat(c); } }; };
test('Headers and sums are those of the protocol', () => {
  assert.equal(crc16(Buffer.from('123456789')), 0x31c3); assert.equal(hexHeader(0).toString('latin1'), '**\x18B00000000000000\r\n\x11'); assert.match(hexHeader(1, 0x23000000).toString('latin1'), /^\*\*\x18B0100000023be50\r\n\x11$/);
  const seen = []; const r = new Reader(e => seen.push(e)); for (const c of Buffer.from('noise *' + hexHeader(9, 0x01020304).toString('latin1'), 'latin1')) r.feed(Buffer.from([c])); assert.deepEqual(seen, [{ type: 9, pos: 0x01020304, flags: 1 }]);
});
test('Files arrive whole, over a clean line and over a bad one', async () => {
  const files = [write('nasty.bin', NASTY), write('empty.txt', ''), write('skip.me', 'x'), write('last.txt', 'the end')]; let began = 0; for (const f of files) f.begin = () => { began++; };
  let n = 0; for (const [spoil, escape] of [[undefined, false], [undefined, true], [d => { for (let i = 0; i < d.length; i++) if (++n % 90001 === 0) d[i] ^= 0x21; return d; }, false]]) {
    began = 0; const got = {}, [s, r] = pair(spoil, escape), [done] = await Promise.all([s.send(files), r.receive(keep(got, x => x === 'skip.me'))]);
    assert.deepEqual(done.map(f => f.name), ['nasty.bin', 'empty.txt', 'last.txt']); assert.equal(began, 3, 'what they do not want is not begun'); assert.ok(got['nasty.bin'].equals(NASTY)); assert.equal(got['empty.txt'].length, 0); assert.equal(String(got['last.txt']), 'the end');
  }
});
test('An offer that was spoiled on the way is made again', async () => {
  const files = [write('one.txt', 'one'), write('two.txt', 'two')]; let hit = 0; const got = {}, [s, r] = pair(d => { if (d.includes('two.txt') && !hit++) d[1] ^= 0x21; return d; }), t = Date.now(), [done] = await Promise.all([s.send(files), r.receive(keep(got))]);
  assert.deepEqual([done.length, String(got['one.txt']), String(got['two.txt'])], [2, 'one', 'two']); assert.ok(hit > 1 && Date.now() - t < 40000);
});
test('Stopping, silence and orders to run something all end it', async () => {
  const f = [write('a.bin', NASTY)]; let z = new Zmodem({ write() {} }); let p = z.send(f); await sleep(20); z.feed(Buffer.from('\x18\x18\x18\x18\x18')); await assert.rejects(p, e => e instanceof Stopped && e.why === 'stopped');
  z = new Zmodem({ write() {}, typed: true }); p = z.send(f); await sleep(20); z.feed(Buffer.from('\x1b')); await assert.rejects(p, { why: 'stopped' }, 'ESC will do before it has begun');
  let sent = ''; z = new Zmodem({ write(d) { sent += d.toString('latin1'); } }); await assert.rejects(z.send(f, { wait: 200 }), { why: 'silent' }); assert.ok(sent.endsWith('\b'.repeat(10)) && sent.includes('\x18'.repeat(8)), 'the other end is told');
  z = new Zmodem({ write() {} }); p = z.receive(() => null); z.feed(hexHeader(18, 0)); await assert.rejects(p, { why: 'broken' }); z = new Zmodem({ write() {} }); p = z.receive(() => null); await sleep(10); z.stop(); await assert.rejects(p, { why: 'gone' });
});
test('lrzsz, the program most people have, agrees', { skip: !has('rz') || !has('sz') }, async () => {
  const f = write('nasty.bin', NASTY), into = path.join(tmp, 'rz'); mkdirSync(into);
  const talk = (cmd, args, cwd) => { const p = spawn(cmd, args, { cwd, stdio: ['pipe', 'pipe', 'ignore'] }); p.stdin.on('error', () => {}); const z = new Zmodem({ write: d => p.stdin.write(d), async room() { while (p.stdin.writableLength > 1e5) await sleep(1); } }); p.stdout.on('data', d => z.feed(d)); return z; };
  assert.equal((await talk('rz', ['-b'], into).send([f, write('two.txt', 'two')])).length, 2); assert.ok(readFileSync(path.join(into, 'nasty.bin')).equals(NASTY)); assert.equal(readFileSync(path.join(into, 'two.txt'), 'utf8'), 'two');
  for (const how of [[], ['-8'], ['-e']]) { const got = {}; await talk('sz', ['-b', ...how, 'nasty.bin', 'two.txt'], tmp).receive(keep(got)); assert.ok(got['nasty.bin'].equals(NASTY), how.join()); assert.equal(String(got['two.txt']), 'two'); }
});

/* ---------- on a board ---------- */
// Gives the connection of a test's Telnet session to ZMODEM. `binary` says whether the program agrees to send bytes as they are; one that does not puts a zero after each carriage return.
async function over(t, binary, fn) {
  if (binary !== t.bin) { t.bin = binary; t.s.write(Buffer.from([255, binary ? 251 : 252, 0])); await sleep(50); }
  const out = d => { const o = []; for (const c of d) { o.push(c); if (c === 255) o.push(255); if (c === 13 && !binary) o.push(0); } return Buffer.from(o); }, f = new Filter(() => {}); f.exact = true; f.binary = true;
  const z = new Zmodem({ write: d => t.s.write(out(d)), async room() { while (t.s.writableLength > 1e5) await sleep(1); } }), hear = d => z.feed(f.feed(d)); z.feed(f.feed(t.raw)); t.s.on('data', hear); try { return await fn(z); } finally { t.s.off('data', hear); }
}
let lib; const inLib = async (t, name = 'Bay') => { await t.type('L', 'Library number'); const n = t.text.match(new RegExp(`(\\d+) ${name}`))[1]; await t.type(n, 'to leave:'); };
test('A member gets files in the terminal, and pays once', async () => {
  await boss.call('admin.save', { e: 'libs', row: { name: 'Bay', descr: 'Files', reward: 0, approve: 0 } }); lib = (await boss.call('libs.list')).find(x => x.name === 'Bay').id;
  for (const [n, d, cost] of [['nasty.bin', NASTY, 0], ['paid.txt', 'worth it', 5], ['Grüße.txt', 'hello', 0]]) await boss.call('libs.add', { lib, upload: await boss.upload(n, d), descr: 'A file', cost });
  const ann = await b.join('Ann'), rows = (await ann.call('libs.files', { lib })).rows, at = n => rows.findIndex(f => f.name === n) + 1, had = (await ann.call('account.get')).credits;
  for (const binary of [true, false]) {
    const t = await b.telnet('Ann', 'caller-pass', { utf8: binary }); await inLib(t); await t.type(String(at('nasty.bin')), 'go back:'); assert.match(t.text, /Download with ZMODEM, Link for a browser/); t.clear(); t.s.write('D'); await t.expect('Ctrl-X'); const got = {};
    await over(t, binary, z => z.receive(keep(got))); assert.ok(got['nasty.bin']?.equals(NASTY)); await t.expect('nasty.bin went over'); await t.expect('to leave:');
    // several at once, and what is owed is said first
    await t.type(`${at('paid.txt')} ${at('Grüße.txt')}`, '(Y/N)'); if (binary) assert.match(t.text, /Get 2 files, .* for 5 credits/); else assert.doesNotMatch(t.text, /credits/, 'it is paid for'); t.clear(); t.s.write('Y'); await t.expect('Ctrl-X'); const two = []; await over(t, binary, z => z.receive(f => { two.push(f.name.toString(binary ? 'utf8' : 'latin1')); return { write() {}, end() {} }; }));
    assert.deepEqual(two, ['paid.txt', binary ? 'Grüße.txt' : 'Gr\x81\xe1e.txt']); await t.expect('2 files went over'); await t.type('X', 'Library number'); t.s.end();
  }
  assert.equal(had - (await ann.call('account.get')).credits, 5); assert.equal((await ann.call('libs.files', { lib })).rows.find(f => f.name === 'nasty.bin').downloads, 1); ann.close();
});
test('A file somebody cannot pay for does not go', async () => {
  await boss.call('libs.add', { lib, upload: await boss.upload('dear.txt', 'dear'), descr: 'Dear', cost: 100000 }); await b.join('Pat'); const t = await b.telnet('Pat', 'caller-pass'); await inLib(t); await t.type('1', 'go back:'); assert.match(t.text, /dear\.txt/); t.clear(); t.s.write('D'); await t.expect('(Y/N)'); t.clear(); t.s.write('Y'); await t.expect('Ctrl-X');
  const got = {}; await assert.rejects(over(t, true, z => z.receive(keep(got))), { why: 'stopped' }); await t.expect('costs 100000 credits'); assert.deepEqual(got, {}); await t.expect('to leave:'); t.s.end();
});
test('A member sends files, and they land in the library', async () => {
  const diz = 'NASTY 2.0\nAll the bytes there are.'; for (const binary of [true, false]) {
    const who = binary ? 'Una' : 'Ned', u = await b.join(who), t = await b.telnet(who, 'caller-pass'); await inLib(t); assert.match(t.text, /Upload/); await t.type('U', 'Ctrl-X'); const data = Buffer.concat([NASTY, Buffer.from(who)]);
    const done = await over(t, binary, z => z.send([write(`${who}.bin`, data), write(`${who}.txt`, diz + who)])); assert.equal(done.length, 2); await t.expect(`${who}.bin, `); await t.expect('leave the file out:'); await t.type('What it is.', `${who}.txt, `); await t.expect('leave the file out:'); await t.type('/a', 'Left out.'); await t.expect('to leave:');
    if (binary) { await t.type('U', 'Ctrl-X'); await over(t, binary, z => z.send([write('again.bin', data)])); await t.expect('already has that exact file.'); await t.expect('to leave:'); }
    const f = (await u.call('libs.files', { lib })).rows.find(x => x.name === `${who}.bin`); assert.equal(f.descr, 'What it is.'); assert.equal(f.who, who); assert.equal(f.sha, crypto.createHash('sha256').update(data).digest('hex')); assert.ok(!(await u.call('libs.files', { lib })).rows.some(x => x.name === `${who}.txt`)); t.s.end(); u.close();
  }
});
test('What is too big is passed over, and the next one is taken', async () => {
  await boss.call('admin.module.save', { id: 'libs', values: { max_mb: 1 } }); const t = await b.telnet('Una', 'caller-pass'); await inLib(t); await t.type('U', 'Ctrl-X'); const done = await over(t, true, z => z.send([write('big.bin', Buffer.alloc(1100000)), write('none.txt', ''), write('small.txt', 'small')])); assert.deepEqual(done.map(f => f.name), ['small.txt']); await t.expect('big.bin: Files can be up to 1 MB.'); await t.expect('none.txt: That file is empty.'); await t.expect('small.txt, '); await t.expect('leave the file out:'); await t.type('Small.', 'It is in Bay'); await boss.call('admin.module.save', { id: 'libs', values: { max_mb: 250 } }); t.s.end();
});
test('Stopping halfway leaves nothing behind, and the board goes on', async () => {
  const t = await b.telnet('Una', 'caller-pass'); await inLib(t); await t.type('U', 'Ctrl-X'); await over(t, true, async z => { const p = z.send([write('half.bin', Buffer.alloc(3e6, 7))]); p.catch(() => {}); await sleep(5); t.s.write('\x18'.repeat(8)); z.stop('stopped'); await p.catch(() => {}); });
  await t.expect('to leave:', 8000); await t.type('X', 'Library number'); t.s.end(); const v = await b.telnet('Una', 'caller-pass'); await inLib(v); await v.type('1', 'go back:'); v.clear(); v.s.write('D'); await v.expect('Ctrl-X'); await sleep(100); v.s.write('\x18'.repeat(5)); await v.expect('It was stopped.'); await v.expect('to leave:'); v.s.destroy(); await sleep(200); assert.doesNotMatch(b.log, /Error|session:/);
});
test('Somebody who disconnects in the middle ends it, and a notice waits until it is over', async () => {
  let t = await b.telnet('Una', 'caller-pass'); await inLib(t); await t.type('U', 'Ctrl-X'); t.s.destroy(); await until(async () => !(await boss.call('admin.lines')).some(x => x.name === 'Una'), 'Una to be gone').catch(() => {});
  t = await b.telnet('Una', 'caller-pass'); await inLib(t); await t.type('1', 'go back:'); t.clear(); t.s.write('D'); await t.expect('Ctrl-X'); await boss.call('admin.announce', { text: 'Dinner is ready' }); await sleep(100); assert.ok(!t.text.includes('Dinner')); await over(t, true, z => z.receive(keep({}))); await t.expect('Dinner is ready'); t.s.end();
});
test('Without the setting, or in a browser, there is only the link', async () => {
  await boss.call('admin.module.save', { id: 'libs', values: { zmodem: false } }); const t = await b.telnet('Una', 'caller-pass'); await inLib(t); assert.doesNotMatch(t.text, /Upload/); await t.type('1', 'Make a download link?'); t.s.write('N'); await t.expect('to leave:'); await boss.call('admin.module.save', { id: 'libs', values: { zmodem: true } }); t.s.end();
});
test('Over SSH too, with the machine’s own ssh', { skip: !has('ssh') }, async () => {
  const p = spawn('ssh', ['-tt', '-e', 'none', '-p', String(b.sshPort), '-o', 'StrictHostKeyChecking=no', '-o', 'UserKnownHostsFile=/dev/null', '-o', 'LogLevel=ERROR', 'x@127.0.0.1'], { stdio: ['pipe', 'pipe', 'ignore'] }); let text = '', z = null; p.stdout.on('data', d => { if (z) z.feed(d); text += d.toString('latin1').replace(/\x1b\[[\d;?]*[A-Za-z]/g, ''); if (text.includes('\x1b')) text = text.replace(/\x1b\[[\d;?]*[A-Za-z]/g, ''); });
  const want = async (s, send) => { await until(() => { if (/Press a key \]$/.test(text)) { text = ''; p.stdin.write(' '); } return text.includes(s); }, `${s}\n${text.slice(-500)}`, 8000); text = text.slice(text.indexOf(s) + s.length); if (send) p.stdin.write(send); }; await sleep(600); p.stdin.write('\x1b[1;2R');
  await want('Your username', 'Una\r'); await want('Password', 'caller-pass\r'); await want('Main menu>', 'L\r'); await until(() => /(\d+) Bay/.test(text) && text.includes('to leave'), 'libraries'); const n = text.match(/(\d+) Bay/)[1]; text = ''; p.stdin.write(n + '\r'); await until(() => text.includes('to leave:'), 'files'); const k = text.match(/(\d+) nasty\.bin/)[1]; text = ''; p.stdin.write(k + '\r'); await want('go back:', 'D'); await want('Ctrl-X');
  const got = {}; z = new Zmodem({ write: d => p.stdin.write(d) }); await z.receive(keep(got)); assert.ok(got['nasty.bin'].equals(NASTY)); z = null; await want('went over'); await want('to leave:', 'U\r'); await want('Ctrl-X'); z = new Zmodem({ write: d => p.stdin.write(d), async room() { while (p.stdin.writableLength > 1e5) await sleep(1); } }); const d = Buffer.concat([NASTY, Buffer.from('ssh')]); assert.equal((await z.send([write('byssh.bin', d)])).length, 1); z = null; await want('leave the file out:', 'By SSH.\r'); await want('It is in Bay'); p.kill();
});
