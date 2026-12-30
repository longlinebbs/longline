// The executive: configuration, members, classes, keys, credits, and the live lines.
// Every service takes a Line and asks this file what that line may do.
import { LONGEST } from '../web/quote.js';
import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import net from 'node:net';
import { all, get, run, tx } from './db.js';

export const VERSION = '2.51.3';
export const now = () => Date.now();
export class Fail extends Error { constructor(msg, code = 400) { super(msg); this.code = code; } }
export const need = (ok, msg, code) => { if (!ok) throw new Fail(msg, code); };
export const str = (v, max = 200) => String(v ?? '').replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '').trim().slice(0, max);
// Multi-line text: keeps newlines and tabs, drops other control characters.
export const text = (v, max = 20000) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '').replace(/\s+$/, '').slice(0, max);
// What a member wrote, whole or not at all: a post or letter that is too long is refused, and never cut.
export { LONGEST };
export const written = (v, what) => { const s = text(v, Infinity); const n = x => x.toLocaleString('en'), over = s.length - LONGEST; need(over <= 0, `This ${what} has ${n(s.length)} characters. The limit is ${n(LONGEST)}. Remove at least ${n(over)} character${over === 1 ? '' : 's'}.`); return s; };
export const int = v => { const n = Math.trunc(Number(v)); return Number.isSafeInteger(n) ? n : 0; };
export const bus = new EventEmitter();
bus.setMaxListeners(100);

