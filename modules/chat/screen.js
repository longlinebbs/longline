import { oops, pad, safe } from '../../lib/term/ui.js';
import * as chat from './service.js';

// Every line that can be answered has a number in front, from 1 to 99 and then again from 1, and /r 12 answers number 12.
const no = (l, d) => { if (!d.id || !['say', 'act'].includes(d.kind)) return ''; l.chatNo = (l.chatNo || 0) % 99 + 1; (l.chatIds ??= {})[l.chatNo] = d.id; return `|08${pad(l.chatNo, 2, true)} `; };
const to = re => !re ? '' : re.gone ? ' |08(to a line that is gone)' : re.early ? ' |08(to a line from before you came in)' : ` |08(to ${safe(re.from)}: ${safe(re.text.length > 30 ? re.text.slice(0, 29) + '\u2026' : re.text)})`;
const chatLine = (d, mine) => { const s = safe(d.text), me = d.from !== mine && new RegExp(`@${mine.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}_])`, 'iu').test(d.text); return d.kind === 'say' ? `${d.from === mine ? '|15' : '|11'}${safe(d.from)}${to(d.re)}|07: ${me ? '|14' : ''}${s}` : d.kind === 'act' ? `|13${safe(d.from)}${to(d.re)}|13 ${s}` : d.kind === 'whisper' ? `|14${safe(d.from)} whispers to ${d.to === mine ? 'you' : safe(d.to)}: |15${s}` : d.kind === 'join' || d.kind === 'part' ? `|08*** ${safe(d.from)} ${s}` : `|10*** ${s}`; };
// What other members do, as lines of text above whatever this member is typing.
export const hear = {
  chat: (d, l) => l.inChat || d.kind === 'whisper' ? (l.inChat ? no(l, d) : '') + chatLine(d, l.user.name) : null,
  page: d => `|14*** ${safe(d.from)} sent you a message from ${safe(d.where)}: |15${safe(d.text)}`,
  presence: (d, l) => l.inChat ? `|07*** ${safe(d.name)} ${d.on ? 'is online' : 'went offline'}` : null,
  kicked: d => `|12*** ${safe(d.by)} removed you from ${safe(d.ch)}.`,
};
// /w and the rest work at any menu, not only in a channel.
export const slash = (l, s) => { if (!/^\/(w|whisper|page|away|busy|back)\b/i.test(s)) return false; const was = l.inChat; l.inChat = true; try { chat.say(l, { text: s }); } finally { l.inChat = was; } return true; };
export async function screen(l, t) {
  l.inChat = true; t.say(); t.rule('Chat'); t.say('|07Just type to talk. |14/r 12|07 and your words answer line 12, |14/help|07 lists more, |14X|07 leaves.');
  const enter = d => { t.say(`|11You are in ${safe(d.ch)}.${d.topic ? '|07 ' + safe(d.topic) : ''}`); // A line marks where they left off, and nothing new is skipped unless there is a lot of it.
    const far = d.seen ? d.history.findIndex(h => h.at > d.seen && h.from !== l.user.name && h.kind !== 'sys') : -1, from = Math.max(0, far < 0 ? d.history.length - 12 : Math.max(Math.min(far - 3, d.history.length - 12), d.history.length - 60)); if (far >= 0 && far < from) t.say(`|10${'-'.repeat(8)} New since you were here. The first ${from - far} are in the browser. ${'-'.repeat(8)}`);
    d.history.slice(from).forEach((h, i) => { if (i + from === far) t.say(`|10${'-'.repeat(8)} New since you were here ${'-'.repeat(8)}`); t.say(no(l, h) + chatLine(h, l.user.name)); }); t.say(`|08Here: ${d.members.map(m => safe(m.name) + (m.ai ? ' (AI)' : '')).join(', ')}`); };
  const prev = l.onEvent; l.onEvent = (ev, d) => ev === 'joined' ? enter(d) : prev(ev, d);
  try {
    enter(chat.join(l, {}));
    for (;;) { const typed = await t.line('|08> ', { max: 1000, whole: true }), s = typed.trim(); if (/^(x|\/x|\/quit|\/leave)$/i.test(s)) break; if (!s) { t.unline('> ', typed); continue; } if (!l.channel && s[0] !== '/') { t.say('|12You are not in a channel. Type /join and a name.'); continue; } t.unline('> ', typed); const a = /^\/(?:r|reply)\s+(\d+)\s+(.+)$/is.exec(s); if (a && !l.chatIds?.[+a[1]]) { t.say(`|12There is no line ${a[1]} on the screen.`); continue; } try { chat.say(l, a ? { text: a[2], re: l.chatIds[+a[1]] } : { text: s }); } catch (e) { oops(t, e); } t.drain(true); }
  } finally { if (l.user) chat.saw(l); l.inChat = false; l.onEvent = prev; if (l.user) chat.leave(l); l.at('Main menu'); }
}
