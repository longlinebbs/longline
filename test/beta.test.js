// What the first beta for Windows brought: port 80 is asked about from outside, and the log says when the board started and stopped.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { files } from '../lib/names.js';
import { internet } from '../lib/panel.js';

const room = t => { const d = mkdtempSync(path.join(os.tmpdir(), 'll beta ')); t.after(() => rmSync(d, { recursive: true, force: true })); return d; };
test('the Internet tab: a port that was forwarded by hand is no conflict, and port 80 is told about when it is needed', async t => {
  const d = room(t), f = files(d); execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-nodes', '-keyout', f.key, '-out', f.cert, '-subj', '/CN=x', '-addext', 'subjectAltName=DNS:bbs.example.org,DNS:a.duckdns.org', '-days', '80'], { stdio: 'ignore' });
  const see = ({ name = 'bbs.example.org', port = 443, router = {}, out = {} } = {}) => { const asked = []; return internet({ env: { LONGLINE_HTTP: '0.0.0.0:8023', LONGLINE_SSH: '0.0.0.0:2222', LONGLINE_TELNET: 'off', LONGLINE_OPEN: 'on', LONGLINE_NAME: name, LONGLINE_HTTPS: String(port), LONGLINE_TLS: d }, lan: '192.168.1.10', where: async () => ['8.8.4.4'],
    open: async () => ({ way: 'upnp', gw: '192.168.1.1', wan: '8.8.4.4', ports: { [port]: '', 80: '', 2222: '', ...router } }), ask: async p => { asked.push(p); return { ip: '8.8.4.4', ports: Object.fromEntries(Object.entries(p).map(([k, x]) => [k, out[x] || 'open'])) }; } }).then(x => ({ x, asked })); };
  const { x: hand, asked } = await see({ port: 8024, router: { 80: 'taken' } }); assert.deepEqual(asked.at(-1), { http: 80 }); assert.match(hand, /Router\tPort 80 is set up by hand\n/); assert.match(hand, /Redirect to HTTPS, port 80\tReachable from the Internet\n/); assert.doesNotMatch(hand, /conflict|Port 80 is only|cannot be reached/);
  assert.match(hand, /https:\/\/bbs\.example\.org:8024\n/); assert.match(hand, /Share the whole address, with https:\/\/ and :8024/); assert.doesNotMatch((await see()).x, /Share the whole address/);
  const { x: both } = await see({ router: { 80: 'taken', 443: 'taken' }, out: { 443: 'closed' } }); assert.match(both, /The router reports a conflict on port 443\.\n/); assert.doesNotMatch(both, /443 and 80/);
  const { x: shut } = await see({ router: { 80: 'refused' }, out: { 80: 'closed' } }); assert.match(shut, /port 80\tConnection failed\n/); assert.match(shut, /renew the certificate of your own domain name\. Forward it by hand: outside port 80, TCP, to 192\.168\.1\.10/);
  const { x: duck } = await see({ name: 'a.duckdns.org', router: { 80: 'refused' }, out: { 80: 'closed' } }); assert.doesNotMatch(duck, /Let's Encrypt uses it/); assert.match(duck, /Port 80 is only for people/);
});
test('port 80 answers the check from outside, and sends everybody else on', async t => {
  const { listenPlain, setNamed } = await import('../lib/http.js'), s = listenPlain(0, '127.0.0.1'); await new Promise(r => s.once('listening', r)); t.after(() => { setNamed(null); s.close(); });
  const get = p => new Promise((ok, no) => http.get({ host: '127.0.0.1', port: s.address().port, path: p }, r => { let b = ''; r.on('data', x => { b += x; }); r.on('end', () => ok({ code: r.statusCode, to: r.headers.location, b })); }).on('error', no));
  assert.deepEqual((await get('/api/health')).b, '{"ok":true}'); assert.equal((await get('/')).code, 404); setNamed({ name: 'bbs.example.org', port: 8024, on: true }); assert.equal((await get('/x')).to, 'https://bbs.example.org:8024/x'); assert.equal((await get('/api/health')).code, 200);
  const { probe } = await import('../lib/reach.js'); assert.equal(await probe('127.0.0.1', s.address().port, 'http'), 'open');
});
test('the log says when the board started and stopped', async t => {
  const db = await import('../lib/db.js'), core = await import('../lib/core.js'), alerts = await import('../lib/alerts.js'); db.open(room(t)); core.loadConfig(); core.loadClasses(); t.after(() => db.close());
  const log = () => db.all('SELECT what FROM audit ORDER BY id').map(r => r.what).filter(w => /^The board/.test(w)); alerts.started(); alerts.stopped(); alerts.started(); alerts.started();
  assert.deepEqual(log(), [`The board started, with Longline ${core.VERSION}.`, 'The board stopped.', `The board started, with Longline ${core.VERSION}.`, `The board started again, with Longline ${core.VERSION}. It had stopped unexpectedly.`]); alerts.stopped();
});
test('the Internet tab invites nobody to an address that is not in order, and does not call failed what it could not check', async t => {
  const d = room(t), f = files(d), make = (...days) => execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-nodes', '-keyout', f.key, '-out', f.cert, '-subj', '/CN=x', '-addext', 'subjectAltName=DNS:bbs.example.org', ...days], { stdio: 'ignore' }); make('-days', '80');
  const see = ({ dns = ['8.8.4.4'], ports = {}, ask, ip = '8.8.4.4' } = {}) => internet({ env: { LONGLINE_HTTP: '0.0.0.0:8023', LONGLINE_SSH: '0.0.0.0:2222', LONGLINE_TELNET: '0.0.0.0:2323', LONGLINE_OPEN: 'on', LONGLINE_NAME: 'bbs.example.org', LONGLINE_HTTPS: '443', LONGLINE_TLS: d }, lan: '192.168.1.10', where: async () => dns,
    open: async () => ({ way: 'upnp', gw: '192.168.1.1', wan: ip, ports: { 443: '', 80: '', 2222: '', 2323: '', ...ports } }), ask: ask || (async p => ({ ip: '8.8.4.4', ports: Object.fromEntries(Object.keys(p).map(k => [k, 'open'])) })) }), off = async () => { throw new Error('off'); }, url = /https:\/\/bbs\.example\.org/;
  assert.match(await see(), /Tell people this address:\n\n {2}https:\/\/bbs\.example\.org\n/); assert.match(await see({ ask: off }), /The external check is unavailable\. You can try it yourself: .* open https:\/\/bbs\.example\.org in/);
  for (const [dns, say] of [[['8.8.8.8'], /different address than the router reports: 8\.8\.8\.8 instead of 8\.8\.4\.4\. Verify the public address/], [[], /is not known on the Internet yet\. Check its DNS record/]]) { const x = await see({ ask: off, dns }); assert.match(x, say); assert.doesNotMatch(x, url); assert.doesNotMatch(x, /Change its DNS A record/); }
  { const x = await see({ ask: off, ip: '192.168.0.2' }); assert.match(x, /does not know your public address/); assert.doesNotMatch(x, url); }
  const part = await see({ ask: async p => { if (!p.http) throw new Error('Say which ports.'); return { ip: '8.8.4.4', ports: { http: 'open' } }; } }); assert.doesNotMatch(part, /failed|\t\n|undefined/); assert.match(part, /port 443\tResponded, but HTTPS is not verified\n/); assert.match(part, /SSH, port 2222\tNot checked\n/); assert.match(part, /HTTPS, SSH and Telnet still need to be verified/); assert.doesNotMatch(part, /Tell people/);
  const single = await see({ ask: async p => { if (Object.keys(p).length > 1) throw new Error('Say which ports.'); return { ip: '8.8.4.4', ports: Object.fromEntries(Object.keys(p).map(k => [k, 'open'])) }; } }); assert.match(single, /Tell people this address/, 'one service at a time works too');
  const other = await see({ ask: async p => ({ ip: '8.8.4.4', ports: Object.fromEntries(Object.entries(p).map(([k, x]) => [k, x === 80 ? 'other' : 'open'])) }) }); assert.match(other, /port 80\tUnexpected response\n/); assert.match(other, /Port 80 responded, but Longline didn’t receive the expected reply/); assert.doesNotMatch(other, /cannot be reached|Forward it by hand/);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 100 * 864e5 }); const old = await see({ ports: { 443: '' } }); assert.match(old, /Certificate\tExpired\n/); assert.match(old, /port 443\tReachable from the Internet/); assert.match(old, /certificate has expired\. Check the Log tab/); for (const x of [old, await see({ ask: off }), await see({ ports: { 443: 'taken' }, ask: async p => ({ ip: '8.8.4.4', ports: Object.fromEntries(Object.entries(p).map(([k, y]) => [k, y === 443 ? 'closed' : 'open'])) }) })]) { assert.doesNotMatch(x, url); assert.doesNotMatch(x, /Tell people|copy the full HTTPS/); assert.match(x, /expired/i); }
});
