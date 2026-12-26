// Offline mail in a terminal: the packet goes and the replies come by ZMODEM.
import { can, refusals, sendFiles, takeFiles } from '../../lib/term/transfer.js';
import { cfg } from '../../lib/core.js';
import { num, oops, pad, safe, size, when, wrap } from '../../lib/term/ui.js';
import * as qwk from './service.js';

const n = (x, one, many = one + 's') => `${x.toLocaleString('en')} ${x === 1 ? one : many}`;
const HOW = id => ['An offline reader is a program on your own computer. It opens a packet of messages from the board, and you read and answer them without a connection, for as long as you like.', `1. Get your packet here. It is a file called ${id}.QWK, with the posts and letters that you have not read.`, '2. Open it in your reader. MultiMail is one, for Linux, Windows and macOS. It is free, and other readers for QWK packets work too. On Linux it also needs the programs zip and unzip.', `3. Write your replies there, and let the reader make the reply packet. It is called ${id}.REP.`, '4. Send that file here. Each reply goes into its own thread, and each letter to the person it is for.', 'What is in a packet counts as read on the board once you have it. If it did not arrive, you can get the same one again for a day.'];
const WORDS = { auto: 'let the board tell', dos: 'DOS (CP437)', utf8: 'UTF-8' };
async function forums(l, t) {
  for (;;) {
    const s = qwk.status(l); t.say(); t.rule('What goes in your packet'); await t.page([`|14  W |15Letters in your replies: |07${WORDS[s.words]}`, ...(s.canMail ? [`|14  L ${s.mail ? '|10yes' : '|08no '} |15Letters`] : []), ...s.forums.map((f, i) => `|14${pad(i + 1, 3, true)} ${f.on ? '|10yes' : '|08no '} |15${pad(safe(f.name), 30)}|07${f.fresh ? n(f.fresh, 'new post') : ''}`)]);
    const a = (await t.line(`|03Number to turn on or off, |14A|03ll, |14N|03one, |14W${s.canMail ? '|03, |14L' : ''}|03, or Enter to go back: `)).trim().toUpperCase(); if (!a || a === 'X') return; const on = s.forums.filter(f => f.on).map(f => f.id), f = s.forums[num(a) - 1];
    if (a === 'W') qwk.choose(l, { words: { auto: 'dos', dos: 'utf8', utf8: 'auto' }[s.words] }); else if (a === 'L') qwk.choose(l, { mail: !s.mail }); else if (a === 'A') qwk.choose(l, { on: s.forums.map(x => x.id) }); else if (a === 'N') qwk.choose(l, { on: [] }); else if (f) qwk.choose(l, { on: f.on ? on.filter(x => x !== f.id) : [...on, f.id] });
  }
}
async function fetch_(l, t) { const p = qwk.packet(l), r = await sendFiles(l, t, [p]); if (r.done.length) { p.took(); t.say(`|10${p.name} went over. |07What is in it counts as read now.`); } else t.say(r.why ? '|07It did not arrive. Nothing counts as read, and the packet is kept here for a day.' : '|07Your terminal program did not want it. It may have a file of that name. Nothing counts as read.'); }
async function get(l, t, days, rest = false) { const r = qwk.make(l, { days, rest }); if (!r.posts && !r.letters) return t.say('|07There is nothing new for your packet.'); t.say(`|07Your packet has |15${n(r.posts, 'post')}|07 and |15${n(r.letters, 'letter')}|07, ${size(r.size)}.${r.more ? r.older ? ' There is more. Press R for the rest after this.' : ' There is more. Get another one after this.' : ''}`); await fetch_(l, t); }
async function send(l, t) {
  const r = await takeFiles(l, t, { mb: 8, most: 1 }); refusals(t, r.refused); if (!r.files.length) { if (!r.why && !r.refused.length) t.say('|07Nothing came.'); return; } const x = await qwk.send(l, { upload: r.files[0].id });
  t.say(`|10${n(x.ok, 'reply', 'replies')} posted.`); await t.page(x.rows.map(y => y.ok ? [`|15${safe(y.what)}`, `  |07${safe(y.where)}`] : y.again ? [`|15${safe(y.what)}`, '  |08Was posted before, so not again.'] : [`|15${safe(y.what)}`, ...wrap(safe(y.why), 74).map(z => '  |12' + z)])); if (x.bad) t.say('|07You can send the same packet again later. Only what was not posted is tried.');
}
export async function menu(l, t) {
  for (;;) {
    const s = qwk.status(l), z = can(t); t.say(); t.rule('Offline mail'); t.say(s.posts || s.letters ? `|07For your next packet: |15${n(s.posts, 'post')}|07 and |15${n(s.letters, 'letter')}|07.` : '|07There is nothing new for a packet.'); if (s.last) t.say(`|08Your last one, from ${when(s.last.at)}, is kept for a day.`);
    if (!z) { t.say(); for (const x of wrap(`Packets go by ZMODEM, over Telnet or SSH in a program such as SyncTERM. In a browser, use this page: ${cfg('public_url')}/#/qwk`, 76)) t.say('|07' + x); }
    const k = await t.pick(`${z ? '|14G|03et what is new, |14D|03ays back, ' : ''}${z && s.rest ? '|14R|03est of the older ones, ' : ''}${z && s.last ? '|14L|03ast one again, ' : ''}${z ? '|14S|03end replies, ' : ''}|14C|03hoose forums, |14H|03ow it works, |14X|03 to leave: `, [...(z ? ['G', 'D', 'S'] : []), ...(z && s.rest ? ['R'] : []), ...(z && s.last ? ['L'] : []), 'C', 'H', 'X', '\r']); if (k === 'X' || k === '\r') return;
    try { if (k === 'G') await get(l, t, 0); if (k === 'D') { const d = num(await t.line('|03From how many days back, read or not: ', { max: 4 })); if (d) await get(l, t, d); } if (k === 'R') await get(l, t, 0, true); if (k === 'L') await fetch_(l, t); if (k === 'S') await send(l, t); if (k === 'C') await forums(l, t); if (k === 'H') { t.say(); await t.page(HOW(s.id).flatMap((x, i) => [...(i ? [''] : []), ...wrap(x, 76).map(y => '|07' + y)])); await t.pause(); } } catch (e) { oops(t, e); }
  }
}
