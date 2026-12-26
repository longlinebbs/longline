// A message network: some forums are shared with other boards. A few times a day this board sends its new posts to a hub, and gets what everybody else wrote.
import crypto from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { audit, broadcast, cfg as board, Fail, FORMER, isGuest, need, now, stepper, str, text, userByName, VERSION } from '../../lib/core.js';
import { all, dataDir, get, run, tx } from '../../lib/db.js';
import { ftp } from '../../lib/ftp.js';
import { assistant, setting } from '../../lib/modules.js';
import * as uploads from '../../lib/uploads.js';
import * as forums from '../forums/service.js';
import * as mail from '../mail/service.js';
import { boardId } from '../qwk/service.js';
import { build, read } from './packet.js';

const cfg = k => setting('qwknet', k), HOUR = 3600000, MOST = 64 * 1048576, ROOM = 500; let store, busy = null, told = 0; const watch = new Set();
// How far an exchange is, for everybody who waits for it.
const say = (text, often) => { if (often && Date.now() - told < 400) return; told = Date.now(); for (const w of watch) w(text); };
 export const setStore = s => { store = s; };
export const myId = () => (cfg('id') || boardId()).toUpperCase(); const hub = () => cfg('hub').toUpperCase(), box = () => path.join(dataDir, 'net'), waiting = () => path.join(box(), 'incoming.qwk');
const site = () => String(board('public_url') || '').replace(/^https?:\/\//, '').replace(/\/+$/, ''), tagline = () => str(cfg('tagline'), 70) || [String(board('board_name')), site()].filter(Boolean).join(' - ');
const areas = () => all('SELECT id,name,conf FROM forums WHERE conf>0 ORDER BY conf,id').filter((f, i, a) => !i || a[i - 1].conf !== f.conf), ready = () => !!(cfg('host') && cfg('hub') && cfg('pass') && (areas().length || store.list('a:').length));
const state = () => ({ at: 0, next: 0, fails: 0, ...store.get('state', {}) }), note = x => store.set('state', { ...state(), ...x });

/* ---------- what the forums ask ---------- */
export const wire = {
  net: () => ({ name: cfg('name'), hours: cfg('every') }),
  may: l => { need(!isGuest(l.user), 'Guests cannot write in a forum that goes to other boards.', 403); need(l.user.id !== assistant(), 'This forum goes to other boards, where people expect to talk to people. An assistant cannot write in it.', 403); },
  // A new post waits for the next exchange. Which post it answers is the one it quotes, or else the last one before it.
  wrote({ id, thread, forum, body }) {
    const conf = get('SELECT conf FROM forums WHERE id=?', forum)?.conf; if (!conf) return; const before = all('SELECT id,who,body FROM posts WHERE thread=? AND id<? AND deleted=0 ORDER BY id DESC LIMIT 60', thread, id), q = body.split('\n').find(x => /^>+\s*\S{2}/.test(x))?.replace(/^>+\s*/, '').trim(), p = q && before.find(x => x.body.split('\n').some(y => y.trim() === q)) || before[0];
    run(`INSERT INTO netmsgs(mid,conf,post,state,ref,who_to,at) VALUES(?,?,?,'wait',?,?,?)`, `<${id}.${now().toString(36)}@${site().toLowerCase().replace(/[^a-z0-9.-].*$/, '') || `${myId().toLowerCase()}.longline`}>`, conf, id, p ? get('SELECT mid FROM netmsgs WHERE post=?', p.id)?.mid || '' : '', p ? p.who.split('@')[0] : 'All', now());
  },
};

/* ---------- out ---------- */
// What goes out: the posts that wait, as they are now. One that was removed, or moved to another forum, or whose writer has left, stays here.
function outgoing() {
  run(`DELETE FROM netmsgs WHERE state='wait' AND NOT EXISTS (SELECT 1 FROM posts p JOIN forums f ON f.id=p.forum WHERE p.id=netmsgs.post AND p.deleted=0 AND f.conf=netmsgs.conf AND p.who<>?)`, FORMER);
  const rows = all(`SELECT n.id,n.mid,n.conf,n.ref,n.who_to,p.id post,p.who,p.body,p.at,t.subject,(SELECT MIN(id) FROM posts WHERE thread=t.id) first FROM netmsgs n JOIN posts p ON p.id=n.post JOIN threads t ON t.id=p.thread WHERE n.state='wait' ORDER BY n.id LIMIT ${ROOM}`);
  return rows.map(r => ({ id: r.id, mid: r.mid, ref: r.ref, conf: r.conf, at: r.at, to: r.who_to || 'All', from: r.who, subject: r.first === r.post ? r.subject : `Re: ${r.subject}`, body: `${r.body}${uploads.listFor('post', r.post).map(f => `\n\n[With a file: ${f.name}. It is on ${board('board_name')}.]`).join('')}\n\n--- Longline BBS ${VERSION}\n * ${tagline()}` }));
}
// Forums that were added or taken off since the last time. A Synchronet hub is told with a message of its own, which nobody else sees.
function changes() {
  const have = new Set(store.list('a:').map(([k]) => +k.slice(2))), want = areas().map(f => f.conf), n = cfg('older'); if (!cfg('synchronet')) return { add: want.filter(c => !have.has(c)), drop: [...have].filter(c => !want.includes(c)), says: [] };
  const add = want.filter(c => !have.has(c)), drop = [...have].filter(c => !want.includes(c)), say = (conf, subject) => ({ conf, to: 'SBBS', from: 'Sysop', subject, body: subject, at: now() }); return { add, drop, says: [...add.map(c => say(c, n ? `ADD -${n}` : 'RESET')), ...drop.map(c => say(c, 'DROP'))] };
}

/* ---------- in ---------- */
const plain = s => s.replace(/^(re(\[\d+\])?: *)+/i, '').trim(), skips = () => cfg('skip').split('\n').map(x => x.trim().toLowerCase()).filter(Boolean);
// The board that a message is from. The way it came ends there. An address on the Internet is left out, because it is somebody's own.
const origin = m => { const n = m.net; if (!n || n.includes('@')) return hub(); return /^\d+:\d+\/\d+/.test(n) ? n : n.split('/').pop().toUpperCase().slice(0, 40); };
// A message without a number of its own is known by everything in it.
const print = m => 'sha256:' + crypto.createHash('sha256').update(JSON.stringify([m.conf, origin(m), m.from, m.to, m.subject, m.at, m.ref, m.body])).digest('base64url');
function take(m, byConf, quiet, no) {
  if (!m.conf) return letter(m); const f = byConf.get(m.conf); if (!f) return 'other'; if (m.priv) return 'other'; const me = myId(), way = m.net.toUpperCase().split('/'); if (way.includes(me) || m.mid && get('SELECT 1 FROM netmsgs WHERE mid=?', m.mid)) return 'had';
  const mid = m.mid || print(m); if (!m.mid) { if (get('SELECT 1 FROM netmsgs WHERE mid=?', mid)) return 'had'; const old = get('SELECT post FROM netmsgs WHERE mid=?', `(${m.conf}) ${m.from}|${m.to}|${m.subject}|${m.at}|${m.body.length}|${m.body.slice(0, 80)}`), p = old && get('SELECT body FROM posts WHERE id=?', old.post); if (old && (!p || p.body === text(m.body, 60000))) return 'had'; } // the second is how 2.36.0 knew them
  const from = origin(m), name = (m.from || 'Somebody').replace(/@/g, ' ').slice(0, 40), who = `${name}@${from}`, low = [name, who, '@' + from].map(x => x.toLowerCase()); if (no.some(x => low.includes(x))) return 'skipped'; const body = text(m.body, 60000); if (!body) return 'other';
  const at = m.at > 315532800000 ? Math.min(m.at, now()) : now(), subject = str(m.subject, 120) || '(no subject)', bare = str(plain(subject), 120) || subject;
  let thread = m.ref ? get('SELECT p.thread FROM netmsgs n JOIN posts p ON p.id=n.post WHERE n.mid=? AND p.forum=?', m.ref, f.id)?.thread : 0; if (!thread && (bare !== subject || !m.mid)) thread = get('SELECT id FROM threads WHERE forum=? AND subject=? COLLATE NOCASE AND last_at>? ORDER BY last_post DESC LIMIT 1', f.id, bare, at - 120 * 24 * HOUR)?.id;
  const p = forums.bring({ forum: f.id, thread, subject: bare, who, body, at, quiet: quiet.has(m.conf) }); run(`INSERT INTO netmsgs(mid,conf,post,state,ref,at) VALUES(?,?,?,'in',?,?)`, mid, m.conf, p.id, m.ref, now()); return 'new';
}
// A letter to this board's own account on the hub, usually from the sysop there. It goes to the member it names, or else to the sysop here.
function letter(m) {
  const body = text(m.body, 60000), key = `m:${m.mid || print(m)}`.slice(0, 200), old = !m.mid && store.get(`m:${m.at}|${m.from}|${m.body.length}`.slice(0, 200)); if (!body || store.get(key)) return 'had'; const u = userByName(m.to), to = u && u.status === 'active' ? [[u.id, u.name]] : all(`SELECT id,name FROM users WHERE status='active' AND class='SYSOP'`).map(x => [x.id, x.name]); if (!to.length) return 'other';
  const x = { from_name: `${(m.from || 'Somebody').replace(/@/g, ' ').slice(0, 40)}@${origin(m)}`, to, subject: str(m.subject, 120) || '(no subject)', body: `${body}\n\n(This came by ${cfg('name')}. It cannot be answered from here.)` }; if (old && mail.came({ ...x, to: to[0][0] })) return 'had'; mail.deliver(x); store.set(key, 1); return 'letter';
}
async function receive(file) {
  say('Reading the packet.'); let done = 0; const byConf = new Map(areas().map(f => [f.conf, f])), quiet = new Set(store.list('a:').filter(([, a]) => a.first).map(([k]) => +k.slice(2))), no = skips(), n = { new: 0, had: 0, other: 0, skipped: 0, letter: 0 }, seen = new Set(); let lot = [];
  // In small lots, so that the board goes on answering everybody meanwhile.
  const put = async () => { tx(() => { for (const m of lot) { const r = take(m, byConf, quiet, no); n[r]++; if (r === 'new') seen.add(m.conf); } }); done += lot.length; lot = []; if (done) say(`Putting the posts in their forums: ${done.toLocaleString('en')} so far.`, true); await new Promise(ok => setImmediate(ok)); };
  for (const m of read(readFileSync(file), { most: MOST * 4 })) { lot.push(m); if (lot.length === 100) await put(); } await put();
  for (const c of quiet) { const f = byConf.get(c); if (f) { await forums.settled(f.id, store.get('a:' + c, {}).from || 0); store.set('a:' + c, {}); } } if (n.new) broadcast('posts', {}); return n;
}

/* ---------- the exchange ---------- */
const many = (n, a, b = a + 's') => `${n.toLocaleString('en')} ${n === 1 ? a : b}`;
async function go() {
  mkdirSync(box(), { recursive: true, mode: 0o700 }); const got = { new: 0, had: 0, other: 0, skipped: 0, letter: 0 }, add = n => { for (const k in n) got[k] += n[k]; }; let sent = 0, safe = false;
  // One that was fetched, and not put away before the board stopped, comes first.
  const put = async () => { try { add(await receive(waiting())); } catch (e) { if (!(e instanceof Fail)) throw e; renameSync(waiting(), path.join(box(), 'damaged.qwk')); throw new Fail(`${e.message} It is kept as net/damaged.qwk in the data folder.`); } rmSync(waiting(), { force: true }); }; if (existsSync(waiting())) await put();
  say(`Connecting to ${cfg('host')}.`); const c = await ftp({ host: cfg('host'), port: cfg('port'), user: myId(), pass: cfg('pass'), secure: cfg('secure') });
  try {
    safe = c.safe; for (;;) {
      const { add: more, drop, says } = changes(), rows = outgoing(); if (rows.length || says.length) { say(rows.length ? `Sending ${many(rows.length, 'post')}.` : 'Telling the hub which forums you want.'); await c.put(`${hub()}.REP`, build({ hub: hub(), org: board('board_name'), full: cfg('synchronet'), messages: [...says, ...rows] })); }
      tx(() => { for (const r of rows) run(`UPDATE netmsgs SET state='sent' WHERE id=?`, r.id); for (const k of more) store.set('a:' + k, { first: true, from: forums.newest() }); for (const k of drop) store.del('a:' + k); }); sent += rows.length; if (rows.length < ROOM) break;
    }
    for (let i = 0; i < 5; i++) {
      let p; say('Asking for new posts. The hub may need a minute to put them together.'); try { p = await c.get(`${hub()}.QWK`, MOST, n => say(`Getting the posts: ${Math.ceil(n / 1024).toLocaleString('en')} KB so far.`, true)); } catch (e) { if (e.ftp === 550 && /no new messages|no qwk packet|not found|no such file/i.test(e.message)) { for (const [k, a] of store.list('a:')) if (a.first) store.set(k, {}); break; } throw e; }
      need(p.data.length, 'The hub sent an empty packet.'); need(p.done || p.data.lastIndexOf(Buffer.from('PK\x05\x06')) >= Math.max(0, p.data.length - 66000), 'The packet stopped halfway.'); const part = waiting() + '.part'; writeFileSync(part, p.data, { mode: 0o600 }); renameSync(part, waiting()); const was = got.new; await put(); if (got.new - was < 5000 || !cfg('synchronet')) break; // a hub gives so many at once, and the rest the next time
    }
  } finally { c.quit(); }
  return { sent, got, safe };
}
// One at a time. Whoever asks while one is going gets the answer of that one.
export function exchange(who = '') {
  watch.add(stepper()); if (busy) return busy; return busy = (async () => {
    try {
      const r = await go(), says = `${many(r.sent, 'post')} sent, ${many(r.got.new, 'new post')} received${r.got.letter ? `, ${many(r.got.letter, 'letter')}` : ''}${r.got.skipped ? `, ${many(r.got.skipped, 'post')} left out` : ''}.`; note({ at: now(), ok: now(), says, fails: 0, hold: '', safe: r.safe, next: now() + cfg('every') * HOUR + Math.floor(Math.random() * 600000) }); if (who || r.sent || r.got.new || r.got.letter) audit(who, `${cfg('name')}: ${says}`); return { ok: true, says, ...r };
    } catch (e) {
      if (!(e instanceof Fail)) console.error('message network:', e); const m = e instanceof Fail ? e.message : 'Something went wrong. The log has more.', fails = state().fails + 1; note({ at: now(), says: m, fails, hold: e.login ? key() : '', next: now() + Math.min(cfg('every'), [.5, 1, 2, 4][Math.min(3, fails - 1)]) * HOUR }); audit(who, `${cfg('name')}: ${m}`); return { ok: false, says: m };
    } finally { busy = null; watch.clear(); }
  })();
}
// A wrong password is not tried again and again, because hubs shut out whoever does that. It waits until one of these changes, or the sysop asks.
const key = () => [cfg('host'), cfg('port'), myId(), cfg('pass').length, store.get('pass', 0)].join('|');
export function due() { if (busy || !ready()) return; const s = state(); if (!s.next || s.next > now() || s.hold && s.hold === key()) return; exchange(); }
export const saved = () => { store.set('pass', now()); const s = state(); if (s.hold) note({ hold: '', next: now() + 60000 }); };

/* ---------- the Console ---------- */
const sys = l => need(l.can('SYSOP'), 'Only the sysop can do that.', 403), missing = () => !cfg('host') ? 'the address of the hub' : !cfg('hub') ? 'the short name of the hub' : !cfg('pass') ? 'the password' : !areas().length ? 'a forum with a number on the network' : '';
export function about() {
  const s = state(), m = missing(), ask = n => new Date(n).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }), wait = get(`SELECT COUNT(*) n FROM netmsgs WHERE state='wait'`).n;
  return [['This board is', myId()], ['Forums on the network', areas().length ? areas().map(f => `${f.name} (${f.conf})`).join(', ') : 'none yet'], ['Waiting to go out', many(wait, 'post')], ['Last exchange', s.at ? `${ask(s.at)}: ${s.says}` : 'none yet'], ...(s.ok ? [['Connection', s.safe ? 'encrypted' : 'not encrypted, so use this password nowhere else']] : []), ['Next one', m ? `not before there is ${m}` : s.hold && s.hold === key() ? 'not before the name or password is changed' : s.next ? ask(s.next) : 'after you press Exchange now for the first time']];
}
export async function now_(l) { sys(l); const m = missing(); need(!m || store.list('a:').length && m.startsWith('a forum'), `First it needs ${m}. Save your settings before you press this.`); return { text: (await exchange(l.user.name)).says }; }
// The public forums of DOVE-Net, by the numbers they have at its hub, Vertrauen. Those for sysops only are left to the sysop to add by hand, with a key.
const DOVE = [[2001, 'DOVE-Net General', 'Talk about anything'], [2002, 'DOVE-Net Advertisements', 'Boards and programs, announced by their sysops'], [2003, 'DOVE-Net Entertainment', 'Films, television, books and games'], [2004, 'DOVE-Net Debate', 'Arguments, kept civil'], [2005, 'DOVE-Net Hardware and Software Help', 'Questions about computers'], [2006, 'DOVE-Net Programming', 'Writing programs'], [2009, 'DOVE-Net Unix', 'Unix and Linux'], [2015, 'DOVE-Net Ham Radio', 'Amateur radio'], [2016, 'DOVE-Net Internet', 'The Internet'], [2017, 'DOVE-Net Pro Audio', 'Sound equipment and recording'], [2018, 'DOVE-Net Firearms', 'Firearms'], [2019, 'DOVE-Net Sports', 'Sports'], [2020, 'DOVE-Net Religion', 'Religion'], [2021, 'DOVE-Net Hobbies', 'Models, collections and the like'], [2022, 'DOVE-Net Tech Talk', 'Technology'], [2007, 'DOVE-Net Synchronet', 'The Synchronet BBS program']];
export function dove(l, { value }) {
  sys(l); const v = String(value || '').trim(), pick = /^all$/i.test(v) ? DOVE : DOVE.filter(d => v.split(/[\s,]+/).includes(String(d[0]))); need(pick.length, 'Type the numbers of the forums you want, such as 2001 2002, or ALL.'); const have = new Set(areas().map(f => f.conf)), fresh = pick.filter(d => !have.has(d[0])); if (!fresh.length) return { text: 'You have those already.' };
  tx(() => { const top = get('SELECT COALESCE(MAX(sort),0) n FROM forums').n; fresh.forEach(([conf, name, descr], i) => run(`INSERT INTO forums(grp,name,descr,sort,conf) VALUES('DOVE-Net',?,?,?,?)`, name, descr, top + i + 1, conf)); }); audit(l.user.name, `Added ${many(fresh.length, 'forum')} of DOVE-Net`); return { text: `${many(fresh.length, 'forum')} added. ${fresh.length === 1 ? 'It fills' : 'They fill'} at the next exchange.` };
}
export const todo = l => { const s = state(); return l.can('SYSOP') && s.fails >= 3 && ready() ? { title: cfg('name'), rows: [{ text: `The last ${s.fails} exchanges with the hub failed.`, sub: s.says, href: '#/admin/modules/qwknet', acts: [] }] } : null; };
export const rpc = { now: now_, dove };
