// A number is never used twice: an old link leads to what it was made for, or to nothing.
import test from 'node:test'; import assert from 'node:assert/strict'; import path from 'node:path'; import { DatabaseSync } from 'node:sqlite'; import { board } from './helpers.js';
const TABLES = ['files', 'videos', 'songs', 'art', 'polls', 'bounties', 'mail', 'playlists', 'song_lists', 'video_comments', 'song_comments'];
test('what is new does not get the number of what is gone, also after a restart', async () => {
  const b = await board({ signup_limit: 100 }); try {
    let boss = await b.login('Boss', 'sysop-pass'); const db = f => { const d = new DatabaseSync(path.join(b.dir, 'board.db')); d.exec('PRAGMA busy_timeout=4000'); try { return f(d); } finally { d.close(); } };
    assert.deepEqual(db(d => TABLES.filter(t => !d.prepare('SELECT 1 FROM tops WHERE name=?').get(t))), []); const draw = async () => (await boss.call('art.save', { title: 'x', body: 'x' })).id, poll = async () => { await boss.call('admin.save', { e: 'polls', row: { title: 'Q', questions: '? Yes or no\nYes\nNo' } }); return db(d => d.prepare('SELECT MAX(id) n FROM polls').get().n); };
    const a = await draw(), p = await poll(); await boss.call('art.remove', { id: a }); await boss.call('admin.delete', { e: 'polls', id: p }); await b.restart(); boss = await b.login('Boss', 'sysop-pass'); assert.equal(await draw(), a + 1); assert.equal(await poll(), p + 1);
    // Taken out together, or by the clean-up of somebody who left, it is the same.
    db(d => { for (const t of TABLES) { const top = d.prepare('SELECT id FROM tops WHERE name=?').get(t).id; const need = d.prepare(`PRAGMA table_info(${t})`).all().filter(c => c.notnull && c.dflt_value === null && !c.pk).map(c => c.name); d.exec('PRAGMA foreign_keys=OFF'); d.prepare(`INSERT INTO ${t}(id${need.map(c => ',' + c).join('')}) VALUES(?${need.map(() => ',1').join('')})`).run(top + 50); d.prepare(`DELETE FROM ${t} WHERE id=?`).run(top + 50); assert.equal(d.prepare('SELECT id FROM tops WHERE name=?').get(t).id, top + 50, t); } }); assert.ok(await draw() > 50);
  } finally { await b.stop(); }
});
