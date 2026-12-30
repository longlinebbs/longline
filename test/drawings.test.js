// Drawings in posts from other boards: where a terminal would put them, with their colors, and nothing else about a post changes.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { board, until } from './helpers.js';
import { hub } from './ftnhub.js';
import { artOf } from '../web/ansi.js';
import { build, read } from '../modules/ftnet/packet.js';
import { build as pack, read as unpack } from '../modules/qwknet/packet.js';
import { unzip, zip } from '../lib/zip.js';

const HUB = '1:229/426', ME = '1:229/500', E = '\x1b[';
// A packet leaves out the signs that begin a color, as it should, so here they are put in afterwards.
const raw = body => Buffer.from(build({ me: HUB, hub: ME, program: 'Hub 1', messages: [{ area: 'FSX_ADS', to: 'All', from: 'Vorlonze', subject: '[ANSI] An ad', at: Date.now() - 6e4, foot: 'Far away', mid: `${HUB} ${Math.random().toString(16).slice(2, 10)}`, body: body.replaceAll('\x1b', '~E~') }] }).toString('latin1').replaceAll('~E~', '\x1b'), 'latin1');
const AD = `${E}2J${E}1;31m██${E}5C██${E}s\n${E}u${E}0;34m▀▀\n${E}0m${E}3CTelnet:${E}4C${E}1;33mexample.org\n${E}44m    ${E}0m░▒▓`;

test('Moves put things where they belong, and the lines of both agree', () => {
  const r = artOf(AD + '\n\n--- Mystic\n * Origin: x (1:1/1)'); assert.equal(r.body, '██     ██▀▀\n   Telnet:    example.org\n    ░▒▓\n\n--- Mystic\n * Origin: x (1:1/1)');
  assert.deepEqual(r.art.split('\n').map(x => x.replace(/\|\d\d/g, '')), r.body.split('\n').slice(0, 3)); assert.match(r.art, /^\|12██ {5}██\|01▀▀\n/);
  assert.equal(artOf(`Hello all\n${E}2J${E}1;1H▄█▄\n▀█▀`).body, 'Hello all\n▄█▄\n▀█▀', 'clearing the screen does not lose what was said before');
});
test('Columns, and lines that are erased in part', () => {
  const [m] = read(raw(`A${E}6GB\nC${E}6GD`)); assert.match(m.drawn.body, /^A    B\nC    D\n/); assert.equal(artOf(`${E}31m█${E}6G█\n${E}40G█`).body, '█    █\n' + ' '.repeat(39) + '█');
  for (const [k, want] of [['', 'AB\nEND'], ['0', 'AB\nEND'], ['1', '   DE\nEND'], ['2', 'END']]) assert.equal(artOf(`ABCDE${E}3D${E}${k}K\nEND`).body, want, k); assert.equal(artOf(`${E}44mABCDE${E}3D${E}1K${E}0mX`).body, '  XDE', 'the cursor stays');
});
test('Ordinary posts stay ordinary', () => {
  for (const s of ['Hello', '▄█▄\n▀█▀', `${E}31mHello${E}0m\nthere`, '', '--- x']) assert.equal(artOf(s), null, s); const long = 'word '.repeat(60).trim(); assert.equal(artOf(`${long}\n\n${E}32m▄█▄\n▀█▀`).body.split('\n')[0], long);
  for (const s of [`${E}999;999H█`, `${E}99999C█${E}99999B█`, `${E}`, `${E}s`, `${E}5A${E}5D`, `${E}2J`.repeat(50)]) assert.doesNotThrow(() => artOf(s)); const [m] = read(raw('Hi\n---\nWell')); assert.equal(m.drawn, null);
});
test('What comes by QWK, with the colors of Synchronet', () => {
  const f = new Map(unzip(pack({ hub: 'VERT', org: 'x', messages: [{ conf: 2001, to: 'All', from: 'Basis', subject: 'Ad', at: Date.now(), body: '¢H¢R█▀█¢N  ¢B▄▄\n¢N█▄█\n¢G░▒▓  ¢WBBS' }] }), { most: 1e9 })), d = Buffer.from(f.get('VERT.MSG').toString('latin1').replaceAll('\xc2\xa2', '\x00\x01').replaceAll('\x9b', '\x01'), 'latin1');
  const [m] = unpack(zip([['MESSAGES.DAT', d], ['HEADERS.DAT', f.get('HEADERS.DAT')]]), { most: 1e8 }); assert.match(m.body, /^█▀█ {2}▄▄\n/); assert.match(m.drawn.body, /^█▀█ {2}▄▄\n█▄█\n░▒▓ {2}BBS/); assert.match(m.drawn.art, /^\|12█▀█ {2}\|01▄▄\n\|07█▄█\n\|02░▒▓ {2}\|07BBS/);
});

let h, b, boss, ann; const go = async () => (await boss.call('ftnet.now', { value: 'yes' })).text;
before(async () => { h = await hub(HUB + '@fidonet'); b = await board({ board_name: 'Longline Home Board', public_url: 'https://longline.test', signup_limit: 100 }); boss = await b.login('Boss', 'sysop-pass'); ann = await b.join('Ann'); });
after(async () => { await b?.stop(); h?.close(); });
test('On the board it has its colors, in a browser and on a terminal, until somebody changes or removes it', async () => {
  await boss.call('admin.module.save', { id: 'ftnet', enabled: true, values: { host: '127.0.0.1', port: h.port, pass: 'Net-Pass', me: ME + '@fidonet', hub: HUB, fixpass: 'FIX' } }); await boss.call('ftnet.add', { value: 'fsx_ads' }); await go(); h.out.push(['a.pkt', raw(AD)], ['b.pkt', raw('Only words')]); assert.match(await go(), /2 new posts/);
  const f = (await ann.call('forums.list')).find(x => x.name === 'FSX_ADS').id, l = (await ann.call('forums.threads', { forum: f })).rows, get = async () => (await Promise.all(l.map(x => ann.call('forums.thread', { id: x.id })))).flatMap(x => x.posts); const all = await Promise.all(l.map(x => ann.call('forums.thread', { id: x.id }))), at = all.findIndex(x => x.posts[0].art), ps = all.flatMap(x => x.posts), p = ps.find(x => x.art), q = ps.find(x => !x.art); assert.ok(p && q, 'only the drawing is kept twice'); assert.match(p.body, /^██ {5}██▀▀\n/);
  const t = await b.telnet('Ann', 'caller-pass'), key = t.text.match(/\[(.)\] Forums/)[1]; await t.type(key, 'Forum number'); t.s.write(`${(await ann.call('forums.list')).findIndex(x => x.id === f) + 1}\r`); await until(() => /Thread number/.test(t.text), 'the threads'); t.s.write(`${at + 1}\r`); await until(() => /example\.org/.test(t.text), 'the drawing'); assert.match(t.text, /██ {5}██/); t.s.destroy();
  await boss.call('forums.edit', { id: p.id, body: 'Changed' }); assert.equal((await get()).find(x => x.id === p.id).art, undefined);
});