/* ---------- configuration ---------- */
// name: [default, label, kind of field, choices, hint]
export const CONFIG = {
  board_name: ['Longline BBS', 'Board name', undefined, null, 'Up to 40 characters.'],
  tagline: ['A friendly place to talk, share files and play games.', 'Line under the name on the sign-in screen'],
  public_url: ['http://localhost:8023', 'Web address of the board, with no slash at the end'],
  contact: ['', 'Your contact e-mail or web address', 'text', null, 'Anyone can see it, through a Contact link on the sign-in page. People need it for lost passwords and complaints.'],
  software_link: [1, 'Say on the sign-in page that the board runs on Longline BBS', 'select', [[1, 'Yes'], [0, 'No']], 'A link to www.longlinebbs.tech, where people can get the software for a board of their own.'],
  client_link: [1, 'Offer the Windows client on the sign-in page', 'select', [[1, 'Yes'], [0, 'No']], 'A link to its page at www.longlinebbs.tech. The client opens this board in a window of its own, on the Desktop if that is on.'],
  signup: ['open', 'New members may join', 'select', [['open', 'Straight away'], ['approval', 'After the sysop approves them'], ['closed', 'Not at all']]],
  guests: [1, 'People may log in as a guest', 'select', [[1, 'Yes'], [0, 'No']], 'Guests press Continue as guest, or type GUEST on a terminal. They read, watch and play, but cannot post, chat, vote or download. Works only while anyone may join straight away and no question is asked.'],
  guest_max: [50, 'Most guests at one time', 'int', null, 'A guest who leaves is forgotten a day later.'],
  signup_question: ['', 'Question new members must answer', 'text', null, 'Such as: What is the invitation code? Blank asks nothing.'],
  signup_answer: ['', 'Right answer', 'text', null, 'Put | between answers if there is more than one. Capitals do not matter.'],
  signup_limit: [5, 'New accounts one address may open in an hour'],
  signup_day: [200, 'New accounts the whole board takes in a day', 'int', null, '0 means no limit.'],
  new_class: ['MEMBER', 'Class given to new members', 'class'],
  new_credits: [500, 'Credits given to new members'],
  max_lines: [256, 'Most people connected at once'],
  reserved_lines: [4, 'Places held back for members with the PRIORITY key'],
  max_per_user: [6, 'Most places one member may be signed in at once'],
  max_per_ip: [20, 'Most connections from one network address', 'int', null, '0 means no limit. A household, a school or a phone network may share one address.'],
  idle_minutes: [30, 'Disconnect an idle terminal after this many minutes (0 = never)'],
  blocked: ['', 'Blocked addresses', 'lines', null, 'One a line, such as 203.0.113.7, 203.0.113.0/24 or 2001:db8:1:2::/64. They cannot open the board at all.'],
  storage_mb: [1024, 'Megabytes of files and attachments each member may keep', 'int', null, '0 means no limit. Videos have their own limit. Operators have none.'],
  reserve_mb: [1024, 'Stop taking files when the disk has less than this many megabytes free'],
  assets_mb: [250, 'Megabytes of big files that one module may bring', 'int', null, 'The pictures, sounds and program of a large game. They are part of a full backup, so they make that bigger too. 0 means none.'],
  log_days: [90, 'Days to keep the log', 'int', null, 'The log holds the network addresses people connect from. 0 keeps it for good.'],
  help_ask: [0, 'Ask members before you see their screen', 'select', [[0, 'No, only tell them'], [1, 'Yes, and wait for them to say so']], 'For Help, in the Console under Online. Either way they are told, every part they open says that you see it, and their mail and account pages stay hidden.'],
  accounting: [1, 'Charge credits and enforce daily time', 'select', [[1, 'Yes'], [0, 'No']]],
  backup_to: ['', 'Also send backups to', 'text', null, 'Another server, as user@host:/folder, or an rclone remote, as name:folder. Set it up and test it with: sudo longline offsite user@host:/folder'],
  alerts: [1, 'E-mail the sysop when something is wrong', 'select', [[1, 'Yes'], [0, 'No']], 'A crash, a full disk, a failed backup, something the Checkup must have fixed, or heavy use of the monthly data allowance. Needs E-mail and notices, and a confirmed address on the sysop account.'],
  reach_check: [0, 'Tell boards at home whether the Internet can reach them', 'select', [[0, 'No'], [1, 'Yes']], 'For a board on a server. A new sysop\'s board asks, and this one tries to connect back to it, and to nobody else. It uses next to nothing.'],
  transfer_gb: [0, 'Monthly data allowance of this server, in GB', 'int', null, 'Your host\'s limit on data in and out each month. A warning comes at 80% and 95%. 0 means no warning.'],
};
let conf = {};
export function loadConfig() {
  conf = {};
  for (const [k, [d]] of Object.entries(CONFIG)) conf[k] = d;
  for (const r of all('SELECT k,v FROM config')) if (r.k in conf) conf[r.k] = typeof conf[r.k] === 'number' ? Number(r.v) : r.v;
  wall = blockList(conf.blocked).list;
}
export const cfg = k => conf[k];
export function setConfig(k, v) {
  need(k in CONFIG, `No setting called ${k}.`);
  if (typeof CONFIG[k][0] === 'number') { v = Number(v); need(Number.isFinite(v) && v >= 0, `${CONFIG[k][1]} must be a number, zero or more.`); }
  else v = CONFIG[k][2] === 'lines' ? text(v, 8000) : str(v, 500);
  if (k === 'board_name') { v = v.trim(); need(v, 'Give the board a name.'); need([...v].length <= 40, 'The board name can be up to 40 characters.'); } // it sits above the menu, in letters and in backup names
  if (k === 'new_class') need(classExists(v), `There is no class called ${str(v, 30)}.`);
  if (k === 'signup') need(['open', 'approval', 'closed'].includes(v), 'New members must be open, approval or closed.');
  if (k === 'blocked') { const { bad } = blockList(v); need(!bad.length, `This is not an address: ${bad[0]}`); }
  if (k === 'backup_to' && v.trim()) need(/^[^\s@:/]+@[^\s:/]+:(\d{1,5}:)?\S*$|^[\w.-]+:\S*$/.test(v.trim()), 'Write it as user@host:/folder for another server, or name:folder for an rclone remote.');
  if (k === 'public_url') { need(/^https?:\/\/[^\s/]+(\/[^\s]*)?$/.test(v), 'The address must start with http:// or https://.'); v = v.replace(/\/+$/, ''); }
  run('INSERT INTO config(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, String(v));
  loadConfig();
}

/* ---------- network addresses ---------- */
let wall = new net.BlockList();
// 203.0.113.7, 203.0.113.0/24, 2001:db8::/32, with anything after a # as a note.
function blockList(v) {
  const list = new net.BlockList(), bad = []; for (const ln of String(v || '').split('\n').map(x => x.replace(/#.*/, '').trim()).filter(Boolean)) {
    const [a, n] = ln.split('/'), f = net.isIP(a), top = f === 4 ? 32 : 128; if (!f || (n !== undefined && !(/^\d+$/.test(n) && n >= 1 && n <= top))) { bad.push(str(ln, 60)); continue; } list.addSubnet(a, n === undefined ? top : Number(n), f === 4 ? 'ipv4' : 'ipv6');
  } return { list, bad };
}
export const blocked = ip => { const f = net.isIP(ip); return !!f && wall.check(ip, f === 4 ? 'ipv4' : 'ipv6'); };
// One home or server usually holds a whole /64 of IPv6, so limits count that as one address.
export function netOf(ip) {
  if (net.isIP(ip) !== 6) return String(ip); const [a, b] = ip.split('%')[0].split('::'), x = a ? a.split(':') : [], y = b ? b.split(':') : []; if (b !== undefined) while (x.length + y.length < 8) x.push('0');
  return [...x, ...y].slice(0, 4).map(g => parseInt(g || '0', 16).toString(16)).join(':') + '::/64';
}
export const isLocal = ip => /^127\./.test(ip) || ip === '::1';

/* ---------- audit and traffic ---------- */
// `who` is a username, and the entry also keeps the number of the account that has it at this moment. `uid` is given where the words come from no member.
export const audit = (who, what, uid) => { run('INSERT INTO audit(at,who,what,uid) VALUES(?,?,?,?)', now(), who || '-', String(what).slice(0, 500), uid ?? (who ? get("SELECT id FROM users WHERE name=? COLLATE NOCASE", who)?.id : 0) ?? 0); broadcast('logged', null, l => l.can('SYSOP')); }; // an open Log page then fetches what is new
const COLS = new Set(['calls', 'posts', 'mail', 'chat', 'downloads', 'uploads', 'minutes']);
export function count(col, n = 1) {
  if (!COLS.has(col)) return;
  run(`INSERT INTO stats(hour,${col}) VALUES(?,?) ON CONFLICT(hour) DO UPDATE SET ${col}=${col}+excluded.${col}`, Math.floor(now() / 3600000), n);
}

/* ---------- passwords, tokens, one-time codes ---------- */
// Checking a password is slow on purpose. Two at a time leave room for everything else, however many strangers are guessing.
let hashing = 0; const waiting = [];
async function scrypt(pw, salt) {
  if (hashing >= 2) { need(waiting.length < 60, 'The board is busy. Try again in a moment.', 503); await new Promise(ok => waiting.push(ok)); } else hashing++;
  try { return await new Promise((ok, no) => crypto.scrypt(String(pw).slice(0, 1000), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => e ? no(e) : ok(k))); } finally { const next = waiting.shift(); next ? next() : hashing--; }
}
export async function hashPass(pw) { const s = crypto.randomBytes(16); return `s1$${s.toString('base64url')}$${(await scrypt(pw, s)).toString('base64url')}`; }
const DUMMY = `s1$${'A'.repeat(22)}$${'A'.repeat(43)}`;
async function checkPass(pw, stored) {
  const [v, s, h] = (stored || DUMMY).split('$');
  const want = Buffer.from(h || '', 'base64url'), got = await scrypt(pw, Buffer.from(s || '', 'base64url'));
  return v === 's1' && want.length === got.length && crypto.timingSafeEqual(want, got) && !!stored;
}
export const sha = s => crypto.createHash('sha256').update(s).digest('hex');
export const token = (n = 32) => crypto.randomBytes(n).toString('base64url');

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const newTotp = () => [...crypto.randomBytes(32)].map(b => B32[b & 31]).join('');
export function totpCode(secret, step = Math.floor(now() / 30000)) {
  let bits = ''; for (const c of secret) bits += B32.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2)));
  const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac('sha1', key).update(m).digest(), o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}
