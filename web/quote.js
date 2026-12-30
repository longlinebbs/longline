// What goes into an answer: the words of the message it answers, marked as quoted, and a signature. A browser, a terminal and the board all use this.
export const LONGEST = 60000; // characters in one letter or post
export const ROOM = 2000; // what a quote leaves for the answer itself, at the least

// The lines that programs of other boards put below a message, such as "--- Mystic BBS" and " * Origin". A line of dashes counts only with one of those after it and nothing else.
const FOOT = /^(?:---(?: |$)|\.\.\. \S| [\u25a0\u00fe*] |\(This came (?:by|for) )/;
const foot = all => { const i = all.findIndex((x, i) => i && (/^---(?: |$)/.test(x) || /^ \* Origin:/.test(x) || /^\.\.\. \S/.test(x) && all.slice(i + 1).find(y => y.trim())?.startsWith('---')) && all.slice(i).every(y => !y.trim() || FOOT.test(y)) && all.slice(i).some(y => /^--- \S/.test(y) || /^ [\u25a0\u00fe*] /.test(y))); return i > 0 ? i : all.length; };
// What somebody wrote themselves, without what they quoted. A message from another board (`far`) can also begin with how a program introduced the quote, have the first letters
// of a name before what is quoted, as in "Ga> Hello", and end in lines from programs. Numbers only are no name, so 2026>2025 stays.
export function own(s, far = true) {
  if (!far) return s.split('\n').filter(x => !/^ {0,3}>/.test(x)).join('\n').replace(/\n{3,}/g, '\n\n').trim() || s.trim();
  const all = s.split('\n'), t = all.slice(0, foot(all)).join('\n');
  const r = t.replace(/^ *Re: .*\n *By: .+ to .+ on .+$/gm, '').split('\n').filter(x => !/^ {0,3}(?!\d+>)[\p{L}\p{N}]{0,4}>/u.test(x) && !/^ *-=> .+ <=- *$/.test(x)).join('\n').replace(/\n{3,}/g, '\n\n').trim(); return r || s.trim();
}
// The same for a letter, which can end in a signature and come from a mail program with a line of its own above the quote.
export function ownLetter(s, far = false) {
  const all = s.split('\n'), sig = all.lastIndexOf('-- '), up = (sig > 0 ? all.slice(0, sig) : all).filter((x, i, l) => !(/^(On|Am|Le|El|Op) .+:\s*$/.test(x) && /^\s*>/.test(l.slice(i + 1).find(y => y.trim()) || ''))).join('\n'); return own(up, far).trim() || s.trim();
}
export const marked = s => s.split('\n').map(x => '> ' + x).join('\n');
// A letter with its signature, below the line that mail programs know it by. One that begins with such a line does not get a second.
export const signed = (s, sig) => !sig || !s.trim() ? s : `${s}\n\n${/^-- ?\n/.test(sig) ? sig : `-- \n${sig}`}`;
// How much more fits in a letter that has to hold its signature as well.
export const left = (s, sig) => LONGEST - signed(s.trim() ? s : 'x', sig).length + (s.trim() ? 0 : 1);
// A letter that is sent on: who wrote it and when, and then its words, marked as theirs. When the marks would make it too long to send, they are left out.
export const passed = (head, body, above = 0) => { const m = `${head}\n${marked(body)}`; return m.length + above > LONGEST ? `${head}\n\n${body}` : m; };
