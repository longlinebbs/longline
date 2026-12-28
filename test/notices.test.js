// E-mail, lost passwords and notices, with a pretend mail service and a pretend phone.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import tls from 'node:tls';
import { readFileSync } from 'node:fs';
import { board, sleep, until } from './helpers.js';
import { checkSub, newKeys, pass, seal } from '../lib/push.js';
import { isAddress, letter, sendMail, word } from '../lib/smtp.js';
const here = import.meta.dirname, cert = readFileSync(path.join(here, 'fake/cert.pem')), key = readFileSync(path.join(here, 'fake/key.pem'));

// A mail service on this machine. mode: 'starttls', 'tls' or 'plain'.
async function service({ mode = 'starttls', user = 'bbs@example.com', pw = 'let me in', refuse = '' } = {}) {
  const got = [], seen = []; const talk = (s, safe) => {
    let buf = '', data = null, who = null, rcpt = ''; const say = t => s.write(t + '\r\n'); s.on('error', () => {});
    const on = d => { buf += d; for (let i; (i = buf.indexOf('\r\n')) >= 0;) { const ln = buf.slice(0, i); buf = buf.slice(i + 2);
      if (data !== null) { if (ln === '.') { got.push({ to: rcpt, raw: data, who, safe }); data = null; say('250 taken'); } else data += ln.replace(/^\.\./, '.') + '\r\n'; continue; } seen.push(ln); const up = ln.toUpperCase();
      if (up.startsWith('EHLO')) say(`250-hello\r\n${!safe && mode === 'starttls' ? '250-STARTTLS\r\n' : ''}${safe || mode === 'plain' ? '250-AUTH LOGIN PLAIN\r\n' : ''}250 SIZE 1000000`);
      else if (up === 'STARTTLS') { say('220 go'); s.removeListener('data', on); buf = ''; return talk(new tls.TLSSocket(s, { isServer: true, cert, key }), true); }
      else if (up.startsWith('AUTH PLAIN ')) { const [, u, p] = Buffer.from(ln.slice(11), 'base64').toString().split('\0'); if (u === user && p === pw) { who = u; say('235 welcome'); } else say('535 5.7.8 Username and Password not accepted'); }
      else if (up.startsWith('MAIL')) say(who || mode === 'plain' ? '250 ok' : '530 sign in first'); else if (up.startsWith('RCPT')) { rcpt = ln.match(/<(.*)>/)[1]; say(refuse && rcpt.includes(refuse) ? '550 no such person' : '250 ok'); } else if (up === 'DATA') { data = ''; say('354 go on'); } else if (up === 'QUIT') { say('221 bye'); s.end(); } else say('500 what?'); } };
    s.on('data', on); if (!safe || mode === 'tls') say('220 pretend mail'); };
  const srv = mode === 'tls' ? tls.createServer({ cert, key }, s => talk(s, true)) : net.createServer(s => talk(s, false)); await new Promise(ok => srv.listen(0, 'localhost', ok)); const text = m => Buffer.from(m.raw.split('\r\n\r\n').slice(1).join(''), 'base64').toString();
  return { port: srv.address().port, got, seen, text, close: () => srv.close(), async next(n, ms) { await until(() => got.length >= n, `letter ${n}`, ms); const m = got[n - 1]; return { ...m, text: text(m), subject: m.raw.match(/^Subject: (.*(?:\r\n .*)*)/m)[1] }; } };
}
// Opens a sealed notice the way a browser does.
const b = s => Buffer.from(s, 'base64url'), hk = (k, s, i, n) => Buffer.from(crypto.hkdfSync('sha256', k, s, i, n));
function phone() { const k = crypto.createECDH('prime256v1'); k.generateKeys(); const auth = crypto.randomBytes(16); return { sub: { keys: { p256dh: k.getPublicKey('base64url'), auth: auth.toString('base64url') } }, open(x) { const salt = x.subarray(0, 16), from = x.subarray(21, 86), ikm = hk(k.computeSecret(from), auth, Buffer.concat([Buffer.from('WebPush: info\0'), k.getPublicKey(), from]), 32), d = crypto.createDecipheriv('aes-128-gcm', hk(ikm, salt, 'Content-Encoding: aes128gcm\0', 16), hk(ikm, salt, 'Content-Encoding: nonce\0', 12)); d.setAuthTag(x.subarray(-16)); const t = Buffer.concat([d.update(x.subarray(86, -16)), d.final()]); assert.equal(t.at(-1), 2); return JSON.parse(t.subarray(0, -1)); } }; }

