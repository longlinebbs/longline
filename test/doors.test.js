// Doors: each one on the menu by itself, DOS doors in DOSBox-X, and scores from a door's own file.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { board, sleep } from './helpers.js';

const dosbox = spawnSync('sh', ['-c', 'command -v dosbox-x']).status === 0;
let b, boss, ann; before(async () => { b = await board({ signup_limit: 100 }); boss = await b.login('Boss', 'sysop-pass'); ann = await b.join('Ann'); }); after(() => b?.stop());
const menu = async () => (await ann.call('shell')).menu, find = (m, target) => m.flatMap(x => [x, ...(x.items || [])]).find(x => x.target === target);

test('Games and Doors are two menus, and a door that is on appears under Doors by itself', async () => {
  const m = await menu(); assert.ok(m.find(x => x.label === 'Games' && x.hotkey === 'G')); assert.ok(!m.find(x => x.label === 'Doors'), 'an empty menu is not shown');
  await boss.call('admin.save', { e: 'doors', id: null, row: { id: 'echo', name: 'Echo', runs: 'Linux', command: 'cat', charset: 'cp437', enabled: 1, minutes: 5 } }); assert.equal((await menu()).find(x => x.label === 'Doors').hotkey, 'O');
  const item = find(await menu(), 'door:echo'); assert.ok(item, 'it is on the menu'); assert.ok((await menu()).find(x => x.label === 'Doors').items.some(x => x.target === 'door:echo')); assert.equal(item.hotkey, 'E');
  await boss.call('admin.save', { e: 'doors', id: 'echo', row: { enabled: 0 } }); assert.ok(!find(await menu(), 'door:echo'), 'a door that is off is not shown');
  await boss.call('admin.delete', { e: 'doors', id: 'echo' }); const { DatabaseSync } = await import('node:sqlite'), d = new DatabaseSync(path.join(b.dir, 'board.db')); assert.equal(d.prepare(`SELECT COUNT(*) n FROM menu WHERE target='door:echo'`).get().n, 0, 'nor kept once it is deleted'); d.close();
});

test('a DOS door runs in DOSBox-X, talks over COM1 and finds its drop files on D:', { skip: dosbox ? false : 'DOSBox-X is not installed' }, async () => {
  const dir = path.join(b.dir, 'dos', 'tiny'); mkdirSync(dir, { recursive: true }); copyFileSync(path.join(import.meta.dirname, 'fake', 'DOOR.COM'), path.join(dir, 'DOOR.COM'));
  await boss.call('admin.save', { e: 'doors', id: null, row: { id: 'tiny', name: 'Tiny DOS', runs: 'DOS', command: 'DOOR.COM', cwd: dir, charset: 'cp437', enabled: 1, minutes: 5 } });
  const key = (await menu()).find(x => x.label === 'Doors').items.find(x => x.target === 'door:tiny').hotkey, t = await b.telnet('Ann', 'caller-pass');
  await t.type('O', 'Doors>'); await t.type(key, 'Drop file says: COM1:'); await t.expect('Q to leave'); t.send('hi there'); await t.expect('HI THERE'); t.send('q'); await t.expect('Goodbye from DOS'); await t.expect('Press a key'); t.send(' '); await t.expect('Doors>'); t.s.destroy();
});

test('a door needs a command, and a DOS door a folder that is there', async () => {
  const save = row => boss.call('admin.save', { e: 'doors', id: null, row: { id: 'half', name: 'Half', charset: 'cp437', enabled: 1, minutes: 5, ...row } });
  await assert.rejects(save({ runs: 'Linux', command: '  ' }), /Give the door a command/); await assert.rejects(save({ runs: 'DOS', command: 'GAME.EXE', cwd: '' }), /needs the folder/);
  await assert.rejects(save({ runs: 'DOS', command: 'GAME.EXE', cwd: '/nowhere/at/all' }), /There is no folder \/nowhere\/at\/all/);
});

