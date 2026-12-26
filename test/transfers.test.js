// What a review of 2.34.2 found about files in the terminal, long lists and long lines.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { close, get, open, run, tx } from '../lib/db.js';
import { loadConfig, setConfig, userById } from '../lib/core.js';
import { modules } from '../lib/modules.js';
import library from '../modules/libs/index.js';
import { libMenu, numbers } from '../modules/libs/screen.js';
import { openFile, outgoing } from '../modules/libs/service.js';
import { bare, pad, rowsOf, Term, toCp437 } from '../lib/term/term.js';
import { namesFor, sendFiles, takeFiles } from '../lib/term/transfer.js';
import { Zmodem } from '../lib/term/zmodem.js';

const dir = mkdtempSync(path.join(os.tmpdir(), 'll-tr-')), as = id => ({ user: userById(id), at() {}, can: k => !k || k === 'DOWNLOAD' }), file = i => path.join(dir, 'files', `Item${i}.txt`);
before(() => {
  open(dir); loadConfig(); modules.set('libs', library); run("INSERT INTO users(id,name,pass,class,credits,keys) VALUES(1,'Amy','','MEMBER',100,''),(2,'Bob','','MEMBER',100,'UNLIMITED'),(3,'Cal','','MEMBER',100,''),(4,'Dot','','MEMBER',5,'')"); run("INSERT INTO libs(id,name) VALUES(1,'Sample')");
  tx(() => { for (let i = 1; i <= 1010; i++) { const n = `Item${i}.txt`; run('INSERT INTO uploads(id,uid,name,size,path,kind,ref) VALUES(?,3,?,3,?,?,?)', i, n, n, 'file', String(i)); run("INSERT INTO files(id,lib,upload,name,size,sha,uid,who,at,cost,approved) VALUES(?,1,?,?,3,?,3,'Cal',?,7,1)", i, i, n, String(i), Date.now() - i * 10000); } });
});
after(() => { close(); rmSync(dir, { recursive: true, force: true }); });
// A terminal whose other end is a ZMODEM program.
function joined(charset = 'cp437') { let said = ''; const wire = { clean: true, resume() {}, pause() {}, exact() {}, queued: () => 0 }, t = new Term({ charset, write: d => { if (wire.take) setImmediate(() => peer.feed(d)); else said += d.toString('latin1'); } }), peer = new Zmodem({ write: d => setImmediate(() => wire.take?.(d)) }); t.wire = wire; return { t, peer, get said() { return bare(said); } }; }
const into = got => f => { const c = []; return { write(d) { c.push(d); }, end() { got[f.name.toString('latin1')] = Buffer.concat(c).toString(); } }; };
const state = (u, i) => [userById(u).credits, get('SELECT downloads FROM files WHERE id=?', i).downloads, get('SELECT COUNT(*) n FROM paid WHERE uid=? AND file=?', u, i).n];
async function menu(user, commands) { const lines = [], asked = [], told = []; await libMenu(user, { cols: 80, rows: 24, wire: {}, say(s = '') { told.push(bare(s)); }, rule() {}, page: async a => { lines.push(...a.flat().map(bare)); }, line: async () => commands.shift() || 'X', yes: async s => { asked.push(s); return false; } }); return { lines, asked, told }; }

