// People looking around without an account: what they may do, and everything they may not.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { board, sleep, until } from './helpers.js';
let b, boss, ann; const no = (p, re) => assert.rejects(p, e => re.test(e.message) || assert.fail(`wrong refusal: ${e.message}`)), JOIN = /Open an account to do that/;
const visit = async () => { const r = await b.post('/api/guest', {}); if (r.status !== 200) throw new Error(r.body.error); return b.dial(r.cookie); };
const set = values => boss.call('admin.config', { values });
before(async () => { b = await board({ signup_limit: 100 }); boss = await b.login('Boss', 'sysop-pass'); ann = await b.join('Ann'); }); after(() => b.stop());

test('a guest reads, watches and plays', async () => {
  const gen = (await ann.call('forums.list')).find(f => f.name === 'General'), t = await ann.call('forums.start', { forum: gen.id, subject: 'Hello', body: 'Come in' }), g = await visit(); const s = await g.call('shell'); assert.match(s.me.name, /^Guest \d{4}$/); assert.equal(s.me.guest, true); assert.deepEqual(s.me.keys, []);
  const labels = s.menu.flatMap(m => [m, ...(m.items || [])]).map(m => m.label); for (const x of ['Forums', 'Videos', 'Trivia', 'Ashreach MUD', 'Information']) assert.ok(labels.includes(x), x); for (const x of ['Chat', 'Mail', 'Registry', 'Console', 'The Wall']) assert.ok(!labels.includes(x), x);
  const d = await g.call('forums.thread', { id: t.thread }); assert.equal(d.posts[0].body, 'Come in'); assert.equal(d.write, false); assert.ok(!(await g.call('forums.list')).some(f => f.name === 'Operators'));
  await g.call('home.get'); await g.call('videos.list'); await g.call('libs.list'); await g.call('polls.list'); await g.call('search.find', { q: 'Come' }); await g.call('trivia.enter'); await g.call('trivia.start'); await g.call('casino.enter', { room: 'slots' }); await g.call('ashreach.create', { race: 0, cls: 0 }); g.ws.close();
});
test('the terminal opens games to guests and nothing else', async () => {
  const g = await visit(), term = go => new Promise(ok => { let s = ''; const ws = new WebSocket(`${b.url.replace('http', 'ws')}/term?cols=80&rows=25${go ? '&go=' + go : ''}`, { headers: { cookie: g.cookie, origin: b.url } }); ws.binaryType = 'arraybuffer'; setTimeout(() => ws.close(), 8000).unref(); ws.onmessage = e => { s += typeof e.data === 'string' ? e.data : new TextDecoder().decode(e.data); if (/Saltmere|Open an account/.test(s)) { setTimeout(() => { ws.close(); ok(s); }, 100); } }; ws.onclose = () => ok(s); });
  assert.match(await term('module:undertow'), /Saltmere/); for (const go of ['', 'module:forums', 'module:chat', 'module:wall', 'module:mail', 'module:account', 'door:x', 'module:nothing']) assert.match(await term(go), /Open an account/, go); g.ws.close();
});
// What the larger parts show to guests. Each has tests of its own for what is in the answers.
const PARTS = { achievements: ['hall', 'open'], charter: ['herald', 'table'], city: ['see'], daily: ['read', 'archive', 'find'], exchange: ['floor', 'paper', 'share', 'table', 'streets', 'firms'], homepages: ['street', 'visit', 'entry', 'photo'], longnet: ['home', 'games'], market: ['list', 'far', 'thumbs', 'view', 'pic', 'seller'], mystery: ['now', 'old', 'pic', 'library', 'ranks'], pets: ['houses', 'visit', 'contest'], puzzles: true, radio: ['see', 'tune', 'leave'], realms: ['look', 'chronicle', 'table', 'hall'], theater: ['see', 'sit', 'leave'], tourneys: ['list', 'past'] };
test('a guest can call nothing that was not opened to guests', async () => {
  await boss.call('admin.module.save', { id: 'cosysop', enabled: true }); const g = await visit(), open = { home: true, desktop: ['open', 'look'], casino: true, mud: true, ashreach: true, dropfour: true, undertow: true, trivia: true, bounties: true, calendar: ['list', 'get'], pages: ['get', 'seen', 'list'], forums: ['list', 'threads', 'thread', 'scan', 'catchup'], libs: ['list', 'files'], videos: ['list', 'watch', 'seen', 'talk', 'info', 'channel', 'channels', 'lists', 'list.get', 'sub.read'], art: ['list', 'get'], polls: ['list', 'get'], who: ['list'], search: ['find'], account: ['get'], terminal: [], ...PARTS }; let tried = 0;
  for (const m of readdirSync(new URL('../modules/', import.meta.url))) { const x = (await import(`../modules/${m}/index.js`)).default; assert.deepEqual(x.guest, open[m], m); for (const fn of Object.keys(x.rpc || {})) if (open[m] !== true && !open[m]?.includes(fn)) { if (!(++tried % 60)) await new Promise(r => setTimeout(r, 3500)); await no(g.call(`${m}.${fn}`, { id: 1, name: 'Ann', text: 'x', body: 'x' }), JOIN); } } assert.ok(tried > 45, String(tried));
  for (const m of ['admin.schema', 'admin.list', 'admin.save', 'admin.config', 'admin.log', 'admin.announce', 'admin.lines']) await no(g.call(m, { e: 'users' }), JOIN);
  await no(g.call('trivia.say', { text: 'hi' }), /hall|account/); await g.call('trivia.enter'); await no(g.call('trivia.say', { text: 'hi' }), JOIN); await no(g.call('trivia.flag', { id: 'x' }), JOIN); await g.call('casino.enter', { room: 'slots' }); await no(g.call('casino.say', { text: 'hi' }), JOIN);
  const post = (u, d) => fetch(b.url + u, { method: 'POST', headers: { cookie: g.cookie }, body: d }); for (const k of ['', '&kind=video', '&kind=vthumb']) assert.ok((await post('/api/upload?name=a.txt' + k, 'x')).status >= 400, k); g.ws.close();
});
test('guests cannot be signed in to, written to, named or listed', async () => {
  const g = await visit(), name = (await g.call('shell')).me.name; for (const pass of ['', 'x', 'undefined', 'password']) assert.equal((await b.post('/api/login', { name, pass })).status, 401); await no(ann.call('mail.send', { to: name, subject: 'x', body: 'x' }), /no mailbox/);
  for (const n of ['Guest', 'Guest 1234', 'guest99', 'G.u.e.s.t 7']) assert.equal((await b.post('/api/signup', { name: n, pass: 'caller-pass' })).status >= 400, true, n); assert.ok(!(await ann.call('registry.list')).rows.some(r => /^Guest/.test(r.name))); assert.ok(!(await boss.call('admin.list', { e: 'users' })).rows.some(r => /^Guest/.test(r.name))); g.ws.close();
});
test('a guest who opens an account keeps their games; one who leaves is forgotten', async () => {
  const g = await visit(); await g.call('mud.create', { kin: 'human', cls: 'warden', hue: 1, hair: 1 }).catch(() => {}); await g.call('ashreach.create', { race: 1, cls: 1 }); const id = (await g.call('shell')).me.id; await g.call('ashreach.leave');
  assert.equal((await b.post('/api/keep', { name: 'Ann', pass: 'caller-pass' }, g.cookie)).status, 400); assert.equal((await b.post('/api/keep', { name: 'Gwen', pass: 'short' }, g.cookie)).status, 400); const r = await b.post('/api/keep', { name: 'Gwen', pass: 'caller-pass' }, g.cookie); assert.equal(r.status, 200); g.ws.close();
  assert.equal((await b.post('/api/keep', { name: 'Again', pass: 'caller-pass' }, g.cookie)).status, 401, 'the guest pass is used up'); const w = await b.login('Gwen', 'caller-pass'), s = await w.call('shell'); assert.equal(s.me.id, id); assert.equal(s.me.guest, false); assert.equal(s.me.class, 'MEMBER'); assert.ok(s.me.keys.includes('POST')); assert.deepEqual(await w.call('ashreach.enter'), { ok: true }); w.ws.close();
  const h = await visit(); await h.call('ashreach.create', { race: 1, cls: 1 }); await b.post('/api/logout', {}, h.cookie); await until(async () => { const x = await fetch(b.url + '/api/mydata', { headers: { cookie: h.cookie } }); return x.status === 401; }, 'the guest to go');
});
test('guests come in only where anybody may join, and not without end', async () => {
  const g = await visit(); for (const [v, back] of [[{ signup: 'approval' }, { signup: 'open' }], [{ signup: 'closed' }, { signup: 'open' }], [{ signup_question: 'Q?', signup_answer: 'A' }, { signup_question: '', signup_answer: '' }], [{ guests: 0 }, { guests: 1 }]]) { await set(v); assert.equal((await b.post('/api/guest', {})).status, 403); assert.equal((await (await fetch(b.url + '/api/front')).json()).guests, false); assert.equal((await fetch(b.url + '/api/mydata', { headers: { cookie: g.cookie } })).status, 401, 'visits already begun end too'); await set(back); }
  await set({ guest_max: 1 }); assert.equal((await b.post('/api/guest', {})).status, 503); await set({ guest_max: 50 }); g.ws.close(); let last; for (let i = 0; i < 12; i++) last = (await b.post('/api/guest', {})).status; assert.equal(last, 429);
});
test('a bounty counts from when it opens, skips guests, and pays the winner', async () => {
  const day = 864e5, add = row => boss.call('admin.save', { e: 'bounties', id: null, row: { title: 'Quiz night', note: '', game: 'Trivia', prize: 100, ends: Date.now() + day, ...row } }); await no(add({ ends: Date.now() - day }), /not passed/); await no(add({ title: ' ' }), /title/); await no(ann.call('admin.save', { e: 'bounties', id: null, row: {} }), /sysop/);
  const { id } = await add({}); const l = await ann.call('bounties.list'), x = l.find(y => y.id === id); assert.equal(x.title, 'Quiz night'); assert.deepEqual(x.top, []); assert.equal(x.unit, 'points'); assert.ok((await ann.call('home.get')).panels.some(p => p.id === 'bounties'));
});
test('a bounty pays whoever earned the most since it opened', async () => {
  const db = new DatabaseSync(path.join(b.dir, 'board.db')); db.exec('PRAGMA busy_timeout=4000'); const score = (uid, points) => db.prepare(`INSERT INTO moddata(module,k,v) VALUES('trivia',?,?) ON CONFLICT(module,k) DO UPDATE SET v=excluded.v`).run('s:' + uid, JSON.stringify({ points, games: 1 })), idOf = async c => (await c.call('shell')).me.id;
  const bob = await b.join('Bob'), g = await b.post('/api/login', { name: 'Gwen', pass: 'caller-pass' }).then(r => b.dial(r.cookie)), [A, B, G] = [await idOf(ann), await idOf(bob), await idOf(g)]; score(A, 90000); score(B, 100);
  const { id } = await boss.call('admin.save', { e: 'bounties', id: null, row: { title: 'Race', note: '', game: 'Trivia', prize: 250, ends: Date.now() + 864e5 } }); score(A, 90010); score(B, 700); score(G, 300); db.prepare(`UPDATE users SET status='guest' WHERE id=?`).run(G); db.prepare(`UPDATE users SET status='active' WHERE id=?`).run(G);
  const x = (await bob.call('bounties.list')).find(y => y.id === id); assert.deepEqual(x.top.map(t => [t.name, t.n]), [['Bob', 600], ['Gwen', 300], ['Ann', 10]], 'old points do not count'); db.prepare(`UPDATE users SET status='guest' WHERE id=?`).run(G); assert.deepEqual((await bob.call('bounties.list')).find(y => y.id === id).top.map(t => t.name), ['Bob', 'Ann'], 'guests are not in the running');
  const had = (await bob.call('shell')).me.credits; db.prepare('UPDATE bounties SET ends=? WHERE id=?').run(Date.now() - 1, id); await until(async () => (await ann.call('bounties.list')).find(y => y.id === id).done, 'the bounty to end', 9000); const y = (await ann.call('bounties.list')).find(z => z.id === id); assert.deepEqual([y.winner, y.score], ['Bob', 600]); assert.equal((await bob.call('shell')).me.credits, had + 250); await sleep(5500); assert.equal((await bob.call('shell')).me.credits, had + 250, 'paid once'); db.close();
});
test('nothing unexpected reached the log', () => assert.doesNotMatch(b.log, /Error|uncaught|unhandled|at .*\.js:\d+/));
