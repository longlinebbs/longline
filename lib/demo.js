// The sample callers, posts and files for `longline demo`.
import crypto from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { all, run } from './db.js';
import { createUser, now, setConfig, sha } from './core.js';
import { WELCOME } from './seed.js';
import { saveSettings } from './modules.js';
import { full } from './uploads.js';
import * as forums from '../modules/forums/service.js';
import * as mail from '../modules/mail/service.js';
import * as libs from '../modules/libs/service.js';

export async function demo() {
  setConfig('board_name', 'Longline BBS Demo'); setConfig('tagline', 'A sample board to look around in. The people here are made up.'); const P = 'demo-pass';
  const mk = (name, cls, location, interests, about) => createUser({ name, pass: P, cls, profile: { location, interests, about } }, true);
  const ada = await mk('Sysop', 'SYSOP', 'Duluth, MN', 'Keeping the lights on', 'I run this place.'), vera = await mk('Vera Lund', 'OPERATOR', 'Tromsø', 'Radio, knitting, packet'), moss = await mk('Mossback', 'SUPPORTER', 'Baton Rouge, LA', 'Boats, modems'), kit = await mk('Kit Arroyo', 'MEMBER', 'Albuquerque, NM', 'Pixel art, Amiga'), dov = await mk('Dov', 'MEMBER', 'Haifa', 'Compilers'), ines = await mk('Ines P.', 'MEMBER', 'Porto', 'Text adventures');
  const as = u => ({ user: u, can: () => true, at() {}, event() {} }); const t = (forum, u, subject, body, ...r) => { const x = forums.start(as(u), { forum, subject, body }); for (const [w, b] of r) forums.reply(as(w), { thread: x.thread, body: b }); return x.thread; };
  t(1, ada, 'New disks, same number', 'The board moved to a new machine on Sunday. All your files came along. If something is missing, tell me in Help.', [moss, 'Feels quicker from here. Thanks for doing it on a Sunday.']);
  t(2, kit, 'Hello from Albuquerque', 'Long-time reader, first-time poster. I draw for the Art library and I still have a working 1200 baud modem, which I will not be using.', [vera, 'Welcome, Kit. We could use a new welcome screen if you are looking for work.'], [kit, '> We could use a new welcome screen\n\nI have **three** half-finished ones. Give me a week.'], [dov, 'Post the half-finished ones too.']);
  t(4, dov, 'Recapping a C128: worth it?', 'Found one at a market for less than lunch. It powers on, the 80-column side is dead.\n\n- power supply is fine\n- video chip gets hot in seconds\n- keyboard is perfect\n\nFix it or keep it for parts?', [moss, 'If the chip is hot in seconds, the RAM beside it is the usual suspect. Check for shorts with `diode mode` before you order anything.'], [ines, 'Fix it. Parts machines become guilt machines.'], [dov, 'Guilt machines is right. Ordering the RAM.']);
  t(5, ines, 'Undertow: how do you get past the causeway?', 'I keep getting washed back to the slip. Is there a trick to the tide or am I just slow?', [vera, 'Wait on the slip until the water goes out, then go straight through. Do not stop to fight the crab.']);
  t(3, moss, 'Reading the board from a real terminal', 'For anyone asking: plain Telnet works once the sysop turns it on, and it works out whether you want CP437 or UTF-8 by itself. No settings to change.');
  const q = [{ text: 'Which night suits you for the weekly chat?', kind: 'one', options: ['Tuesday', 'Thursday', 'Sunday'] }, { text: 'What should we talk about?', kind: 'multi', options: ['Retro hardware', 'Games', 'Radio', 'Anything at all'] }];
  run('INSERT INTO polls(title,descr,questions,at) VALUES(?,?,?,?)', 'Weekly chat night', 'We will go with whatever wins by Friday.', JSON.stringify(q), now()); [[moss, 1, [0, 2]], [kit, 1, [3]], [dov, 0, [0]], [vera, 1, [2, 3]]].forEach(([u, a, b]) => run('INSERT INTO ballots(poll,uid,answers,at) VALUES(1,?,?,?)', u.id, JSON.stringify([a, b]), now()));
  mail.deliver({ from_id: vera.id, from_name: vera.name, to: [[ada.id, ada.name]], subject: 'Kit for the welcome screen?', body: 'Kit has offered to draw a new welcome screen. I said yes on your behalf, which I realise is not strictly my job.\n\nShall I send over the measurements?' }); mail.deliver({ from_id: moss.id, from_name: moss.name, to: [[ada.id, ada.name]], subject: 'Dues', body: 'Cheque is in the post. An actual cheque, in the actual post.' });
  const on = (title, days, hr, repeat, dest, note) => { const d = new Date(); d.setHours(hr, 0, 0, 0); d.setDate(d.getDate() + days); if (d < now()) d.setDate(d.getDate() + (repeat ? 7 : 1)); run(`INSERT INTO events(uid,title,note,at,ends,dest,repeat,lock,tz,skips,who,made) VALUES(0,?,?,?,?,?,?,'',?,'[]','Sysop',?)`, title, note, d.getTime(), d.getTime() + 3600000, dest, repeat, Intl.DateTimeFormat().resolvedOptions().timeZone, now()); };
  on('Trivia night', 0, 21, 'week', '#/module/trivia', 'Ten questions. Bring a friend.'); on('Drop Four tournament', 2, 20, '', '#/module/dropfour', 'Everybody plays everybody.'); on('Weekly chat night', 4, 20, 'week', '#/chat', '');
  saveSettings('chat', { past: true }); const say = (u, k, s, ago) => run('INSERT INTO chatlog(ch,kind,uid,who,text,at) VALUES(?,?,?,?,?,?)', 'Main', k, u.id, u.name, s, now() - ago * 60000); say(moss, 'say', 'anyone else losing the ball game on the radio tonight', 26); say(vera, 'say', 'It is four in the morning here. I am losing sleep.', 25); say(ines, 'act', 'pours a coffee for Vera Lund.', 24); say(dov, 'say', 'RAM arrived for the C128. Wish me luck.', 9); say(moss, 'say', 'luck. take pictures', 8);
  // Spread the sample posts over the past few days so the lists read naturally.
  const posts = all('SELECT id,thread FROM posts ORDER BY id'); posts.forEach((p, i) => { const at = now() - (posts.length - i) * 5.3 * 3600000; run('UPDATE posts SET at=? WHERE id=?', at, p.id); run('UPDATE threads SET last_at=?, at=MIN(at,?) WHERE id=?', at, at, p.thread); });
  run('UPDATE users SET created=?', now() - 400 * 864e5); run('UPDATE mail SET at=at-id*7200000');
  const file = (lib, u, name, descr, body) => { const id = crypto.randomUUID(), rel = path.join(id.slice(0, 2), id), b = Buffer.from(body); mkdirSync(path.dirname(full(rel)), { recursive: true }); writeFileSync(full(rel), b); const up = Number(run('INSERT INTO uploads(uid,name,size,sha,path,at) VALUES(?,?,?,?,?,?)', u.id, name, b.length, sha(b), rel, now()).lastInsertRowid); libs.add(as(u), { lib, upload: up, descr }); };
  file(1, ada, 'house-rules.txt', 'The short version. Please read before your first post.', 'Be decent to each other.\n'.repeat(20)); file(1, ada, 'user-guide.txt', 'Commands for chat, and how to read the board in the terminal.', '/help lists the commands.\n'.repeat(90)); file(3, kit, 'poles-at-dusk.ans', 'First of the three half-finished ones. 60 columns.', WELCOME); file(2, dov, 'c128-ram-test.bas', 'Walks the second 64K bank and prints bad addresses.', '10 REM C128 RAM TEST\n'.repeat(40));
  const h = Math.floor(now() / 3600000); for (let i = 1; i < 24 * 13; i++) { const hr = new Date((h - i) * 3600000).getHours(), k = Math.max(0.15, Math.sin((hr - 8) / 24 * Math.PI * 2 - 0.6) + 0.75); const n = Math.round(k * (9 + (i * 7919 % 7))); run('INSERT OR IGNORE INTO stats(hour,calls,peak,posts,mail,chat,minutes) VALUES(?,?,?,?,?,?,?)', h - i, n, Math.round(n / 2), Math.round(n / 4), Math.round(n / 5), n * 6, n * 11); }
  run('UPDATE users SET last_call=?, calls=40+id*7 WHERE id>0', now() - 3600000); return { pass: P };
}
