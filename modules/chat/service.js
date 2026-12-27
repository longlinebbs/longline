// Chat. A line sits in one channel at a time, as members expect.
// Public channels come from the database; members can also open their own, which vanish when empty.
import { all, get, run } from '../../lib/db.js';
import { Fail, MOODS, bus, count, doing, int, isGuest, limit, lines, linesOf, need, now, setMood, str, tell, userById, userByName, hasKey, mentioned } from '../../lib/core.js';
import { assistant, setting } from '../../lib/modules.js';
const cfg = k => setting('chat', k);

const rooms = new Map(); // lower-case name -> { name, topic, lock, mod_lock, owner, invited, members:Set<Line>, pub }
const key = n => String(n).toLowerCase();

export function loadChannels() {
  const seen = new Set();
  for (const c of all('SELECT * FROM channels ORDER BY sort,name')) {
    seen.add(key(c.name)); const r = rooms.get(key(c.name));
    if (r) Object.assign(r, c, { pub: true }); else rooms.set(key(c.name), { ...c, pub: true, members: new Set(), invited: new Set(), muted: new Set() });
  }
  for (const [k, r] of rooms) if (r.pub && !seen.has(k)) { r.pub = false; if (!r.members.size) rooms.delete(k); }
}
// The line that another one answers, as much of it as goes above the answer. Whoever came in after it was said, where Chat starts empty, is not shown its words.
const quote = (m, l) => !m ? { gone: true } : !cfg('past') && m.at < l.heard ? { id: m.id, early: true } : { id: m.id, from: m.who, text: m.text.length > 100 ? m.text.slice(0, 99) + '\u2026' : m.text };
const emit = (r, kind, from, text, extra = {}, log = true, src = null) => {
  const d = { ch: r.name, kind, from, text, at: now(), ...extra };
  if (log) { const x = run('INSERT INTO chatlog(ch,kind,uid,who,text,at,re) VALUES(?,?,?,?,?,?,?)', r.name, kind, extra.uid || 0, from || '', text, d.at, src?.id || 0); d.id = Number(x.lastInsertRowid); }
  for (const l of r.members) l.event('chat', src ? { ...d, re: quote(src, l) } : d);
};
const roster = r => { const m = new Map(); for (const l of r.members) m.set(l.user.id, { name: l.user.name, away: l.away, mood: l.mood, op: isMod(l, r), ai: l.user.id === assistant() || undefined }); return [...m.values()].sort((a, b) => a.name.localeCompare(b.name)); };
const isMod = (l, r) => l.can('OPERATOR') || (r.owner && r.owner === l.user.id) || (r.mod_lock && l.can(r.mod_lock));
const pushRoster = r => { const d = { ch: r.name, topic: r.topic, members: roster(r) }; for (const l of r.members) l.event('roster', d); };
const maySee = (l, r) => l.can('OPERATOR') || (r.pub ? l.can(r.lock) : !r.closed || r.owner === l.user.id || r.invited.has(l.user.id));
const sys = (l, text) => l.event('chat', { ch: l.channel?.name || '', kind: 'sys', from: '', text, at: now() });