test('A file is paid for only when it can be read, and once', async () => {
  const go = async (u, i, spoil) => { const { files } = outgoing(as(u), [i]), x = joined(), got = {}, [r] = await Promise.all([sendFiles(as(u), x.t, files), x.peer.receive(f => { spoil?.(); return into(got)(f); }).catch(() => {})]); return { r, got, said: x.said }; };
  writeFileSync(file(4), 'abc'); let x = await go(1, 4, () => rmSync(file(4))); assert.equal(x.r.why, 'unread'); assert.match(x.said, /It cost nothing/); assert.deepEqual(state(1, 4), [100, 0, 0]);
  x = await go(1, 4); assert.equal(x.r.why, 'unread', 'gone before it is offered'); assert.deepEqual(state(1, 4), [100, 0, 0]); writeFileSync(file(5), 'abc'); x = await go(1, 5, () => truncateSync(file(5), 1)); assert.equal(x.r.why, 'unread', 'cut short'); assert.deepEqual(state(1, 5), [100, 0, 0]);
  writeFileSync(file(4), 'abc'); x = await go(1, 4); assert.deepEqual(x.got, { 'Item4.txt': 'abc' }); assert.deepEqual(state(1, 4), [93, 1, 1]); await go(1, 4); assert.deepEqual(state(1, 4), [93, 1, 1], 'again is free'); x = await go(4, 4); assert.equal(x.r.why, 'refused'); assert.match(x.said, /costs 7 credits/); assert.deepEqual(state(4, 4), [5, 1, 0]);
});
test('One that goes on where it stopped is paid for once too', async () => {
  writeFileSync(file(6), 'abc'); const { files } = outgoing(as(1), [6]), had = userById(1).credits; let begun = 0; const f = { ...files[0], begin() { begun++; files[0].begin(); } }, a = new Zmodem({ write: d => setImmediate(() => read(d)) }), sent = []; const { Reader, hexHeader } = await import('../lib/term/zmodem.js'), r = new Reader(e => { if (e.type === 0) a.feed(hexHeader(1, 0x23000000)); if (e.type === 4) setTimeout(() => a.feed(hexHeader(9, 2)), 5); if (e.data && e.end === 0x68) sent.push(e.data.toString()); if (e.type === 11) a.feed(hexHeader(1, 0x23000000)); if (e.type === 8) a.feed(hexHeader(8)); }), read = d => r.feed(d);
  assert.equal((await a.send([f])).length, 1); assert.deepEqual(sent, ['c']); assert.equal(begun, 1); assert.deepEqual(state(1, 6), [had - 7, 1, 1]);
});
test('The price asked is the price paid', () => {
  assert.equal(outgoing(as(2), [1, 2]).cost, 0, 'unlimited'); assert.equal(outgoing(as(3), [1, 2]).cost, 0, 'their own'); assert.equal(outgoing(as(1), [1, 4]).cost, 7, 'one is paid for'); setConfig('accounting', '0'); loadConfig(); try { assert.equal(outgoing(as(1), [1, 2]).cost, 0, 'nothing is counted'); } finally { setConfig('accounting', '1'); loadConfig(); }
  assert.equal(outgoing(as(1), [1, 2]).cost, 14); writeFileSync(file(1), 'abc'); openFile(as(2), 1).taken(); assert.equal(userById(2).credits, 100);
});
test('Numbers are shown whole, and mean the file they stand by', async () => {
  assert.equal(pad(10000, 3, true), '10000'); assert.equal(pad('word', 2), 'wo'); const N = n => Array(n).fill('N'), { lines, asked } = await menu(as(1), ['1', ...N(20), '1000 1001-1002', '1001 1003']);
  for (const [n, w] of [[1, 3], [999, 4], [1000, 4], [1001, 4]]) assert.match(lines.find(x => x.includes(`Item${n}.txt`)), new RegExp(`^ {${w - String(n).length}}${n} Item`)); assert.equal(asked.length, 1, 'number 1000 is on the page before'); assert.match(asked[0], /^Get 2 files/);
});
test('What is typed is taken whole or not at all', async () => {
  assert.deepEqual(numbers('1 3, 5-7').ns, [1, 3, 5, 6, 7]); assert.deepEqual(numbers('2 - 3').ns, [2, 3]); for (const x of ['1 3-2', '1-2-3', '4-', '1 2-999999']) assert.ok(numbers(x).bad, x); const m = await menu(as(1), ['1', '1 3-2', '1 2-']); assert.deepEqual(m.asked, []); assert.ok(m.told.some(x => x.includes('“3-2” runs backward. Type it as 2-3'))); assert.ok(m.told.some(x => x.includes('“2-” is not a number')));
});
test('No two files go under one name', async () => {
  const dos = { charset: 'cp437' }, u8 = { charset: 'utf8' }; assert.deepEqual(namesFor(dos, ['Ārt.txt', 'Art.txt', 'ART.TXT']), ['Art.txt', 'Art-2.txt', 'ART-3.TXT']); assert.deepEqual(namesFor(u8, ['Ārt.txt', 'Art.txt', 'art.txt']), ['Ārt.txt', 'Art.txt', 'art-2.txt']); assert.deepEqual(namesFor(dos, ['日本.tar.gz', '中国.tar.gz', 'a“b”.txt', '♪.txt']), ['__.tar.gz', '__-2.tar.gz', 'a_b_.txt', '_.txt']); assert.deepEqual(namesFor(dos, ['a', 'A-2', 'a']), ['a', 'A-2', 'a-3']);
  const long = namesFor(u8, ['é'.repeat(118) + '.a', 'é'.repeat(118) + '.a']); assert.equal(new Set(long).size, 2); for (const x of long) assert.ok(Buffer.byteLength(x) <= 200 && x.endsWith('.a'));
  const x = joined(), got = {}, files = ['Ārt.txt', 'Art.txt'].map((name, i) => { const p = path.join(dir, 'n' + i); writeFileSync(p, String(i)); return { name, path: p, size: 1 }; }); const [r] = await Promise.all([sendFiles(as(1), x.t, files), x.peer.receive(into(got))]); assert.equal(r.done.length, 2); assert.deepEqual(got, { 'Art.txt': '0', 'Art-2.txt': '1' });
});
test('A name that comes in is read in the letters of the terminal, and the other way is known', async () => {
  const p = path.join(dir, 'in'), send = async (charset, name) => { writeFileSync(p, 'x' + Math.random()); const x = joined(charset), [r] = await Promise.all([takeFiles(as(1), x.t, { mb: 1 }), x.peer.send([{ name, path: p, size: 3 }])]); return r.files[0]; };
  let f = await send('cp437', toCp437('├⌐.ans')); assert.deepEqual([f.name, f.other], ['├⌐.ans', 'é.ans']); f = await send('cp437', toCp437('é.ans')); assert.deepEqual([f.name, f.other], ['é.ans', '']); f = await send('cp437', Buffer.from('plain.txt')); assert.deepEqual([f.name, f.other], ['plain.txt', '']); f = await send('utf8', Buffer.from('é.ans')); assert.deepEqual([f.name, f.other], ['é.ans', '']); f = await send('utf8', toCp437('é.ans')); assert.equal(f.name, 'é.ans', 'what is not UTF-8 is the other one');
});
test('Long lines count for the rows they take', async () => {
  for (const [cols, rows, n] of [[80, 24, 95], [40, 24, 95], [80, 12, 95], [40, 12, 1500]]) { let s = ''; const t = new Term({ cols, rows, colour: false, write: d => { s += d; } }); t.rule('Files'); t.key = async () => 'Q'; assert.equal(await t.page(Array(40).fill('word '.repeat(n / 5))), false); assert.match(s, /Enter: more/); const seen = s.slice(0, s.indexOf('Enter: more')).split('\r\n'); assert.ok(seen.length <= rows, `${cols}x${rows}: ${seen.length}`); assert.ok(seen.every(x => x.length <= cols)); }
  assert.deepEqual(rowsOf('|14' + 'ab '.repeat(5).trim(), 9), ['|14ab ab ab', '|14ab ab']); assert.deepEqual(rowsOf('|17|15one\ntwo |07x', 80), ['|17|15one', '|17|15two |07x']); assert.deepEqual(rowsOf('', 80), ['']);
});
