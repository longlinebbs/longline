// Colour codes (|00 to |23) take no room on the line.
export const len = s => s.replace(/\|\d\d/g, '').length;
export function wrap(s, w) { if (len(s) <= w) return [s]; const out = []; let line = '', col = ''; const lead = s.match(/^ */)[0]; for (const word of s.trim().split(/ +/)) { if (line && len(line) + 1 + len(word) > w) { out.push(line); line = lead + col + word; } else line = line ? `${line} ${word}` : lead + word; col = word.match(/\|\d\d(?!.*\|\d\d)/)?.[0] || col; } out.push(line); return out; }