// How many people are in a channel, whichever it is. Somebody who is just opening chat counts already.
export const present = l => { const ids = new Set(); for (const r of rooms.values()) for (const m of r.members) ids.add(m.user.id); if (l?.opening === 'chat' && l.user) ids.add(l.user.id); return ids.size; };
export function list(l) { return [...rooms.values()].filter(r => maySee(l, r)).map(r => ({ name: r.name, topic: r.topic, n: new Set([...r.members].map(m => m.user.id)).size, pub: r.pub, closed: !!r.closed })); }
// How far somebody has read in a channel, so that the next time they come a line can show where they left off. In a terminal everything that is said is on the
// screen. A browser says itself what has been seen, because it may be showing another page.
export function saw(l, at = now(), ch = '') { const r = ch ? rooms.get(key(ch)) : l.channel; if (r && maySee(l, r) && !isGuest(l.user)) run('INSERT INTO chat_seen(uid,ch,at) VALUES(?,?,?) ON CONFLICT(uid,ch) DO UPDATE SET at=MAX(at,excluded.at)', l.user.id, r.name, Math.min(Math.max(0, int(at)), now())); }
export function leave(l, quiet) {
  const r = l.channel; if (!r) return; if (l.inChat) saw(l); r.members.delete(l); l.channel = null;
  if (![...r.members].some(m => m.user.id === l.user.id)) { if (!quiet) emit(r, 'part', l.user.name, 'left', {}, false); pushRoster(r); }
  if (!r.members.size && !r.pub) { rooms.delete(key(r.name)); run('DELETE FROM chatlog WHERE ch=? COLLATE NOCASE', r.name); run('DELETE FROM chat_seen WHERE ch=?', r.name); }
}
// Chat starts empty for each person who comes in, unless the sysop has it show what was said before. A page that is opened again, or a
// connection that drops for a moment, is the same visit and keeps its place. Signing out, or leaving the channel, ends it.
const BLINK = 120000, HOUR = 3600000;
function heardFrom(l, r) {
  if (!l.session) return now(); for (const m of r.members) if (m.session === l.session) return m.heard;
  const x = r.dropped?.get(l.session); r.dropped?.delete(l.session); return x && now() - x.at < BLINK ? x.heard : now();
}
bus.on('line-close', l => { const r = l.channel; if (!r || !l.session) return; r.dropped ??= new Map(); for (const [k, x] of r.dropped) if (now() - x.at >= BLINK) r.dropped.delete(k); r.dropped.set(l.session, { heard: l.heard, at: now() }); });
bus.on('line-close', l => l.user && leave(l));

