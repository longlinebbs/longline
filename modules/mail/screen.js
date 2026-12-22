import { cell, num, oops, pad, roomy, safe, size, when, wrap } from '../../lib/term/ui.js';
import * as mail from './service.js';

export const hear = { mail: d => d.from ? `|10*** New mail from ${safe(d.from)}: ${safe(d.subject)}` : null };
export async function mailMenu(l, t) {
  let box = 'in', before = 0;
  for (;;) {
    const d = mail.list(l, { box, before }); t.say(); t.rule(box === 'in' ? `Mail: ${d.unread} unread` : 'Mail you sent'); if (!d.rows.length) t.say('|07Nothing here.');
    await t.page(d.rows.slice(0, 20).map((m, i) => `|14${pad(i + 1, 3, true)} ${box === 'in' && !m.read_at ? '|10*' : ' '} |15${pad(safe(box === 'in' ? m.from_name : m.to_name), 20)} |07${cell(m.subject, roomy(t, 34))} |08${when(m.at)}${m.att ? ' +' : ''}`)); t.say();
    const s = (await t.line('|03Number to read, |14W|03rite, |14S|03ent or |14I|03n box, |14N|03ext page, |14X|03 to leave: ')).trim().toUpperCase();
    if (s === 'X' || !s) return; if (s === 'S') { box = 'out'; before = 0; } else if (s === 'I') { box = 'in'; before = 0; } else if (s === 'N') before = d.rows.slice(0, 20).at(-1)?.id || 0; else if (s === 'W') await write(l, t); else if (num(s) && d.rows[num(s) - 1]) try { await readMail(l, t, d.rows[num(s) - 1].id, box); } catch (e) { oops(t, e); }
  }
}
async function readMail(l, t, id, box) {
  const m = mail.read(l, { id, box }); t.say(); t.rule(safe(m.subject)); t.say(`|03From: |15${safe(m.from)}   |03To: |15${m.to.map(x => safe(x.to_name)).join(', ')}   |08${when(m.at)}`); t.say(); await t.page(wrap(safe(m.body), Math.min(79, t.cols - 1))); for (const f of m.files) t.say(`|08Attached: ${safe(f.name)} (${size(f.size)}). Open your mail in a browser to save it.`); t.say();
  const k = await t.pick('|14R|03eply, |14D|03elete, or |14Enter|03 to go back: |15', ['R', 'D', '\r', 'X']); if (k === 'D') { mail.remove(l, { ids: id, box }); t.say('|07Deleted.'); } if (k === 'R') await write(l, t, m.from, /^re:/i.test(m.subject) ? m.subject : 'Re: ' + m.subject, m.body, m.id);
}
async function write(l, t, to, subject, quote, reply_to) { to ||= (await t.line('|03To: ', { max: 300 })).trim(); if (!to) return; try { mail.resolve(l, to); } catch (e) { return oops(t, e); } subject ||= await t.line('|03Subject: ', { max: 100 }); const body = await t.compose(quote); if (!body) return t.say('|07Nothing sent.'); const sig = l.user.settings.signature; try { const r = await mail.send(l, { to, subject, body: sig ? `${body}\n\n-- \n${sig}` : body, reply_to }); t.say(`|10Sent to ${safe(r.to.join(', '))}.`); } catch (e) { oops(t, e); } }
