// What is on, and when. The sysop puts up events for everybody, and each member can keep appointments that nobody else sees.
import { all, get, run, tx } from '../../lib/db.js';
import { bus, hasKey, int, isGuest, limit, linesOf, need, now, str, tell, text, userById } from '../../lib/core.js';
import { setting } from '../../lib/modules.js';
const cfg = k => setting('calendar', k), DAY = 864e5, MIN = 60000, BEFORE = [0, 10, 60, 1440], STEP = { day: 1, week: 7 };
let api; export const init = a => { api = a; };

/* ---------- clocks ---------- */
// An event that comes every week is at the same time by the clock where it was made, in summer and in winter, so it is kept with that place's zone.
const clocks = new Map(), clock = tz => { let f = clocks.get(tz); if (!f) clocks.set(tz, f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })); return f; };
const wall = (at, tz) => { const p = Object.fromEntries(clock(tz).formatToParts(at).map(x => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) + at % 1000; }; // the time on the wall there, written as if it were UTC
// A time that the clocks skip in spring, such as 2:30, moves on by what they skip, to 3:30. So does everything that comes back at such a time, for that one day.
const real = (w, tz) => { let t = w - (wall(w, tz) - w); t = w - (wall(t, tz) - t); return wall(t, tz) === w ? t : w - (wall(w - DAY, tz) - (w - DAY)); };
// A time as somebody writes it: by the clock of a place, such as 2027-01-09 19:00, or exact, with a Z or +01:00 at the end.
export function moment(v, tz) {
  try { clock(tz); } catch { need(false, `There is no time zone called ${str(tz, 60)}. They look like America/Chicago.`); } const s = str(v, 40), m = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)(?::(\d\d)(?:\.\d+)?)?(Z|[+-]\d\d:\d\d)?$/.exec(s); need(m, 'Write a time like this: 2027-01-09 19:00.'); const [y, mo, d, h, mi, sec] = m.slice(1, 7).map(x => Number(x || 0)), w = Date.UTC(y, mo - 1, d, h, mi), x = new Date(w);
  need(x.getUTCMonth() === mo - 1 && x.getUTCDate() === d && h < 24 && mi < 60 && sec < 60, `There is no such time as ${s}.`); if (!m[7]) { const t = real(w, tz); need(wall(t, tz) === w, `There is no ${s.slice(11, 16)} on that day in ${tz}, because the clocks go forward then.`); return t; } const oh = Number(m[7].slice(1, 3)), om = Number(m[7].slice(4)); need(m[7] === 'Z' || om < 60 && oh * 60 + om <= 14 * 60, `There is no time zone ${m[7]} from UTC.`); const o = m[7] === 'Z' ? 0 : (m[7][0] === '-' ? -1 : 1) * (oh * 60 + om); return w - o * MIN;
}
const zone = v => { const tz = str(v, 60); try { clock(tz); return tz; } catch { return 'UTC'; } };
export const here = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const nth = (e, n) => n && STEP[e.repeat] ? real(wall(e.at, e.tz) + n * STEP[e.repeat] * DAY, e.tz) : e.at;
const skipped = e => { try { return JSON.parse(e.skips); } catch { return []; } };
// Each time an event comes round between two moments, one still going on at the first of them included.
function times(e, from, to, most = 120) {
  const long = e.ends - e.at; if (!STEP[e.repeat]) return e.ends >= from && e.at < to ? [e.at] : []; const out = []; for (let n = Math.max(0, Math.floor((from - long - e.at) / (STEP[e.repeat] * DAY)) - 1); out.length < most; n++) { const at = nth(e, n); if (at >= to) break; if (at + long >= from) out.push(at); } return out;
}
// The next time it really happens, or 0.
// However many are called off before it, and however far off that is. Only so many are called off, so the search always ends.
function next(e, from = now()) { if (e.cancelled) return 0; const off = new Set(skipped(e)), long = e.ends - e.at; if (!STEP[e.repeat]) return e.ends >= from && !off.has(e.at) ? e.at : 0; for (let n = Math.max(0, Math.floor((from - long - e.at) / (STEP[e.repeat] * DAY)) - 1); ; n++) { const at = nth(e, n); if (at + long >= from && !off.has(at)) return at; } }

