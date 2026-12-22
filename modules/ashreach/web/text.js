// Colour codes (|00 to |23) take no room on the line.
export const len = s => s.replace(/\|\d\d/g, '').length;
// Break a line at the spaces. Columns stay columns, and what runs over hangs under the second one.
export function wrap(s, w) {
  if (len(s) <= w) return [s]; const lead = s.match(/^ */)[0], col = s.match(/^((?:\|\d\d)*\S+(?: \S+)* {2,})\S/), at = col && len(col[1]) <= w / 3 ? ' '.repeat(len(col[1])) : lead, out = []; let line = lead, color = '', gap = '', bare = true;
  for (const part of s.slice(lead.length).split(/( +)/)) { if (!part) continue; if (part[0] === ' ') { gap = part; continue; } if (!bare && len(line) + gap.length + len(part) > w) { out.push(line); line = at + color + part; } else line += (bare ? '' : gap) + part; bare = false; gap = ''; color = part.match(/\|\d\d(?!.*\|\d\d)/)?.[0] || color; }
  out.push(line); return out;
}