const usedCodes = new Map(); // uid -> last accepted step, so a code works once
export function totpOk(uid, secret, code) {
  const s = Math.floor(now() / 30000); code = String(code ?? '').replace(/\D/g, '');
  for (const d of [0, -1, 1]) if (code === totpCode(secret, s + d) && (usedCodes.get(uid) || 0) < s + d) { usedCodes.set(uid, s + d); return true; }
  return false;
}

/* ---------- rate limits ---------- */
const buckets = new Map();
export function limit(key, max, perMs, msg = 'Too many tries. Wait a minute and try again.') {
  const t = now(); let b = buckets.get(key);
  if (!b) buckets.set(key, b = { n: max, at: t, perMs, max });
  b.n = Math.min(max, b.n + (t - b.at) / perMs * max); b.at = t;
  need(b.n >= 1, msg, 429); b.n--;
}
const refund = key => { const b = buckets.get(key); if (b) b.n = Math.min(b.max, b.n + 1); };
// After a new password is chosen through e-mail, earlier wrong guesses no longer count against its owner.
export const forgive = name => { const low = String(name).toLowerCase(); for (const k of buckets.keys()) if (k === 'login-all:' + low || k.startsWith(`login:${low}|`)) buckets.delete(k); };
setInterval(() => { const t = now(); for (const [k, b] of buckets) if (t - b.at > b.perMs * 2) buckets.delete(k); }, 300000).unref();

/* ---------- classes, keys, members ---------- */
export const splitKeys = s => String(s || '').toUpperCase().split(/[\s,]+/).filter(Boolean);
const classes = new Map();
export function loadClasses() { classes.clear(); for (const c of all('SELECT * FROM classes')) classes.set(c.name.toUpperCase(), { ...c, set: new Set(splitKeys(c.keys)) }); }
export const classOf = u => classes.get(String(u?.class).toUpperCase()) || { name: u?.class, set: new Set(), rate: 0, daily_min: 0, fallback: '' };
export const classExists = n => classes.has(String(n).toUpperCase());

