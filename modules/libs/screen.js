import { hang, Hangup, num, oops, pad, roomy, safe, size, when, wrap } from '../../lib/term/ui.js';
import { isGuest } from '../../lib/core.js';
import { can, namesFor, refusals, sendFiles, takeFiles } from '../../lib/term/transfer.js';
import * as library from './service.js';

const z = t => can(t) && library.mayTransfer();

// A file, with what its owner wrote about it underneath, as file lists always were. A very long text stops after eight lines.
const entry = (t, f, i, w = 3) => { const about = wrap(safe(f.descr.trim()), Math.min(t.cols, 100) - 5 - w), n = 8; return [`|14${pad(i + 1, w, true)} |15${safe(f.name)}  |08${size(f.size)}${f.cost ? `  |14${f.cost} credits` : ''}${f.older ? `  |08${f.older} older` : ''}`, ...(f.descr.trim() ? about.slice(0, n) : []).map(x => `${' '.repeat(w + 1)}|07${x}`), ...(about.length > n ? [`${' '.repeat(w + 1)}|08Type ${i + 1} for the rest.`] : [])]; };
async function one(l, t, f) {
  const v = library.versions(l, { id: f.id }), guest = isGuest(l.user); t.say(); t.rule(safe(f.name)); await t.page(wrap(safe(f.descr || 'No description.'), 78)); t.say(`|08${size(f.size)}, from ${safe(f.who)} on ${when(f.at)}, ${f.downloads} downloads${f.cost ? `, |14${many(f.cost, 'credit')}` : ''}`); t.say(`|08SHA-256 ${f.sha}`); if (v.newer) t.say(`|14There is a newer version: |15${safe(v.newer.name)}`);
  if (z(t) && !guest) {
    const k = await t.pick(`|14D|03ownload with ZMODEM, |14L|03ink for a browser, ${v.rows.length ? '|14O|03lder versions, ' : ''}or |14Enter|03 to go back: |15`, ['D', 'L', ...(v.rows.length ? ['O'] : []), '\r', 'X']);
    if (k === 'D') return send(l, t, [f.id]); if (k === 'L') return get(l, t, f); if (k === 'O') return olds(l, t, v); return;
  }
  if (v.rows.length) {
    const k = await t.pick(`${guest ? '' : '|14D|03ownload it, '}|14O|03lder versions, or |14Enter|03 to go back: |15`, [...(guest ? [] : ['D']), 'O', '\r', 'X']);
    if (k === 'O') return olds(l, t, v);
    if (k !== 'D') return; await get(l, t, f);
  } else if (guest) { t.say('|07Create an account to download it.'); await t.pause(); } else if (await t.yes(library.owed(l, f) ? `Make a download link? It costs ${library.owed(l, f)} credits when used.` : 'Make a download link?')) await get(l, t, f);
}
async function get(l, t, f) { t.say(`|07Good for ${library.linkMinutes()} minutes${library.owed(l, f) ? `, and ${library.owed(l, f)} credits when used` : ''}:`); t.say(`|15${library.link(l, f.id)}`); }
async function olds(l, t, v) { t.say(); await t.page(v.rows.map((x, i) => `|14${pad(i + 1, 3, true)} |15${safe(x.name)}  |08${size(x.size)}, ${when(x.at)}`)); const n = v.rows[num(await t.line('|03Number to read about it, or Enter to go back: ')) - 1]; if (n) await one(l, t, n); }
// The numbers somebody means by 1 3 5-8, or `bad`: what is wrong with it. Never a part of what they typed.
export function numbers(s) {
  const ns = new Set(); for (const x of s.replace(/\s*-\s*/g, '-').split(/[\s,]+/).filter(Boolean)) {
    const m = x.match(/^(\d{1,9})(?:-(\d{1,9}))?$/); if (!m) return { bad: `“${x}” is not a number or a range. Type them as 1 3 5-8.` }; const a = +m[1], z = +(m[2] ?? a); if (z < a) return { bad: `“${x}” runs backward. Type it as ${z}-${a}. Nothing was chosen.` }; if (z - a >= 1000) return { bad: `“${x}” is too many at once.` };
    for (let n = a; n <= z; n++) ns.add(n);
  } return { ns: [...ns] };
}
const many = (n, what = 'file') => `${n} ${what}${n === 1 ? '' : 's'}`;
async function send(l, t, ids) {
  const o = library.outgoing(l, ids), names = namesFor(t, o.files.map(f => f.name)); o.files.forEach((f, i) => { if (names[i] !== f.name) t.say(`|07${safe(f.name)}|08 is sent as |15${safe(names[i])}`); }); if ((ids.length > 1 || o.cost) && !await t.yes(`Get ${many(ids.length)}, ${size(o.size)}${o.cost ? `, for ${many(o.cost, 'credit')}` : ''}?`)) return;
  const r = await sendFiles(l, t, o.files); t.say(r.done.length ? `|10${r.done.length === 1 ? `${safe(r.done[0].name)} went over.` : `${r.done.length} files went over.`}` : r.why ? '|07Nothing went over.' : '|07Your terminal program did not want it. It may have it already.');
  if (r.why === 'silent' && !r.done.length && o.files.length === 1 && await t.yes('Make a link for a browser instead?')) await get(l, t, library.look(l, o.files[0].id));
}
// Files from the member, and then what the browser's page would ask about each.
async function take(l, t, b) {
  const r = await takeFiles(l, t, { mb: library.limitMb() }); refusals(t, r.refused); if (!r.files.length) { if (!r.refused.length && !r.why) t.say('|07Nothing came.'); return; }
  for (const [i, u] of r.files.entries()) {
    t.say(); if (u.other) { const k = await t.pick(`|07A name can be read in two ways: |141 |15${safe(u.name)}|07 or |142 |15${safe(u.other)}|07. Which is right? `, ['1', '2']); if (k === '2') u.name = u.other; } t.say(`|10${safe(u.name)}|07, ${size(u.size)}, is here.${r.files.length > 1 ? ` |08(${i + 1} of ${r.files.length})` : ''}`);
    try {
      library.fresh_(l, { lib: b.id, upload: u.id }); let replaces = library.older(l, { lib: b.id, name: u.name }), descr = ''; const p = replaces.rows.find(x => x.id === replaces.pick); replaces = p && await t.yes(`Is it a newer version of ${safe(p.name)}?`) ? p.id : 0;
      const says = (await library.note(l, { upload: u.id })).text; if (says) { t.say('|07It says this about itself:'); await t.page(says.split('\n').slice(0, 20).map(x => '  |07' + safe(x))); if (await t.yes('Use that as its description?')) descr = says; }
      if (!descr) descr = (await t.line('|03Describe it in a line, or type |14/A|03 to leave the file out: ', { max: 1000, whole: true })).trim(); if (/^\/a$/i.test(descr)) { library.forget(l, u.id); t.say('|07Left out.'); continue; }
      const x = library.add(l, { lib: b.id, upload: u.id, name: u.name, descr, replaces }); t.say(x.approved ? `|10It is in ${safe(b.name)}.` : '|14Thanks. It shows up when the sysop has approved it.');
    } catch (e) { if (e instanceof Hangup) throw e; library.forget(l, u.id); oops(t, e); }
  }
}
export async function libMenu(l, t, ui, arg) {
  if (arg?.open) { const f = library.look(l, arg.open.id); await one(l, t, f); if (!isGuest(l.user)) await t.pause(); return; }
  for (;;) {
    const ls = library.list(l); t.say(); t.rule('File libraries'); await t.page(ls.flatMap((b, i) => hang(`|14${pad(i + 1, 3, true)} |15${pad(safe(b.name), 26)} `, b.descr, roomy(t, 32), ` |08${b.n} files`))); t.say(); const s = (await t.line('|03Library number, |14X|03 to leave: ')).trim().toUpperCase(); if (s === 'X' || !s) return; const b = ls[num(s) - 1]; if (!b) continue;
    let page = 0, sort = 'new', q = ''; for (;;) {
      const d = library.files(l, { lib: b.id, page, sort, q, per: 50 }), first = d.page * d.per; page = d.page; t.say(); t.rule(safe(b.name)); if (!d.rows.length) t.say(q ? '|07No files match that.' : `|07No files yet.${d.lib.write ? z(t) ? ' Type |14U|07 to send one.' : ' You can upload from a browser.' : ''}`); await t.page(d.rows.map((f, i) => entry(t, f, first + i, Math.max(3, String(first + d.rows.length).length)))); t.say();
      if (d.more || page || q) t.say(`|08${d.rows.length ? `Files ${first + 1} to ${first + d.rows.length} of ${d.total}` : 'No files'}${q ? ` matching ${safe(q)}` : ''}, ${{ new: 'newest first', name: 'by name', top: 'most downloaded first' }[sort]}.`);
      const c = (await t.line(`|03File number to read about or download it, |14F|03ind, |14S|03ort${d.more ? ', |14N|03ext page' : ''}${page ? ', |14P|03revious page' : ''}${z(t) && d.lib.write ? ', |14U|03pload' : ''}, |14X|03 to leave: `)).trim().toUpperCase(); if (c === 'X' || !c) break;
      if (c === 'N' && d.more) { page++; continue; } if (c === 'P' && page) { page--; continue; } if (c === 'F') { q = (await t.line('|03Words to find, or Enter for all of them: ', { max: 60 })).trim(); page = 0; continue; }
      if (c === 'S') { sort = { N: 'new', A: 'name', D: 'top' }[await t.pick('|14N|03ewest, |14A|03 to Z or most |14D|03ownloaded? ', ['N', 'A', 'D'])]; page = 0; continue; } if (c === 'U' && z(t) && d.lib.write) { try { await take(l, t, b); } catch (e) { oops(t, e); } continue; }
      // Several numbers at once, such as 1 3 5-8, are files to get.
      if (z(t) && !isGuest(l.user) && /^\d[\d\s,-]*[\s,-][\d\s,-]*$/.test(c)) { const p = numbers(c); try { if (p.bad) { t.say(`|12${p.bad}`); continue; } const fs = p.ns.map(n => d.rows[n - 1 - first]); if (fs.some(x => !x)) t.say(`|12Choose from the numbers on this page, ${first + 1} to ${first + d.rows.length}.`); else await send(l, t, fs.map(x => x.id)); } catch (e) { oops(t, e); } continue; }
      const f = d.rows[num(c) - 1 - first]; if (!f) continue; try { await one(l, t, f); } catch (e) { oops(t, e); }
    }
  }
}
