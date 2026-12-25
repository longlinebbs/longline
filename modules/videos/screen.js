import { cfg } from '../../lib/core.js';
import { cell, num, oops, pad, roomy, safe, when, wrap } from '../../lib/term/ui.js';
import * as videos from './service.js';

const length = s => { s = Math.round(s); const p = n => String(n).padStart(2, '0'); return s >= 3600 ? `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`; };
async function one(l, t, id) { const w = videos.watch(l, { id }); t.say(); t.rule(safe(w.title)); await t.page(wrap(safe(w.descr || 'No description.'), Math.min(78, t.cols - 1))); if (w.tracks.length) t.say(`|08Subtitles: ${w.tracks.map(x => x.lang === 'und' ? 'yes' : safe(x.lang)).join(', ')}`); t.say(`|08${length(w.dur)}, from ${safe(w.who)} on ${when(w.at)}, ${w.views} views, ${w.likes} likes`); for (const c of w.comments.slice(0, 5)) t.say(`|11${safe(c.who)}|07: ${safe(c.body).replace(/\n/g, ' ')}`); t.say(`|07Watch it in a browser: |15${cfg('public_url')}/#/video/${w.id}`); await t.pause(); }
export async function videoMenu(l, t, ui, arg) {
  if (arg?.open) return one(l, t, arg.open);
  let q = '', page = 0; for (;;) {
    const d = videos.list(l, { q, page }); t.say(); t.rule(q ? `Videos matching ${safe(q)}` : 'Videos'); if (!d.rows.length) t.say(`|07Nothing here yet.${d.upload ? ' Videos are added from a browser.' : ''}`); await t.page(d.rows.map((v, i) => `|14${pad(i + 1, 3, true)} |15${cell(v.title, roomy(t, 40))} |07${pad(length(v.dur), 8, true)}  ${pad(safe(v.who), 18)}|08${v.views}`)); t.say();
    const s = (await t.line(`|03Video number, a word to search for${d.more ? ', |14N|03 for more' : ''}${page ? ', |14P|03 for the ones before' : ''}, |14X|03 to leave: `)).trim(); if (!s || /^x$/i.test(s)) return; if (d.more && /^n$/i.test(s)) { page++; continue; } if (page && /^p$/i.test(s)) { page--; continue; } const v = d.rows[num(s) - 1]; if (!v) { q = s; page = 0; continue; }
    try { await one(l, t, v.id); } catch (e) { oops(t, e); }
  }
}