const users = new Map(); // live rows for members who are online
const hydrate = r => r && ({ ...r, profile: JSON.parse(r.profile || '{}'), settings: JSON.parse(r.settings || '{}'), keyset: new Set(splitKeys(r.keys)) });
export const userById = id => users.get(id) || hydrate(get('SELECT * FROM users WHERE id=?', int(id)));
// Members named with an @ in some text, such as "@Bret" or "@Vera Lund". Names may have spaces, so the longest name that fits wins.
export function mentioned(text, most = 10) {
  const found = new Map(), s = String(text || '');
  for (const m of s.matchAll(/(^|[^\p{L}\p{N}_])@([\p{L}\p{N}_.-]+)/gu)) {
    if (found.size >= most) break; const rest = s.slice(m.index + m[1].length + 1, m.index + m[1].length + 41), low = rest.toLowerCase();
    const hit = all(`SELECT id,name FROM users WHERE status='active' AND name LIKE ? ESCAPE '\\'`, m[2].replace(/[\\%_]/g, '\\$&') + '%').filter(u => low.startsWith(u.name.toLowerCase()) && !/[\p{L}\p{N}_]/u.test(rest[u.name.length] || '')).sort((a, b) => b.name.length - a.name.length)[0];
    if (hit) found.set(hit.id, hit.name);
  }
  return [...found].map(([id, name]) => ({ id, name }));
}
export const userByName = n => { const r = get('SELECT * FROM users WHERE name=?', str(n, 40)); return r && (users.get(r.id) || hydrate(r)); };
export function refreshUser(id) {
  const live = users.get(id); if (!live) return;
  const fresh = hydrate(get('SELECT * FROM users WHERE id=?', id));
  if (fresh) { fresh.prev_call = live.prev_call; for (const k of Object.keys(live)) delete live[k]; Object.assign(live, fresh); for (const l of linesOf(id)) l.event('me', me(live)); }
}
export const isGuest = u => u?.status === 'guest';
export function hasKey(u, lock) {
  if (!lock) return true; if (!u) return false; if (isGuest(u)) return String(lock).toUpperCase().split('|').some(x => x.trim() === 'GUEST'); // a guest holds this one key, whatever the classes say
  const c = classOf(u).set, k = u.keyset;
  if (c.has('SYSOP') || k.has('SYSOP')) return true;
  return String(lock).toUpperCase().split('|').some(x => { x = x.trim(); return c.has(x) || k.has(x); });
}
export const me = u => ({ id: u.id, name: u.name, guest: isGuest(u), class: u.class, credits: u.credits, sysop: hasKey(u, 'SYSOP'), operator: hasKey(u, 'OPERATOR'), keys: [...new Set([...classOf(u).set, ...u.keyset])],
  day_min: u.day_min, daily_min: classOf(u).daily_min, rate: classOf(u).rate, settings: u.settings, profile: u.profile, totp: !!u.totp, calls: u.calls, created: u.created, last_call: u.last_call });

