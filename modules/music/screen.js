import { cfg } from '../../lib/core.js';
import { cell, num, oops, pad, roomy, safe, when, wrap } from '../../lib/term/ui.js';
import * as music from './service.js';
import { length, read, SAYS } from './web/lyrics.js';

async function one(l, t, id) {
  const w = music.song(l, { id }), wide = Math.min(78, t.cols - 1); t.say(); t.rule(safe(w.title)); if (w.artist || w.album) t.say(`|15${safe(w.artist || w.who)}${w.album ? ` |07on ${safe(w.album)}` : ''}`); if (w.descr) await t.page(wrap(safe(w.descr), wide)); t.say(`|08${length(w.dur)}, from ${safe(w.who)} on ${when(w.at)}, ${w.plays} plays, ${w.likes} likes. ${SAYS[w.rights]}${w.say ? `: ${safe(w.say)}` : ''}.`); for (const c of w.comments.slice(0, 5)) t.say(`|11${safe(c.who)}|07: ${safe(c.body).replace(/\n/g, ' ')}`); t.say(`|07Listen in a browser: |15${cfg('public_url')}/#/song/${w.id}`);
  const words = read(w.lyrics).lines; if (words.length && /^l/i.test(await t.line('|14L|03 for the lyrics, Enter to go on: '))) { t.say(); await t.page(words.flatMap(x => x.t ? wrap(safe(x.t), wide) : [''])); await t.pause(); } else if (!words.length) await t.pause();
}
export async function musicMenu(l, t, ui, arg) {
  if (arg?.open) return one(l, t, arg.open);
  let q = '', page = 0; for (;;) {
    const d = music.list(l, { q, page }); t.say(); t.rule(q ? `Music matching ${safe(q)}` : 'Music'); if (!d.rows.length) t.say(`|07Nothing here yet.${d.upload ? ' Music is added from a browser.' : ''}`); await t.page(d.rows.map((s, i) => `|14${pad(i + 1, 3, true)} |15${cell(s.title, roomy(t, 34))} |07${pad(length(s.dur), 6, true)}  ${pad(safe(s.artist || s.who), 24)}|08${s.plays}`)); t.say();
    const a = (await t.line(`|03Song number, a word to search for${d.more ? ', |14N|03 for more' : ''}${page ? ', |14P|03 for the ones before' : ''}, |14X|03 to leave: `)).trim(); if (!a || /^x$/i.test(a)) return; if (d.more && /^n$/i.test(a)) { page++; continue; } if (page && /^p$/i.test(a)) { page--; continue; } const s = d.rows[num(a) - 1]; if (!s) { q = a; page = 0; continue; }
    try { await one(l, t, s.id); } catch (e) { oops(t, e); }
  }
}