test('a DOS door that says nothing down COM1 shows what it put on its own screen instead', { skip: dosbox ? false : 'DOSBox-X is not installed' }, async () => {
  const dir = path.join(b.dir, 'dos', 'broken'); mkdirSync(dir, { recursive: true }); copyFileSync(path.join(import.meta.dirname, 'fake', 'FAIL.COM'), path.join(dir, 'FAIL.COM'));
  await boss.call('admin.save', { e: 'doors', id: null, row: { id: 'broken', name: 'Broken', runs: 'DOS', command: 'FAIL.COM', cwd: dir, charset: 'cp437', enabled: 1, minutes: 5 } });
  const key = (await menu()).find(x => x.label === 'Doors').items.find(x => x.target === 'door:broken').hotkey, t = await b.telnet('Ann', 'caller-pass');
  await t.type('O', 'Doors>'); await t.type(key, 'closed without a word'); await t.expect('FOSSIL driver not found. Run TEDIT to set up node 1.'); await t.expect('Press a key'); assert.doesNotMatch(t.text, /mounted as|mount c/i, 'not where the folders are'); t.s.destroy();
  assert.ok((await boss.call('admin.log', {})).some(r => /Broken ended without a word.*FOSSIL driver not found/.test(r.what)), 'the sysop sees it in the log');
});

test('a door with a score file can have a bounty', async () => {
  const dir = path.join(b.dir, 'dos', 'scored'); mkdirSync(dir, { recursive: true }); const file = path.join(dir, 'SCORES.TXT'), write = n => writeFileSync(file, `\x1b[1;33m  Top traders\r\n  1. Ann ............ ${n}\r\n  2. Somebody Else .. 99,999\r\n  3. Boss ........... 10\r\n`);
  write('1,500'); await boss.call('admin.save', { e: 'doors', id: null, row: { id: 'trader', name: 'Trader', runs: 'Linux', command: 'true', cwd: dir, scores: 'SCORES.TXT', score_unit: 'net worth', charset: 'cp437', enabled: 1, minutes: 5 } });
  const games = (await boss.call('admin.schema')).entities.bounties.fields.find(f => f.k === 'game').t; assert.ok(games.includes('Trader'), games);
  await boss.call('admin.save', { e: 'bounties', row: { title: 'Trader of the week', game: 'Trader', prize: 100, ends: Date.now() + 2 * 864e5 } }); await sleep(5500);
  write('2,750'); const bt = (await ann.call('bounties.list')).find(x => x.title === 'Trader of the week'); assert.equal(bt.unit, 'net worth'); assert.deepEqual(bt.top.map(x => [x.name, x.n]), [['Ann', 1250]]);
});

test('nothing unexpected reached the log', () => { assert.doesNotMatch(b.log, /Error|at .*\.js:\d+/, b.log.slice(-1500)); });

test('the Checkup says when a door keeps its files where backups do not reach', async () => {
  const look = async () => (await boss.call('admin.check')).filter(x => /backups leave out/.test(x.what)).map(x => x.what).join(' | ');
  const kept = path.join(b.dir, 'dos', 'kept'), away = path.join(b.dir, 'elsewhere'), mine = path.join(b.dir, 'doors', 'mine'); for (const d of [kept, away, mine]) mkdirSync(d, { recursive: true });
  await boss.call('admin.save', { e: 'doors', id: null, row: { id: 'kept', name: 'Kept Game', runs: 'DOS', command: 'GAME.EXE', cwd: kept, charset: 'cp437', enabled: 1, minutes: 5 } });
  await boss.call('admin.save', { e: 'doors', id: null, row: { id: 'mine', name: 'Mine Game', runs: 'Linux', command: 'true', cwd: mine, charset: 'utf8', enabled: 1, minutes: 5 } });
  await boss.call('admin.save', { e: 'doors', id: null, row: { id: 'sys', name: 'System Game', runs: 'Linux', command: 'true', cwd: '/usr', charset: 'utf8', enabled: 1, minutes: 5 } });
  assert.equal(await look(), '', 'folders in dos and doors are backed up, and a system folder holds nothing of the board\'s');
  await boss.call('admin.save', { e: 'doors', id: null, row: { id: 'away', name: 'Away Game', runs: 'DOS', command: 'GAME.EXE', cwd: away, charset: 'cp437', enabled: 1, minutes: 5 } });
  assert.match(await look(), /Away Game keeps its files in .*elsewhere/); assert.doesNotMatch(await look(), /Kept Game|Mine Game|System Game/);
});
