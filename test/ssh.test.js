// SSH, tried with a small client of its own, with the machine's own ssh if it has one, and with rubbish.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import net from 'node:net';
import { statSync } from 'node:fs';
import path from 'node:path';
import { board, sleep, until } from './helpers.js';
let b, n = 1; before(async () => { b = await board({}, { ssh: true }); }); after(() => b.stop());
const u32 = v => { const x = Buffer.alloc(4); x.writeUInt32BE(v >>> 0); return x; }, str = s => { s = Buffer.from(s); return Buffer.concat([u32(s.length), s]); }, mp = z => { let i = 0; while (!z[i]) i++; z = z.subarray(i); return str(z[0] & 128 ? Buffer.concat([Buffer.from([0]), z]) : z); }, by = (...x) => Buffer.from(x);
const dial = () => net.connect({ port: b.sshPort, host: '127.0.0.1', localAddress: `127.0.2.${n++}` }); // a fresh address each time, or the board would think it was being pestered
// Just enough of a client: curve25519, aes256-gcm, ed25519.
async function client({ strict = true } = {}) {
  const s = dial(), c = { s, got: [], screen: '', closed: false }; let buf = Buffer.alloc(0), enc = null, dec = null, version = null; s.on('error', () => {}); s.on('close', () => { c.closed = true; });
  const crypt = (k, iv) => { iv = Buffer.from(iv); return { k, iv, bump() { for (let i = 11; i >= 4; i--) if (++iv[i] & 255) break; } }; };
  c.raw = p => { const bl = enc ? 16 : 8; let pad = bl - ((enc ? 1 : 5) + p.length) % bl; if (pad < 4) pad += bl; const body = Buffer.concat([by(pad), p, Buffer.alloc(pad)]), len = u32(body.length); if (!enc) return s.write(Buffer.concat([len, body])); const x = crypto.createCipheriv('aes-256-gcm', enc.k, enc.iv); x.setAAD(len); s.write(Buffer.concat([len, x.update(body), x.final(), x.getAuthTag()])); enc.bump(); };
  s.on('data', d => { buf = Buffer.concat([buf, d]); if (!version) { const i = buf.indexOf('\n'); if (i < 0) return; version = buf.subarray(0, i - 1).toString(); buf = buf.subarray(i + 1); }
    for (;;) { if (buf.length < 4) return; const l = buf.readUInt32BE(), t = dec ? 16 : 0; if (buf.length < 4 + l + t) return; let p = buf.subarray(4, 4 + l); if (dec) { const x = crypto.createDecipheriv('aes-256-gcm', dec.k, dec.iv); x.setAAD(buf.subarray(0, 4)); x.setAuthTag(buf.subarray(4 + l, 4 + l + 16)); p = Buffer.concat([x.update(p), x.final()]); dec.bump(); } buf = buf.subarray(4 + l + t); p = Buffer.from(p.subarray(1, p.length - p[0])); if (p[0] === 94) { c.screen += p.subarray(9).toString(); c.raw(Buffer.concat([by(93), u32(0), u32(p.length)])); } if (p[0] === 21 && c.ready) dec = c.ready; c.got.push(p); } });
  c.want = async type => { await until(() => c.got.some(p => p[0] === type) || c.closed, `message ${type}`); const i = c.got.findIndex(p => p[0] === type); assert.ok(i >= 0, `closed while waiting for ${type}`); return c.got.splice(i, 1)[0]; };
  c.kex = async () => {
    const me = 'SSH-2.0-test'; s.write(me + '\r\n'); const theirs = await c.want(20), mine = Buffer.concat([by(20), crypto.randomBytes(16), ...[strict ? 'curve25519-sha256,kex-strict-c-v00@openssh.com' : 'curve25519-sha256', 'ssh-ed25519', 'aes256-gcm@openssh.com', 'aes256-gcm@openssh.com', '', '', 'none', 'none', '', ''].map(str), by(0), u32(0)]); c.raw(mine);
    const k = crypto.generateKeyPairSync('x25519'), q = k.publicKey.export({ type: 'spki', format: 'der' }).subarray(-32); c.raw(Buffer.concat([by(30), str(q)])); const r = await c.want(31); let i = 1; const part = () => { const l = r.readUInt32BE(i); i += 4 + l; return r.subarray(i - l, i); }, blob = part(), f = part(), sig = part();
    const der = (h, x) => crypto.createPublicKey({ key: Buffer.concat([Buffer.from(h, 'hex'), x]), format: 'der', type: 'spki' }), z = crypto.diffieHellman({ privateKey: k.privateKey, publicKey: der('302a300506032b656e032100', f) }), K = mp(z), H = crypto.createHash('sha256').update(Buffer.concat([str(me), str(version), str(mine), str(theirs), str(blob), str(q), str(f), K])).digest();
    assert.ok(crypto.verify(null, H, der('302a300506032b6570032100', blob.subarray(-32)), sig.subarray(-64)), 'the board proves who it is'); c.blob = blob; const d = (l, len) => crypto.createHash('sha256').update(K).update(H).update(l).update(H).digest().subarray(0, len); c.ready = crypt(d('D', 32), d('B', 12)); if (c.got.some(p => p[0] === 21)) { dec = c.ready; } c.raw(by(21)); enc = crypt(d('C', 32), d('A', 12)); await c.want(21); return c;
  };
  c.shell = async () => { c.raw(Buffer.concat([by(5), str('ssh-userauth')])); await c.want(6); c.raw(Buffer.concat([by(50), str('me'), str('ssh-connection'), str('none')])); await c.want(52); c.raw(Buffer.concat([by(90), str('session'), u32(0), u32(1 << 20), u32(32768)])); await c.want(91); c.raw(Buffer.concat([by(98), u32(0), str('pty-req'), by(1), str('xterm'), u32(90), u32(30), u32(0), u32(0), str('')])); await c.want(99); c.raw(Buffer.concat([by(98), u32(0), str('shell'), by(1)])); await c.want(99); await until(() => c.screen.includes('\x1b[6n'), 'the cursor question'); c.type('\x1b[1;2R'); await c.see('Your username'); return c; };
  c.type = t => c.raw(Buffer.concat([by(94), u32(0), str(t)])); c.see = (t, ms) => until(() => c.screen.replace(/\x1b\[[\d;?]*[A-Za-z]/g, '').includes(t), t, ms); return c;
}
const alive = async () => { const c = await (await (await client()).kex()).shell(); c.s.destroy(); };

test('a member signs in, talks to the board and leaves', async () => {
  const c = await (await (await client()).kex()).shell(); c.type('Boss\r'); await c.see('Password'); c.screen = ''; c.type('sysop-pass\r'); await c.see('Press a key'); assert.doesNotMatch(c.screen, /sysop-pass/); c.type(' '); await c.see('Main menu>'); const web = await b.login('Boss', 'sysop-pass'); assert.ok((await web.call('admin.lines')).some(l => l.kind === 'ssh' && l.name === 'Boss')); web.close();
  c.screen = ''; c.type('x\r'); await c.see('Log off now'); c.type('y'); await until(() => c.closed, 'the goodbye', 8000); assert.ok(c.got.some(p => p[0] === 98 && p.includes('exit-status')) && c.got.some(p => p[0] === 97)); for (const k of ['ed25519', 'ecdsa', 'rsa']) assert.equal(statSync(path.join(b.dir, 'ssh', `host_${k}.pem`)).mode & 0o777, 0o600);
});
test('there is nothing behind it but the board', async () => {
  const c = await (await client()).kex(), open = kind => c.raw(Buffer.concat([by(90), str(kind), u32(7), u32(1000), u32(1000), str('127.0.0.1'), u32(22), str('x'), u32(1)])); c.raw(Buffer.concat([by(5), str('ssh-userauth')])); await c.want(6); c.raw(Buffer.concat([by(50), str('me'), str('ssh-connection'), str('password'), by(0), str('anything')])); await c.want(52);
  for (const k of ['direct-tcpip', 'x11', 'direct-streamlocal@openssh.com', 'tun@openssh.com']) { open(k); await c.want(92); } c.raw(Buffer.concat([by(80), str('tcpip-forward'), by(1), str(''), u32(0)])); await c.want(82); open('session'); await c.want(91); open('session'); await c.want(92); for (const k of ['exec', 'subsystem', 'env', 'x11-req', 'auth-agent-req@openssh.com']) { c.raw(Buffer.concat([by(98), u32(0), str(k), by(1), str('sftp')])); await c.want(100); } c.s.destroy();
});
test('nothing gets in before the keys are agreed, or before the rest is in order', async () => {
  for (const [why, p] of [['no keys yet', Buffer.concat([by(50), str('a'), str('ssh-connection'), str('none')])], ['a stray message', Buffer.concat([by(2), str('x')])], ['a key exchange nobody agreed', Buffer.concat([by(30), str(Buffer.alloc(32))])], ['new keys out of turn', by(21)]]) { const c = await client(); c.s.write('SSH-2.0-test\r\n'); await c.want(20); c.raw(Buffer.concat([by(20), Buffer.alloc(16), ...['curve25519-sha256,kex-strict-c-v00@openssh.com', 'ssh-ed25519', 'aes256-gcm@openssh.com', 'aes256-gcm@openssh.com', '', '', 'none', 'none', '', ''].map(str), by(0), u32(0)])); c.raw(p); await until(() => c.closed, why); }
  const c = await (await client()).kex(); c.raw(Buffer.concat([by(90), str('session'), u32(0), u32(1000), u32(1000)])); await until(() => c.closed, 'no sign of who is asking');
  const d = await (await client()).kex(); d.s.write(crypto.randomBytes(200)); await until(() => d.closed, 'a forged packet'); await alive();
});
test('rubbish never stops the board', async () => {
  const junk = [Buffer.alloc(0), Buffer.from('GET / HTTP/1.1\r\n\r\n'), Buffer.from('SSH-1.5-old\r\n'), Buffer.alloc(5000, 65), Buffer.from('SSH-2.0-x\r\n\xff\xff\xff\xff', 'latin1'), Buffer.concat([Buffer.from('SSH-2.0-x\r\n'), u32(12), by(11), Buffer.alloc(11)]), Buffer.concat([Buffer.from('SSH-2.0-x\r\n'), u32(12), by(4, 20), Buffer.alloc(10)]), Buffer.concat([Buffer.from('SSH-2.0-x\r\n'), crypto.randomBytes(3000)])];
  for (const j of junk) { const s = dial(); s.on('error', () => {}); await new Promise(r => s.on('connect', r)); s.write(j); await sleep(15); s.destroy(); }
  for (let i = 0; i < 60; i++) { const c = await (await client()).kex(); c.raw(Buffer.concat([by(5), str('ssh-userauth')])); c.raw(Buffer.concat([by(50), str('me'), str('ssh-connection'), str('none')])); c.raw(Buffer.concat([by(90), str('session'), u32(0), u32(1000), u32(1000)])); for (let k = 0; k < 12; k++) c.raw(Buffer.concat([by([80, 90, 93, 94, 95, 96, 98, 99, 20, 30, 192, 5][crypto.randomInt(12)]), crypto.randomInt(2) ? u32(0) : Buffer.alloc(0), crypto.randomBytes(crypto.randomInt(60))])); await sleep(5); c.s.destroy(); }
  await alive(); assert.doesNotMatch(b.log, /Error|uncaught|unhandled|at .*\.js:\d+/);
});
test('one address cannot open connection after connection', async () => {
  const from = () => new Promise(ok => { const s = net.connect({ port: b.sshPort, host: '127.0.0.1', localAddress: '127.0.3.9' }); let t = ''; s.on('data', d => { t += d; }); s.on('error', () => {}); s.on('close', () => ok(t)); setTimeout(() => s.destroy(), 120); }); const r = []; for (let i = 0; i < 25; i++) r.push(await from()); assert.ok(r[0].startsWith('SSH-2.0-')); assert.equal(r.at(-1), '');
});
test('when another program has the SSH port, the board runs without it and says so', async () => {
  const held = net.createServer().listen(0, '127.0.0.1'); await new Promise(r => held.once('listening', r)); const c = await board({}, { ssh: true, sshAt: held.address().port });
  try { assert.match(c.log, /SSH: off, because port \d+ is already in use\. Everything else is running\./); const boss = await c.login('Boss', 'sysop-pass'), list = await boss.call('admin.check', {}), x = list.find(i => /^SSH is off, because port/.test(i.what)); assert.equal(x?.level, 'bad', JSON.stringify(list)); assert.match(x.fix, /LONGLINE_SSH=127\.0\.0\.1:\d+/); assert.ok(!list.some(i => i.what === 'SSH is off.')); const t = await c.telnet('Boss', 'sysop-pass'); t.s.destroy(); boss.close(); }
  finally { await c.stop(); held.close(); }
});
