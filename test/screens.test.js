// The drawings at the top of the menu and of every module, and the variables in them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { board } from './helpers.js';
import { fromCodes } from '../web/ansi.js';
const no = (p, re) => assert.rejects(p, e => re.test(e.message) || assert.fail(`wrong refusal: ${e.message}`));

test('every part of the board has a screen of its own, and only the sysop changes them', async () => {
  const b = await board({ public_url: 'https://board.test', contact: '|12red {username}' }); try {
    const boss = await b.login('Boss', 'sysop-pass'), ann = await b.join('Ann'), all = await boss.call('admin.screens'), by = id => all.find(s => s.id === id);
    for (const m of readdirSync(new URL('../modules/', import.meta.url))) if (!['home', 'notices', 'cosysop', 'terminal', 'qwknet', 'ftnet', 'ftnet2', 'ftnet3', 'ftnet4'].includes(m)) { assert.ok(by(m)?.body, m); const g = fromCodes(by(m).body); assert.ok(g.every(r => r.length <= 79) && g.length <= 9, `${m} fits on 80 columns`); } assert.equal(by('main').place, 'terminal'); assert.ok(by('login').body.includes('{board_name}'));
    for (const m of ['admin.screens', 'admin.screen.save', 'admin.screen.reset']) await no(ann.call(m, { id: 'chat', body: 'x' }), /sysop/); await no(boss.call('admin.screen.save', { id: 'nowhere', body: 'x' }), /no such/); await no(boss.call('admin.screen.save', { id: 'main', place: 'both' }), /where/);
    const menu = async c => (await c.call('shell')).menu.find(m => m.label === 'Games'); assert.equal((await menu(ann)).screen, true); assert.ok((await ann.call('screen', { id: 'menu:' + (await menu(ann)).id })).body.length > 50);
    await boss.call('admin.screen.save', { id: 'mail', body: '|10MINE {username:8}| {nope} {contact}' }); assert.equal((await ann.call('screen', { id: 'mail' })).body, '|10MINE Ann     | {nope} │12red username', 'what a setting says cannot change the colours or name another variable'); assert.equal((await boss.call('screen', { id: 'mail' })).body.slice(3, 17), 'MINE Boss    |');
    const t = await b.telnet('Ann', 'caller-pass'); assert.match(t.text, /Signed in as Ann/); await t.type('M', 'MINE Ann'); await t.expect('to leave'); await t.type('X', 'Main menu>');
    await boss.call('admin.screen.save', { id: 'mail', place: 'terminal' }); assert.equal((await ann.call('screen', { id: 'mail' })).body, ''); assert.equal((await ann.call('shell')).mods.find(m => m.id === 'mail').screen, false); await boss.call('admin.screen.save', { id: 'mail', place: 'off' }); t.clear(); await t.type('M', 'to leave'); assert.doesNotMatch(t.text, /MINE/); await t.type('X', 'Main menu>');
    await boss.call('admin.screen.save', { id: 'main', body: 'Press H or M', list: false }); t.clear(); t.send('\r\n'); await t.expect('Press H or M'); await t.expect('Main menu>'); assert.doesNotMatch(t.text, /\[H\] Chat/); await boss.call('admin.screen.reset', { id: 'main' }); t.clear(); t.send('\r\n'); await t.expect('[H] Chat'); t.s.destroy();
    assert.equal((await boss.call('admin.screen.reset', { id: 'mail' })).place, 'both'); // the newspaper has its name at the top of its page already
    const paper = async () => (await ann.call('screen', { id: 'daily' })).body, place = async () => (await boss.call('admin.screens')).find(x => x.id === 'daily').place; assert.equal(await paper(), ''); assert.equal(await place(), 'terminal'); await boss.call('admin.screen.save', { id: 'daily', place: 'both' }); assert.match(await paper(), /T H E   L O N G L I N E/); await boss.call('admin.screen.reset', { id: 'daily' }); assert.equal(await paper(), ''); await boss.call('admin.screen.save', { id: 'daily', body: 'MY OWN' }); assert.equal(await paper(), 'MY OWN', 'one that the sysop drew is shown'); await boss.call('admin.screen.reset', { id: 'daily' }); await boss.call('admin.module.save', { id: 'mail', lock: 'VIP' }); await no(ann.call('screen', { id: 'mail' }), /not open/);
    await boss.call('admin.screen.save', { id: 'login', body: 'Hello{username:4}. {board_name}' }); assert.equal((await (await fetch(b.url + '/api/front')).json()).page.body, 'Hello    . Longline BBS', 'nobody has signed in yet'); await no(boss.call('admin.screen.save', { id: 'login', body: ' ' }), /Draw something/); await boss.call('admin.screen.reset', { id: 'login' }); assert.equal((await boss.call('admin.screens'))[0].own, false);
    const vars = await ann.call('vars'); assert.ok(vars.length > 20 && vars.every(v => v.label && v.w > 0 && typeof v.now === 'string')); assert.equal(vars.find(v => v.k === 'username').now, 'Ann'); assert.equal(vars.find(v => v.k === 'online').now, '2'); assert.equal(vars.find(v => v.k === 'newest_member').now, 'Ann');
    await boss.call('account.settings', { hidden: true }); assert.notEqual((await ann.call('vars')).find(v => v.k === 'last_visitor').now, 'Boss', 'somebody who hides is not named'); assert.doesNotMatch(b.log, /TypeError|SQLITE|uncaught|unhandled|\{\w+\}:/);
  } finally { await b.stop(); }
});

