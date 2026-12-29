// What the control panel of the Windows version asks for. The window itself is a Windows program; all it knows comes from here.
import test from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import net from 'node:net'; import os from 'node:os'; import path from 'node:path';
import { atHome, backups, look, onLines, panel, rewrite, save, settings } from '../lib/panel.js';
const env = (http, ssh, telnet, daily) => ({ LONGLINE_HTTP: http, LONGLINE_SSH: ssh, LONGLINE_TELNET: telnet, LONGLINE_DAILY_BACKUP: daily }), room = t => { const d = mkdtempSync(path.join(os.tmpdir(), 'll panel ')); t.after(() => rmSync(d, { recursive: true, force: true })); return d; };
const free = () => new Promise(ok => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });

test('settings: what the file says, and what counts without a line', () => {
  assert.deepEqual(settings({}), { http: 8023, ssh: 'on', sshport: 2222, telnet: 'on', telnetport: 2323, reach: 'pc', daily: 'on' });
  assert.deepEqual(settings(env('0.0.0.0:80', '0.0.0.0:22', 'off', 'off')), { http: 80, ssh: 'on', sshport: 22, telnet: 'off', telnetport: 2323, reach: 'home', daily: 'off' });
  assert.equal(settings(env('0.0.0.0:80')).reach, 'home', 'SSH and Telnet follow the browser'); assert.equal(settings(env('192.168.1.5:80', 'off', 'off')).reach, 'own'); assert.equal(settings(env('0.0.0.0:80', '127.0.0.1:22', 'off')).reach, 'own');
});
test('settings: only the lines that change are written, and notes stay', async t => {
  const f = path.join(room(t), 'longline.conf'), text = '\ufeff# mine\r\nLONGLINE_HTTP=127.0.0.1:8023\r\n# LONGLINE_SSH=no\r\n  LONGLINE_SSH = 127.0.0.1:2222\r\nLONGLINE_DATA=D:\\board\r\n'; writeFileSync(f, text); const e = env('127.0.0.1:8023', '127.0.0.1:2222'), want = { http: '8023', ssh: '2222', telnet: '2323', reach: 'pc', daily: 'on' };
  assert.equal(await save(f, want, e), 'same'); assert.equal(readFileSync(f, 'utf8'), text);
  assert.equal(await save(f, { ...want, reach: 'home', telnet: 'off', daily: 'off' }, e), 'restart'); assert.equal(readFileSync(f, 'utf8'), '\ufeff# mine\r\nLONGLINE_HTTP=0.0.0.0:8023\r\n# LONGLINE_SSH=no\r\nLONGLINE_SSH=0.0.0.0:2222\r\nLONGLINE_DATA=D:\\board\r\nLONGLINE_TELNET=off\r\nLONGLINE_DAILY_BACKUP=off\r\n');
  assert.equal(rewrite('A=1\nLONGLINE_X=1\nLONGLINE_X=2\n', { LONGLINE_X: '3' }), 'A=1\nLONGLINE_X=3\nLONGLINE_X=2\n', 'the first line is the one that counts');
  const own = env('192.168.1.5:8023', '192.168.1.5:2222', 'off'); assert.equal(await save(f, { ...want, telnet: 'off', reach: 'own' }, own), 'same', 'an address set by hand stays');
});
test('settings: a port that cannot be used is refused, and nothing is written', async t => {
  const f = path.join(room(t), 'c'), e = env('127.0.0.1:8023', '127.0.0.1:2222', '127.0.0.1:2323'), want = { http: '8023', ssh: '2222', telnet: '2323', reach: 'pc', daily: 'on' }, s = net.createServer(); await new Promise(ok => s.listen(0, '127.0.0.1', ok)); t.after(() => s.close()); const taken = String(s.address().port), open = String(await free());
  await assert.rejects(save(f, { ...want, ssh: taken }, e), /used by another program/); await assert.rejects(save(f, { ...want, ssh: '8023' }, e), /The browser and SSH cannot have the same port/); for (const bad of ['', '0', '65536', '12x', '-1']) await assert.rejects(save(f, { ...want, http: bad }, e), /1 to 65535/); await assert.rejects(save(f, { ...want, reach: 'x' }, e), /who can reach/);
  assert.throws(() => readFileSync(f)); assert.equal(await save(f, { ...want, ssh: open }, e), 'restart'); assert.equal(readFileSync(f, 'utf8'), `LONGLINE_SSH=127.0.0.1:${open}\r\n`);
  assert.equal(await save(f, { ...want, ssh: '2323', telnet: '2222' }, e), 'restart', 'two of its own ports can change places');
});
test('backups, a file that is none, addresses at home, and who is on', async t => {
  const d = room(t), b = path.join(d, 'backups'); assert.deepEqual(backups(d, b), []); mkdirSync(b); writeFileSync(path.join(b, 'x-database-2026-12-28.tar.gz'), 'abc'); writeFileSync(path.join(b, 'note.txt'), ''); mkdirSync(path.join(b, 'folder.tar.gz'));
  const l = backups(d, b); assert.equal(l.length, 1); assert.equal(l[0].what, 'database'); assert.equal(l[0].size, 3); await assert.rejects(look(d, l[0].file), /not a Longline backup/); await assert.rejects(look(d, path.join(d, 'none')), /no such file/); await assert.rejects(look(d, b), /no such file/); await assert.rejects(panel('x', [], {}), /does not know/);
  const a = (address, internal = false, family = 'IPv4') => ({ address, internal, family }); assert.deepEqual(atHome({ Ethernet: [a('fe80::1', false, 'IPv6'), a('192.168.1.20')], 'vEthernet (WSL)': [a('172.20.0.1')], Loopback: [a('127.0.0.1', true)], 'Wi-Fi': [a('8.8.8.8')] }), ['192.168.1.20']);
  assert.equal(onLines([]), '.\r\n'); assert.equal(onLines([{ name: 'Vera\tLund', kind: 'web', where: 'Reading\r\n.', since: 5999 }]), 'Vera Lund\tBrowser\tReading .\t5\r\n.\r\n');
});