/* ---------- what somebody may see ---------- */
const mayAdd = l => !isGuest(l.user) && l.can(cfg('lock')), sees = (u, e) => e.uid ? e.uid === u.id : hasKey(u, e.lock), changes = (l, e) => e.uid ? e.uid === l.user.id : mayAdd(l);
const find = (l, id) => { const e = get('SELECT * FROM events WHERE id=?', int(id)); need(e && sees(l.user, e), 'That is not on the calendar any more.', 404); return e; };
const show = (l, e, at, r) => ({ id: e.id, at, ends: at + e.ends - e.at, title: e.title, note: e.note, to: e.dest, repeat: e.repeat, mine: !!e.uid, off: !!e.cancelled || skipped(e).includes(at), all_off: !!e.cancelled, before: r ? r.before : null, edit: changes(l, e), ...(changes(l, e) ? { lock: e.lock, start: e.at, tz: e.tz, skips: STEP[e.repeat] ? skipped(e).filter(x => x > now()).length : 0 } : {}) });
function between(l, from, to) {
  const rs = new Map(all('SELECT * FROM event_reminders WHERE uid=?', l.user.id).map(r => [r.event, r])), out = [];
  for (const e of all(`SELECT * FROM events WHERE (uid=0 OR uid=?) AND at<? AND (repeat<>'' OR ends>=?)`, l.user.id, to, from)) if (sees(l.user, e)) for (const at of times(e, from, to)) out.push(show(l, e, at, rs.get(e.id)));
  return out.sort((a, b) => a.at - b.at || a.id - b.id);
}
function list(l, { from, to } = {}) { l.at('Calendar'); from = int(from) || now(); to = Math.min(int(to) || from + 60 * DAY, from + 100 * DAY); return { rows: between(l, from, to).slice(0, 1000), add: mayAdd(l), member: !isGuest(l.user) }; }
// What is on now and in the days to come, for the main menu page. It says nothing when there is nothing.
export function soon(l, n) { const t = now(), r = between(l, t, t + 7 * DAY).slice(0, n); return r.length ? r : null; }
export const board = (u, from, to) => all(`SELECT * FROM events WHERE uid=0 AND cancelled=0 AND at<? AND (repeat<>'' OR ends>=?)`, to, from).filter(e => hasKey(u, e.lock)).flatMap(e => times(e, from, to).filter(at => !skipped(e).includes(at)).map(at => ({ id: e.id, title: e.title, at }))).sort((a, b) => a.at - b.at);

