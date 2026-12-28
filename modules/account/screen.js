import { run } from '../../lib/db.js';
import { isGuest, me } from '../../lib/core.js';
import { allowed, modules } from '../../lib/modules.js';
import { oops, safe } from '../../lib/term/ui.js';
import { editEntry } from '../registry/screen.js';
import { changePass } from './service.js';

// The same steps as in the browser: address, password, and the code from the letter.
export async function email(l, t, n) {
  let d = n.mine(l); if (!d.want) { const addr = await t.line(`|03${d.addr ? 'New address' : 'Your e-mail address'}${d.addr ? ', or |14-|03 to remove it' : ''}: `, { max: 200 }); if (!addr) return; d = await n.address(l, { addr: addr === '-' ? '' : addr, pass: await t.line('|03Current password: ', { mask: true }) }); if (!d.want) return t.say('|10Your e-mail address was removed.'); } else if (!d.coded) d = n.code(l);
  t.say(`|07A 6-digit code is on its way to |15${safe(d.want)}|07. Type it here to confirm that the address is yours, or press Enter to leave it for later.`); for (;;) { const c = await t.line('|03Code: ', { max: 8 }); if (!c) return; try { n.confirm(l, { code: c }); return t.say('|10Your e-mail address is confirmed.'); } catch (e) { oops(t, e); if (!/not the code/.test(e.message)) return; } }
}
export async function account(l, t, ui) {
  for (;;) {
    if (isGuest(l.user)) { // nothing to change yet, so this is where a guest creates an account
      t.say(); t.rule('Your account'); t.say(`|07You are ${safe(l.user.name)}. Create an account to post, chat and vote. It keeps what you have won in the games.`); t.say();
      const k = await t.pick('|03Create an |14A|03ccount, |14C|03olour on or off, |14X|03 to leave: |15', ['A', 'O', 'C', 'X', '\r']); if (k === 'X' || k === '\r') return;
      try { if (k === 'C') t.colour = !t.colour; else await ui.keep(); } catch (e) { oops(t, e); } continue;
    }
    const u = me(l.user), reg = allowed(l, 'registry'); t.say(); t.rule('Your account'); t.say(`|03Class   |15${safe(u.class)}`); t.say(`|03Credits |15${u.credits}${u.rate ? ` |08(${u.rate} a minute)` : ''}`); t.say(`|03Today   |15${u.day_min} minutes${u.daily_min ? ` of ${u.daily_min}` : ''}`); t.say(`|03Keys    |07${u.keys.join(' ')}`); const x = allowed(l, 'notices') && modules.get('notices').x, n = x && x.mailReady() ? x : null, d = n?.mine(l); if (n) t.say(`|03E-mail  ${d.addr ? `|15${safe(d.addr)}` : d.want ? `|07${safe(d.want)}, not confirmed yet` : '|08none, so only the sysop can help if you forget your password'}`); t.say(); const k = await t.pick(`|14P|03assword, ${reg ? '|14E|03dit registry entry, ' : ''}${n ? '|14M|03y e-mail address, ' : ''}|14C|03olour on or off, |14W|03rite in the ${t.oneline ? 'full-screen editor' : 'line editor'}, |14X|03 to leave: |15`, ['P', ...(reg ? ['E'] : []), ...(n ? ['M'] : []), 'C', 'W', 'X', '\r']);
    if (k === 'X' || k === '\r') return; try { if (k === 'P') { const old = await t.line('|03Current password: ', { mask: true }), a = await t.line('|03New password: ', { mask: true }), b = await t.line('|03Type it again: ', { mask: true }); if (a !== b) t.say('|12Those do not match.'); else { await changePass(l, { old, pass: a }); t.say('|10Password changed.'); } } if (k === 'C') { t.colour = !t.colour; l.user.settings.colour = t.colour; run('UPDATE users SET settings=? WHERE id=?', JSON.stringify(l.user.settings), l.user.id); } if (k === 'W') { t.oneline = !t.oneline; t.prefers?.(t.oneline); t.say(t.oneline ? '|10You write a line at a time from now on.' : '|10Messages open in the full-screen editor from now on, if your terminal can show it.'); } if (k === 'E') await editEntry(l, t); if (k === 'M') await email(l, t, n); } catch (e) { oops(t, e); }
  }
}
