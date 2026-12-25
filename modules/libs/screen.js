import { hang, num, oops, pad, roomy, safe, size, when, wrap } from '../../lib/term/ui.js';
import { isGuest, need } from '../../lib/core.js';
import * as library from './service.js';

// A file, with what its owner wrote about it underneath, as file lists always were. A very long text stops after eight lines.
const entry = (t, f, i) => { const about = wrap(safe(f.descr.trim()), Math.min(t.cols, 100) - 8), n = 8; return [`|14${pad(i + 1, 3, true)} |15${safe(f.name)}  |08${size(f.size)}${f.cost ? `  |14${f.cost} credits` : ''}`, ...(f.descr.trim() ? about.slice(0, n) : []).map(x => `    |07${x}`), ...(about.length > n ? [`    |08Type ${i + 1} for the rest.`] : [])]; };
async function one(l, t, f) { t.say(); t.rule(safe(f.name)); await t.page(wrap(safe(f.descr || 'No description.'), 78)); t.say(`|08${size(f.size)}, from ${safe(f.who)} on ${when(f.at)}, ${f.downloads} downloads`); t.say(`|08SHA-256 ${f.sha}`); if (isGuest(l.user)) { t.say('|07Open an account to download it.'); await t.pause(); } else if (await t.yes(f.cost ? `Make a download link? It costs ${f.cost} credits when used.` : 'Make a download link?')) { t.say(`|07Good for ${library.linkMinutes()} minutes:`); t.say(`|15${library.link(l, f.id)}`); } }
export async function libMenu(l, t, ui, arg) {
  if (arg?.open) { const f = library.files(l, { lib: arg.open.lib }).rows.find(x => x.id === arg.open.id); need(f, 'That file is gone.'); await one(l, t, f); if (!isGuest(l.user)) await t.pause(); return; }
  for (;;) {
    const ls = library.list(l); t.say(); t.rule('File libraries'); await t.page(ls.flatMap((b, i) => hang(`|14${pad(i + 1, 3, true)} |15${pad(safe(b.name), 26)} `, b.descr, roomy(t, 32), ` |08${b.n} files`))); t.say(); const s = (await t.line('|03Library number, |14X|03 to leave: ')).trim().toUpperCase(); if (s === 'X' || !s) return; const b = ls[num(s) - 1]; if (!b) continue;
    for (;;) {
      const d = library.files(l, { lib: b.id }); t.say(); t.rule(safe(b.name)); if (!d.rows.length) t.say('|07No files yet. You can upload from a browser.'); await t.page(d.rows.flatMap((f, i) => entry(t, f, i))); t.say();
      const c = (await t.line('|03File number for details and a download link, |14X|03 to leave: ')).trim().toUpperCase(); if (c === 'X' || !c) break; const f = d.rows[num(c) - 1]; if (!f) continue; try { await one(l, t, f); } catch (e) { oops(t, e); }
    }
  }
}
