import { hang, num, oops, pad, roomy, safe, size, when, wrap } from '../../lib/term/ui.js';
import { isGuest } from '../../lib/core.js';
import * as library from './service.js';

// A file, with what its owner wrote about it underneath, as file lists always were. A very long text stops after eight lines.
const entry = (t, f, i) => { const about = wrap(safe(f.descr.trim()), Math.min(t.cols, 100) - 8), n = 8; return [`|14${pad(i + 1, 3, true)} |15${safe(f.name)}  |08${size(f.size)}${f.cost ? `  |14${f.cost} credits` : ''}`, ...(f.descr.trim() ? about.slice(0, n) : []).map(x => `    |07${x}`), ...(about.length > n ? [`    |08Type ${i + 1} for the rest.`] : [])]; };
async function one(l, t, f) { t.say(); t.rule(safe(f.name)); await t.page(wrap(safe(f.descr || 'No description.'), 78)); t.say(`|08${size(f.size)}, from ${safe(f.who)} on ${when(f.at)}, ${f.downloads} downloads`); t.say(`|08SHA-256 ${f.sha}`); if (isGuest(l.user)) { t.say('|07Open an account to download it.'); await t.pause(); } else if (await t.yes(f.cost ? `Make a download link? It costs ${f.cost} credits when used.` : 'Make a download link?')) { t.say(`|07Good for ${library.linkMinutes()} minutes:`); t.say(`|15${library.link(l, f.id)}`); } }
export async function libMenu(l, t, ui, arg) {
  if (arg?.open) { const f = library.look(l, arg.open.id); await one(l, t, f); if (!isGuest(l.user)) await t.pause(); return; }
  for (;;) {
    const ls = library.list(l); t.say(); t.rule('File libraries'); await t.page(ls.flatMap((b, i) => hang(`|14${pad(i + 1, 3, true)} |15${pad(safe(b.name), 26)} `, b.descr, roomy(t, 32), ` |08${b.n} files`))); t.say(); const s = (await t.line('|03Library number, |14X|03 to leave: ')).trim().toUpperCase(); if (s === 'X' || !s) return; const b = ls[num(s) - 1]; if (!b) continue;
    let page = 0, sort = 'new', q = ''; for (;;) {
      const d = library.files(l, { lib: b.id, page, sort, q, per: 50 }), first = d.page * d.per; page = d.page; t.say(); t.rule(safe(b.name)); if (!d.rows.length) t.say(q ? '|07No files match that.' : '|07No files yet. You can upload from a browser.'); await t.page(d.rows.flatMap((f, i) => entry(t, f, first + i))); t.say();
      if (d.more || page || q) t.say(`|08${d.rows.length ? `Files ${first + 1} to ${first + d.rows.length} of ${d.total}` : 'No files'}${q ? ` matching ${safe(q)}` : ''}, ${{ new: 'newest first', name: 'by name', top: 'most downloaded first' }[sort]}.`);
      const c = (await t.line(`|03File number to read about or download it, |14F|03ind, |14S|03ort${d.more ? ', |14N|03ext page' : ''}${page ? ', |14P|03revious page' : ''}, |14X|03 to leave: `)).trim().toUpperCase(); if (c === 'X' || !c) break;
      if (c === 'N' && d.more) { page++; continue; } if (c === 'P' && page) { page--; continue; } if (c === 'F') { q = (await t.line('|03Words to find, or Enter for all of them: ', { max: 60 })).trim(); page = 0; continue; }
      if (c === 'S') { sort = { N: 'new', A: 'name', D: 'top' }[await t.pick('|14N|03ewest, |14A|03 to Z or most |14D|03ownloaded? ', ['N', 'A', 'D'])]; page = 0; continue; } const f = d.rows[num(c) - 1 - first]; if (!f) continue; try { await one(l, t, f); } catch (e) { oops(t, e); }
    }
  }
}