const RESERVED = /^(guest\d*|new|sysop|cosysop|system|everyone|all|class|postmaster|root|admin|administrator|operator|moderator|mod|staff|support|security|abuse|formermember|off|quit)$/i, plain = s => s.replace(/[^\p{L}\p{N}]/gu, '');
export function checkName(name) {
  name = str(name, 60).normalize('NFKC').replace(/\s+/g, ' ');
  need(/^[\p{L}\p{N}](?:[\p{L}\p{N} ._'-]{0,22}[\p{L}\p{N}.])?$/u.test(name) && name.length >= 2, 'A username is 2 to 24 letters, numbers or spaces, and starts with a letter or number.');
  need([/\p{Script=Latin}/u, /\p{Script=Cyrillic}/u, /\p{Script=Greek}/u].filter(r => r.test(name)).length < 2, 'A username cannot mix alphabets, because the letters look alike.');
  return name;
}
// Length is the only rule. What makes a good password is for the person choosing it to decide.
export const checkNewPass = pw => { const n = String(pw ?? '').length; need(n >= 8, `That password has ${n} character${n === 1 ? '' : 's'}. It needs at least 8.`); need(n <= 200, 'That password is too long. Use 200 characters at most.'); };

function checkFree(name, byOperator) {
  name = checkName(name); need(byOperator || !RESERVED.test(plain(name)), 'That username is reserved. Pick another.');
  need(!get('SELECT 1 FROM users WHERE name=?', name), 'That username is taken. Pick another.');
  need(byOperator || !get(`SELECT 1 FROM users WHERE REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(name,' ',''),'.',''),'_',''),'-',''),'''','')=? COLLATE NOCASE`, plain(name)), 'That username is too close to another member\u2019s. Pick another.'); return name;
}
const nextId = () => Math.max(get('SELECT COALESCE(MAX(id),0) n FROM users').n, Number(get(`SELECT v FROM config WHERE k='_last_uid'`)?.v || 0)) + 1;
export async function createUser({ name, pass, cls, status, credits, profile }, byOperator = false) {
  name = checkFree(name, byOperator); checkNewPass(pass);
  const h = await hashPass(pass);
  need(!get('SELECT 1 FROM users WHERE name=?', name), 'That username is taken. Pick another.');
  // A number is never used twice, so nobody inherits the posts or characters of an account that was deleted.
  const id = nextId();
  run('INSERT INTO users(id,name,pass,class,credits,status,created,profile) VALUES(?,?,?,?,?,?,?,?)', id, name, h, cls || cfg('new_class'), credits ?? cfg('new_credits'), status || 'active', now(), JSON.stringify(profile || {}));
  run('INSERT OR IGNORE INTO read_forum(uid,forum,upto) SELECT ?, id, (SELECT COALESCE(MAX(id),0) FROM posts) FROM forums WHERE conf>0', id); // years of posts from other boards are not news to somebody who has just come
  audit(name, 'Account opened');
  return userById(id);
}
// Ends an account. Each module then clears away what it kept about it.
export function removeUser(id, why = 'Your account has been closed.', wipe = false) {
  const u = userById(id); need(u, 'That account is gone.', 404); for (const l of linesOf(id)) l.hangup(why);
  run(`INSERT INTO config(k,v) VALUES('_last_uid',?1) ON CONFLICT(k) DO UPDATE SET v=MAX(CAST(v AS INTEGER),?1)`, id);
  bus.emit('user-deleted', id, u.name, wipe); for (const t of ['sessions', 'read_thread', 'read_forum', 'paid', 'ledger', 'read_ahead']) run(`DELETE FROM ${t} WHERE uid=?`, id); run('DELETE FROM users WHERE id=?', id); users.delete(id);
}
export const FORMER = 'former member'; // the name left on posts and files when an account is closed
export const hasSysop = () => !!get(`SELECT 1 FROM users WHERE class='SYSOP' OR keys LIKE '%SYSOP%'`);
const answers = v => String(v).split('|').map(x => x.trim().replace(/\s+/g, ' ').toLowerCase()).filter(Boolean);
export const signupQuestion = () => cfg('signup_question') && answers(cfg('signup_answer')).length ? cfg('signup_question') : '';
const roomToday = () => need(!cfg('signup_day') || get(`SELECT COUNT(*) n FROM users WHERE created>? AND status<>'guest'`, now() - 864e5).n < cfg('signup_day'), 'The board has taken all the new members it can today. Try again tomorrow.', 429);
const taking = () => need(cfg('signup') !== 'closed', 'This board is not taking new members right now.', 403);
// For the terminal, which asks one thing at a time: says at once whether a username will do. It counts as a try, so nobody can run through a list of names.
export function askName(name, ip) { taking(); limit('signup-try:' + netOf(ip), 30, 600000); return checkFree(name); }
export async function signup(a, ip) {
  taking(); const from = netOf(ip); limit('signup-try:' + from, 30, 600000); checkFree(a.name); checkNewPass(a.pass); // a taken username should not use up the hourly allowance
  if (signupQuestion()) need(answers(cfg('signup_answer')).includes(str(a.answer, 200).replace(/\s+/g, ' ').toLowerCase()), 'That is not the right answer to the question.', 403);
  limit('signup:' + from, Math.max(1, cfg('signup_limit')), 3600000, 'Too many new accounts from your address. Try again in an hour.');
  roomToday();
  const wait = cfg('signup') === 'approval';
  const u = await createUser({ name: a.name, pass: a.pass, status: wait ? 'pending' : 'active', profile: { location: str(a.location, 60) } });
  if (wait) for (const l of lines.values()) if (l.user && hasKey(l.user, 'SYSOP')) l.event('notice', { text: `${u.name} has asked for an account.` });
  return u;
}

/* ---------- guests ---------- */
// A guest is an account with no password that only its own browser, or its own line on a terminal, can use. It sees what anybody could see by joining, so it is offered only where anybody may join.
export const guestsOpen = () => !!cfg('guests') && cfg('signup') === 'open' && !signupQuestion();
const GUEST_STAY = 864e5;
export function dropGuests() { for (const g of all(`SELECT id FROM users WHERE status='guest' AND MAX(last_call,created)<?`, now() - GUEST_STAY)) if (!linesOf(g.id).length) removeUser(g.id); }
export function createGuest(ip) {
  need(guestsOpen(), 'This board does not take guests. Create an account to look around.', 403); const from = netOf(ip); limit('guest:' + from, 10, 3600000, 'Too many guests from your address. Create an account, or try again in an hour.'); dropGuests();
  need([...users.values()].filter(isGuest).length < Math.max(1, cfg('guest_max')) && get(`SELECT COUNT(*) n FROM users WHERE status='guest'`).n < Math.max(1, cfg('guest_max')) * 10, 'There are a lot of guests here already. Create an account, or try again soon.', 503);
  let name; do name = `Guest ${crypto.randomInt(1000, 10000)}${get(`SELECT COUNT(*) n FROM users WHERE status='guest'`).n > 2000 ? crypto.randomInt(10) : ''}`; while (get('SELECT 1 FROM users WHERE name=?', name));
  const id = nextId(); run(`INSERT INTO users(id,name,pass,class,credits,status,created,profile) VALUES(?,?,'','GUEST',0,'guest',?,'{}')`, id, name, now()); return userById(id);
}
// The same account, now with a name and a password, so whatever the guest has won comes along.
export async function keepGuest(u, a, ip) {
  need(isGuest(u), 'You already have an account.'); need(guestsOpen(), 'This board is not taking new members right now.', 403); const from = netOf(ip); limit('signup-try:' + from, 30, 600000); const name = checkFree(a.name); checkNewPass(a.pass);
  limit('signup:' + from, Math.max(1, cfg('signup_limit')), 3600000, 'Too many new accounts from your address. Try again in an hour.'); roomToday(); const h = await hashPass(a.pass); need(userById(u.id)?.status === 'guest', 'You already have an account.'); checkFree(a.name);
  run(`UPDATE users SET name=?, pass=?, class=?, credits=?, status='active', created=?, profile=? WHERE id=?`, name, h, cfg('new_class'), cfg('new_credits'), now(), JSON.stringify({ location: str(a.location, 60) }), u.id); run('DELETE FROM sessions WHERE uid=?', u.id); audit(name, `Account opened, after visiting as ${u.name}`); refreshUser(u.id); return userById(u.id);
}
export async function authenticate(name, pass, code, ip) {
  const from = netOf(ip), low = str(name, 40).toLowerCase(), tries = ['login-ip:' + from, 'login:' + low + '|' + from]; limit(tries[0], 20, 300000); limit(tries[1], 8, 300000);
  const u = userByName(name);
  // Guessing from many addresses at once is slowed too, but never at an address this member has signed in from.
  if (u && !get('SELECT 1 FROM sessions WHERE uid=? AND ip=? AND expires>?', u.id, ip, now())) { limit('login-all:' + low, 50, 3600000, 'Too many wrong passwords for this username. Try again later, or from a device you have used here before.'); tries.push('login-all:' + low); }
  const ok = await checkPass(pass, u?.pass) && !isGuest(u);
  if (!ok) { audit(str(name, 40), `Sign-in failed from ${ip}`); throw new Fail('That username and password do not match.', 401); }
  if (!u.totp) tries.forEach(refund); // only wrong guesses count against an address
  need(u.status !== 'pending', 'Your account is waiting for the sysop to approve it.', 403);
  need(u.status === 'active', 'This account is suspended. Contact the sysop.', 403);
  if (u.totp) { need(code, 'Enter the 6-digit code from your authenticator app.', 428); need(totpOk(u.id, u.totp, code), 'That code is wrong or already used. Enter the next one.', 428); tries.forEach(refund); }
  return u;
}
export function newSession(uid, ip, ua, days = 30) {
  const t = token(); run('INSERT INTO sessions(hash,uid,created,expires,ip,ua) VALUES(?,?,?,?,?,?)', sha(t), uid, now(), now() + days * 864e5, ip, str(ua, 200)); return t;
}
export function sessionUser(t) {
  if (!t) return null; const s = get('SELECT uid FROM sessions WHERE hash=? AND expires>?', sha(t), now()); if (!s) return null;
  const u = userById(s.uid); return u && (u.status === 'active' || (isGuest(u) && guestsOpen())) ? u : null;
}
export function endSession(t) { if (!t) return; const u = get('SELECT u.name FROM sessions s JOIN users u ON u.id=s.uid WHERE s.hash=?', sha(t)), g = sessionUser(t); if (u) audit(u.name, 'Signed out'); run('DELETE FROM sessions WHERE hash=?', sha(t)); bus.emit('signed-out', sha(t)); for (const l of [...lines.values()]) if (l.session === t) l.hangup('You signed out.'); if (isGuest(g)) removeUser(g.id); }
// Ends every other sign-in this member has, including lines that are open right now.
export function endOtherSessions(uid, keep) { run('DELETE FROM sessions WHERE uid=? AND hash<>?', uid, keep?.session ? sha(keep.session) : ''); bus.emit('others-out', uid, keep?.session ? sha(keep.session) : '-'); for (const l of linesOf(uid)) if (l !== keep && !(keep?.session && l.session === keep.session)) l.hangup('This account was signed out from another device.'); }
export function saveUser(u, fields) {
  for (const k of fields) { const v = k === 'profile' || k === 'settings' ? JSON.stringify(u[k]) : u[k]; run(`UPDATE users SET ${k}=? WHERE id=?`, v, u.id); }
}

/* ---------- credits ---------- */
// Where credits came from and where they went, for the page of a member in the Console. Credits for time online are not in it, or it would hold a line for every minute.
export const booked = (uid, n, why, by = '') => { if (n) run('INSERT INTO ledger(uid,at,n,why,by) VALUES(?,?,?,?,?)', uid, now(), n, str(why, 200), by); };
export const exempt = u => !cfg('accounting') || hasKey(u, 'UNLIMITED');
export function charge(u, n, why) {
  if (n <= 0 || exempt(u)) return;
  need(u.credits >= n, `${why} costs ${n} credits and you have ${u.credits}.`, 402);
  u.credits -= n; run('UPDATE users SET credits=? WHERE id=?', u.credits, u.id); booked(u.id, -n, why);
}
export function award(uid, n, why = '', by = '') { n = int(n); if (!n) return; const had = get('SELECT credits FROM users WHERE id=?', uid)?.credits; if (had === undefined) return; run('UPDATE users SET credits=MAX(0,credits+?) WHERE id=?', n, uid); booked(uid, Math.max(-had, n), why, by); refreshUser(uid); }
function changeClass(u, to, why) {
  if (!to || !classExists(to) || to.toUpperCase() === u.class.toUpperCase()) return false;
  run('UPDATE users SET class=?, class_until=0 WHERE id=?', to, u.id); refreshUser(u.id); audit(u.name, `Class changed to ${to}: ${why}`); return true;
}
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

/* ---------- lines ---------- */
export const lines = new Map();
export const linesOf = uid => [...lines.values()].filter(l => l.user?.id === uid);
// Whether somebody wants company: '' for yes, or away, busy, or dnd for do not disturb, with a few words to go with it. It belongs to the person,
// not to one connection. A page that is opened again, or a connection that drops for a moment, keeps it.
export const MOODS = { away: 'away', busy: 'busy', dnd: 'do not disturb' };
const moods = new Map();
export function setMood(uid, state, words = '') {
  const m = Object.hasOwn(MOODS, state) ? { state, text: str(words, 80) || MOODS[state] } : null; m ? moods.set(uid, m) : moods.delete(uid);
  for (const l of linesOf(uid)) { l.mood = m?.state || ''; l.away = m?.text || ''; l.event('mood', { state: l.mood, text: l.away }); } changed();
}
export class Line {
  constructor({ kind, ip, onEvent, hangup }) {
    need(lines.size < cfg('max_lines'), 'The board is full. Try again in a few minutes.', 503); const from = netOf(ip);
    need(!cfg('max_per_ip') || isLocal(ip) || [...lines.values()].filter(l => netOf(l.ip) === from).length < cfg('max_per_ip'), 'There are too many connections from your address. Close one first.', 429);
    let n = 1; while (lines.has(n)) n++;
    this.num = n; this.kind = kind; this.ip = ip; this.user = null; this.where = 'Signing in'; this.since = now(); this.last = now();
    this.onEvent = onEvent; this._hangup = hangup; this.channel = null; this.closed = false; this.away = ''; this.mood = '';
    lines.set(n, this); changed();
  }
  can(lock) { return hasKey(this.user, lock); }
  event(ev, d) { if (!this.closed) try { this.onEvent(ev, d); } catch (e) { console.error('event', e); } }
  at(where) { this.last = now(); if (where && where !== this.where) { this.where = str(where, 60); changed(); } }
  login(u) {
    need(this.can('PRIORITY') || hasKey(u, 'PRIORITY') || lines.size <= cfg('max_lines') - cfg('reserved_lines'), 'The board is full. Try again in a few minutes.', 503);
    need(linesOf(u.id).length < cfg('max_per_user'), 'You are signed in in too many places. Close one first.', 429);
    const first = !linesOf(u.id).length;
    if (!users.has(u.id)) users.set(u.id, u); u = users.get(u.id);
    if (first) {
      if (u.class_until && u.class_until < now()) changeClass(u, classOf(u).fallback, 'class expired');
      if (u.day !== today()) { u.day = today(); u.day_min = 0; }
      const c = classOf(u);
      if (!exempt(u) && c.daily_min && u.day_min >= c.daily_min) { users.delete(u.id); throw new Fail(`You have used your ${c.daily_min} minutes for today. Come back tomorrow.`, 403); }
      u.prev_call = u.last_call; u.last_call = now(); u.calls++; saveUser(u, ['last_call', 'calls', 'day', 'day_min']); count('calls');
    }
    // Every sign-in on Telnet and SSH is written down, also while they are on already. A browser connects again with each page and tab, so there only the first is.
    if (first || this.kind === 'telnet' || this.kind === 'ssh') audit(u.name, `Signed in from ${this.ip} (${this.kind})${first ? '' : ', and is on elsewhere too'}`);
    this.user = u; this.where = 'Main menu'; this.since = now(); const m = moods.get(u.id); if (m && (!first || this.kind === 'web')) { this.mood = m.state; this.away = m.text; } else moods.delete(u.id);
    if (first) { bus.emit('online', u); if (!u.settings.hidden && !isGuest(u)) for (const l of lines.values()) if (l.user && l.user.id !== u.id) l.event('presence', { name: u.name, on: true }); }
    changed(); peak();
  }
  hangup(msg) { if (this.closed) return; if (msg) this.event('bye', { text: msg }); this._hangup?.(); this.close(); }
  close() {
    if (this.closed) return; bus.emit('line-close', this); this.closed = true; lines.delete(this.num);
    const u = this.user;
    if (u && moods.has(u.id) && !linesOf(u.id).length) setTimeout(() => { if (!linesOf(u.id).length) moods.delete(u.id); }, 60000).unref();
    if (u && !linesOf(u.id).length) { if (this.visitor) setImmediate(() => { try { if (isGuest(userById(u.id)) && !linesOf(u.id).length) removeUser(u.id); } catch (e) { console.error('guest', e); } }); /* a guest on a terminal has no way back in, so nothing is kept */ users.delete(u.id); bus.emit('offline', u); if (!u.settings.hidden && !isGuest(u)) for (const l of lines.values()) if (l.user) l.event('presence', { name: u.name, on: false }); }
    changed();
  }
}
// Something that takes a while can say how far it is, to whoever pressed the button: progress('Sending 3 posts.'), or with a part from 0 to 1. Without anybody waiting it does nothing.
const steps = new AsyncLocalStorage(); export const whileWaiting = (say, fn) => steps.run(say, fn), stepper = () => steps.getStore() || (() => {}), progress = (text, part) => stepper()(text, part);
export const tell = (uid, ev, d) => { const ls = linesOf(uid); for (const l of ls) l.event(ev, d); return ls.length; };
export const broadcast = (ev, d, filter) => { for (const l of lines.values()) if (l.user && (!filter || filter(l))) l.event(ev, d); };
export const board = { doing: true, idle: true }; // what the line board shows; the Who is on module sets these
export const isOnline = uid => users.has(uid);
// What somebody is doing, as far as this viewer may know. Members can keep it to themselves, and the sysop can for everybody.
export const doing = (l, viewer) => hasKey(viewer, 'OPERATOR') || viewer?.id === l.user?.id || (board.doing && !l.user?.settings.nodoing) ? l.where : 'Online';
export const online = viewer => [...lines.values()].filter(l => l.user && (!l.user.settings.hidden || hasKey(viewer, 'OPERATOR')))
  .sort((a, b) => a.num - b.num).map(l => ({ num: l.num, name: l.user.name, kind: l.kind, where: doing(l, viewer), since: l.since, idle: board.idle || hasKey(viewer, 'OPERATOR') ? now() - l.last : 0, away: l.away, mood: l.mood }));
let pending = null;
function changed() { if (!pending) { pending = setTimeout(() => { pending = null; for (const l of lines.values()) if (l.user && l.kind === 'web') l.event('who', online(l.user)); }, 400); pending.unref(); } }
export { changed as whoChanged };
function peak() { const n = [...lines.values()].filter(l => l.user).length; run('INSERT INTO stats(hour,peak) VALUES(?,?) ON CONFLICT(hour) DO UPDATE SET peak=MAX(peak,excluded.peak)', Math.floor(now() / 3600000), n); }

/* ---------- the minute clock: time, credits, idle lines ---------- */
export function minute() {
  let total = 0;
  for (const u of [...users.values()]) {
    total++;
    if (u.day !== today()) { u.day = today(); u.day_min = 0; }
    u.day_min++; u.minutes++;
    const c = classOf(u);
    if (!exempt(u)) {
      if (c.rate > 0) {
        const before = u.credits; u.credits = Math.max(0, u.credits - c.rate);
        if (before > c.rate * 5 && u.credits <= c.rate * 5) tell(u.id, 'notice', { text: `About 5 minutes of credit left (${u.credits}).` });
        if (u.credits === 0) { run('UPDATE users SET credits=0 WHERE id=?', u.id); if (!changeClass(u, c.fallback, 'out of credits')) { for (const l of linesOf(u.id)) l.hangup('You are out of credits.'); continue; } tell(u.id, 'notice', { text: `You are out of credits. Your class is now ${u.class}.` }); }
      }
      if (c.daily_min) {
        const left = c.daily_min - u.day_min;
        if (left === 5 || left === 1) tell(u.id, 'notice', { text: `${left} minute${left > 1 ? 's' : ''} left today.` });
        if (left <= 0) { saveUser(u, ['day', 'day_min', 'minutes', 'credits']); for (const l of linesOf(u.id)) l.hangup('Your time for today is up. Come back tomorrow.'); continue; }
      }
    }
    saveUser(u, ['day', 'day_min', 'minutes', 'credits']);
  }
  if (total) { count('minutes', total); peak(); }
  const idle = cfg('idle_minutes') * 60000;
  if (idle) for (const l of [...lines.values()]) if (l.kind !== 'web' && now() - l.last > idle) l.hangup('You were away too long, so you were disconnected.');
}
export function housekeeping() {
  run('DELETE FROM ledger WHERE at<?', now() - 400 * 864e5);
  run('DELETE FROM sessions WHERE expires<?', now()); dropGuests();
  if (cfg('log_days')) run('DELETE FROM audit WHERE at<?', now() - cfg('log_days') * 864e5);
}
export { tx };
