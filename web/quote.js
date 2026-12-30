// What somebody wrote themselves, without what they quoted, how their program introduced it, and the lines at the end.
export function own(s) {
  const all = s.split('\n'), end = all.findIndex((x, i) => i && (/^---(?: |$)/.test(x) || /^ \* Origin:/.test(x) || /^\.\.\. \S/.test(x) && all.slice(i + 1).find(y => y.trim())?.startsWith('---'))), t = (end > 0 ? all.slice(0, end) : all).join('\n');
  const r = t.replace(/^ *Re: .*\n *By: .+ to .+ on .+$/gm, '').split('\n').filter(x => !/^ {0,3}[\p{L}\p{N}]{0,4}>/u.test(x) && !/^ *-=> .+ <=- *$/.test(x)).join('\n').replace(/\n{3,}/g, '\n\n').trim(); return r || s.trim();
}
// The same for a letter, which can end in a signature and come from a mail program with a line of its own above the quote.
export function ownLetter(s) {
  const all = s.split('\n'), sig = all.findLastIndex(x => /^-- ?$/.test(x)), up = (sig > 0 ? all.slice(0, sig) : all).filter((x, i, l) => !(/^(On|Am|Le|El|Op) .+:\s*$/.test(x) && /^\s*>/.test(l.slice(i + 1).find(y => y.trim()) || ''))).join('\n'); return own(up).trim() || s.trim();
}
