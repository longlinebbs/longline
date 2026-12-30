// FidoNet: this board connects to its hub every few hours, sends what members wrote, and gets what everybody else did.
// It can be on several such networks. Each is a module of its own, with its settings, its hub, its forums and its letters: ftnet is the first, and ftnet2 and on are the others.
import crypto from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { addr, binkp, show } from '../../lib/binkp.js';
import { audit, broadcast, cfg as board, Fail, FORMER, isGuest, need, now, stepper, str, text, userById, userByName, VERSION } from '../../lib/core.js';
import { all, dataDir, get, run, tx } from '../../lib/db.js';
import { assistant, modules, setting } from '../../lib/modules.js';
import * as uploads from '../../lib/uploads.js';
import { unzip } from '../../lib/zip.js';
import * as forums from '../forums/service.js';
import * as mail from '../mail/service.js';
import { build, NAME, read, room } from './packet.js';

const HOUR = 3600000, MB = 1048576, ROOM = 500, KEEP = 200 * MB, PROGRAM = `Longline ${VERSION}`;
const many = (n, a, b = a + 's') => `${n.toLocaleString('en')} ${n === 1 ? a : b}`, sys = l => need(l.can('SYSOP'), 'Only the sysop can do that.', 403);
const pairs = v => String(v || '').split('\n').map(x => x.trim()).filter(Boolean).map(x => x.match(/^(.+?)\s*=\s*(.+)$/)?.slice(1, 3) || [x]);
export const badNames = v => { const p = pairs(v), bad = p.find(x => x.length < 2); if (bad) return `Write it as username = name: ${bad[0]}`; const long = p.find(x => Buffer.byteLength(x[1]) > NAME); if (long) return `${long[1]} is too long for these networks. A name can have ${NAME} letters, and one with an accent takes the room of two or more.`; const other = p.find(x => { const u = userByName(x[1]); return u && u.name.toLowerCase() !== x[0].toLowerCase(); }); if (other) return `${other[1]} is the username of another member, whose letters would go astray.`; const low = p.map(x => x[1].toLowerCase()); return low.some((x, i) => low.indexOf(x) !== i) ? 'Two members have the same name there.' : ''; };
const FAR = /^\s*([^@<>"]{1,120})@(\d+:\d+\/\d+(?:\.\d+)?)\s*$/;

/* ---------- letters to other boards ---------- */
// Which network a letter goes by: the one whose boards have that first number, and with two of those the one where somebody at that address has been seen.
const offices = new Map(); export const setOffice = (id, p) => { offices.set(id, p); };
function office(n) {
  const l = [...offices.values()].filter(p => p.open()); need(l.length, 'This board is not on a network that can take that letter.'); const a = addr(n.match(FAR)[2]); need(a, `${n} is not an address.`); if (l.length === 1) return l[0];
  const z = l.filter(p => p.zone() === a.zone); need(z.length, `None of this board’s networks has boards whose address begins with ${a.zone}:.`); return z.length > 1 && z.find(p => p.knows(show(a))) || z[0];
}
export const post = {
  takes: n => FAR.test(n), may: (l, n) => office(n).may(l, n),
  check(u, to, subject, body) { for (const n of to) office(n).check(u, [n], subject, body); }, send(u, to, subject, body) { for (const n of to) office(n).send(u, [n], subject, body); },
};

const MARK = String.raw`^[ *+>|:\u2502-]{0,6}`, TAG = String.raw`([A-Z0-9](?:[A-Z0-9_.&!'$+-]{0,58}?[A-Z0-9_&!'$+-])?)`; // a name can have dots inside it, but the dots behind it only lead to what comes next
const LINE = new RegExp(String.raw`${MARK}${TAG}(?:(?!\. +[^ .])(?=[ .]*(?: {2}|\.\.|\. \.))[ .]{2,}|\t+|\s+[-:|\u2502]\s+)(\S.*)$`), ALONE = new RegExp(String.raw`${MARK}${TAG}[\s|:\u2502]*(?:\.{2,}[\s.]*)?$`), COLON = new RegExp(String.raw`${MARK}${TAG}:\s+(\S.*)$`), HEAD = /^(TO|FROM|SUBJ|SUBJECT|DATE|COST|FLAGS|ORIG|ORIGIN|DEST|MSGID|REPLY|CHRS|TZUTC|PID|TID|PATH|INTL|FMPT|TOPT|VIA|SEEN-BY|NOTE|AREA|ECHOAREA|DESCRIPTION|NAME|TOTAL|RE|CC|BY|ID|NO|OK)$/;
const PACKED = [[/^\x1a[\x01-\x0b]/, 'ARC'], [/^Rar!/, 'RAR'], [/^..-l[hz]/s, 'LZH'], [/^\x60\xea/, 'ARJ'], [/^ZOO /, 'ZOO']], BUNDLE = /\.(su|mo|tu|we|th|fr|sa)[0-9a-z]$/i;

/* ================ one network ================ */
export function network(ID) {
const cfg = k => setting(ID, k); let store, busy = null, told = 0; const watch = new Set();
const say = (t, often) => { if (often && Date.now() - told < 400) return; told = Date.now(); for (const w of watch) w(t); };
const setStore = s => { store = s; };
// Before 2.39.0, any answer of the hub could pass for its list of forums. What was kept from those is let go, once.
const begin = () => { if (!store.get('sure')) { store.del('offers'); store.set('sure', 1); } };
const me = () => { const a = addr(cfg('me')); return a ? show(a) : ''; }, hub = () => { const a = addr(cfg('hub')); return a ? show(a) : ''; }, IN = ID === 'ftnet' ? 'ftn' : `ftn/${ID}`, box = (...p) => path.join(dataDir, IN, ...p); // the first one keeps the folder it always had
const site = () => String(board('public_url') || '').replace(/^https?:\/\//, '').replace(/\/+$/, ''), tagline = () => str(cfg('tagline'), 60) || [String(board('board_name')), site()].filter(Boolean).join(' - ');
const areas = () => all(`SELECT id,name,echo FROM forums WHERE echo<>'' AND ftn=? ORDER BY sort,id`, ID), ready = () => !!(me() && hub() && cfg('host')); // also without any forums: letters wait at the hub, and its list of forums is the first of them
const state = () => ({ at: 0, next: 0, fails: 0, ...store.get('state', {}) }), note = x => store.set('state', { ...state(), ...x }), soon = ms => { const s = state(); if (s.next > now() + ms) note({ next: now() + ms }); };

/* ---------- names ---------- */
// Who writes under another name there. Letters that come in find the member by either.
const known = name => pairs(cfg('names')).find(p => p[0].toLowerCase() === name.toLowerCase())?.[1], as = name => known(name) || name;
const memberBy = name => { const p = pairs(cfg('names')).find(x => x[1]?.toLowerCase() === name.toLowerCase()), u = userByName(p ? p[0] : name); return u && u.status === 'active' && !isGuest(u) ? u : null; };
// A number of its own for everything that goes out. It only ever grows, however fast people write.
const number = () => { const n = Math.max(Math.floor(now() / 1000), store.get('number', 0) + 1); store.set('number', n); return `${me()} ${(n >>> 0).toString(16).padStart(8, '0')}`; };

/* ---------- what the forums and the mail ask ---------- */
const mayWrite = u => { need(!isGuest(u), 'Guests cannot write to other boards.', 403); need(u.id !== assistant(), 'This goes to other boards, where people expect to talk to people. An assistant cannot write there.', 403); need(!cfg('listed') || known(u.name), `${cfg('name')} wants the names that its members agreed on. Ask the sysop to add yours before you write there.`, 403); };
const wire = {
  id: ID, label: () => cfg('name'), open: () => !!modules.get(ID)?.enabled, has: f => !!f.echo && (f.ftn || 'ftnet') === ID, net: (f, l) => ({ name: cfg('name'), hours: cfg('every'), ...(known(l.user.name) ? { as: known(l.user.name) } : {}) }), may: l => mayWrite(l.user),
  wrote({ id, thread, forum, body }) {
    const area = get('SELECT echo FROM forums WHERE id=? AND ftn=?', forum, ID)?.echo; if (!area || !me()) return; const p = forums.answers(id, thread, body);
    run(`INSERT INTO ftnmsgs(net,mid,area,post,state,ref,who_to,at) VALUES('${ID}',?,?,?,'wait',?,?,?)`, number(), area, id, p ? get('SELECT mid FROM ftnmsgs WHERE post=?', p.id)?.mid || '' : '', p && !p.own ? p.uid ? as(p.who) : p.who.split('@')[0] : 'All', now());
  },
  check(v, old) { if (v.echo === undefined && v.ftn === undefined || (v.ftn ?? old?.ftn ?? 'ftnet') !== ID) return; v.echo = String(v.echo ?? old?.echo ?? '').trim().toUpperCase(); if (!v.echo) return; need(/^[\x21-\x7e]{1,60}$/.test(v.echo), 'A name on FidoNet has no blanks, such as FSX_GEN.'); need(!(v.conf ?? old?.conf), 'A forum can be on one network only. Set its number to 0, or leave this blank.'); const f = get('SELECT name FROM forums WHERE echo=? AND ftn=? AND id<>?', v.echo, ID, old?.id || 0); need(!f, `${f?.name} has that name already.`); },
};
const post = {
  open: () => !!modules.get(ID)?.enabled && ready(), zone: () => addr(cfg('me'))?.zone, knows: a => !!store.get('seen', {})[a],
  may(l, n) { need(l.can('NETMAIL'), `You need the NETMAIL key to write to people on ${cfg('name')}.`, 403); mayWrite(l.user); const [, name, a] = n.match(FAR); need(addr(a), `${n} is not an address.`); return `${name.trim().replace(/\s+/g, ' ')}@${show(addr(a))}`; },
  // Before anything is sent: a name that does not fit would be cut, and could then be somebody else's.
  check(u, to, subject, body) { for (const n of to) { const m = { from: as(u.name), to: n.match(FAR)[1], subject, body }; need(room(m, 'to'), `${m.to} is too long for these networks, so nothing was sent. A name can have ${NAME} letters, and one with an accent takes the room of two or more.`); need(room(m, 'from'), `Your name, ${m.from}, is too long for these networks. Ask the sysop to add a shorter one for you there.`); } },
  send(u, to, subject, body) { for (const n of to) { const [, name, dest] = n.match(FAR); letterOut({ from: as(u.name), uid: u.id, to: name.trim(), dest, subject, body }); } soon(300000); },
};
let turn = 0; const letterOut = x => { const k = `l:${now()}.${String(turn++).padStart(6, '0')}`; store.set(k, { ...x, mid: number(), at: now() }); return k; }; // it stays under that name until the hub has taken it

/* ---------- out ---------- */
function outgoing() {
  run(`DELETE FROM ftnmsgs WHERE state='wait' AND NOT EXISTS (SELECT 1 FROM posts p JOIN forums f ON f.id=p.forum WHERE p.id=ftnmsgs.post AND p.deleted=0 AND f.echo=ftnmsgs.area AND f.ftn=ftnmsgs.net AND p.who<>?) AND net=?`, FORMER, ID);
  const rows = all(`SELECT n.id,n.mid,n.area,n.ref,n.who_to,p.id post,p.who,p.body,p.at,t.subject,(SELECT MIN(id) FROM posts WHERE thread=t.id) first FROM ftnmsgs n JOIN posts p ON p.id=n.post JOIN threads t ON t.id=p.thread WHERE n.state='wait' AND n.net=? ORDER BY n.id LIMIT ${ROOM * 10}`, ID);
  return rows.map(r => ({ id: r.id, mid: r.mid, ref: r.ref, area: r.area, at: r.at, to: r.who_to || 'All', from: as(r.who), subject: r.first === r.post ? r.subject : `Re: ${r.subject}`, foot: tagline(), body: `${r.body}${uploads.listFor('post', r.post).map(f => `\n\n[With a file: ${f.name}. It is on ${board('board_name')}.]`).join('')}` }));
}
// Forums that were added or taken off since the last time. The hub's area manager is told, in one letter.
function changes() {
  const have = new Set(store.list('a:').map(([k]) => k.slice(2))), want = areas().map(f => f.echo), add = want.filter(c => !have.has(c)), drop = [...have].filter(c => !want.includes(c)); return { add, drop, says: [...add.map(c => `+${c}`), ...drop.map(c => `-${c}`)] };
}
const toFix = (lines, from = 'Sysop') => ({ from, to: cfg('fix'), dest: hub(), subject: cfg('fixpass'), body: `${lines.join('\n')}\n`, mid: number(), at: now() });

/* ---------- in ---------- */
// Which boards this network has, as far as they have been heard from. Two networks can use the same first number, and a letter has to go by the right one.
const seen = a => { const l = store.get('seen', {}); if (l[a]) return; const k = Object.keys(l); if (k.length >= 2000) delete l[k[0]]; store.set('seen', { ...l, [a]: 1 }); };
const plain = s => s.replace(/^(re(\[\d+\]|\^\d+)?: *)+/i, '').trim(), skips = () => cfg('skip').split('\n').map(x => x.trim().toLowerCase()).filter(Boolean), nameOf = m => (m.from || 'Somebody').replace(/@/g, ' ').slice(0, 40);
const print = m => 'sha256:' + crypto.createHash('sha256').update(JSON.stringify([m.area, m.mid, m.orig, m.from, m.to, m.subject, m.at, m.ref, m.body])).digest('base64url');
function take(m, byArea, no, old) {
  if (!m.area) return letter(m); const f = byArea.get(m.area); if (!f) return 'other'; const mid = m.mid || print(m); if (get('SELECT 1 FROM ftnmsgs WHERE mid=? AND area=? AND net=?', mid, m.area, ID) || m.orig === me() && m.mid) return 'had';
  const name = nameOf(m), who = `${name}@${m.orig}`; if (no.some(x => [name, who, '@' + m.orig].some(y => y.toLowerCase() === x))) return 'skipped'; const { body, art } = m.drawn?.art.length < 200000 ? { body: text(m.drawn.body, 60000), art: m.drawn.art } : { body: text(m.body, 60000) }; if (!body) return 'other';
  const at = m.at > 315532800000 ? Math.min(m.at, now()) : now(), subject = str(m.subject, 120) || '(no subject)', bare = str(plain(subject), 120) || subject, past = m.again || old.has(m.area) && at < now() - 72 * HOUR;
  let thread = m.ref ? get('SELECT p.thread FROM ftnmsgs n JOIN posts p ON p.id=n.post WHERE n.mid=? AND n.area=? AND n.net=? AND p.forum=?', m.ref, m.area, ID, f.id)?.thread : 0;
  if (!thread && (bare !== subject || !m.mid || m.ref)) thread = get('SELECT id FROM threads WHERE forum=?2 AND (subject=?1 COLLATE NOCASE OR length(?1)>=60 AND substr(subject,1,length(?1))=?1 COLLATE NOCASE) AND last_at>?3 ORDER BY last_post DESC LIMIT 1', bare, f.id, at - 120 * 24 * HOUR)?.id;
  const p = forums.bring({ forum: f.id, thread, subject: bare, who, body, art, at, quiet: past }); run('INSERT INTO ftnmsgs(net,mid,area,post,state,ref,at) VALUES(?,?,?,?,?,?,?)', ID, mid, m.area, p.id, past ? 'old' : 'in', m.ref, now()); seen(m.orig); return 'new';
}
// The hub's list of forums, out of its answer to %LIST. Its other answers may come at any moment too, with help, results and the lines of programs, and they are no list:
// so either the subject says that it is one, or most of the letter looks like one.
function offered(m) {
  const sure = /\blist|avail|\bareas\b/i.test(m.subject); if (/\bhelp|\bping\b|\btest\b/i.test(m.subject) || !sure && /reply/i.test(m.subject)) return; const l = m.body.split('\n').filter(x => /[\p{L}\p{N}]/u.test(x)), got = {};
  // NAME: with words behind it is also how the head of a letter looks. So the name must look like a forum's, or most of the lines must be like that.
  const most = sure && l.filter(x => { const c = x.match(COLON); return c && !HEAD.test(c[1]); }).length >= Math.max(3, l.length / 2);
  for (const x of l) { const c = sure ? x.match(COLON) : null, y = x.match(LINE) || (sure ? x.match(ALONE) : null) || (c && (most || /_|[A-Z]\.[A-Z]/.test(c[1])) ? c : null); if (!y || !/[A-Z]/.test(y[1]) || HEAD.test(y[1]) || y[1].length < (sure && y[2] && !c ? 2 : 3)) continue; const d = str((y[2] || '').replace(/^[ .:|\u2502-]+/, '').replace(/[ |:\u2502]+$/, ''), 120); if (d || !Object.hasOwn(got, y[1])) got[y[1]] = d; }
  const k = Object.keys(got), said = new Set(Object.values(got)); if (!k.length || !sure && (k.length < 3 || k.length < l.length * .4 || said.size === 1)) return;
  const list = store.get('offers', {}); for (const [e, d] of Object.entries(got)) if (d || !Object.hasOwn(list, e)) list[e] = d; // a list of names alone takes no description away
  if (Object.keys(list).length >= 5000) return; store.set('offers', list); for (const f of areas()) if (list[f.echo]) run(`UPDATE forums SET descr=? WHERE id=? AND COALESCE(descr,'')=''`, list[f.echo], f.id);
}
// Area managers like to repeat what they were sent, with the password in it. That has no business in a letter that somebody may show around.
const hush = s => ['fixpass', 'pass', 'packet'].map(k => String(cfg(k) || '')).filter(p => p.length >= 4).reduce((t, p) => t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'giu'), '********'), s);
// A letter goes to the member it names, or else to the sysop. The area manager's list is also kept, so that forums get their descriptions.
function letter(m) {
  if (m.dest !== me()) return 'other'; const body = text(m.body, 60000), key = `m:${print(m)}`; // some area managers give several letters the same number
  if (!body || store.get(key)) return 'had'; const u = memberBy(m.to), to = u ? [[u.id, u.name]] : all(`SELECT id,name FROM users WHERE status='active' AND class='SYSOP'`).map(x => [x.id, x.name]); if (!to.length) return 'other';
  if (m.orig === hub() && !u && store.get('listed', 0) > now() - 72 * HOUR) offered(m);
  const bare = m.orig === hub() ? hush : x => x; mail.deliver({ from_name: `${nameOf(m)}@${m.orig}`, to, subject: bare(str(m.subject, 120)) || '(no subject)', body: u || !m.to || /^sysop$/i.test(m.to) ? bare(body) : `${bare(body)}\n\n(This came for ${str(m.to, 40)}, who is not a member here.)` }); store.set(key, now()); seen(m.orig); return 'letter';
}
// What is in a file that came: packets, or nothing that Longline reads.
function packets(name, b) {
  if (/\.pkt$/i.test(name)) return [b]; if (b.length > 4 && b.readUInt32LE(0) === 0x04034b50) { if (!BUNDLE.test(name)) return null; return unzip(b, { most: 256 * MB, many: 2000 }).filter(([n]) => /\.pkt$/i.test(n)).map(x => x[1]); }
  if (!BUNDLE.test(name)) return null; if (!b.length) return []; const p = PACKED.find(([r]) => r.test(b.subarray(0, 8).toString('latin1'))); throw new Fail(`The hub packs its messages with ${p?.[1] || 'a program that Longline does not know'}. Ask its sysop to send yours as ZIP, or not packed at all.`);
}
async function receive(n) {
  const waiting = existsSync(box('in')) ? readdirSync(box('in')).filter(f => !f.endsWith('.part')).sort() : [], byArea = new Map(areas().map(f => [f.echo, f])), no = skips(), marks = store.list('a:'), old = new Set([...marks.filter(([, a]) => a.first && a.first > now() - 72 * HOUR).map(([k]) => k.slice(2)), ...Object.entries(store.get('older', {})).filter(([, t]) => t > now() - 72 * HOUR).map(([k]) => k)]), from = forums.newest(); let done = 0, wrong = '';
  if (waiting.length) say('Reading what came.'); for (const f of waiting) {
    const at = box('in', f), name = f.slice(f.indexOf('-') + 1); try {
      const ps = packets(name, readFileSync(at)); if (!ps) { keepFile(at, name); n.files++; continue; }
      for (const p of ps) { let lot = []; const put = async () => { tx(() => { for (const m of lot) n[take(m, byArea, no, old)]++; }); done += lot.length; lot = []; if (done) say(`Putting the posts in their forums: ${done.toLocaleString('en')} so far.`, true); await new Promise(ok => setImmediate(ok)); }; try { for (const m of read(p)) { lot.push(m); if (lot.length === 100) await put(); } } finally { if (lot.length) await put(); } }
      rmSync(at, { force: true });
    } catch (e) { if (!(e instanceof Fail)) throw e; mkdirSync(box('damaged'), { recursive: true, mode: 0o700 }); renameSync(at, box('damaged', f)); wrong = `${e.message} It is kept as ${IN}/damaged/${f} in the data folder.`; }
  }
  for (const { area } of all(`SELECT DISTINCT area FROM ftnmsgs WHERE state='old' AND net=?`, ID)) { const f = byArea.get(area); if (f) await forums.settled(f.id, 0, `SELECT 1 FROM ftnmsgs n WHERE n.post=p.id AND n.state='old' AND n.net='${ID}'`); run(`UPDATE ftnmsgs SET state='in' WHERE state='old' AND area=? AND net=?`, area, ID); } if (n.new) broadcast('posts', {}); if (wrong) throw new Fail(wrong);
}
// Networks also send files, such as the list of their boards. They are kept for the sysop, and the oldest go when there are too many.
function keepFile(at, name) {
  mkdirSync(box('files'), { recursive: true, mode: 0o700 }); renameSync(at, box('files', name)); const l = readdirSync(box('files')).map(f => ({ f, s: statSync(box('files', f)) })).sort((a, b) => b.s.mtimeMs - a.s.mtimeMs); let sum = 0; l.forEach(({ f, s }, i) => { sum += s.size; if (i && sum > KEEP) rmSync(box('files', f), { force: true }); });
}

/* ---------- the exchange ---------- */
async function go() {
  mkdirSync(box('in'), { recursive: true, mode: 0o700 }); for (const f of readdirSync(box('in'))) if (f.endsWith('.part')) rmSync(box('in', f), { force: true }); const n = { new: 0, had: 0, other: 0, skipped: 0, letter: 0, files: 0 }; let sent = 0, mailed = 0, wrong = null; try { await receive(n); } catch (e) { if (!(e instanceof Fail)) throw e; wrong = e; }
  const { add, drop, says } = changes(), rows = outgoing(), letters = store.list('l:'), lots = []; if (says.length) lots.push({ messages: [toFix(says)], then() { for (const k of add) store.set('a:' + k, { first: now() }); for (const k of drop) store.del('a:' + k); } });
  for (let i = 0; i < letters.length; i += ROOM) { const part = letters.slice(i, i + ROOM); lots.push({ messages: part.map(x => x[1]), then() { for (const [k] of part) store.del(k); mailed += part.length; } }); }
  for (let i = 0; i < rows.length; i += ROOM) { const part = rows.slice(i, i + ROOM); lots.push({ messages: part, then() { for (const r of part) run(`UPDATE ftnmsgs SET state='sent' WHERE id=?`, r.id); sent += part.length; } }); }
  const base = Math.floor(now() / 1000), files = lots.map((l, i) => ({ name: `${(base + i >>> 0).toString(16).padStart(8, '0')}.pkt`, lot: l, data: build({ me: cfg('me'), hub: cfg('hub'), pass: cfg('packet'), program: PROGRAM, messages: l.messages }) })), took = names => tx(() => { for (const f of files) if (names.includes(f.name) && !f.done) { f.done = true; f.lot.then(); } });
  say(`Connecting to ${cfg('host')}.`); let r, count = 0; const fresh = `${now()}`.padStart(15, '0'); if (rows.length || letters.length) say(`Sending ${[rows.length && many(rows.length, 'post'), letters.length && many(letters.length, 'letter')].filter(Boolean).join(' and ')}.`);
  try {
    r = await binkp({ host: cfg('host'), port: cfg('port'), me: cfg('me').trim(), hub: cfg('hub'), pass: cfg('pass'), files, seen: say, about: { name: str(board('board_name'), 60), sysop: 'Sysop', place: str(setting('qwk', 'city'), 40), program: `Longline/${VERSION}` },
      room: (name, size) => uploads.free() < size + 200 * MB ? '' : box('in', `${fresh}.${String(count++).padStart(4, '0')}-${uploads.cleanName(name) || 'file'}.part`), came: (name, at) => renameSync(at, at.slice(0, -5)) });
  } catch (e) { took(e.sent || []); await receive(n).catch(() => {}); throw Object.assign(e, { n }); }
  took(r.sent); await receive(n); if (wrong) throw wrong; return { sent, letters: mailed, asked: says.length, got: n, safe: r.safe, hidden: r.hidden, left: files.length - r.sent.length };
}
// The area manager needs a moment, and then its answer waits at the hub. Some hubs take longer, so this looks after 5, 10 and 15 minutes more, until a letter has come.
// A hub that has said lately that this board comes too often gets four times as long.
function soonAgain(r) { const n = r.asked ? 1 : store.get('ask', 0); if (!n || n > 3 || n > 1 && r.got.letter) { store.del('ask'); return 0; } store.set('ask', n + 1); return n * 5 * 60000 * (state().shy > now() ? 4 : 1); }
function exchange(who = '') {
  watch.add(stepper()); if (busy) return busy; return busy = (async () => {
    try {
      const r = await go(), says = `${many(r.sent, 'post')}${r.letters ? ` and ${many(r.letters, 'letter')}` : ''} sent, ${many(r.got.new, 'new post')} received${r.got.letter ? `, ${many(r.got.letter, 'letter')} received` : ''}${r.got.skipped ? `, ${many(r.got.skipped, 'post')} left out` : ''}${r.got.files ? `, ${many(r.got.files, 'file')} kept` : ''}.${r.asked ? ' The hub was told which forums you want.' : ''}${r.left ? ' The hub did not take everything, so the rest waits.' : ''}`;
      note({ at: now(), ok: now(), says, fails: 0, hold: '', safe: r.safe, hidden: r.hidden, next: now() + (soonAgain(r) || cfg('every') * HOUR + Math.floor(Math.random() * 600000)) }); if (who || r.sent || r.letters || r.got.new || r.got.letter) audit(who, `${cfg('name')}: ${says}`); return { ok: true, says, ...r };
    } catch (e) {
      if (!(e instanceof Fail)) console.error(`${ID}:`, e); const m = e instanceof Fail ? e.message : 'Something went wrong. The log has more.', fails = state().fails + 1; note({ ...(e.busy ? { shy: now() + 7 * 24 * HOUR } : {}), at: now(), says: m, fails, hold: e.login ? key() : '', next: now() + Math.min(cfg('every'), [.5, 1, 2, 4][Math.min(3, fails - 1)]) * HOUR }); audit(who, `${cfg('name')}: ${m}`); return { ok: false, says: e.busy ? `${m}${/[.!?]$/.test(m) ? '' : '.'} ${kept()}` : m };
    } finally { busy = null; watch.clear(); }
  })();
}
// What to say when the hub sends the board away: that nothing is lost, and when it goes back.
const hour = n => new Date(n).toLocaleString('en-US', { hour: 'numeric', minute: '2-digit' }), kept = () => { const l = store.list('l:').length + changes().says.length, p = get(`SELECT COUNT(*) n FROM ftnmsgs WHERE state='wait' AND net=?`, ID).n; return `Nothing is lost${l || p ? `: what waits here${l ? ', your commands too,' : ''} goes out next time` : ''}. The board tries again by itself at about ${hour(state().next)}, so there is no need to press anything.`; };
const key = () => [cfg('host'), cfg('port'), cfg('me'), cfg('hub'), store.get('pass', 0)].join('|');
function due() { if (busy || !ready()) return; const s = state(); if (!s.next || s.next > now() || s.hold && s.hold === key()) return; exchange(); }
const saved = () => { store.set('pass', now()); const s = state(); if (s.hold) note({ hold: '', next: now() + 60000 }); };

/* ---------- the Console ---------- */
const missing = () => !me() ? '“Address of this board”' : !hub() ? '“Address of the hub”' : !cfg('host') ? '“Where the hub is on the Internet”' : '';
function about() {
  const s = state(), m = missing(), ask = n => new Date(n).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }), wait = get(`SELECT COUNT(*) n FROM ftnmsgs WHERE state='wait' AND net=?`, ID).n, l = store.list('l:').length, k = Object.keys(store.get('offers', {})).length;
  return [['Address of this board', me() || 'not filled in yet'], ['Forums on the network', areas().map(f => f.name === f.echo ? f.name : `${f.name} (${f.echo})`).join(', ') || 'none yet'], ...(k ? [['Forums listed by the hub', String(k)]] : []), ['Waiting to be sent', `${many(wait, 'post')}${l ? `, ${many(l, 'letter')}` : ''}`], ['Last exchange', s.at ? `${ask(s.at)}: ${s.says}` : 'none yet'], ...(s.ok ? [['Connection', `${s.hidden ? 'encrypted, in the old way of these networks' : 'not encrypted'}${s.safe ? '' : ', and the password went openly, so use it nowhere else'}`]] : []), ['Next exchange', m ? `none until you fill in ${m}` : s.hold && s.hold === key() ? 'none until you change the password or an address' : s.next ? ask(s.next) : 'none yet. Press Exchange now, and from then on it goes by itself']];
}
const set = () => { const m = missing(); need(!m, `Fill in ${m} first, and press Save settings.`); };
async function now_(l) { sys(l); set(); return { text: (await exchange(l.user.name)).says }; }
const inAbout = () => { const m = Math.max(1, Math.round((state().next - now()) / 60000)); return m === 1 ? 'a minute' : `${m === 5 ? 'five' : m} minutes`; };
// An exchange can go well without this letter: the hub may pass over a packet, or the exchange was under way before it was written.
async function write(l, v) {
  const k = letterOut(toFix(v)); store.set('ask', 1); const r = await exchange(l.user.name); if (r.ok && store.get(k)) return { text: `Request queued. Longline will retry around ${hour(state().next)}. No need to resend.` };
  return { text: r.ok ? `The hub accepted your commands. Longline will check for a reply in about ${inAbout()}. Look for it in your inbox.` : r.says };
}
async function tell(l, { value }) {
  sys(l); set(); const all_ = String(value || '').split('\n').map(x => str(x, 1e5)), far = all_.findIndex(x => x.length > 200), v = all_.filter(Boolean); need(v.length, 'Write a command first.'); need(far < 0, `${v.length > 1 ? `Line ${far + 1}` : 'That command'} is too long, so nothing was sent. A command can have 200 characters.`); need(v.length <= 100, 'That is too many commands at once.');
  if (v.some(x => /^%?(list|avail|all\b|query)/i.test(x))) store.set('listed', now()); return write(l, v);
}
// Asks for what was written in a forum before this board had it. The hub sends posts that are here already as well, and those are not taken twice.
async function older(l, { value }) {
  sys(l); set(); const have = areas().map(f => f.echo), v = [...new Set(String(value || '').toUpperCase().split(/[\s,]+/).filter(Boolean))]; need(v.length, 'Type the names of the forums, such as FSX_GEN, or ALL.'); const l_ = v.length === 1 && v[0] === 'ALL' ? have : v, bad = l_.find(x => !have.includes(x)); need(have.length, 'There are no forums of the network yet.'); need(!bad, `${bad} is not one of your forums on the network. Add it first.`);
  const wait = l_.find(x => !store.get('a:' + x)); need(!wait, `The hub has not been asked for ${wait} yet. Wait for the next exchange.`); store.set('older', { ...store.get('older', {}), ...Object.fromEntries(l_.map(x => [x, now()])) }); return write(l, l_.map(x => cfg('older').replace(/\{forum\}/g, x)));
}
const list = l => tell(l, { value: '%LIST' });
function add(l, { value }) {
  sys(l); set(); const v = [...new Set(String(value || '').toUpperCase().split(/[\s,]+/).filter(Boolean))]; need(v.length, 'Type the names of the forums you want, such as FSX_GEN.'); const bad = v.find(x => !/^[A-Z0-9][\x21-\x7e]{0,59}$/.test(x)); need(!bad, `${bad} is not the name of a forum.`); need(v.length <= 200, 'That is too many at once.');
  const have = new Set(areas().map(f => f.echo)), fresh = v.filter(x => !have.has(x)), offers = store.get('offers', {}); if (!fresh.length) return { text: 'You have those already.' }; const odd = Object.keys(offers).length ? fresh.filter(x => offers[x] === undefined) : [];
  tx(() => { const top = get('SELECT COALESCE(MAX(sort),0) n FROM forums').n; fresh.forEach((x, i) => run('INSERT INTO forums(grp,name,descr,sort,echo,ftn) VALUES(?,?,?,?,?,?)', cfg('name'), x, offers[x] || '', top + i + 1, x, ID)); }); audit(l.user.name, `Added ${many(fresh.length, 'forum')} of ${cfg('name')}`);
  return { text: `${many(fresh.length, 'forum')} added. The next exchange asks the hub for ${fresh.length === 1 ? 'it' : 'them'}.${odd.length ? ` Not in the hub’s list: ${odd.join(', ')}. Check the spelling.` : ''}` };
}
const todo = l => { const s = state(); return l.can('SYSOP') && s.fails >= 3 && ready() ? { title: cfg('name'), rows: [{ text: `The last ${s.fails} exchanges with the hub failed.`, sub: s.says, href: `#/admin/modules/${ID}`, acts: [] }] } : null; };
return { begin, setStore, wire, post, due, saved, about, todo, rpc: { now: now_, list, add, tell, older } };
}