test('every drawing is a page among the pages', async () => {
  const b = await board({ signup_limit: 100 }); try {
    const boss = await b.login('Boss', 'sysop-pass'), ann = await b.join('Ann'), list = async () => (await boss.call('admin.list', { e: 'pages' })).rows, get = async t => (await list()).find(p => p.title === t), save = (r, row) => boss.call('admin.save', { e: 'pages', id: r.key || r.slug, row }), see = async id => ann.call('screen', { id });
    const all = await list(), screens = await boss.call('admin.screens'); assert.equal(all.filter(p => p.key).length, screens.length - 1, 'all but the welcome, which is one already'); assert.equal(all.filter(p => p.title === 'Welcome').length, 1); for (const n of ['Main menu', 'Games menu', 'Doors menu', 'Information menu', 'Information', 'Chat', 'Bulletin', 'House rules']) assert.ok(all.some(p => p.title === n), n); assert.deepEqual(all.map(p => p.title), [...all.map(p => p.title)].sort((x, y) => x.localeCompare(y)), 'in one order'); assert.equal(new Set(all.map(p => p.slug)).size, all.length);
    // Saved as it came, it goes on following the original. Changed, it is theirs, under both tabs.
    let r = await get('Chat'); assert.equal(r.kind, 'ansi'); assert.equal(r.own, false); await save(r, { slug: r.slug, title: r.title, kind: r.kind, body: r.body, lock: '' }); assert.equal((await get('Chat')).own, false); await save(r, { title: 'Talk', kind: 'ansi', body: '|12Hello {username}', lock: '' }); r = await get('Talk'); assert.equal(r.own, true); assert.equal((await see('chat')).body, '|12Hello Ann'); assert.equal((await boss.call('admin.screens')).find(s => s.id === 'chat').title, 'Talk');
    // As text, and for those with a key.
    await save(r, { kind: 'text', body: 'Be kind, {username}.\n\n- one\n- two' }); let s = await see('chat'); assert.equal(s.kind, 'text'); assert.match(s.body, /Be kind, Ann/); const t = await b.telnet('Ann', 'caller-pass'); await t.type('H', 'You are in Main'); assert.match(t.text, /Be kind, Ann\./); await t.type('x', 'Main menu>'); await save(r, { lock: 'operator' }); assert.equal((await see('chat')).body, ''); assert.notEqual((await boss.call('screen', { id: 'chat' })).body, ''); t.clear(); await t.type('H', 'You are in Main'); assert.doesNotMatch(t.text, /Be kind/); t.s.destroy();
    assert.equal((await boss.call('admin.screens')).find(x => x.id === 'chat').text, true); await boss.call('admin.screen.save', { id: 'chat', body: '|10drawn' }); assert.equal((await get('Talk')).kind, 'ansi', 'drawing it makes it a drawing'); await boss.call('admin.delete', { e: 'pages', id: r.key }); r = await get('Chat'); assert.deepEqual([r.own, r.lock, r.kind], [false, '', 'ansi']); assert.match((await see('chat')).body, /In chat now/);
    await save(await get('Main menu'), { body: '|14Mine' }); assert.equal((await boss.call('admin.screens')).find(x => x.id === 'main').body, '|14Mine'); await save(await get('Bulletin'), { body: 'News', title: 'Bulletin' }); assert.equal((await get('Bulletin')).body, 'News');
    const no = (p, re) => assert.rejects(p, re); await no(save({ key: 'screen:nowhere' }, { body: 'x' }), /no such screen/); await no(save(r, { title: '' }), /title/); await no(save(r, { kind: 'html' }), /text or ansi/); await no(ann.call('admin.save', { e: 'pages', id: r.key, row: { body: 'x' } }), /sysop/); await no(ann.call('admin.delete', { e: 'pages', id: r.key }), /sysop/);
  } finally { await b.stop(); }
});

test('the welcome shows before sign-in even with the Information module off', async () => {
  const b = await board(); try {
    const boss = await b.login('Boss', 'sysop-pass'); await boss.call('admin.screen.save', { id: 'login', body: '|14Knock knock' }); await boss.call('admin.module.save', { id: 'pages', enabled: false });
    const t = await b.telnet(); assert.match(t.text, /Knock knock[\s\S]*Your username/); t.s.destroy();
    const f = await (await fetch(b.url + '/api/front')).json(); assert.match(JSON.stringify(f), /Knock knock/);
  } finally { await b.stop(); }
});

test('a submenu with nothing open in it is left out of the terminal menu', async () => {
  const b = await board(); try {
    const boss = await b.login('Boss', 'sysop-pass'); let t = await b.telnet('Boss', 'sysop-pass'); await t.expect('Main menu>'); assert.match(t.text, /\[I\] Information/); t.s.destroy();
    await boss.call('admin.module.save', { id: 'pages', enabled: false }); t = await b.telnet('Boss', 'sysop-pass'); await t.expect('Main menu>'); assert.doesNotMatch(t.text, /Information/); t.send('I'); await t.expect('Main menu>'); t.s.destroy();
    assert.ok(!(await boss.call('shell')).menu.some(m => m.label === 'Information'));
  } finally { await b.stop(); }
});

test('the name of the board has to fit above the menu', async () => {
  const b = await board(); try {
    const boss = await b.login('Boss', 'sysop-pass'), name = v => boss.call('admin.config', { values: { board_name: v } });
    await no(name('d'.repeat(41)), /up to 40/); await no(name('   '), /Give the board a name/); await name('The Dark Side of the Moon BBS'); assert.equal((await (await fetch(b.url + '/api/front')).json()).name, 'The Dark Side of the Moon BBS');
  } finally { await b.stop(); }
});
