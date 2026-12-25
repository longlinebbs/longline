// Helping a member: the sysop sees what is on their terminal. A setting says whether the member is asked first. They are always told, on every screen, so that nobody is
// watched without knowing it.
// Nothing here can type for them. Mail and account pages stay hidden, what was on the screen before is not shown, and the log says who looked and when.
import { audit, bus, cfg, int, lines, need, str } from './core.js';

const HIDE = new Set(['mail', 'account']), asking = new Map(), now_ = new Map(); // member's line number -> the sysop's line
const sys = l => need(l.can('SYSOP'), 'Only the sysop can do that.', 403);
const tellHim = (l, num, state, more = {}) => l.event('help', { num, state, ...more });
export const canAsk = x => !!x.user && x.kind !== 'web' && !!x.term && !x.term.dead;

export function ask(l, { num }) {
  sys(l); const x = lines.get(int(num)); need(x?.user, 'That person has already left.', 404); need(x !== l && canAsk(x), 'This works for members on Telnet, SSH or the terminal in the browser.'); const t = x.term, name = l.user.name;
  need(!now_.has(x.num) && !asking.has(x.num), 'Somebody is helping them already, or has asked to.'); need(!t.raw && !t.asking, `${x.user.name} is in a door or on another board, where they cannot be told. Try again in a while.`); need(![...now_.values(), ...asking.values()].includes(l), 'You are helping somebody already. End that first.');
  if (!cfg('help_ask')) { asking.set(x.num, l); setImmediate(() => { if (!asking.delete(x.num)) return; if (x.closed || l.closed) return tellHim(l, x.num, 'left'); if (t.raw || t.asking) return tellHim(l, x.num, 'busy', { name: x.user.name }); audit(name, `Looked at the screen of ${x.user.name}`); begin(l, x, false); }); return { name: x.user.name, asks: false }; }
  asking.set(x.num, l); audit(name, `Asked to see the screen of ${x.user.name}`);
  t.question(`|14${name}, who runs this board, would like to see your screen to help you.\n|07They see what you see from now on, but not your mail or your account pages.\n|07They cannot type for you. Press ESC whenever you want it to end.`, 90000).then(yes => {
    asking.delete(x.num); if (x.closed || l.closed) return tellHim(l, x.num, 'left'); audit(x.user.name, yes ? `Let ${name} see their screen` : `Did not let ${name} see their screen`); if (!yes) return tellHim(l, x.num, yes === null ? 'late' : 'no', { name: x.user.name }); begin(l, x, true);
  });
  return { name: x.user.name, asks: true };
}
// From here the sysop sees what is new on the screen, and the member reads that they do. Somebody who was asked, and said yes, can end it too.
function begin(l, x, asked) {
  const t = x.term, name = l.user.name, send = text => l.event('help', { num: x.num, state: 'text', text }); let hid = false; now_.set(x.num, l);
  t.helper = { name, show(s) { const hide = HIDE.has(x.inModule); if (hide && !hid) send('\x1b[0m\x1b[2J\x1b[H\r\n  This part is private, so it is not shown here.\r\n'); else if (hid && !hide) send('\x1b[0m\x1b[2J\x1b[H'); hid = hide; if (!hide) send(s); }, end: asked ? () => stop(x, 'they') : null };
  tellHim(l, x.num, 'yes', { name: x.user.name, asked, cols: t.cols, rows: t.rows }); if (t.edit || t.waits) t.text('\r\n'); t.say(asked ? `|10*** ${name} can see your screen now. Press ESC to end it.` : `|10*** ${name}, who runs this board, sees your screen now, but not your mail or your account pages.`); t.again();
}
function stop(x, who, gone = false) {
  const l = now_.get(x.num); if (!l) return; now_.delete(x.num); x.term.helper = null; audit(who === 'they' ? x.user.name : l.user.name, who === 'they' ? `Stopped showing ${l.user.name} their screen` : `Stopped looking at the screen of ${x.user.name}`); tellHim(l, x.num, who === 'they' ? 'they' : 'ended'); if (!gone && !x.closed) x.term.notify(`|10*** ${l.user.name} cannot see your screen any more.`);
}
export const end = (l, { num }) => { sys(l); const x = lines.get(int(num)); if (now_.get(int(num)) === l && x) stop(x, 'sysop'); else if (asking.get(int(num)) === l) x?.term.asking?.done(null); };
export function say(l, { num, text }) { sys(l); const x = lines.get(int(num)); need(x && now_.get(x.num) === l, 'You are not helping them any more.'); text = str(text, 300); need(text, 'Write something first.'); need(!x.term.raw, 'They are in a door or on another board and cannot see this now.'); x.term.notify(`|14${l.user.name}: |15${text.replace(/\|(?=\d)/g, '|\x01')}`); }
bus.on('line-close', x => { if (now_.has(x.num)) stop(x, 'sysop', true); asking.delete(x.num); for (const [n, l] of [...now_]) if (l === x) { const m = lines.get(n); if (m) stop(m, 'sysop'); else now_.delete(n); } for (const [n, l] of [...asking]) if (l === x) lines.get(n)?.term?.asking?.done(null); });
export const rpc = { 'admin.help': ask, 'admin.help.end': end, 'admin.help.say': say };