/* ---------- putting things on it ---------- */
const place = v => { const to = str(v, 300); if (!to) return ''; need(!/\s/.test(to), 'That address has a space in it.'); return /^https?:\/\//i.test(to) ? to : '#/' + to.replace(/^#?\/?/, ''); };
const told = e => e.uid ? api.tell(e.uid, { changed: true }) : api.broadcast({ changed: true });
// Everybody who asked to be reminded hears when it moves or is called off, if they can still see it and it had not passed.
function hear(e, d) { for (const { uid } of all('SELECT uid FROM event_reminders WHERE event=?', e.id)) { const u = userById(uid); if (u?.status === 'active' && sees(u, e) && !e.uid) tell(uid, 'event', { id: e.id, title: e.title, to: e.dest, ...d }); } }
function save(l, a) {
  need(!isGuest(l.user), 'Create an account to use the calendar.', 403); const old = a.id ? find(l, a.id) : null, mine = old ? !!old.uid : !!a.mine; need(old ? changes(l, old) : mine || mayAdd(l), 'Only the sysop puts up events for everybody.', 403); limit('event:' + l.user.id, 60, 600000);
  need(old || !mine || get('SELECT COUNT(*) n FROM events WHERE uid=?', l.user.id).n < 500, 'You can keep 500 appointments. Delete some first.');
  const v = { title: str(a.title, 80), note: text(a.note, 1000), at: Math.floor(int(a.at) / MIN) * MIN, ends: Math.floor(int(a.ends) / MIN) * MIN, dest: place(a.to), repeat: Object.hasOwn(STEP, a.repeat || '') ? a.repeat : '', lock: mine ? '' : str(a.lock, 100).toUpperCase(), tz: old && a.rezone !== true ? old.tz : zone(a.tz) }; need(v.title, 'Give it a title.'); need(v.at > 0 && v.at < now() + 1100 * DAY, 'Say when it starts, within three years.'); v.ends ||= v.at + 60 * MIN; need(v.ends > v.at, 'It has to end after it starts.'); need(v.ends - v.at <= 14 * DAY && (!v.repeat || v.ends - v.at <= STEP[v.repeat] * DAY), v.repeat ? 'It has to end before the next one starts.' : 'It can last two weeks at most.');
  // The event and its reminder are kept together, or neither is. An event keeps the clock of the place where it was made, wherever it is changed from, unless `rezone` asks for another.
  if (!old) { const id = tx(() => { const id = Number(run('INSERT INTO events(uid,title,note,at,ends,dest,repeat,lock,tz,who,made) VALUES(?,?,?,?,?,?,?,?,?,?,?)', mine ? l.user.id : 0, v.title, v.note, v.at, v.ends, v.dest, v.repeat, v.lock, v.tz, l.user.name, now()).lastInsertRowid); if (a.before !== null && a.before !== undefined) remind(l, { id, before: a.before }); return id; }); const e = get('SELECT * FROM events WHERE id=?', id); told(e); return { id }; }
  const was = next(old), moved = v.at !== old.at || v.repeat !== old.repeat || v.tz !== old.tz && !!v.repeat; run('UPDATE events SET title=?, note=?, at=?, ends=?, dest=?, repeat=?, lock=?, tz=?, skips=? WHERE id=?', v.title, v.note, v.at, v.ends, v.dest, v.repeat, v.lock, v.tz, moved ? '[]' : old.skips, old.id);
  const e = get('SELECT * FROM events WHERE id=?', old.id), then = next(e); if (then && then !== was) hear(e, { what: 'moved', at: then }); told(e); return { id: e.id };
}
// Calls off the whole event, or one time of an event that repeats. It stays on the calendar, crossed out, so that people who come for it know.
function cancel(l, { id, at, on }) {
  const e = find(l, id); need(changes(l, e), 'Only the sysop can do that.', 403); const one = STEP[e.repeat] && int(at), off = on !== false; if (one) { need(times(e, one, one + 1).includes(one), 'It is not on then.'); const s = new Set(skipped(e)); off ? s.add(one) : s.delete(one); const l = [...s].filter(x => x === one || x > now() - 400 * DAY); /* what is still to come is never forgotten, only what is long over */ need(l.length <= 3000, 'Too many times of this event are called off. Call off all of it, or change how often it comes back.'); run('UPDATE events SET skips=? WHERE id=?', JSON.stringify(l), e.id); } else run('UPDATE events SET cancelled=? WHERE id=?', off ? 1 : 0, e.id);
  const when = one || next({ ...e, cancelled: 0 }); if (when > now() && !(one && e.cancelled)) hear(e, { what: off ? 'off' : 'on', at: when }); told(e); return null;
}
function remove(l, { id }) { const e = find(l, id); need(changes(l, e), 'Only the sysop can do that.', 403); const when = next(e); if (when > now()) hear(e, { what: 'off', at: when }); tx(() => { run('DELETE FROM event_reminders WHERE event=?', e.id); run('DELETE FROM events WHERE id=?', e.id); }); told(e); return null; }

/* ---------- reminders ---------- */
// The times that a reminder has been told for. A long event can still be going on when the reminder for the next one is due, so there can be more than one. One is kept as a number, as before 2.29.6, and more as a list.
const toldOf = v => { if (typeof v === 'number') return v ? [v] : []; try { const l = JSON.parse(v); return Array.isArray(l) ? l : l ? [Number(l)] : []; } catch { return []; } }, keep = l => l.length > 1 ? JSON.stringify(l.slice(-8)) : l[0] || 0, plus = (v, at) => keep([...toldOf(v), at]);
// The times to remind somebody of now: those that begin soon enough and are not over.
const due = (e, before, t) => { if (e.cancelled) return []; const off = new Set(skipped(e)); return times(e, t, t + before * MIN + 1).filter(at => !off.has(at)); };
export function remind(l, { id, before }) {
  need(!isGuest(l.user), 'Create an account to be reminded.', 403); const e = find(l, id); if (before === null || before === undefined) { run('DELETE FROM event_reminders WHERE uid=? AND event=?', l.user.id, e.id); return { before: null }; }
  need(BEFORE.includes(before), 'Choose when to be reminded.'); need(next(e), 'That is over, or has been called off.'); limit('remind:' + l.user.id, 60, 600000);
  // Asking when the moment has passed already, five minutes before it starts for example, counts as told. They know.
  run('INSERT INTO event_reminders(uid,event,before,told,pushed) VALUES(?,?,?,?,?) ON CONFLICT(uid,event) DO UPDATE SET before=excluded.before, told=excluded.told, pushed=excluded.pushed', l.user.id, e.id, before, ...Array(2).fill(keep(due(e, before, now())))); return { before };
}
const ahead = (at, t) => { const m = Math.round((at - t) / MIN); return m < 1 ? 'now' : m < 90 ? `in ${m} minute${m > 1 ? 's' : ''}` : m < 36 * 60 ? `in ${Math.round(m / 60)} hours` : `in ${Math.round(m / 1440)} days`; };
// Each reminder is told once for each time the event comes round: to somebody who is on at once, and to somebody who is not when they arrive, if it is not over by then.
export function tick(t = now()) {
  for (const r of all('SELECT * FROM event_reminders')) {
    const e = get('SELECT * FROM events WHERE id=?', r.event), u = userById(r.uid); if (!e || !u || u.status !== 'active' || !sees(u, e)) continue;
    for (const at of due(e, r.before, t)) if (!toldOf(r.told).includes(at)) {
      const on = linesOf(r.uid).length > 0, was = toldOf(r.pushed).includes(at); if (on) { r.told = plus(r.told, at); if (!was) r.pushed = plus(r.pushed, at); run('UPDATE event_reminders SET told=?, pushed=? WHERE uid=? AND event=?', r.told, r.pushed, r.uid, r.event); tell(r.uid, 'event', { what: 'remind', id: e.id, title: e.title, to: e.dest, at }); }
      if (!was) { if (!on) { r.pushed = plus(r.pushed, at); run('UPDATE event_reminders SET pushed=? WHERE uid=? AND event=?', r.pushed, r.uid, r.event); } bus.emit('wrote', r.uid, { kind: 'event', ref: e.id, post: at, who: 'Calendar', subject: `${e.title}, ${ahead(at, t)}` }); }
    }
  }
}
// `which` is the time it is about. Without it, any that they have not been told of counts.
export const waiting = (uid, id, which) => { const r = get('SELECT * FROM event_reminders WHERE uid=? AND event=?', uid, id), e = r && get('SELECT * FROM events WHERE id=?', id), l = e ? due(e, r.before, now()).filter(at => !toldOf(r.told).includes(at)) : []; return which ? l.includes(which) : l.length > 0; };
export function tidy() { run('DELETE FROM event_reminders WHERE event NOT IN (SELECT id FROM events)'); run(`DELETE FROM event_reminders WHERE event IN (SELECT id FROM events WHERE repeat='' AND ends<?)`, now() - DAY); run(`DELETE FROM events WHERE uid=0 AND repeat='' AND ends<?`, now() - 400 * DAY); }
export const forget = uid => { run('DELETE FROM event_reminders WHERE uid=? OR event IN (SELECT id FROM events WHERE uid=?)', uid, uid); run('DELETE FROM events WHERE uid=?', uid); };
// One time of an event: the one asked for, or the next. When the one asked for is not one of its times any more, the next, and it says so.
function one(l, { id, at }) { const e = find(l, id), t = int(at), real_ = !!t && times(e, t, t + 1).includes(t); return { ...show(l, e, real_ ? t : next(e) || e.at, get('SELECT * FROM event_reminders WHERE uid=? AND event=?', l.user.id, e.id)), ...(t && !real_ ? { moved: true } : {}) }; }
export const rpc = { list, save, cancel, remove, remind, get: one };
