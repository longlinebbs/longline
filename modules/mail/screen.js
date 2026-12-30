import { cell, num, oops, pad, roomy, safe, size, when, wrap } from '../../lib/term/ui.js';
import * as mail from './service.js';
import { LONGEST, ownLetter, passed, signed } from '../../web/quote.js';

export const hear = { mail: d => d.from ? `|10*** New mail from ${safe(d.from)}: ${safe(d.subject)}` : null };
const BOX = { I: 'inbox', S: 'sent', '*': 'starred', D: 'drafts', T: 'trash' }, NAME = { sent: 'Mail you sent', starred: 'Starred', drafts: 'Drafts', trash: 'Trash' }, NONE = { starred: 'Nothing here. S under a letter gives it a star.', drafts: 'No drafts. A letter you do not finish in a browser is kept here.' };
export async function mailMenu(l, t) {
  let box = 'inbox', q = '', back = [0]; const to = (b, w = '') => { box = b; q = w; back = [0]; };
  for (;;) {
    const d = mail.folder(l, { folder: box, before: back.at(-1), q }), draft = box === 'drafts', from = draft ? back.at(-1) : 0, rows = d.rows.slice(from, from + 20), more = d.more || d.rows.length > from + 20; t.say(); t.rule(q ? `${box === 'trash' ? 'Trash' : draft ? 'Drafts' : 'Mail'} with “${safe(q)}”` : box === 'inbox' ? `Mail: ${d.counts.unread} unread` : NAME[box]); if (!rows.length) t.say(`|07${q ? 'No mail matches that.' : NONE[box] || 'Nothing here.'}`);
    await t.page(rows.map((m, i) => `|14${pad(i + 1, 3, true)} ${m.box === 'in' && !m.read_at ? '|10*' : ' '} |15${pad(safe(draft ? m.to_name || '(nobody yet)' : m.box === 'in' ? m.from_name : q || box === 'starred' ? `to ${m.to_name}` : m.to_name), 20)} |07${cell(m.subject || '(no subject)', roomy(t, 34))} |08${when(m.at)}${m.att ? ' +' : ''}`)); t.say();
    t.say(`|03Folders: |14I|03nbox, |14S|03ent, |14*|03 starred, |14D|03rafts${d.counts.drafts ? ` (${d.counts.drafts})` : ''}, |14T|03rash`);
    const s = (await t.line(`|03Number to read, |14W|03rite, |14F|03ind${more ? ', |14N|03ext' : ''}${back.length > 1 ? ', |14P|03revious' : ''}, |14X|03 to leave: `)).trim().toUpperCase();
    if (s === 'X' || !s) return; if (Object.hasOwn(BOX, s)) to(BOX[s]); else if (s === 'N') { if (more) back.push(draft ? from + 20 : rows.at(-1).k); } else if (s === 'P') { if (back.length > 1) back.pop(); } else if (s === 'W') await write(l, t);
    else if (s === 'F') { const w = (await t.line(`|03Words to find${box === 'trash' ? ' in the trash' : draft ? ' in your drafts' : ' in all your mail'}: `, { max: 60 })).trim(); to(w && !['trash', 'drafts'].includes(box) ? 'inbox' : box, w); }
    else if (num(s) && rows[num(s) - 1]) { const m = rows[num(s) - 1]; try { if (draft) await readDraft(l, t, m.id); else await readMail(l, t, m.id, m.box); } catch (e) { oops(t, e); } }
  }
}
// A draft can be sent from here, or gone on with a line at a time. Its files stay with it.
async function readDraft(l, t, id) {
  for (;;) {
    const d = mail.rpc.draft(l, { id }); t.say(); t.rule(safe(d.subject || '(no subject)')); t.say(`|03To: |15${safe(d.to || '(nobody yet)')}   |08saved ${when(d.at)}`); t.say(); await t.page(wrap(safe(d.body), Math.min(79, t.cols - 1))); for (const f of d.files) t.say(`|08Attached: ${safe(f.name)} (${size(f.size)})`); if (d.lost.length) t.say(`|12Not on the board any more: ${d.lost.map(safe).join(', ')}`); t.say();
    const k = await t.pick('|14S|03end it, |14A|03dd to it or change it, |14D|03elete it, or |14Enter|03 to go back: |15', ['S', 'A', 'D', '\r', 'X']), files = d.files.map(f => f.id);
    if (k === 'A') { const more = await t.compose('', { title: d.subject || 'Your draft', init: d.body, about: `draft ${d.id}`, most: 200000 }); if (more) { mail.rpc['draft.save'](l, { id: d.id, at: d.at, to: d.to, subject: d.subject, body: more, reply_to: d.reply_to, files }); t.say('|10Saved.'); } continue; }
    if (k === 'D') { if (await t.yes('Delete this draft? This cannot be undone.')) { mail.rpc['draft.drop'](l, { ids: d.id, at: d.at }); t.say('|07Deleted.'); return; } continue; } if (k !== 'S') return;
    const to = d.to || (await t.line('|03To: ', { max: 300, whole: true })).trim(); if (!to) continue; try { const r = await mail.send(l, { to, subject: d.subject, body: d.body, files, reply_to: d.reply_to, draft: d.id, draft_at: d.at }); t.say(`|10Sent to ${safe(r.to.join(', '))}.`); return; } catch (e) { oops(t, e); }
  }
}
async function readMail(l, t, id, box) {
  const m = mail.read(l, { id, box }); t.say(); t.rule(safe(m.subject)); t.say(`|03From: |15${safe(m.from)}   |03To: |15${m.to.map(x => safe(x.to_name)).join(', ')}   |08${when(m.at)}`); t.say(); await t.page(wrap(safe(m.body), Math.min(79, t.cols - 1))); for (const f of m.files) t.say(`|08Attached: ${safe(f.name)} (${size(f.size)}). Open your mail in a browser to save it.`); t.say();
  if (m.gone) { const k = await t.pick('|14P|03ut it back, |14D|03elete it for good, or |14Enter|03 to go back: |15', ['P', 'D', '\r', 'X']); if (k === 'P') { mail.rpc.back(l, { ids: id, box }); t.say('|07It is back.'); } if (k === 'D') { mail.remove(l, { ids: id, box, forever: true }); t.say('|07Deleted for good.'); } return; }
  const k = await t.pick(`|14R|03eply, |14F|03orward, ${m.star ? 'Un|14S|03tar' : '|14S|03tar'}, |14D|03elete, or |14Enter|03 to go back: |15`, ['R', 'F', 'S', 'D', '\r', 'X']); if (k === 'S') { mail.rpc.star(l, { items: [{ id, box }], on: !m.star }); t.say(m.star ? '|07The star is off.' : '|10It has a star. Press * in your mail to see them all.'); } if (k === 'F') await forward(l, t, m, box); if (k === 'D') { mail.remove(l, { ids: id, box }); t.say('|07Deleted. Press T in your mail to see the trash.'); } if (k === 'R') await write(l, t, m.from, /^re:/i.test(m.subject) ? m.subject : 'Re: ' + m.subject, ownLetter(m.body, m.from.includes('@')), m.id);
}
async function forward(l, t, m, box) {
  const to = (await t.line('|03Forward it to: ', { max: 300, whole: true })).trim(); if (!to) return t.say('|07Nothing sent.'); try { mail.resolve(l, to); } catch (e) { return oops(t, e); }
  const files = m.files.length && await t.yes(m.files.length > 1 ? `Send its ${m.files.length} files too?` : `Send its file too, ${safe(m.files[0].name)}?`); let note = ''; if (await t.yes('Write something above it?')) { note = await t.compose('', { title: `Above: ${m.subject}`, about: 'forward', does: 'send' }); if (!note) return t.say('|07Nothing sent.'); } const sig = l.user.settings.signature, above = note ? `${signed(note, sig)}\n\n` : '';
  try { const f = files ? mail.rpc.bring(l, { id: m.id, box }) : []; if (files && f.length < m.files.length) { const k = note && t.lost(note); if (!await t.yes('Some attachments are unavailable. Forward without them?')) return t.say(`|07Nothing sent.${note ? ' What you wrote is kept.' : ''}`); t.forget(k); t.wrote = note; }
    const r = await mail.send(l, { to, subject: /^fwd:/i.test(m.subject) ? m.subject : 'Fwd: ' + m.subject, body: `${above}${passed(`From ${m.from}, ${when(m.at)}:`, m.body, above.length)}`, files: f.map(x => x.id) }); t.say(`|10Sent to ${safe(r.to.join(', '))}.`); } catch (e) { oops(t, e); }
}
async function write(l, t, to, subject, quote, reply_to) { to ||= (await t.line('|03To: ', { max: 300, whole: true })).trim(); if (!to) return; try { mail.resolve(l, to); } catch (e) { return oops(t, e); } subject ||= await t.line('|03Subject: ', { max: 100 }); const sig = l.user.settings.signature, body = await t.compose(quote, { title: `${subject || 'Letter'}, to ${to}`, does: 'send', most: LONGEST - signed('x', sig).length + 1 }); if (!body) return t.say('|07Nothing sent.'); try { const r = await mail.send(l, { to, subject, body: signed(body, sig), reply_to }); t.say(`|10Sent to ${safe(r.to.join(', '))}.`); } catch (e) { t.wrote = ''; oops(t, e); try { mail.rpc['draft.save'](l, { to, subject, body, reply_to }); t.say('|07Your letter is kept in Drafts.'); } catch { t.wrote = body; t.untaken(); /* it was said why it did not go */ } } }
