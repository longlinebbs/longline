// Offline mail: a packet of what is new, for a program that reads it without a connection, and the replies that come back.
import crypto from 'node:crypto';
import { readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { audit, cfg as board, Fail, int, isGuest, limit, need, now, VERSION } from '../../lib/core.js';
import { dataDir, get } from '../../lib/db.js';
import { allowed, setting } from '../../lib/modules.js';
import * as uploads from '../../lib/uploads.js';
import * as forums from '../forums/service.js';
import * as mail from '../mail/service.js';
import { pack, unpack } from './packet.js';

const cfg = k => setting('qwk', k), DAY = 864e5, KEEP = DAY, MOST = 16 * 1048576; let store; export const setStore = s => { store = s; };
// The short name of the board. A reader keeps the packets of each board apart by it, so it should stay as it is.
export const boardId = () => (cfg('id') || String(board('board_name')).normalize('NFD').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'LONGLINE').toUpperCase();
const mine = l => { need(!isGuest(l.user), 'Create an account to take messages with you.', 403); return l.user; };
const LETTERS = ['auto', 'dos', 'utf8'], prefs = u => ({ off: [], mail: true, letters: 'auto', ...store.get('u:' + u.id, {}) }), file = u => path.join(dataDir, 'tmp', `qwk-${u.id}.zip`), has = (l, id) => allowed(l, id);
const last = u => { const p = store.get('p:' + u.id, null); if (!p || p.at < now() - KEEP) return null; try { statSync(file(u)); return p; } catch { return null; } };
const open = l => has(l, 'forums') ? forums.list(l) : [];
export function status(l) {
  const u = mine(l), p = prefs(u), fs = open(l).map(f => ({ id: f.id, grp: f.grp, name: f.name, fresh: f.fresh, on: !p.off.includes(f.id) })), k = last(u); l.at('Offline mail');
  return { id: boardId(), forums: fs, posts: fs.reduce((n, f) => n + (f.on ? f.fresh : 0), 0), letters: p.mail && has(l, 'mail') ? mail.unread(u.id) : 0, mail: p.mail, canMail: has(l, 'mail'), words: p.letters, rest: !!store.get('h:' + u.id), last: k ? { at: k.at, posts: k.posts, letters: k.letters, size: k.size } : null, most: cfg('most'), mb: 8 };
}
export function choose(l, a) { const u = mine(l), p = prefs(u), ids = open(l).map(f => f.id); if (Array.isArray(a.on)) p.off = [...p.off.filter(id => !ids.includes(id)), ...ids.filter(id => !a.on.map(int).includes(id))]; if ('mail' in a) p.mail = !!a.mail; if (LETTERS.includes(a.words)) p.letters = a.words; store.set('u:' + u.id, p); return status(l); }

const bring = files => files.length ? '\n\n' + files.map(f => `[With a file: ${f.name}. Get it on the board.]`).join('\n') : '';
// Makes the packet, and keeps it for a day in case it does not arrive. Nothing counts as read before it is on its way.
// Older messages may not fit in one packet. `rest` goes on where the last one that they got stopped, with the same days and the same choices.
export function make(l, { days = 0, rest = false } = {}) {
  const u = mine(l), p = prefs(u); limit('qwk:' + u.id, 20, 3600000, 'You have made a lot of packets this hour. Try again later.'); days = Math.min(3650, Math.max(0, int(days)));
  const fs = open(l), was = rest ? store.get('h:' + u.id, null) : null; need(!rest || was, 'There is nothing left from before. Start again with a number of days.');
  const h = was || (days ? { since: now() - days * DAY, on: fs.map(f => f.id).filter(id => !p.off.includes(id)), mail: p.mail, post: 0, letter: 0, posts: forums.newest(), letters: mail.newest(l) } : null), since = h?.since || 0, on = h ? h.on : fs.map(f => f.id).filter(id => !p.off.includes(id));
  const m = (h || p).mail && has(l, 'mail') && !(h && !h.letters) ? mail.bundle(l, { since, after: h?.letter, until: h?.letters }) : { rows: [], more: false }, b = on.length && !(h && !h.posts) ? forums.bundle(l, { forums: on, since, after: h?.post, until: h?.posts, most: cfg('most') }) : { rows: [], more: false };
  let room = MOST / 2, more = b.more || m.more; const fit = list => { const out = []; for (const r of list) { room -= r.body.length + 256; if (room < 0) { more = true; break; } out.push(r); } return out; }, letters = fit(m.rows), rows = fit(b.rows); if (!rows.length && !letters.length) { if (was) store.del('h:' + u.id); return { posts: 0, letters: 0 }; }
  // What counts as read: runs of posts in a thread with none left out between them. `ref` is the one right before.
  const read = {}; for (const r of rows) { const t = read[r.thread] ||= [], k = t.at(-1); if (k && k[1] === r.ref) k[1] = r.id; else t.push([r.id, r.id]); } const next = h ? more ? { ...h, at: now(), post: rows.at(-1)?.id || h.post, letter: letters.at(-1)?.id || h.letter } : null : undefined, at = new Date(), name = String(board('board_name'));
  const data = pack({ at, user: u.name, board: { id: boardId(), name, city: cfg('city'), sysop: get(`SELECT name FROM users WHERE status='active' AND class='SYSOP' ORDER BY id LIMIT 1`)?.name || 'Sysop', version: VERSION }, confs: [{ id: 0, name: 'Mail' }, ...fs.map(f => ({ id: f.id, name: f.name }))],
    hello: [name, '', `${rows.length} post${rows.length === 1 ? '' : 's'} and ${letters.length} letter${letters.length === 1 ? '' : 's'} for ${u.name}.`, ...(more ? [h ? 'There is more. Get the rest under Offline mail.' : 'There is more. Get another packet for the rest.'] : []), '', 'Write your replies in your reader, and let it make the reply packet.', `Then send ${boardId()}.REP to the board, under Offline mail.`, `${board('public_url')}/#/qwk`],
    messages: [...letters.map(m => ({ conf: 0, id: m.id, at: m.at, to: u.name, from: m.from_name, subject: m.subject, body: m.body + bring(m.files), ref: m.reply_to, priv: true, seen: !!m.read_at })), ...rows.map(r => ({ conf: r.forum, id: r.id, at: r.at, to: r.to, from: r.who, subject: r.ref ? `Re: ${r.subject}` : r.subject, body: r.body + bring(r.files), ref: r.ref || 0 }))] });
  writeFileSync(file(u), data, { mode: 0o600 }); store.set('p:' + u.id, { at: now(), posts: rows.length, letters: letters.length, size: data.length, read, mail: letters.filter(m => !m.read_at).map(m => m.id), more, next }); audit(u.name, `Made a packet of ${rows.length} posts and ${letters.length} letters`); return { posts: rows.length, letters: letters.length, size: data.length, more, older: !!h };
}
// The packet that waits for them. `took` is for when it is really going out: what is in it counts as read from then on.
export function packet(l) {
  const u = mine(l), p = last(u); need(p, 'That packet is not here any more. Make a new one.', 404);
  return { name: `${boardId()}.QWK`, path: file(u), size: p.size, at: p.at, begin() {}, took: () => { const x = store.get('p:' + u.id, null); if (!x || x.at !== p.at || x.took) return; if (has(l, 'forums')) forums.took(l, x.read); if (has(l, 'mail')) for (const id of x.mail) try { mail.rpc.read(l, { id, box: 'in' }); } catch (e) { if (!(e instanceof Fail)) throw e; /* deleted since */ } if (x.next) store.set('h:' + u.id, x.next); else if (x.next === null) store.del('h:' + u.id); store.set('p:' + u.id, { ...x, took: true }); } };
}
// A private one from a forum is a letter, so it is not the same as a post with the same words.
const secret = m => !!m.conf && m.priv, print = (m, as = false) => crypto.createHash('sha256').update(JSON.stringify([m.conf, m.ref, m.to, m.subject, m.date, m.body, ...(as ? [as] : [])])).digest('base64url').slice(0, 16), busy = new Set();
// Each reply that was posted has a record of its own, kept for a year: `e:` with the member and a print that says whether it was a post or a letter.
const mark = (u, m) => `e:${u.id}:${print(m, !m.conf || m.priv ? 'letter' : 'post')}`;
// Up to 2.36.2 there was one list, `d:`, where the print of a post could also be that of a private one. It is only read. What it leaves open is settled by what is there: the letter to that person, or the post.
function before(l, m, old) {
  if (!old.length) return false; if (secret(m) && old.includes(print(m, 'private'))) return true; if (!old.includes(print(m))) return false; if (!m.conf) return true;
  const letter = mail.wrote(l, m); return m.priv ? letter : !letter || forums.wrote(l, m);
}
// Posts what a reader sent back. One that cannot be posted does not stop the others, and one that was posted before is not posted again.
export async function send(l, { upload }) {
  const u = mine(l), f = uploads.row(upload); need(f && f.uid === u.id && !f.kind, 'That file did not finish uploading. Send it again.'); need(!busy.has(u.id), 'Your last packet is still being posted. Wait a moment.', 429); busy.add(u.id);
  try {
    limit('rep:' + u.id, 20, 3600000, 'You have sent a lot of packets this hour. Try again later.'); need(f.size <= MOST / 2, 'That is too big for a packet of replies.'); const r = unpack(readFileSync(uploads.full(f.path)), { most: MOST, many: cfg('replies'), letters: prefs(u).letters }), id = boardId(); need(r.id.toUpperCase() === id, `Those replies are for another board, ${r.id || 'without a name'}. This one is ${id}.`); need(r.messages.length, 'There are no replies in that packet.');
    const old = store.get('d:' + u.id, []), out = [], fs = new Map(open(l).map(x => [x.id, x]));
    for (const m of r.messages) {
      const key = mark(u, m), what = m.subject || '(no subject)'; if (store.get(key) || before(l, m, old)) { out.push({ what, again: true }); continue; }
      try {
        if (!m.conf || m.priv) {
          need(has(l, 'mail'), 'Mail is not open to you.', 403); const q = !m.conf && m.ref ? mail.got(l, m.ref) : null, to = q && m.to && q.from_name.toLowerCase().startsWith(m.to.toLowerCase()) ? q.from_name : m.to; need(!/^all$/i.test(to), 'A letter needs the username of the person it is for.');
          const s = await mail.send(l, { to, subject: m.subject, body: m.body, reply_to: q?.id || 0 }, true); out.push({ what, ok: true, where: `Letter to ${s.to.join(', ')}` });
        } else {
          const w = fs.get(m.conf); need(w, 'That forum is not open to you.', 404); const t = forums.threadFor(l, { forum: w.id, post: m.ref, subject: m.subject }), x = t ? forums.reply(l, { thread: t, body: m.body }, true) : forums.start(l, { forum: w.id, subject: m.subject || '(no subject)', body: m.body }, true); out.push({ what, ok: true, where: t ? `Reply in ${w.name}` : `New thread in ${w.name}`, href: `#/thread/${x.thread}/p${x.id}` });
        }
        store.set(key, now());
      } catch (e) { if (!(e instanceof Fail)) { console.error('offline mail:', e); e = { message: 'Something went wrong. The sysop can find it in the log.' }; } out.push({ what, why: e.message }); }
    }
    audit(u.name, `Sent a packet with ${out.length} repl${out.length === 1 ? 'y' : 'ies'}`); return { rows: out, ok: out.filter(x => x.ok).length, bad: out.filter(x => x.why).length };
  } finally { busy.delete(u.id); if (f && f.uid === u.id && !f.kind) uploads.dropRow(f); }
}
export const intake = l => { mine(l); return 8; };
export function serve(l) { const p = packet(l); return { name: p.name, path: p.path, taken: p.took }; }
export function forget(id) { rmSync(file({ id }), { force: true }); for (const k of ['u:', 'p:', 'd:', 'h:']) store.del(k + id); for (const [k] of store.list(`e:${id}:`)) store.del(k); }
export function tidy() { for (const [k, p] of store.list('p:')) if (p.at < now() - KEEP) { rmSync(file({ id: k.slice(2) }), { force: true }); store.del(k); } for (const [k, h] of store.list('h:')) if (h.at < now() - 7 * DAY) store.del(k); for (const [k, at] of store.list('e:')) if (at < now() - 365 * DAY) store.del(k); }
export const rpc = { status, choose, make, send };