export function join(l, { name }) {
  name = str(name, 24).replace(/^#/, '') || cfg('first'); need(/^[\p{L}\p{N}][\p{L}\p{N} _-]*$/u.test(name), 'A channel name uses letters, numbers, spaces and dashes.');
  let r = rooms.get(key(name));
  if (!r) { need(l.can('OPERATOR') || cfg('own'), 'This board keeps to its own channels.', 403); need(l.can('CHANNEL'), 'You need the CHANNEL key to open your own channel.', 403); rooms.set(key(name), r = { name, topic: '', lock: '', mod_lock: '', owner: l.user.id, members: new Set(), invited: new Set(), muted: new Set(), pub: false }); }
  need(maySee(l, r), 'That channel is private. Ask its owner to /invite you.', 403);
  if (l.channel !== r) {
    leave(l); const here = [...r.members].some(m => m.user.id === l.user.id);
    l.heard = heardFrom(l, r); r.members.add(l); l.channel = r; l.at(r.pub ? `Chat: ${r.name}` : 'Chat: private');
    if (!here) emit(r, 'join', l.user.name, 'joined', {}, false);
    pushRoster(r);
  }
  return { ch: r.name, topic: r.topic, members: roster(r), mod: isMod(l, r), seen: isGuest(l.user) ? 0 : get('SELECT at FROM chat_seen WHERE uid=? AND ch=?', l.user.id, r.name)?.at || 0, history: all('SELECT id,ch,kind,who "from",text,at,re FROM (SELECT * FROM chatlog WHERE ch=? COLLATE NOCASE AND at>=? ORDER BY id DESC LIMIT 100) ORDER BY id', r.name, cfg('past') ? 0 : l.heard).map(({ re, ...m }) => re ? { ...m, re: quote(get('SELECT * FROM chatlog WHERE id=?', re), l) } : m) };
}

const actions = () => Object.fromEntries(cfg('actions').split('\n').map(x => x.trim().match(/^([a-z]+)=([^|]+)\|(.+)$/)).filter(Boolean).map(m => [m[1], [m[2], m[3]]]));
const target = (l, name, r) => { const u = userByName(name); if (u && r && [...r.members].some(m => m.user.id === u.id)) return u; need(!u || u.id !== assistant(), `${u?.name} is an AI assistant, and gets no whispers. Say it in the channel, or write mail.`); need(u && linesOf(u.id).length && (!u.settings.hidden || l.can('OPERATOR')), `${str(name, 30)} is not online.`); return u; };
// "/w Mary Ann hi" — usernames may hold spaces, so match the longest online name first.
function splitName(rest) {
  const names = [...new Set([...lines.values()].filter(x => x.user).map(x => x.user.name))].sort((a, b) => b.length - a.length);
  // A colon ends the name, for when the words after it could belong to a longer one: /w Mary: Ann will be late.
  const c = rest.indexOf(':'), whole = c > 0 && userByName(rest.slice(0, c).trim()); if (whole) return [whole.name, rest.slice(c + 1).trim()];
  const low = rest.toLowerCase(); const n = names.find(n => low === n.toLowerCase() || low.startsWith(n.toLowerCase() + ' '));
  if (n) return [n, rest.slice(n.length).trim()]; const [a, ...b] = rest.split(' '); return [a, b.join(' ')];
}
const ignores = (u, name) => (u.settings.ignore || []).some(x => x.toLowerCase() === name.toLowerCase());

export function whisper(l, to, msg) {
  need(cfg('whispers') || l.can('OPERATOR'), 'Whispers are turned off on this board.', 403); msg = str(msg, 1000); need(msg, 'Say what? Try /w name message.'); const u = target(l, to);
  need(!ignores(u, l.user.name) || l.can('OPERATOR'), `${u.name} is not taking messages from you.`);
  const d = { kind: 'whisper', from: l.user.name, to: u.name, text: msg, at: now(), ch: '' };
  tell(u.id, 'chat', d); if (u.id !== l.user.id) tell(l.user.id, 'chat', d);
  const a = linesOf(u.id).find(x => x.away); if (a) sys(l, a.mood === 'dnd' ? `${u.name} does not want to be disturbed, and will see it later.` : `${u.name} is ${MOODS[a.mood] || 'away'}${a.away !== (MOODS[a.mood] || 'away') ? ': ' + a.away : ''}.`);
}
// Available, away, busy or do not disturb. Everybody sees it, wherever they are.
function mood(l, state, words) { setMood(l.user.id, state, words); for (const x of linesOf(l.user.id)) if (x.channel) pushRoster(x.channel); }
function setOwn(l, { state, text }) { need(l.user.status !== 'guest', 'Create an account to do that.', 403); limit('mood:' + l.user.id, 20, 60000); need(!state || Object.hasOwn(MOODS, state), 'Choose away, busy or do not disturb.'); mood(l, state || '', text); return { state: l.mood, text: l.away }; }
// The same, from a page that knows who is meant. Nothing has to be guessed from the words.
function whisperTo(l, { to, text }) { limit('chat:' + l.user.id, 12, 12000, 'Slow down a little.'); l.at(); need(str(to, 40), 'Say who it is for.'); return whisper(l, str(to, 40), text); }
export function page(l, { to, text }) {
  limit('page:' + l.user.id, cfg('pages'), 60000, 'That is a lot of messages. Wait a minute.');
  const u = target(l, to); need(!u.settings.nopage || l.can('OPERATOR'), `${u.name} has quick messages turned off. Send mail instead.`); need(!ignores(u, l.user.name) || l.can('OPERATOR'), `${u.name} is not taking messages from you.`);
  tell(u.id, 'page', { from: l.user.name, text: str(text, 300) || 'Come and chat.', where: doing(l, u), at: now() }); return { to: u.name };
}

export function say(l, { text, re }) {
  text = str(text, 1500); if (!text) return; limit('chat:' + l.user.id, 12, 12000, 'Slow down a little.'); l.at();
  if (text[0] !== '/') return speak(l, 'say', text, re);
  const [, cmd, rest] = text.match(/^\/(\S*)\s*(.*)$/s), r = l.channel, mod = r && isMod(l, r);
  const own = () => { need(r, 'Join a channel first.'); need(mod, 'Only this channel\'s moderators can do that.', 403); };
  switch (cmd.toLowerCase()) {
    case 'me': return speak(l, 'act', need(rest, 'Try /me stretches.') || rest, re);
    case 'r': case 'reply': return need(false, 'To answer a line, press Reply beside it. On Telnet and SSH, type /r, its number, and your words.');
    case 'w': case 'msg': case 'whisper': return whisper(l, ...splitName(rest));
    case 'j': case 'join': { const d = join(l, { name: rest }); l.event('joined', d); return; }
    case 'list': return sys(l, 'Channels: ' + list(l).map(c => `${c.name} (${c.n})`).join(', '));
    case 'who': case 'names': need(r, 'Join a channel first.'); return sys(l, 'Here: ' + roster(r).map(m => m.name + (m.ai ? ' (AI)' : '') + (m.away ? ` (${MOODS[m.mood] || 'away'})` : '')).join(', '));
    case 'away': case 'busy': mood(l, cmd.toLowerCase(), rest); return sys(l, `You are marked ${cmd.toLowerCase()}. /back when you return.`);
    case 'back': mood(l, '', ''); return sys(l, 'Welcome back.');
    case 'page': { const [n, m] = splitName(rest); page(l, { to: n, text: m }); return sys(l, `Message sent to ${n}.`); }
    case 'topic': own(); r.topic = str(rest, 120); if (r.pub) run('UPDATE channels SET topic=? WHERE id=?', r.topic, r.id); emit(r, 'sys', '', `${l.user.name} set the topic: ${r.topic || '(none)'}`); return pushRoster(r);
    case 'close': own(); need(!r.pub, 'A public channel cannot be closed.'); r.closed = true; return emit(r, 'sys', '', 'This channel is now invitation only.', {}, false);
    case 'open': own(); r.closed = false; return emit(r, 'sys', '', 'This channel is open again.', {}, false);
    case 'invite': { own(); const u = target(l, rest); r.invited.add(u.id); tell(u.id, 'page', { from: l.user.name, text: `You are invited. Type /join ${r.name}`, where: r.name, at: now() }); return sys(l, `Invited ${u.name}.`); }
    case 'kick': { own(); const u = target(l, rest, r); need(!hasKey(u, 'OPERATOR'), 'You cannot remove an operator.'); r.invited.delete(u.id); for (const x of [...r.members]) if (x.user.id === u.id) { leave(x, true); x.event('kicked', { ch: r.name, by: l.user.name }); x.at('Main menu'); } return emit(r, 'sys', '', `${u.name} was removed by ${l.user.name}.`); }
    case 'mute': case 'unmute': { own(); const u = target(l, rest, r); r.muted[cmd.toLowerCase() === 'mute' ? 'add' : 'delete'](u.id); return emit(r, 'sys', '', `${u.name} was ${cmd.toLowerCase()}d by ${l.user.name}.`); }
    case 'actions': return sys(l, 'Actions: ' + Object.keys(actions()).map(a => '/' + a).join(' '));
    case '?': case 'help': return sys(l, '/w name text whispers. /name text also whispers. If the words could be part of a longer name, put a colon after the name: /w Mary: text. /me does an action. /join opens or joins a channel. Also: /list /who /page /away /busy /back /actions. Moderators: /topic /kick /mute /invite /close /open');
  }
  const act = actions()[cmd.toLowerCase()];
  if (act) { if (!rest) return speak(l, 'act', act[1] + '.'); const u = target(l, rest); return speak(l, 'act', `${act[0]} ${u.name}.`); }
  const [n, m] = splitName(text.slice(1)); if (m && userByName(n)) return whisper(l, n, m);
  const ws = text.slice(1).split(' '); for (const k of [3, 2, 1]) { const u = userByName(ws.slice(0, k).join(' ')); if (u) target(l, u.name); }
  throw new Fail(`There is no command or member called ${cmd}. Type /help for a list.`);
}
function speak(l, kind, text, re = 0) {
  const r = l.channel; need(r, 'Join a channel first.'); need(!r.muted.has(l.user.id) || isMod(l, r), 'You are muted in this channel.', 403); need(l.can('CHAT'), 'You need the CHAT key to speak here.', 403);
  const src = int(re) ? get("SELECT * FROM chatlog WHERE id=? AND ch=? COLLATE NOCASE AND kind IN ('say','act')", int(re), r.name) : null; need(!int(re) || src, 'The line you are answering is gone.');
  emit(r, kind, l.user.name, text, { uid: l.user.id }, true, src); count('chat'); callOut(l, r, text, src);
}
// Members named with an @ who are not in the channel hear of it: on the board if they are on, or later, like a reply.
function callOut(l, r, text, src) {
  const here = new Set([...r.members].map(x => x.user.id));
  const named = mentioned(text, 5), to = src?.uid && userById(src.uid); if (to && !named.some(u => u.id === to.id)) named.push(to); for (const u of named) { if (u.id === l.user.id || here.has(u.id)) continue; const m = userById(u.id); if (!m || (m.settings.ignore || []).some(x => x.toLowerCase() === l.user.name.toLowerCase())) continue;
    if (r.pub ? !hasKey(m, r.lock) : r.closed && r.owner !== m.id && !r.invited.has(m.id)) continue; const said = text.length > 90 ? text.slice(0, 89) + '\u2026' : text;
    tell(u.id, 'notice', { text: `${l.user.name} ${to && u.id === to.id ? 'answered you' : 'mentioned you'} in Chat, in ${r.name}: ${said}`, href: '#/chat' }); bus.emit('wrote', u.id, { kind: 'chat', ref: r.name, who: l.user.name, subject: said }); }
}
export function removeLine(l, { id }) {
  const m = get('SELECT * FROM chatlog WHERE id=?', int(id)); need(m, 'That message has already gone.'); const r = rooms.get(key(m.ch)); need(r && isMod(l, r), 'Only moderators can remove a message.', 403);
  run('DELETE FROM chatlog WHERE id=?', m.id); for (const x of r.members) x.event('chat-del', { id: m.id });
}
export const rpc = { 'seen': (l, { at, ch }) => saw(l, at, ch), 'list': list, 'join': join, 'leave': l => { leave(l); l.at('Main menu'); }, 'say': say, 'whisper': whisperTo, 'mood': setOwn, 'remove': removeLine, 'page': page, 'actions': () => Object.keys(actions()) };
// Whispers wait for nobody, so they are never logged. Everything else is kept to the length the sysop chose.
// Where people only see what is said while they are there, it goes an hour after it was said, once nobody who was there for it is left. The hour lets a report quote it.
export function trim() {
  run('DELETE FROM chat_seen WHERE at<?', now() - 400 * 864e5);
  if (!cfg('past')) for (const { ch } of all('SELECT DISTINCT ch FROM chatlog')) run('DELETE FROM chatlog WHERE ch=? AND at<?', ch, Math.min(now() - HOUR, ...[...rooms.get(key(ch))?.members || []].map(l => l.heard)));
  for (const c of all('SELECT DISTINCT ch FROM chatlog')) run('DELETE FROM chatlog WHERE ch=? AND id <= (SELECT id FROM chatlog WHERE ch=? ORDER BY id DESC LIMIT 1 OFFSET ?)', c.ch, c.ch, cfg('history'));
}
bus.on('user-deleted', id => { run('DELETE FROM chatlog WHERE uid=?', id); run('DELETE FROM chat_seen WHERE uid=?', id); });
