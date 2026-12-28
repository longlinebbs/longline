// What every terminal screen needs: safe text, columns, dates and sizes.
import { Fail } from '../core.js';
import { bare, Hangup, pad, safe, wrap } from './term.js';
export { bare, Hangup, pad, safe, spaced, wrap } from './term.js';
export const when = t => { if (!t) return 'never'; const d = new Date(t), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
export const size = n => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`;
// Columns. A wider window gives the main one more room; text that still does not fit ends in dots, so nobody takes it for the whole.
export const roomy = (t, n) => n + Math.max(0, Math.min(t.cols, 120) - 80);
export const cell = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return pad(safe(s.length > n ? s.slice(0, n - 3).trimEnd() + '...' : s), n); };
// A row whose text runs on under itself: what comes before it, the text, how wide that may be, and what stands at the end of the first line.
export const hang = (before, s, n, after = '') => wrap(safe(s), n).map((x, i) => i ? ' '.repeat(bare(before).length) + '|07' + x : `${before}|07${after ? pad(x, n) + after : x}`);
export const num = s => /^\d+$/.test(s.trim()) ? +s : 0;
export const oops = (t, e) => { if (e instanceof Hangup) throw e; if (!(e instanceof Fail)) console.error(e); const kept = t.untaken?.(); t.say(`|12${safe(e instanceof Fail ? e.message : 'Something went wrong. The sysop can find it in the log.')}`); if (kept) t.say('|07What you wrote is kept. You are asked about it when you write here again.'); };
