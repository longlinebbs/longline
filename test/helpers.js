// Starts a real board on spare ports and talks to it the way callers do.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
export const BIN = process.env.LONGLINE_TEST_BIN || path.join(import.meta.dirname, '..', 'bin', 'longline');
// Ports below the range Linux hands to ordinary connections, so nothing can take one between choosing it and using it.
// fetch refuses port 10080.
const free = async () => { for (;;) { const p = 10000 + Math.floor(Math.random() * 22000); if (p === 10080) continue; if (await new Promise(ok => { const s = net.createServer().once('error', () => ok(false)).listen(p, '127.0.0.1', () => s.close(() => ok(true))); })) return p; } };
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function until(fn, what = 'condition', ms = 5000) { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error('Timed out waiting for ' + what); await sleep(25); } }
export async function board(config = {}, { ssh = false, sshAt, dir: at } = {}) {
  const dir = at ?? mkdtempSync(path.join(os.tmpdir(), 'll-test-')), [http, telnet, smtp, sshPort] = [await free(), await free(), await free(), sshAt ?? await free()], env = { ...process.env, LONGLINE_DATA: dir, LONGLINE_PASSWORD: 'sysop-pass' };
  execFileSync(BIN, ['setup', 'Boss'], { env }); for (const [k, v] of Object.entries(config)) execFileSync(BIN, ['config', k, String(v)], { env });
  const go = () => { const p = spawn(BIN, ['start', '--http', `127.0.0.1:${http}`, '--telnet', `127.0.0.1:${telnet}`, '--smtp', `127.0.0.1:${smtp}`, '--ssh', ssh ? `127.0.0.1:${sshPort}` : 'off'], { env }); p.stdout.on('data', d => { log += d; }); p.stderr.on('data', d => { log += d; }); return p; }; let log = '', p = go();
  const url = `http://127.0.0.1:${http}`; const up = () => until(() => { if (p.exitCode !== null) throw new Error(`The board stopped at once: ${log.trim()}`); return fetch(url + '/api/health').then(r => r.ok, () => false); }, 'the board to start').catch(e => { p.kill(); throw new Error(`${e.message}\nIt said: ${log.trim()}`); }); await up();
  const b = { dir, url, http, sshPort, telnetPort: telnet, smtp, env, get log() { return log; }, async halt() { p.kill('SIGTERM'); await new Promise(r => p.exitCode === null ? p.on('exit', r) : r()); }, async restart(down) { if (!down) await b.halt(); p = go(); await up(); }, async stop() { p.kill('SIGTERM'); await new Promise(r => p.exitCode === null ? p.on('exit', r) : r()); rmSync(dir, { recursive: true, force: true }); } };
  b.post = async (u, d, cookie, h = {}) => { const r = await fetch(url + u, { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...h }, body: JSON.stringify(d) }); return { status: r.status, body: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0], set: r.headers.get('set-cookie') }; };
  b.join = async (name, pass = 'caller-pass') => { const r = await b.post('/api/signup', { name, pass }); if (r.status !== 200) throw new Error(r.body.error); return b.dial(r.cookie); };
  b.login = async (name, pass) => { const r = await b.post('/api/login', { name, pass }); if (r.status !== 200) throw new Error(r.body.error); return b.dial(r.cookie); };
  b.dial = cookie => new Promise((ok, no) => {
    const ws = new WebSocket(url.replace('http', 'ws') + '/ws', { headers: { cookie, origin: url } }); const w = new Map(), events = []; let n = 0; const c = { ws, cookie, events, call: (m, a) => new Promise((y, x) => { const id = ++n; w.set(id, [y, x]); ws.send(JSON.stringify({ id, m, a })); }), saw: (ev, f = () => true) => until(() => events.find(e => e.ev === ev && f(e.d)), `event ${ev}`).then(e => e.d), close: () => ws.close() };
    c.upload = async (name, data) => { const r = await fetch(`${url}/api/upload?name=${encodeURIComponent(name)}`, { method: 'POST', headers: { cookie }, body: data }); const d = await r.json(); if (!r.ok) throw new Error(d.error); return d.id; }; c.get = (u, h = {}) => fetch(url + u, { headers: { cookie, ...h } });
    ws.onmessage = e => { const d = JSON.parse(e.data); if (d.p) { if (d.s) events.push({ ev: 'step', d }); } else if (d.id) { const [y, x] = w.get(d.id); d.e ? x(Object.assign(new Error(d.e), { code: d.code })) : y(d.r); } else { events.push(d); if (d.ev === 'hello') ok(c); } }; ws.onerror = () => no(new Error('refused'));
  });
  b.telnet = async (name, pass, { utf8 = true } = {}) => {
    const s = net.connect(telnet, '127.0.0.1'); let buf = Buffer.alloc(0); s.on('data', d => { buf = Buffer.concat([buf, d]); }); s.on('error', () => {}); const t = { s, get raw() { return buf; }, get text() { return buf.toString(utf8 ? 'utf8' : 'latin1').replace(/\x1b\[[\d;?]*[A-Za-z]/g, ''); }, clear() { buf = Buffer.alloc(0); t.went = 0; }, send(x) { s.write(x); }, async expect(x, ms) { try { await until(() => { if (t.text.includes(x)) return true; if (/▀{60}\s*\[ Press a key \]$/.test(t.text)) { t.clear(); s.write(' '); } if (t.text.endsWith('Q: stop ]') && t.went !== buf.length) { t.went = buf.length; s.write('C'); } return false; }, JSON.stringify(x), ms); } catch (e) { e.message += '\nScreen was:\n' + t.text.slice(-1500); throw e; } }, async type(x, want) { t.clear(); s.write(x + '\r\n'); if (want) await t.expect(want); } };
    await until(() => buf.includes('[6n'), 'the cursor question'); s.write(utf8 ? '\x1b[1;2R' : '\x1b[1;4R'); await t.expect('Your username'); if (name) { await t.type(name, 'Password'); t.clear(); s.write(pass + '\r\n'); await until(() => /Press a key|Main menu>/.test(t.text), 'the menu'); if (t.text.includes('Press a key')) s.write(' '); await t.expect('Main menu>'); } return t;
  };
  return b;
}
