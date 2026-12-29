// DOSBox-X for the Windows version: which of its files are kept, that only the right file is used, and where a door's folder is on another system.
import test from 'node:test'; import assert from 'node:assert/strict'; import crypto from 'node:crypto'; import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { DatabaseSync } from 'node:sqlite'; import { dosbox, fetchDosbox, folderOf, pick, RELEASE } from '../lib/dosbox.js'; import { dosConf, doors, panel } from '../lib/panel.js'; import { unzip, zip } from '../lib/zip.js';
const room = t => { const d = mkdtempSync(path.join(os.tmpdir(), 'll dosbox ')); t.after(() => rmSync(d, { recursive: true, force: true })); return d; }, B = s => Buffer.from(s);
const files = [['COPYING', B('GPL')], ['mingw-build/mingw/dosbox-x.exe', B('one')], ['mingw-build/mingw/README.txt', B('one')], ['mingw-build/mingw-sdl2/dosbox-x.exe', B('two')], ['mingw-build/mingw-sdl2/drivez/readme.txt', B('z')], ['mingw-build/mingw-sdl2/languages/de.lng', B('x')], ['mingw-build/mingw-sdl2/SarasaGothicFixed.ttf', B('x')], ['mingw-build/mingw-sdl2/../../../evil.txt', B('x')], ['mingw-build/mingw-sdl2/C:evil.txt', B('x')]];

test('one build is taken out of the two, and nothing lands outside its folder', () => {
  assert.deepEqual(pick(files).map(x => x[0]).sort(), ['COPYING.txt', 'dosbox-x.exe', 'drivez/readme.txt']); assert.equal(String(pick(files).find(x => x[0] === 'dosbox-x.exe')[1]), 'two'); assert.deepEqual(pick([['a.txt', B('')]]), []);
  assert.deepEqual(unzip(zip([['a/b.txt', B('x')]]), { most: 99 }).map(x => x[0]), ['b.txt'], 'as before for mail packets'); assert.deepEqual(unzip(zip([['a/b.txt', B('x')]]), { most: 99, paths: true }).map(x => x[0]), ['a/b.txt']);
});
test('only the right file is unpacked, and an older one stays when it is not', async t => {
  const into = path.join(room(t), 'dosbox-x'), b = zip(files), release = { url: 'https://x.invalid/', sha256: crypto.createHash('sha256').update(b).digest('hex') }, get = async () => new Response(b); assert.match(RELEASE.url, /^https:\/\/github\.com\/joncampbell123\/dosbox-x\/releases\/download\//); assert.match(RELEASE.sha256, /^[0-9a-f]{64}$/);
  assert.equal(await fetchDosbox(into, { release, get }), path.join(into, 'dosbox-x.exe')); assert.equal(readFileSync(path.join(into, 'dosbox-x.exe'), 'utf8'), 'two'); assert.ok(existsSync(path.join(into, 'drivez/readme.txt')));
  await assert.rejects(fetchDosbox(into, { release: { ...release, sha256: '0'.repeat(64) }, get }), /not the DOSBox-X that was expected/); await assert.rejects(fetchDosbox(into, { release, get: async () => new Response('', { status: 404 }) }), /could not be fetched: the server answered 404/); await assert.rejects(fetchDosbox('', {}), /installed version/);
  assert.equal(await fetchDosbox(into, { release, get }), path.join(into, 'dosbox-x.exe'), 'again, over the old one'); assert.deepEqual(readdirSync(path.dirname(into)), ['dosbox-x'], 'nothing is left beside it');
});
test('a door\'s folder is found after the board moved to another system', t => {
  const d = room(t), tw = path.join(d, 'dos', 'tw2002'), mine = path.join(d, 'doors', 'Mine'); mkdirSync(tw, { recursive: true }); mkdirSync(mine, { recursive: true });
  for (const x of [tw, 'dos/tw2002', '/var/lib/longline/dos/tw2002', '/var/lib/longline/dos/tw2002/', 'C:\\ProgramData\\Longline\\data\\dos\\tw2002']) assert.equal(path.resolve(folderOf(d, x)), tw, x); assert.equal(folderOf(d, 'D:\\x\\DOORS\\Mine'), mine);
  assert.equal(folderOf(d, ''), ''); assert.equal(folderOf(d, '/var/lib/longline/dos/none'), '/var/lib/longline/dos/none', 'one that is not here stays as it was written'); assert.ok(!folderOf(d, '/x/dos/../../etc').includes('..') || !existsSync(folderOf(d, '/x/dos/../../nowhere')));
});
test('what the Doors page lists, and how it opens a game', async t => {
  const d = room(t), dos = path.join(d, 'dos'); for (const x of ['tw2002', 'lord', 'both/one']) mkdirSync(path.join(dos, x), { recursive: true }); assert.deepEqual(doors(d).map(x => x[1]), Array(3).fill('Not a door yet'));
  const db = new DatabaseSync(path.join(d, 'board.db')); db.exec(`CREATE TABLE doors(name,runs,cwd,enabled); INSERT INTO doors VALUES('Trade	Wars','DOS','/var/lib/longline/dos/tw2002',1),('Gone','DOS','/x/dos/gone',1),('One','DOS','dos/both/one',0),('Shell','Linux','',1)`); db.close();
  assert.deepEqual(doors(d), [['Gone', 'Its folder is missing', '/x/dos/gone'], ['One', 'Off', path.join(dos, 'both/one')], ['Shell', 'A Linux program', ''], ['Trade Wars', 'On', path.join(dos, 'tw2002')], ['lord', 'Not a door yet', path.join(dos, 'lord')]]);
  const c = dosConf('C:\\Program Data\\tw'); assert.match(c, /^mount c "C:\\Program Data\\tw"\r$/m); const old = process.env.LONGLINE_DOSBOX; t.after(() => { if (old === undefined) delete process.env.LONGLINE_DOSBOX; else process.env.LONGLINE_DOSBOX = old; }); process.env.LONGLINE_DOSBOX = path.join(d, 'no.exe'); assert.equal(dosbox(), ''); await assert.rejects(panel('dos', [dos], { dir: d }), /not here yet/);
  assert.equal((await panel('doors', [], { dir: d })).split('\n')[0], `\t${dos}`); const fake = path.join(d, 'fake'); writeFileSync(fake, '#!/bin/sh\ncp "$2" "$PWD/seen.conf"\n'); chmodSync(fake, 0o755); process.env.LONGLINE_DOSBOX = fake; await assert.rejects(panel('dos', [path.join(dos, 'none')], { dir: d }), /not there/);
  assert.equal(await panel('dos', [path.join(dos, 'lord')], { dir: d }), 'open'); const seen = path.join(dos, 'lord', 'seen.conf'); for (let n = 0; n < 50 && !existsSync(seen); n++) await new Promise(ok => setTimeout(ok, 50)); assert.ok(existsSync(seen));
});
