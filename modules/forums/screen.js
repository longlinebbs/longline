import { bare, cell, hang, num, oops, pad, roomy, safe, size, when, wrap } from '../../lib/term/ui.js';
import * as forums from './service.js';

export const hear = { reply: d => `|10*** ${safe(d.who)} replied in “${safe(d.subject)}”` };
export async function forumMenu(l, t, ui, arg) {
  if (arg?.open) return readThread(l, t, arg.open);
  for (;;) {
    const fs = forums.list(l); t.say(); t.rule('Forums'); let g = null; const groups = []; fs.forEach((f, i) => { if (f.grp !== g || !groups.length) { g = f.grp; groups.push({ g, rows: [] }); } groups.at(-1).rows.push(hang(`|14${pad(i + 1, 3, true)} |15${pad(safe(f.name), 26)} `, f.descr, roomy(t, 32), ` ${f.fresh ? '|10' + f.fresh + ' new' : '|08' + f.posts}`)); }); await t.page(groups.flatMap((x, i) => [...(i ? [''] : []), ...(x.g ? [`|03${safe(x.g)}`] : []), ...x.rows.flat()])); t.say();
    const s = (await t.line('|03Forum number, |14N|03ew posts, |14C|03atch up, |14X|03 to leave: ')).trim().toUpperCase(); if (s === 'X' || !s) return;
    try { if (s === 'N') await scan(l, t); else if (s === 'C') { forums.catchup(l, {}); t.say('|07Everything is marked read.'); } else if (fs[num(s) - 1]) await threadMenu(l, t, fs[num(s) - 1].id); } catch (e) { oops(t, e); }
  }
}
async function scan(l, t) { const ts = forums.scan(l); if (!ts.length) return t.say('|07Nothing new since you last looked.'); for (const x of ts) { t.say(); t.say(`|11${safe(x.name)}|08 / |15${safe(x.subject)} |10(${x.fresh} new)`); const k = await t.pick('|14Enter|03 reads it, |14S|03kips, |14X|03 stops: |15', ['\r', 'S', 'X']); if (k === 'X') return; if (k === '\r') await readThread(l, t, x.id, true); } t.say('|07That is all the new posts.'); }
const abroad = (t, n) => { if (n) { t.say(); for (const x of wrap(`Shared by ${safe(n.name)}. What you write here goes to every board on this network, ${n.as ? `under the name ${safe(n.as)}` : 'with your username'}. It goes out within ${n.hours === 1 ? 'an hour' : `${n.hours} hours`}, and cannot be taken back after that.`, Math.min(79, t.cols - 1))) t.say('|14' + x); t.say(); } };
async function threadMenu(l, t, id) {
  let page = 0;
  for (;;) {
    const d = forums.threads(l, { forum: id, page }); t.say(); t.rule(safe(d.forum.name)); if (!d.rows.length) t.say('|07No threads yet. Start the first one.'); await t.page(d.rows.map((x, i) => `|14${pad(i + 1, 3, true)} ${x.pinned ? '|13!' : x.locked ? '|08#' : ' '} |15${cell(x.subject, roomy(t, 40))} |07${pad(safe(x.last_who), 16)} ${x.fresh ? `|10${x.fresh} new` : `|08${x.posts}`}`)); t.say();
    const s = (await t.line(`|03Thread number${d.forum.write ? ', |14P|03ost a new thread' : ''}${d.more ? ', |14N|03ext page' : ''}, |14X|03 to leave: `)).trim().toUpperCase(); if (s === 'X' || !s) return;
    if (s === 'N' && d.more) page++; else if (s === 'P' && d.forum.write) { const subject = (await t.line('|03Subject: ', { max: 100 })).trim(); if (!subject) continue; abroad(t, d.forum.net); const body = await t.compose('', { title: subject, does: 'post' }); if (!body) { t.say('|07Nothing posted.'); continue; } try { forums.start(l, { forum: id, subject, body }); t.say('|10Posted.'); } catch (e) { oops(t, e); } } else if (d.rows[num(s) - 1]) await readThread(l, t, d.rows[num(s) - 1].id);
  }
}
// A post with a drawing in it, with its colors, where the screen has room for it. Lines that fill the screen are told not to go on by themselves on the next one.
function drawn(p, t) {
  if (!p.art || !t.colour) return null; const l = p.art.split('\n'), n = Math.max(...l.map(x => bare(x).length)); if (n > t.cols) return null;
  const rest = p.body.split('\n').slice(l.length); return ['|07' + l[0], ...l.slice(1), ...wrap(safe(rest.join('\n')), Math.min(79, t.cols - 1)).map(x => '|07' + x)].map(x => bare(x).length >= t.cols ? `\x1b[?7l${x}\x1b[?7h` : x);
}
async function readThread(l, t, id, freshOnly) {
  let page = null;
  for (;;) {
    const d = forums.thread(l, { id, page }); page = d.page; let last = null; t.say(); t.rule(safe(d.subject)); const out = []; for (const p of d.posts) { if (freshOnly && !p.fresh) { last = p; continue; } if (p.deleted) { out.push('|08[removed]', ''); continue; } last = p; out.push(`|11${safe(p.who)}  |08${when(p.at)}${p.fresh ? '  |10new' : ''}`, ...drawn(p, t) || wrap(safe(p.body), Math.min(79, t.cols - 1)).map(x => /^>/.test(x) ? '|08' + x : '|07' + x)); for (const f of p.files) out.push(`|08Attached: ${safe(f.name)} (${size(f.size)})`); out.push(''); } freshOnly = false;
    await t.page(out); const ks = ['\r', 'X']; let pr = ''; if (d.write) { ks.push('R'); pr += '|14R|03eply, '; } if (d.page < d.pages - 1) { ks.push('N'); pr += '|14N|03ext page, '; } if (d.page) { ks.push('P'); pr += '|14P|03revious page, '; }
    const k = await t.pick(pr + '|14Enter|03 to go back: |15', ks); if (k === 'N') page++; else if (k === 'P') page--; else if (k === 'R') { abroad(t, d.forum.net); const body = await t.compose(last?.body, { title: /^re:/i.test(d.subject) ? d.subject : `Re: ${d.subject}`, does: 'post' }); if (!body) { t.say('|07Nothing posted.'); return; } try { forums.reply(l, { thread: id, body }); t.say('|10Posted.'); } catch (e) { oops(t, e); } return; } else return;
  }
}
