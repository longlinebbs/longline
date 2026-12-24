// What Videos and Music both need when a file has been converted: whether it fits, and whether all of it is there.
import { get } from './db.js';
import { hasKey, userById } from './core.js';

export const MB = 1048576;
// How many bytes a member has left for files of this kind, not counting those of the piece that is about to be replaced. Operators have no limit, and 0 means none.
export const spare = (uid, kind, ref, quotaMb) => { const u = userById(uid); return !quotaMb || !u || hasKey(u, 'OPERATOR') ? Infinity : quotaMb * MB - get('SELECT COALESCE(SUM(size),0) n FROM uploads WHERE uid=? AND kind=? AND ref<>?', uid, kind, String(ref)).n; };
// ffmpeg stops when a file grows past what it is told, and calls that a success. So it is told a little more than may be kept, and whatever is larger than may be kept is not whole.
export const stopAt = room => ['-fs', String(Math.floor(room + MB))];
// Whether the end is missing. A little is always different: the first and last moments of a sound are rounded.
export const cutShort = (was, got) => was > 0 && !(got >= was - Math.max(2, was * .01));
export const clock = s => { s = Math.round(s); const p = n => String(n).padStart(2, '0'); return s >= 3600 ? `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`; };
export const tooLarge = (max, room, what, it) => room < max * MB ? `Once it is converted, it would take you over your share of space for ${what}. Remove something first, or add a shorter ${it}.` : `Once it is converted, it would be larger than the ${max.toLocaleString('en')} MB that a ${it} can have here. Add it in shorter parts.`;
export const missing = (was, got) => `The file stops at ${clock(got)}, though it says that it lasts ${clock(was)}. Part of it is missing or damaged.`;
