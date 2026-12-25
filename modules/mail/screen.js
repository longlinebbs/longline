import { cell, num, oops, pad, roomy, safe, size, when, wrap } from '../../lib/term/ui.js';
import * as mail from './service.js';

export const hear = { mail: d => d.from ? `|10*** New mail from ${safe(d.from)}: ${safe(d.subject)}` : null };
export async function mailMenu(l, t) {
  let box = 'in', before = 0;
  for (;;) {
    const d = box === 'trash' ? mail.folder(l, { folder: 'trash', before }) : mail.list(l, { box, before }); t.say(); t.rule(box === 'trash' ? 'Trash' : box === 'in' ? `Mail: ${d.unread} unread` : 'Mail you sent'); if (!d.rows.length) t.say('|07Nothing here.');
    await t.page(d.rows.slice(0, 20).map((m, i) => `|14${pad(i + 1, 3, true)} ${box === 'in' && !m.read_at ? '|10*' : ' '} |15${pad(safe((m.box || box) === 'in' ? m.from_name : m.to_name), 20)} |07${cell(m.subject, roomy(t, 34))} |08${when(m.at)}${m.att ? ' +' : ''}`)); t.say();
    const s = (await t.line('|03Number to read, |14W|03rite, |14S|03ent or |14I|03n box, |14T|03rash, |14N|03ext, |14X|03 to leave: ')).trim().toUpperCase();
    if (s === 'X' || !s) return; if (s === 'S') { box = 'out'; before = 0; } else if (s === 'I') { box = 'in'; before = 0; } else if (s === 'T') { box = 'trash'; before = 0; } else if (s === 'N') before = (r => r?.k || r?.id || 0)(d.rows.slice(0, 20).at(-1)); else if (s === 'W') await write(l, t); else if (num(s) && d.rows[num(s) - 1]) try { await readMail(l, t, d.rows[num(s) - 1].id, d.rows[num(s) - 1].box || box); } catch (e) { oops(t, e); }
  }
}
async function readMail(l, t, id, box) {
  const m = mail.read(l, { id, box }); t.say(); t.rule(safe(m.subject)); t.say(`|03From: |15${safe(m.from)}   |03To: |15${m.to.map(x => safe(x.to_name)).join(', ')}   |08${when(m.at)}`); t.say(); await t.page(wrap(safe(m.body), Math.min(79, t.cols - 1))); for (const f of m.files) t.say(`|08Attached: ${safe(f.name)} (${size(f.size)}). Open your mail in a browser to save it.`); t.say();
  if (m.gone) { const k = await t.pick('|14P|03ut it back, |14D|03elete it for good, or |14Enter|03 to go back: |15', ['P', 'D', '\r', 'X']); if (k === 'P') { mail.rpc.back(l, { ids: id, box }); t.say('|07It is back.'); } if (k === 'D') { mail.remove(l, { ids: id, box, forever: true }); t.say('|07Deleted for good.'); } return; }
  const k = await t.pick('|14R|03eply, |14F|03orward, |14D|03elete, or |14Enter|03 to go back: |15', ['R', 'F', 'D', '\r', 'X']); if (k === 'F') await forward(l, t, m, box); if (k === 'D') { mail.remove(l, { ids: id, box }); t.say('|07Deleted. Press T in your mail to see the trash.'); } if (k === 'R') await write(l, t, m.from, /^re:/i.test(m.subject) ? m.subject : 'Re: ' + m.subject, m.body, m.id);
}
async function forward(l, t, m, box) {
  const to = (await t.line('|03Forward it to: ', { max: 300 })).trim(); if (!to) return t.say('|07Nothing sent.'); try { mail.resolve(l, to); } catch (e) { return oops(t, e); }
  let note = ''; if (await t.yes('Write something above it?')) { note = await t.compose(); if (!note) return t.say('|07Nothing sent.'); } const files = m.files.length && await t.yes(m.files.length > 1 ? `Send its ${m.files.length} files too?` : `Send its file too, ${safe(m.files[0].name)}?`), sig = l.user.settings.signature;
  try { const f = files ? mail.rpc.bring(l, { id: m.id, box }) : []; if (files && f.length < m.files.length && !await t.yes('Not all of its files can come along. Send it anyway?')) return t.say('|07Nothing sent.');
    const r = await mail.send(l, { to, subject: /^fwd:/i.test(m.subject) ? m.subject : 'Fwd: ' + m.subject, body: `${note}${note && sig ? `\n\n-- \n${sig}` : ''}${note ? '\n\n' : ''}From ${m.from}, ${when(m.at)}:\n${m.body.split('\n').map(x => '> ' + x).join('\n')}`, files: f.map(x => x.id) }); t.say(`|10Sent to ${safe(r.to.join(', '))}.`); } catch (e) { oops(t, e); }
}
async function write(l, t, to, subject, quote, reply_to) { to ||= (await t.line('|03To: ', { max: 300 })).trim(); if (!to) return; try { mail.resolve(l, to); } catch (e) { return oops(t, e); } subject ||= await t.line('|03Subject: ', { max: 100 }); const body = await t.compose(quote); if (!body) return t.say('|07Nothing sent.'); const sig = l.user.settings.signature; try { const r = await mail.send(l, { to, subject, body: sig ? `${body}\n\n-- \n${sig}` : body, reply_to }); t.say(`|10Sent to ${safe(r.to.join(', '))}.`); } catch (e) { oops(t, e); } }
