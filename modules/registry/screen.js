import { oops, pad, safe, when, wrap } from '../../lib/term/ui.js';
import * as reg from './service.js';

function read(l, t, n) { const p = reg.profile(l, { name: n }); t.say(); t.rule(safe(p.name)); t.say(`|07${safe(p.class)}, ${[[p.calls, 'visit'], ...p.tally].map(([n, w]) => `${n} ${w}${n === 1 ? '' : 's'}`).join(', ')}${p.on ? ', |10online now' : ''}`); if (p.unlisted) t.say('|08This member keeps their entry private.'); for (const [k, lab] of p.fields) if (p.profile[k]) for (const [i, s] of wrap(safe(p.profile[k]), 54).entries()) t.say(`|03${pad(i ? '' : lab, 23)}|15${s}`); }
export async function registry(l, t, ui, arg) {
  if (arg?.open) { read(l, t, arg.open); return t.pause(); }
  const q = (await t.line('|03Handle or word to look up, or Enter for everyone: ')).trim(); let page = 0; const show = async () => { const d = reg.registry(l, { q, page }); if (!d.rows.length) return null; t.rule('Registry'); await t.page(d.rows.map(u => `${u.on ? '|10*' : ' '} |15${pad(safe(u.name), 25)} |07${pad(safe(u.location), 28)} |08${when(u.last_call)}`)); t.say(); return d; }; let d = await show(); if (!d) return t.say('|07Nobody matches that.');
  for (;;) { const n = (await t.line(`|03Handle to read about${d.more ? ', |14N|03 for more' : ''}${page ? ', |14P|03 for the ones before' : ''}, or Enter to leave: `)).trim(); if (!n) return; const to = d.more && /^n$/i.test(n) ? 1 : page && /^p$/i.test(n) ? -1 : 0; if (to) { page += to; d = await show() || d; continue; } try { read(l, t, n); } catch (e) { oops(t, e); } }
}
export async function editEntry(l, t) { const p = {}; for (const [f, lab, max] of reg.fields()) { if (max > 200) continue; p[f] = await t.line(`|03${lab}: `, { max, init: l.user.profile[f] || '' }); } reg.saveProfile(l, { profile: p }); t.say('|10Saved.'); }