test('a notice is sealed exactly as the published example says', () => {
  const sub = { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' };
  assert.equal(seal(sub, 'When I grow up, I want to be a watermelon', { priv: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', salt: 'DGv6ra1nlYgDCS1FRnbzlw' }).toString('base64url'), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
  const k = newKeys(), [, t, pub] = pass(k, 'https://fcm.googleapis.com', 'https://board.test').match(/^vapid t=(\S+), k=(\S+)$/), [h, p, s] = t.split('.'), raw = b(pub), pk = crypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') } });
  assert.ok(crypto.verify('sha256', Buffer.from(`${h}.${p}`), { key: pk, dsaEncoding: 'ieee-p1363' }, b(s))); assert.equal(JSON.parse(b(p)).aud, 'https://fcm.googleapis.com');
  const { keys } = phone().sub; for (const e of ['https://127.0.0.1/x', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.test/x', 'https://fcm.googleapis.com:8080/x', 'https://a@fcm.googleapis.com/x', 'https://evilpush.apple.com/x', 'nonsense']) assert.throws(() => checkSub({ endpoint: e, keys }), /does not know/, e);
  for (const e of ['https://fcm.googleapis.com/fcm/send/a:b', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://web.push.apple.com/x', 'https://wns2-by3p.notify.windows.com/w/?token=x']) assert.ok(checkSub({ endpoint: e, keys }).endpoint);
  assert.throws(() => checkSub({ endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString('base64url'), auth: keys.auth } }), /keys/);
});

test('letters go out encrypted, or not at all', async () => {
  for (const a of ['a@b.co', 'first.last+tag@mail.example.org']) assert.ok(isAddress(a), a); for (const a of ['a@b', 'a b@c.de', 'a@b.co\r\nRCPT TO:<x@y.zz>', '<a@b.co>', 'a@b.co,c@d.ee', '.a@b.co', 'a..b@c.de', 'a@-b.co', '']) assert.ok(!isAddress(a), a);
  assert.ok(!/\n(?! )/.test(word('Grüße\r\nBcc: x@y.zz ' + 'ü'.repeat(80)))); assert.ok(!letter({ from: 'a@b.co', name: 'x\r\nBcc: y', to: 'c@d.ee', subject: 'hi\nBcc: z', body: '.\nx' }).match(/^Bcc/m));
  const m = { from: 'bbs@example.com', name: 'Café “BBS”', to: 'vera@example.org', subject: 'Größe', body: 'One\n.\nTwo' }, a = { host: 'localhost', user: 'bbs@example.com', pass: 'let me in', ca: cert };
  const s = await service(), t = await service({ mode: 'plain' });
  await sendMail({ ...a, port: s.port }, m); assert.equal(s.got[0].safe, true); assert.equal(s.text(s.got[0]), 'One\r\n.\r\nTwo'); assert.equal(s.got[0].who, 'bbs@example.com');
  await assert.rejects(sendMail({ ...a, port: s.port, ca: undefined }, m), /certificate/); await assert.rejects(sendMail({ ...a, port: s.port, pass: 'no' }, m), /did not accept/); assert.equal(s.got.length, 1);
  await assert.rejects(sendMail({ ...a, port: t.port }, m), /does not offer encryption/); assert.ok(!t.seen.some(x => /AUTH|MAIL/.test(x))); await sendMail({ host: 'localhost', port: t.port, plain: true }, m); assert.equal(t.got.length, 1); await assert.rejects(sendMail({ host: 'localhost', port: 1 }, m), /could not be reached/);
  s.close(); t.close();
});

test('a member confirms an address, forgets the password, and chooses a new one', async t => {
  const s = await service(); process.env.NODE_EXTRA_CA_CERTS = path.join(here, 'fake/cert.pem'); const bd = await board({ public_url: 'https://board.test', contact: 'boss@example.com' }); delete process.env.NODE_EXTRA_CA_CERTS; t.after(async () => { await bd.stop(); s.close(); });
  let f = await (await fetch(bd.url + '/api/front')).json(); assert.equal(f.forgot, false); assert.equal((await bd.post('/api/forgot', { name: 'Boss' })).status, 404);
  const boss = await bd.login('Boss', 'sysop-pass'); await assert.rejects(boss.call('notices.address', { addr: 'a@b.co', pass: 'sysop-pass' }), /does not send/); await boss.call('admin.module.save', { id: 'notices', values: { server: `localhost:${s.port}`, user: 'bbs@example.com', pass: 'let me in' } });
  assert.ok(!JSON.stringify(await boss.call('admin.module', { id: 'notices' })).includes('let me in'), 'the password of the mail service is never sent back'); f = await (await fetch(bd.url + '/api/front')).json(); assert.deepEqual([f.forgot, f.email], [true, true]);
  assert.match((await boss.call('notices.test', { value: 'boss@example.com' })).text, /took it/); assert.equal((await s.next(1)).to, 'boss@example.com');
  assert.equal((await bd.post('/api/signup', { name: 'Typo', pass: 'caller-pass', email: 'not an address' })).status, 400);
  const j = await bd.post('/api/signup', { name: 'Vera Lund', pass: 'caller-pass', email: 'vera@example.org' }), vera = await bd.dial(j.cookie), code = (await s.next(2)).text.match(/\b\d{6}\b/)[0]; await assert.rejects(vera.call('notices.test', { value: 'x@y.zz' }), /sysop/);
  await bd.post('/api/forgot', { name: 'vera@example.org' }); await bd.post('/api/forgot', { name: 'Vera Lund' }); await sleep(300); assert.equal(s.got.length, 2, 'nothing goes to an address nobody has confirmed');
  await assert.rejects(vera.call('notices.confirm', { code: code === '000000' ? '111111' : '000000' }), /not the code/); const me = await vera.call('notices.confirm', { code: ` ${code.slice(0, 3)} ${code.slice(3)}` }); assert.equal(me.addr, 'vera@example.org');
  assert.ok(!JSON.stringify(await (await bd.join('Nosy')).call('registry.get', { name: 'Vera Lund' }).catch(() => '')).includes('example.org')); assert.ok(JSON.stringify(await (await vera.get('/api/mydata')).json()).includes('vera@example.org'));
  const [a, z] = [await bd.post('/api/forgot', { name: 'vera lund' }), await bd.post('/api/forgot', { name: 'Nobody Here' })]; assert.deepEqual(a.body, z.body); const m = await s.next(3), token = m.text.match(/https:\/\/board\.test\/#\/reset\/([\w-]{43})/)[1]; assert.equal(m.to, 'vera@example.org');
  assert.equal((await bd.post('/api/reset', { token })).body.name, 'Vera Lund'); assert.match((await bd.post('/api/reset', { token, pass: 'short' })).body.error, /at least 8/);
  for (let i = 0; i < 8; i++) await bd.post('/api/login', { name: 'Vera Lund', pass: 'wrong-pass' }); assert.equal((await bd.post('/api/login', { name: 'Vera Lund', pass: 'caller-pass' })).status, 429);
  assert.equal((await bd.post('/api/reset', { token, pass: 'a new one' })).body.done, true); await vera.saw('bye'); assert.equal((await bd.post('/api/reset', { token, pass: 'another one' })).status, 410); assert.equal((await bd.post('/api/reset', { token: 'x' })).status, 410);
  assert.equal((await vera.get('/api/mydata')).status, 401, 'every old sign-in has ended'); assert.equal((await bd.post('/api/login', { name: 'Vera Lund', pass: 'caller-pass' })).status, 401); const v2 = await bd.login('Vera Lund', 'a new one'); assert.match((await s.next(4)).text, /password of your account was changed/);
  // Changing the address tells the old one, and an old link stops working.
  await bd.post('/api/forgot', { name: 'Vera Lund' }); const old = (await s.next(5)).text.match(/reset\/([\w-]{43})/)[1]; await assert.rejects(v2.call('notices.address', { addr: 'new@example.org', pass: 'caller-pass' }), /current password/);
  await v2.call('notices.address', { addr: 'new@example.org', pass: 'a new one' }); const c2 = (await s.next(6)).text.match(/\b\d{6}\b/)[0]; assert.equal((await v2.call('notices.get')).addr, 'vera@example.org', 'the old address stays until the new one is confirmed'); await v2.call('notices.confirm', { code: c2 }); assert.equal((await s.next(7)).to, 'vera@example.org'); assert.equal((await bd.post('/api/reset', { token: old })).status, 410);
  // Two accounts with one address get one letter, and suspended ones get none.
  for (let i = 0; i < 3; i++) await bd.post('/api/forgot', { name: 'Nobody Here' }); assert.equal((await bd.post('/api/forgot', { name: 'Nobody Here' })).status, 429);
  await v2.call('notices.address', { addr: 'third@example.org', pass: 'a new one' }); await s.next(8); for (let i = 0; i < 6; i++) await assert.rejects(v2.call('notices.confirm', { code: 'x' })); await assert.rejects(v2.call('notices.confirm', { code: (await s.next(8)).text.match(/\b\d{6}\b/)[0] }), /too many/);
  const log = JSON.stringify(await boss.call('admin.log', {})); assert.ok(log.includes('Chose a new password through e-mail') && !log.includes(token)); assert.ok((await boss.call('admin.check')).some(x => x.what.startsWith('E-mail works')));
});

test('members who are away hear about mail and replies, once', async t => {
  const s = await service({ refuse: 'gone' }), got = [], ph = http.createServer((q, r) => { const x = []; q.on('data', d => x.push(d)); q.on('end', () => { got.push({ to: q.headers['x-to'], h: q.headers, raw: Buffer.concat(x) }); r.statusCode = q.headers['x-to'].endsWith('dead') ? 410 : 201; r.end(); }); }); await new Promise(ok => ph.listen(0, '127.0.0.1', ok)); const hook = 10000 + Math.floor(Math.random() * 20000);
  Object.assign(process.env, { NODE_EXTRA_CA_CERTS: path.join(here, 'fake/cert.pem'), NODE_OPTIONS: `--import=${path.join(here, 'fake/hook.mjs')}`, LL_PUSH: `http://127.0.0.1:${ph.address().port}`, LL_HOOK: String(hook), LONGLINE_FFMPEG: 'off' });
  let bd; try { bd = await board({ public_url: 'https://board.test', 'notices.server': `localhost:${s.port}`, 'notices.user': 'bbs@example.com', 'notices.pass': 'let me in' }); } finally { for (const k of ['NODE_EXTRA_CA_CERTS', 'NODE_OPTIONS', 'LL_PUSH', 'LL_HOOK', 'LONGLINE_FFMPEG']) delete process.env[k]; } t.after(async () => { await bd.stop(); s.close(); ph.close(); });
  const later = sec => fetch(`http://127.0.0.1:${hook}/${sec}`).then(r => r.text()), boss = await bd.login('Boss', 'sysop-pass'), vera = await bd.join('Vera'), dov = await bd.join('Dov'), dead = phone(), live = phone(), at = n => `https://fcm.googleapis.com/fcm/send/${n}`;
  const join = async (c, pw, addr) => { const n = s.got.length + 1; await c.call('notices.address', { addr, pass: pw }); const m = await s.next(n); await c.call('notices.confirm', { code: m.text.match(/\b\d{6}\b/)[0] }); }; await join(vera, 'caller-pass', 'vera@example.org');
  assert.ok((await vera.call('notices.get')).push.length > 80); await assert.rejects(vera.call('notices.push.on', { sub: { endpoint: 'https://127.0.0.1/x', ...live.sub } }), /does not know/); await vera.call('notices.push.on', { sub: { endpoint: at('dead'), ...dead.sub }, label: 'Old phone' });
  const v2 = await bd.login('Vera', 'caller-pass'); await v2.call('notices.push.on', { sub: { endpoint: at('live'), ...live.sub }, label: 'Phone' }); assert.equal((await v2.call('notices.get')).devices.length, 2);
  const forum = (await vera.call('forums.list')).find(f => f.write).id, th = (await vera.call('forums.start', { forum, subject: 'Best antenna?', body: 'Say.' })).thread;
  // While she is looking at the board nothing goes to her phone.
  await dov.call('forums.reply', { thread: th, body: 'A long one.' }); await sleep(200); assert.equal(got.length, 0); await vera.call('forums.thread', { id: th });
  await vera.call('notices.look', { on: false }); await v2.call('notices.look', { on: false }); await dov.call('forums.reply', { thread: th, body: 'Or two.' }); await until(() => got.length === 2, 'two notices');
  const x = got.find(g => g.to === at('live')), d = live.open(x.raw); assert.deepEqual(d, { title: 'Dov replied', body: 'Best antenna?', url: `/#/thread/${th}`, tag: 'thread' + th }); assert.equal(x.h['content-encoding'], 'aes128gcm'); assert.match(x.h.authorization, /^vapid t=/); assert.ok(!x.raw.includes('Dov')); await until(async () => (await v2.call('notices.get')).devices.length === 1, 'the dead phone to be forgotten');
  await boss.call('forums.reply', { thread: th, body: 'Three.' }); await sleep(200); assert.equal(got.length, 2, 'one notice for a thread until she has been back'); await dov.call('mail.send', { to: 'Vera', subject: 'Hello', body: 'Secret words' }); await until(() => got.length === 3, 'a notice about mail'); const m1 = live.open(got[2].raw); assert.equal(m1.title, 'Mail from Dov'); assert.equal((await vera.call('mail.read', { id: +m1.url.split('/').pop() })).body, 'Secret words');
  // Signing out on the phone stops its notices.
  await bd.post('/api/logout', {}, v2.cookie); assert.equal((await vera.call('notices.get')).devices.length, 0); vera.close(); await sleep(150); const had = s.got.length; await dov.call('mail.send', { to: 'Vera', subject: 'Zebra', body: 'More secret words' }); await later(60); assert.equal(s.got.length, had, 'not at once');
  await later(700); const m = await s.next(had + 1); assert.equal(m.to, 'vera@example.org'); assert.ok(m.text.includes('Dov sent you mail') && m.text.includes('Dov and Boss replied in “Best antenna?”'), m.text); assert.ok(!/secret|zebra/i.test(m.text)); assert.match(m.raw, /^List-Unsubscribe-Post: List-Unsubscribe=One-Click/m);
  await dov.call('mail.send', { to: 'Vera', subject: 'Third', body: 'x' }); await later(90000); assert.equal(s.got.length, had + 1, 'and then no more until she visits');
  const v3 = await bd.login('Vera', 'caller-pass'); await v3.call('forums.follow', { id: th, on: false }); v3.close(); await sleep(150); await dov.call('forums.reply', { thread: th, body: 'Four.' }); await later(800); assert.equal(s.got.length, had + 1, 'nor about a thread she has stopped following');
  await dov.call('mail.send', { to: 'Vera', subject: 'Read it', body: 'x' }); const v4 = await bd.login('Vera', 'caller-pass'); for (const r of (await v4.call('mail.list')).rows) await v4.call('mail.read', { id: r.id }); v4.close(); await sleep(150); await later(800); assert.equal(s.got.length, had + 1, 'nor about what she has read');
  // The Unsubscribe button of a mail program.
  const off = m.raw.match(/\/api\/stop\/([\w-]+)>/)[1]; assert.equal((await bd.post('/api/stop', { token: off })).body.name, 'Vera'); const un = await fetch(`${bd.url}/api/stop/${off}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', origin: 'https://mail.example' }, body: 'List-Unsubscribe=One-Click' }); assert.equal(un.status, 200); await dov.call('mail.send', { to: 'Vera', subject: 'Fifth', body: 'x' }); await later(800); assert.equal(s.got.length, had + 1);
  // Somebody who follows hears without having posted. Somebody who is ignored is not heard, and a refused address does not stop the others.
  const ines = await bd.join('Ines'), kit = await bd.join('Kit'); await join(ines, 'caller-pass', 'ines@example.org'); await ines.call('forums.follow', { id: th, on: true }); await ines.call('account.settings', { ignore: ['Dov'] }); ines.close(); await sleep(150); await dov.call('forums.reply', { thread: th, body: 'Five.' }); await later(800); const n = s.got.length; await kit.call('forums.reply', { thread: th, body: 'Six.' }); await later(800); assert.match((await s.next(n + 1)).text, /Kit replied in/); assert.ok(!(await s.next(n + 1)).text.includes('Dov'));
  // Whoever follows a video channel hears of a new video.
  const i2 = await bd.login('Ines', 'caller-pass'); await i2.call('videos.follow', { who: 'Boss', on: true }); i2.close(); await sleep(150); const up = (await (await fetch(`${bd.url}/api/upload?name=v.webm&kind=video`, { method: 'POST', headers: { cookie: boss.cookie }, body: Buffer.from([0x1a, 0x45, 0xdf, 0xa3, ...Buffer.alloc(40)]) })).json()).id, film = await boss.call('videos.add', { upload: up, title: 'Nets' }); await later(800); const mv = await s.next(n + 2); assert.ok(mv.text.includes(`Boss added the video “Nets”\nhttps://board.test/#/video/${film.id}`.replace('\n', mv.text.includes('\r\n') ? '\r\n' : '\n')), mv.text);
  await boss.call('admin.module.save', { id: 'notices', enabled: false }); const f = await (await fetch(bd.url + '/api/front')).json(); assert.equal(f.forgot, false); await kit.call('mail.send', { to: 'Dov', subject: 'x', body: 'still works' });
});

test('creating an account in a terminal asks for an address too, and then for the code', async t => {
  const s = await service(); process.env.NODE_EXTRA_CA_CERTS = path.join(here, 'fake/cert.pem'); const bd = await board({ public_url: 'https://board.test', contact: 'boss@example.com', signup_limit: 100 }); delete process.env.NODE_EXTRA_CA_CERTS; t.after(async () => { await bd.stop(); s.close(); });
  const start = async (name, want) => { const c = await bd.telnet(); await c.type('new', 'Pick a username'); await c.type(name, 'Pick a password'); await c.type('caller-pass', 'Type it again'); await c.type('caller-pass', 'Where are you from'); await c.type('', want); return c; }, mine = async name => (await bd.login(name, 'caller-pass')).call('notices.get');
  let c = await start('Nomail', 'to accept'); assert.doesNotMatch(c.text, /e-mail/i, 'no mail service, no question'); c.s.destroy();
  const boss = await bd.login('Boss', 'sysop-pass'); await boss.call('admin.module.save', { id: 'notices', values: { server: `localhost:${s.port}`, user: 'bbs@example.com', pass: 'let me in' } });
  // A wrong one is asked for again. The right code confirms it.
  c = await start('Tess', 'Your e-mail address (optional)'); await c.type('tess at home', 'does not look like'); await c.expect('Your e-mail address (optional)'); await c.type('tess@example.com', 'to accept'); assert.equal(s.got.length, 0, 'nothing is sent before they join'); await c.type('a', 'code is on its way to tess@example.com'); const m = await s.next(1); assert.equal(m.to, 'tess@example.com'); assert.match(m.raw.replace(/\r\n /g, ' '), /^Subject: \d{6} is the code to confirm your e-mail address on /m); assert.match(m.text, /to confirm the e-mail address for your account on/); const code = m.text.match(/\b\d{6}\b/)[0];
  await c.expect('Code:'); await c.type(code === '111111' ? '222222' : '111111', 'not the code'); await c.type(code, 'Your e-mail address is confirmed'); await c.expect('Press a key'); c.s.destroy(); assert.equal((await mine('Tess')).addr, 'tess@example.com');
  // It can wait, and it can be left out.
  c = await start('Later', 'Your e-mail address (optional)'); await c.type('later@example.com', 'to accept'); await c.type('a', 'Code:'); await c.type('', 'later, under Your account'); c.s.destroy(); const l = await mine('Later'); assert.deepEqual([l.addr, l.want], ['', 'later@example.com']);
  c = await start('Nobody', 'Your e-mail address (optional)'); await c.type('', 'to accept'); await c.type('a', 'Bulletin'); c.s.destroy(); assert.equal((await mine('Nobody')).want, ''); assert.equal(s.got.length, 2);
  // With approval, the account waits for the sysop and no code is asked for.
  await boss.call('admin.config', { values: { signup: 'approval' } }); c = await start('Waits', 'Your e-mail address (optional)'); await c.type('waits@example.com', 'to accept'); await c.type('a', 'The sysop will look at your account'); assert.doesNotMatch(c.text, /Code:/); c.s.destroy();
});

test('nobody is left waiting for a code that was not sent', async t => {
  const s = await service({ refuse: 'nobody@' }); process.env.NODE_EXTRA_CA_CERTS = path.join(here, 'fake/cert.pem'); const bd = await board({ public_url: 'https://board.test', contact: 'boss@example.com', signup_limit: 100 }); delete process.env.NODE_EXTRA_CA_CERTS; t.after(async () => { await bd.stop(); s.close(); });
  const boss = await bd.login('Boss', 'sysop-pass'), log = async () => (await boss.call('admin.log', {})).filter(x => x.who === 'E-mail').map(x => x.what); await boss.call('admin.module.save', { id: 'notices', values: { server: `localhost:${s.port}`, user: 'bbs@example.com', pass: 'let me in', shared: true } });
  const open = async (name, email) => bd.dial((await bd.post('/api/signup', { name, pass: 'caller-pass', email })).cookie), st = async c => (await c.call('notices.get')).letter;
  const ann = await open('Ann', 'ann@example.com'); await s.next(1); await until(async () => (await st(ann))?.state === 'sent', 'the news'); assert.match((await log())[0], /^The code for Ann was handed to the mail service for a…@example\.com\. It said: taken$/);
  // The mail service will not have it.
  const bad = await open('Bad', 'nobody@example.com'); await until(async () => (await st(bad))?.state === 'failed', 'the bad news'); assert.match((await log())[0], /The code for Bad was not sent to n…@example\.com: .*no such person/); assert.doesNotMatch((await log()).join(), /\d{6}|ann@|nobody@/);
  const c = await bd.telnet(); await c.type('new', 'Pick a username'); await c.type('Worse', 'Pick a password'); await c.type('caller-pass', 'Type it again'); await c.type('caller-pass', 'Where are you from'); await c.type('', 'Your e-mail address'); await c.type('nobody@example.com', 'to accept'); await c.type('a', 'The code could not be sent'); c.s.destroy();
  // Four a day to one address, and then a plain answer. A member who has confirmed it gets more.
  for (const n of ['Beth', 'Carl', 'Dora']) await open(n, 'ann@example.com'); await s.next(4); const fifth = await open('Ernest', 'ann@example.com'), x = await fifth.call('notices.get'); assert.equal(x.coded, false); assert.match(x.letter.why, /a lot of codes today/); assert.match((await log())[0], /No code was sent for Ernest: .*a lot of codes/); assert.equal(s.got.length, 4);
  await assert.rejects(fifth.call('notices.code'), /a lot of codes/); const u = await bd.telnet(); await u.type('new', 'Pick a username'); await u.type('Felix', 'Pick a password'); await u.type('caller-pass', 'Type it again'); await u.type('caller-pass', 'Where are you from'); await u.type('', 'Your e-mail address'); await u.type('ann@example.com', 'to accept'); await u.type('a', 'a lot of codes today'); await u.expect('later, under Your account'); u.s.destroy();
  await ann.call('notices.confirm', { code: s.text(s.got[0]).match(/\b\d{6}\b/)[0] }); await fifth.call('notices.code'); assert.equal((await s.next(5)).to, 'ann@example.com');
});

test('the sysop may keep each address to one account', async t => {
  const s = await service(); process.env.NODE_EXTRA_CA_CERTS = path.join(here, 'fake/cert.pem'); const bd = await board({ public_url: 'https://board.test', contact: 'boss@example.com', signup_limit: 100 }); delete process.env.NODE_EXTRA_CA_CERTS; t.after(async () => { await bd.stop(); s.close(); });
  const boss = await bd.login('Boss', 'sysop-pass'), set = v => boss.call('admin.module.save', { id: 'notices', values: v }); await set({ server: `localhost:${s.port}`, user: 'bbs@example.com', pass: 'let me in' }); let n = 0;
  const join = (name, email) => bd.post('/api/signup', { name, pass: 'caller-pass', email }), code = async () => (await s.next(++n)).text.match(/\b\d{6}\b/)[0], open = async (name, email) => bd.dial((await join(name, email)).cookie);
  // Off to begin with. The sysop may allow it, and change that again.
  assert.equal((await boss.call('admin.module', { id: 'notices' })).config.find(c => c.k === 'shared').v, false); await set({ shared: true });
  const ann = await open('Ann', 'ann@example.com'); await ann.call('notices.confirm', { code: await code() }); const twin = await open('Beth', 'Ann@Example.com'); await twin.call('notices.confirm', { code: await code() });
  const early = await open('Carl', 'ann@example.com'), c = await code(); await set({ shared: false });
  // A code already on its way does not get past it, and nor does any way of giving the address.
  await assert.rejects(early.call('notices.confirm', { code: c }), /Another account here already uses/); await assert.rejects(early.call('notices.code'), /Another account/); const r = await join('Dora', 'ANN@example.com'); assert.equal(r.status, 409); assert.match(r.body.error, /Another account/); const dora = await open('Dora', ''); await assert.rejects(dora.call('notices.address', { addr: 'ann@example.com', pass: 'caller-pass' }), /Another account/);
  const u = await bd.telnet(); await u.type('new', 'Pick a username'); await u.type('Ernest', 'Pick a password'); await u.type('caller-pass', 'Type it again'); await u.type('caller-pass', 'Where are you from'); await u.type('', 'Your e-mail address'); await u.type('ann@example.com', 'Another account'); await u.expect('Your e-mail address (optional)'); u.clear(); await u.type('ernest@example.com', 'to accept'); u.s.destroy();
  // Those who share one already keep it. One that is only typed in, and never confirmed, shuts nobody out.
  assert.equal((await twin.call('notices.get')).addr, 'Ann@Example.com'); await open('Squatter', 'fay@example.com'); await code(); const fay = await open('Fay', 'fay@example.com'); await fay.call('notices.confirm', { code: await code() }); assert.equal((await fay.call('notices.get')).addr, 'fay@example.com');
  // Given up, it is free again. And nobody can run through a list of them.
  await fay.call('notices.address', { addr: '', pass: 'caller-pass' }); await s.next(++n); assert.equal((await join('Gil', 'fay@example.com')).status, 200); await code(); let last; for (let i = 0; i < 25 && last !== 429; i++) last = (await join('Ann', `who${i}@example.com`)).status; assert.equal(last, 429); assert.equal((await join('Hal', '')).status, 200, 'joining without one still works');
});

test('the sysop sees where a member is from and the address they gave, and nobody else does', async t => {
  const s = await service(); process.env.NODE_EXTRA_CA_CERTS = path.join(here, 'fake/cert.pem'); const bd = await board({ public_url: 'https://board.test', contact: 'boss@example.com', signup_limit: 100 }); delete process.env.NODE_EXTRA_CA_CERTS; t.after(async () => { await bd.stop(); s.close(); });
  const boss = await bd.login('Boss', 'sysop-pass'); await boss.call('admin.module.save', { id: 'notices', values: { server: `localhost:${s.port}`, user: 'bbs@example.com', pass: 'let me in' } });
  const ann = await bd.dial((await bd.post('/api/signup', { name: 'Ann', pass: 'caller-pass', location: 'New Orleans', email: 'ann@example.com' })).cookie), list = async q => (await boss.call('admin.list', { e: 'users', q })).rows, get = async n => (await list('')).find(r => r.name === n);
  let r = await get('Ann'); assert.deepEqual([r.location, r.email, r.email_wait], ['New Orleans', '', 'ann@example.com']); assert.ok(!('pass' in r) && !('profile' in r) && !JSON.stringify(r).includes('scrypt')); const code = (await s.next(1)).text.match(/\b\d{6}\b/)[0]; await ann.call('notices.confirm', { code });
  r = await get('Ann'); assert.deepEqual([r.email, r.email_wait], ['ann@example.com', '']); assert.deepEqual((await list('ann@ex')).map(x => x.name), ['Ann']); assert.deepEqual([(await get('Boss')).email, (await get('Boss')).location], ['', '']);
  // Changing where they are from leaves the rest of what they wrote alone, and an address sent along does nothing.
  await ann.call('registry.save', { profile: { location: 'New Orleans', interests: 'Boats' } }).catch(() => {}); const before = await ann.call('registry.get', { name: 'Ann' }).catch(() => null); await boss.call('admin.save', { e: 'users', id: r.id, row: { location: 'Chicago', email: 'boss@example.com', addr: 'x' } }); r = await get('Ann'); assert.deepEqual([r.location, r.email], ['Chicago', 'ann@example.com']); if (before) { const after = await ann.call('registry.get', { name: 'Ann' }); assert.match(JSON.stringify(after), /Chicago/); assert.equal(JSON.stringify(after).includes('Boats'), JSON.stringify(before).includes('Boats')); }
  await boss.call('admin.save', { e: 'users', id: r.id, row: { status: 'active' } }); assert.equal((await get('Ann')).location, 'Chicago', 'left alone when it is not sent'); const { id } = await boss.call('admin.save', { e: 'users', id: null, row: { name: 'Newt', newpass: 'caller-pass', class: 'MEMBER', status: 'active', credits: 5, location: 'Mobile' } }); assert.ok(id); assert.equal((await get('Newt')).location, 'Mobile');
  await assert.rejects(ann.call('admin.list', { e: 'users' }), /sysop/); assert.match((await ann.call('pages.get', { slug: 'privacy' })).body, /The sysop can see it, and other members cannot/);
});

test('members who ask for it get a weekly letter of what is new, on Monday morning', async t => {
  const s = await service(), hook = 10000 + Math.floor(Math.random() * 20000);
  Object.assign(process.env, { NODE_EXTRA_CA_CERTS: path.join(here, 'fake/cert.pem'), NODE_OPTIONS: `--import=${path.join(here, 'fake/hook.mjs')}`, LL_PUSH: 'http://127.0.0.1:9', LL_HOOK: String(hook), LONGLINE_FFMPEG: 'off' });
  let bd; try { bd = await board({ public_url: 'https://board.test', 'notices.server': `localhost:${s.port}`, 'notices.user': 'bbs@example.com', 'notices.pass': 'let me in' }); } finally { for (const k of ['NODE_EXTRA_CA_CERTS', 'NODE_OPTIONS', 'LL_PUSH', 'LL_HOOK', 'LONGLINE_FFMPEG']) delete process.env[k]; } t.after(async () => { await bd.stop(); s.close(); });
  const later = sec => fetch(`http://127.0.0.1:${hook}/${sec}`).then(r => r.text()), vera = await bd.join('Vera'), dov = await bd.join('Dov');
  await vera.call('notices.address', { addr: 'vera@example.org', pass: 'caller-pass' }); await vera.call('notices.confirm', { code: (await s.next(1)).text.match(/\b\d{6}\b/)[0] });
  assert.equal((await vera.call('notices.get')).weekly, false, 'nobody gets it without asking'); assert.equal((await vera.call('notices.weekly', { on: true })).weekly, true);
  const d = new Date(), today = d.getDay() === 1; if (today) await later(86400); // on a Monday it is written on Tuesday, so that the next letter is less than a week later
  const forum = (await dov.call('forums.list')).find(f => f.write).id; await dov.call('forums.start', { forum, subject: 'Fixing a Model M', body: 'Springs everywhere.' }); vera.close();
  const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() + ((8 - d.getDay()) % 7 || 7), 9, 30); await later(Math.ceil((mon - d) / 1000) - (today ? 86400 : 0));
  const m = await s.next(2, 8000); assert.equal(m.to, 'vera@example.org'); assert.match(m.subject, /This week on/); assert.ok(m.text.includes('Fixing a Model M') && m.text.includes('https://board.test/#/thread/'), m.text);
  await later(3600); assert.equal(s.got.length, 2, 'once a week');
  const off = m.raw.match(/\/api\/stop\/([\w-]+\.w)>/)[1], look = (await bd.post('/api/stop', { token: off })).body; assert.equal(look.weekly, true); await bd.post('/api/stop', { token: off, yes: true });
  const v2 = await bd.login('Vera', 'caller-pass'), me = await v2.call('notices.get'); assert.equal(me.weekly, false); assert.equal(me.digest, true, 'the other letters stay on'); v2.close();
});
