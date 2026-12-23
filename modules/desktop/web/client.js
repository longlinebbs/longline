// The desktop. It draws Welcome, Chat, Mail, Friends and instant messages itself. Everything else on the board
// opens in a window with the page that part of the board already has, so nothing here has to know about it.
import { $, h, act, clock, composer, confirmBox, attachments, dialog, inline, person, plural, promptBox, prose, stamp, toast } from '/ui.js';
import { call, client, emit, fileOf, guest, has, linkFor, on, reportCaller, setBadge, signOut, state, style } from '/app.js';
import { views as boardViews } from '/views.js';
import { sound } from '/sound.js';
import { callScene, icon } from './icons.js';
import { keywords } from './keys.js';
import { START, calm, paint, undress, wear } from './look.js';
import { controlPanel } from './panel.js';
import { shortcuts } from './shortcuts.js';
import { hush, play } from './sounds.js';
import { windows } from './wm.js';

// What each member chose, kept in this browser under their number, so two people who share a computer do not share it. Guests are one person here.
// Until somebody has chosen, what this browser had before there were numbers still counts.
const who = () => guest() ? 'guest' : state.me.id, store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private window */ } } }, json = s => { try { return JSON.parse(s); } catch { return null; } };
const pref = { get: k => store.get(`longline-desktop-${k}:${who()}`) ?? (guest() ? null : store.get('longline-desktop-' + k)), set: (k, v) => store.set(`longline-desktop-${k}:${who()}`, v) };
const small = () => innerWidth < 760, enc = encodeURIComponent, low = s => String(s).toLowerCase(), me = () => state.me.name;
const split = p => p.replace(/^#?\/?/, '').split('/').map(x => { try { return decodeURIComponent(x); } catch { return x; } });
let desk = null, letGo = false, dialed = false, visitor = {}; // `visitor` is what a guest changed. It is gone when they are.
const plain = to => split(to).map(enc).join('/'); // an address with nothing in front of it, to compare with another

/* ---------- where to go ---------- */
// While the desktop is up, an address opens a window. The page underneath never hears of it.
const nav = window.navigation, home = () => split(location.hash)[0] === 'desktop';
if (nav?.addEventListener) nav.addEventListener('navigate', e => { // the Back button is a move of another kind, and goes through
  if (!desk?.up || letGo || e.navigationType === 'traverse' || e.navigationType === 'reload' || !e.destination.sameDocument || !e.cancelable) return; const to = new URL(e.destination.url).hash; if (split(to)[0] === 'desktop') return;
  e.preventDefault(); if (e.hashChange) setTimeout(() => desk?.up && go(to)); });
else addEventListener('popstate', () => { if (!desk?.up || letGo || home()) return; const to = location.hash; history.replaceState(null, '', '#/desktop'); go(to); }); // browsers from before 2026
const leave = async () => { if (!await settleDrafts('Leave the desktop')) return; letGo = true; location.hash = '#/'; setTimeout(() => { letGo = false; }, 500); };
const signOff = async () => { if (!await settleDrafts('Sign off')) return; letGo = true; hush(); await signOut(); setTimeout(() => { letGo = false; }, 1500); };

const NATIVE = {
  '': () => { const a = desk.wm.active; a?.page ? a.close() : welcome(); }, home: () => welcome(), desktop: () => welcome(),
  chat: ([name]) => chatRoom(name), friends: () => friendsBox(), im: ([name]) => name ? im(name) : askIm(), keywords: () => keywordList(), control: ([part]) => control(part), help: () => help(), menu: ([id]) => menuBox(id),
  mail: ([what, ref, box]) => what === 'new' ? write({ to: ref || '' }) : what === 'read' ? letter(Number(ref), box === 'out' ? 'out' : undefined) : mailbox(what === 'out' ? 'sent' : ''),
};
const NEEDS = { chat: 'chat', im: 'chat', mail: 'mail' };
export function go(to) {
  if (/^https?:/i.test(to)) return open_(to); const r = split(to), n = NATIVE[r[0]]; if (NEEDS[r[0]] && !has(NEEDS[r[0]])) return toast('That part of the board is not open to you.', 'bad');
  if (r[0] === 'admin') return open_('/#/admin'); return n ? n(r.slice(1)) : page(r);
}
const open_ = url => window.open(url, '_blank', 'noopener');

/* ---------- a part of the board, in a window ---------- */
const flat = (items = state.menu) => items.flatMap(m => [m, ...flat(m.items || [])]);
const kindOf = m => { const [k, v] = m.target.split(/:(.*)/s); return k === 'module' ? v : k === 'door' ? 'doors' : k === 'page' ? 'page' : k === 'menu' ? (/game/i.test(m.label) ? 'games' : /door/i.test(m.label) ? 'doors' : 'menu') : k; };
const addressOf = m => linkFor(m).replace(/^#\//, '');
function describe(r) {
  const address = r.map(enc).join('/'), item = flat().find(m => addressOf(m) === address), own = state.mods.find(m => m.views.includes(r[0]));
  if (r[0] === 'module') { const m = state.mods.find(x => x.id === r[1]); return { key: 'module:' + r[1], title: m?.name || 'Module', pic: r[1], w: 960, h: 640 }; }
  if (r[0] === 'door' || r[0] === 'terminal') return { key: r[0], title: item?.label || own?.name || 'Terminal', pic: r[0], w: 840, h: 600 };
  return { key: own ? 'part:' + own.id : 'page:' + r[0], title: item?.label || own?.name || 'Longline', pic: own?.id || 'page', w: 720, h: 540 };
}
function page(r) {
  const d = describe(r), was = desk.wm.get(d.key); if (was) { was.focus(); return show(was, r); }
  desk.wm.open(d.key, { title: d.title, icon: d.pic, w: d.w, h: d.h, cls: 'ld-pagebody', build: w => { w.page = true; w.trail = []; w.at = r; w.pageEl = h('div', { class: 'ld-page' }); w.body.append(w.pageEl); const tall = new ResizeObserver(() => w.pageEl.style.setProperty('--tall', w.pageEl.clientHeight + 'px')); tall.observe(w.pageEl); w.pin.hidden = false; w.onpin = () => pinPage(w); w.onback = () => { const p = w.trail.pop(); if (p) load(w, p); }; w.onclose = () => { tall.disconnect(); w.stop?.(); }; load(w, r); } });
}
function show(w, r) { if (JSON.stringify(w.at) !== JSON.stringify(r)) { w.trail.push(w.at); if (w.trail.length > 40) w.trail.shift(); } load(w, r); }
// Gives a page of the board what it expects of the main page: its address, a place to draw, and ears that end with it.
async function load(w, r) {
  w.stop?.(); let gone = false; const subs = [], el = w.pageEl, d = describe(r); w.at = r; w.back.hidden = !w.trail.length; if (d.key === w.key) w.retitle(d.title);
  w.stop = () => { gone = true; w.stop = null; for (const f of subs.splice(0)) try { f(); } catch (e) { console.error('desktop:', e); } };
  const c = { el, args: r.slice(1), listen: (ev, fn) => subs.push(on(ev, x => !gone && fn(x))), cleanup: f => gone ? f() : subs.push(f), get gone() { return gone; }, show: (...k) => { if (!gone) { el.replaceChildren(...k.flat(Infinity).filter(x => x)); el.scrollTop = 0; w.body.scrollTop = 0; } } };
  el.setAttribute('data-part', r[0]); el.replaceChildren(h('p', { class: 'quiet' }, 'Opening…'));
  try { const own = state.mods.find(m => m.views.includes(r[0])), v = boardViews[r[0]] || (own && (await Promise.all([client(own.id), own.style && style(fileOf(own, own.style))]))[0]?.views[r[0]]) || boardViews.missing; if (!gone) await v(c); }
  catch (e) { if (!gone) c.show(h('h1', {}, e.code === 404 ? 'Nothing here' : 'That did not work'), h('p', {}, e.message)); }
}

/* ---------- small parts ---------- */
const btn = (label, fn, cls = '') => h('button', { class: 'btn ' + cls, type: 'button', onclick: fn }, label);
const isOn = n => state.who.some(w => low(w.name) === low(n)), whereIs = n => state.who.find(w => low(w.name) === low(n));
const info = n => has('registry') ? go('registry/' + enc(n)) : toast('The registry is not open to you.');
const others = () => [...new Map(state.who.filter(w => w.name !== me()).map(w => [w.name, w])).values()].sort((a, b) => a.name.localeCompare(b.name));
const tile = (pic, label, fn, note, title) => h('button', { class: 'ld-tile', type: 'button', onclick: fn, title }, icon(pic, 1.5), h('span', {}, h('b', {}, label), note ? h('small', {}, note) : null));

/* ---------- Welcome ---------- */
const unread = () => state.badges.mail || 0;
function welcome() {
  desk.wm.open('welcome', { title: `Welcome, ${me()}`, icon: 'home', w: 700, h: 470, x: desk.icons.el.offsetWidth ? Math.round(desk.icons.el.offsetWidth * look().text) + 14 : 24, y: 14, cls: 'ld-welcome', build: async w => {
    const left = h('div', { class: 'ld-big' }), news = h('div', { class: 'ld-news' }, h('p', { class: 'quiet' }, 'Looking for news…')), hello = h('div', { class: 'ld-hello' }, h('h1', {}, 'Welcome, ', h('em', {}, me())), h('p', {}, ''));
    const draw = () => { const n = unread(), here = others().length, on_ = desk.friends.filter(isOn); left.replaceChildren(...[
      has('mail') && tile(n ? 'mail' : 'mail', n ? 'You have new mail' : 'No new mail', () => go('mail'), n ? `${plural(n, 'letter')} to read` : 'Write to somebody'),
      has('chat') && tile('chat', 'Chat', () => go('chat'), here ? `${plural(here, 'other member')} online now` : 'Nobody else is on just now'),
      !guest() && tile('friends', 'Friends', () => friendsBox(), !desk.friends.length ? 'Add the people you know' : on_.length ? `${on_.join(', ')} ${on_.length > 1 ? 'are' : 'is'} here` : 'None of them are on'),
      guest() && tile('account', 'Open an account', () => { letGo = true; location.hash = '#/account'; setTimeout(() => { letGo = false; }, 500); }, 'To chat, post and write mail'),
      tile('menu', 'Main menu', () => menuBox(), 'Everything on the board'),
    ].filter(Boolean)); left.firstChild?.classList.toggle('lit', !!n && has('mail')); };
    w.body.append(hello, h('div', { class: 'ld-cols' }, left, news)); w.draw = draw; draw();
    try { const d = await call('home.get'), parts = []; hello.lastChild.replaceChildren(...(d.greeting ? inline(d.greeting) : [`This is ${state.name}. `, d.prev_call ? h('span', {}, 'You were last here ', stamp(d.prev_call), '.') : 'It is good to see you here.']));
      for (const p of d.panels) if (p.id !== 'desktop') try { const m = await client(p.id), own = state.mods.find(x => x.id === p.id); if (own?.style) await style(fileOf(own, own.style)); if (m?.panel) { const at = parts.length; parts.push(m.panel(p.data, { redraw: () => { parts[at]?.remove(); } })); } } catch (e) { console.error('desktop news:', e); }
      news.replaceChildren(...(parts.length ? parts : [h('p', { class: 'quiet' }, 'Nothing new since your last visit.')])); } catch (e) { news.replaceChildren(h('p', { class: 'quiet' }, e.message)); }
  } });
}

/* ---------- the menus of the board ---------- */
function menuBox(id) {
  const m = id && flat().find(x => String(x.id) === String(id)), key = m ? 'menu:' + m.id : 'menu', list = () => (m ? flat().find(x => x.id === m.id)?.items || [] : state.menu).filter(x => x.target !== 'module:desktop');
  desk.wm.open(key, { title: m?.label || 'Main menu', icon: m ? kindOf(m) : 'menu', w: 560, h: 380, cls: 'ld-menubox', build: w => { w.draw = () => w.body.replaceChildren(h('div', { class: 'ld-tiles' }, list().map(x => tile(kindOf(x), x.label, () => go(linkFor(x)), x.descr)))); w.draw(); } });
}

/* ---------- Friends ---------- */
const lately = new Map(); // name -> 'opened' or 'closed', for a few seconds
function friendsBox() {
  if (guest()) return toast('Open an account to keep a list of friends.'); let pick = null, shut = new Set();
  desk.wm.open('friends', { title: 'Friends', icon: 'friends', w: 236, h: 420, x: Math.max(20, desk.area.clientWidth - 256), y: 14, cls: 'ld-friends', build: w => {
    const list = h('div', { class: 'ld-list', role: 'listbox', 'aria-label': 'Friends', tabindex: 0 }), can = n => n && n !== me();
    const foot = h('div', { class: 'ld-foot' }, has('chat') && btn('Message', () => can(pick) ? im(pick) : askIm()), btn('Info', () => can(pick) ? info(pick) : toast('Pick somebody first.')), btn('Add', async () => { const n = pick && !desk.friends.includes(pick) ? pick : await promptBox('Add a friend', 'Their username', '', 'Add'); if (n) act(() => call('desktop.add', { name: n }), f => { desk.friends = f; redraw(); }); }), btn('Remove', async () => { const n = desk.friends.find(f => f === pick); if (!n) return toast('Pick a friend first.'); if (await confirmBox(`Take ${n} off the list?`, 'They are not told.', 'Remove')) act(() => call('desktop.remove', { name: n }), f => { desk.friends = f; pick = null; redraw(); }); }));
    const row = n => { const at = whereIs(n), mark = lately.get(n); return h('button', { class: 'ld-row' + (n === pick ? ' on' : '') + (at?.away ? ' away' : ''), type: 'button', role: 'option', 'aria-selected': String(n === pick), title: at ? at.away ? `Away: ${at.away}` : at.where : 'Not online', onclick: () => { pick = n; w.draw(); }, ondblclick: () => at && has('chat') ? im(n) : has('mail') ? write({ to: n }) : info(n) }, mark ? icon(mark, .67) : h('i', { class: at ? 'dot on' : 'dot' }), h('span', {}, n), at?.away ? h('small', {}, 'away') : null); };
    const group = (name, rows, say) => [h('button', { class: 'ld-group', type: 'button', 'aria-expanded': String(!shut.has(name)), onclick: () => { shut.has(name) ? shut.delete(name) : shut.add(name); w.draw(); } }, h('i', { class: shut.has(name) ? 'tri' : 'tri down' }), `${name} (${say})`), ...(shut.has(name) ? [] : rows.map(row))];
    w.draw = () => { const f = desk.friends, here = f.filter(isOn), off = f.filter(n => !isOn(n)), rest = others().map(x => x.name).filter(n => !f.some(y => low(y) === low(n))), was = list.scrollTop;
      list.replaceChildren(...group('Friends', [...here, ...off.filter(n => lately.get(n) === 'closed')], `${here.length}/${f.length}`), ...(f.length ? [] : [h('p', { class: 'quiet' }, 'Pick somebody below and press Add, or press Add and type a username.')]), ...group('Also here', rest, rest.length), ...group('Not here', off.filter(n => lately.get(n) !== 'closed'), off.length)); list.scrollTop = was; };
    w.body.append(list, foot); w.draw(); } });
}

/* ---------- instant messages ---------- */
// They are the board's own whispers, so they reach people on Telnet, SSH and the ordinary pages too.
const talks = new Map(), talk = n => { const k = low(n); if (!talks.has(k)) talks.set(k, { name: n, log: [] }); return talks.get(k); };
async function askIm() { const list = h('datalist', { id: 'ld-people' }, others().map(w => h('option', { value: w.name }))), i = h('input', { list: 'ld-people', autofocus: true, maxlength: 40, autocomplete: 'off' }), v = await dialog('Send an instant message', h('div', {}, h('label', { class: 'field' }, h('span', {}, 'To'), i, h('small', {}, others().length ? 'They have to be online.' : 'Nobody else is online just now.')), list), [['Write it', 'yes'], ['Cancel', '']]); if (v === 'yes' && i.value.trim()) im(i.value.trim()); }
function im(name, quiet) {
  if (low(name) === low(me())) return toast('That is you.'); name = whereIs(name)?.name || desk.friends.find(f => low(f) === low(name)) || name; const t = talk(name);
  return desk.wm.open('im:' + low(name), { kind: 'im', title: `Message with ${name}`, icon: 'im', w: 380, h: 320, cls: 'ld-im', build: w => {
    const log = h('ol', { class: 'ld-log', 'aria-live': 'polite', 'aria-label': `What you and ${name} said`, tabindex: 0 }), box = h('textarea', { rows: 3, maxlength: 1000, 'aria-label': `Message to ${name}`, placeholder: 'Type here. Enter sends.' });
    const send = async () => { const text = box.value.trim(); if (!text) return; box.value = ''; try { await call('chat.whisper', { to: name, text }); play('sent'); } catch (e) { t.log.push({ note: e.message, bad: true }); w.draw(); if (!box.value) box.value = text; } };
    box.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } }); w.first = () => box;
    w.draw = () => { log.replaceChildren(...t.log.map(m => m.note ? h('li', { class: 'note' + (m.bad ? ' bad' : '') }, m.note) : h('li', { class: m.from === me() ? 'mine' : '' }, h('b', {}, m.from + ':'), ' ', inline(m.text)))); log.scrollTop = log.scrollHeight; };
    w.body.append(log, box, h('div', { class: 'ld-foot' }, btn('Send', send, 'primary'), btn('Info', () => info(name)), has('mail') && btn('Write mail', () => write({ to: name })), !guest() && !desk.friends.some(f => low(f) === low(name)) && btn('Add friend', e => act(() => call('desktop.add', { name }), f => { desk.friends = f; e.target.remove(); redraw(); })))); if (!t.log.length && !isOn(name)) t.log.push({ note: `${name} is not online. They cannot get instant messages until they are.` }); w.draw();
  } }, quiet);
}
let handled = 0; // when a message was last put in a window, so its notice is not shown as well
function gotMessage(from, m) { const mine = m.from === me(), other = mine ? m.to : from, t = talk(other); t.log.push(m); if (t.log.length > 300) t.log.shift(); handled = Date.now(); const k = 'im:' + low(other), w = desk.wm.get(k); if (w) { w.draw(); if (!mine) w.nudge(); } else if (!mine) { const many = desk.wm.all().filter(x => x.kind === 'im').length; const n = im(other, true); if (many > 8) desk.wm.minimize(n); } if (!mine) play('message', state.me.settings.sounds ? 450 : 0); }

/* ---------- Chat ---------- */
async function chatRoom(name) {
  const was = desk.wm.get('chat'); if (was) { was.focus(); if (name && low(name) !== low(was.room || '')) was.join(name); return; }
  desk.wm.open('chat', { title: 'Chat', icon: 'chat', w: 640, h: 430, cls: 'ld-chat', build: w => {
    const log = h('ol', { class: 'ld-log', 'aria-live': 'polite', 'aria-label': 'Conversation', tabindex: 0 }), side = h('div', { class: 'ld-people' }), count = h('p', { class: 'ld-count' }), topic = h('p', { class: 'ld-topic' }), box = h('input', { 'aria-label': 'Say something', maxlength: 1500, autocomplete: 'off', enterkeyhint: 'send' }), past = []; let at = 0, members = [], mod = false, pick = null; w.first = () => box;
    const line = m => { const x = mod && m.id ? h('button', { class: 'x', 'aria-label': 'Remove this message', onclick: () => act(() => call('chat.remove', { id: m.id })) }, '×') : null, a = { 'data-id': m.id, title: clock(m.at) }; if (m.kind === 'say') return h('li', { ...a, class: m.from === me() ? 'mine' : '' }, h('b', {}, m.from + ':'), h('span', {}, inline(m.text)), x); if (m.kind === 'act') return h('li', { ...a, class: 'act' }, h('span', {}, m.from, ' ', inline(m.text)), x); return h('li', { class: 'note' }, m.from ? `${m.from} has ${m.kind === 'join' ? 'come in' : m.kind === 'part' ? 'left' : m.text}.` : m.text); };
    const end = () => { log.scrollTop = log.scrollHeight; }, add = m => { const low_ = log.scrollHeight - log.scrollTop - log.clientHeight < 60; log.append(line(m)); while (log.children.length > 500) log.firstChild.remove(); if (low_ || m.from === me()) end(); };
    const people = () => { count.textContent = `${plural(members.length, 'person', 'people')} here`; side.replaceChildren(...members.map(m => h('button', { class: 'ld-row' + (m.name === pick ? ' on' : '') + (m.away ? ' away' : ''), type: 'button', title: m.ai ? 'An AI assistant' : m.away ? `Away: ${m.away}` : 'Double-click to send a message', onclick: () => { pick = m.name; people(); }, ondblclick: () => m.name === me() ? null : m.ai ? (box.value = `${m.name}: `, box.focus()) : im(m.name) }, h('span', {}, m.name), m.ai ? h('small', {}, 'AI') : m.op ? h('small', {}, 'mod') : null))); };
    const enter = (d, fresh) => { w.room = d.ch; members = d.members; mod = d.mod; w.retitle(`Chat: ${d.ch}`); topic.textContent = d.topic || ''; topic.hidden = !d.topic; if (fresh) { log.replaceChildren(h('li', { class: 'note' }, `You are in ${d.ch}.`), ...(d.history || []).map(line)); end(); } people(); };
    w.join = async n => { const d = await act(() => call('chat.join', { name: n || '' })); if (d?.ch) emit('joined', d); };
    const rooms = async () => { const l = await act(() => call('chat.list')); if (!l) return; const v = h('div', { class: 'ld-rooms' }, l.map(c => h('button', { class: 'ld-row', type: 'button', onclick: () => { box2.close(); w.join(c.name); } }, icon('chat', .67), h('span', {}, h('b', {}, c.name), ' ', c.topic), h('small', {}, c.n || '')))), own = h('input', { placeholder: 'Name for a channel of your own', maxlength: 24, 'aria-label': 'Name for a channel of your own' }); const box2 = desk.wm.open('rooms', { title: 'Chat channels', icon: 'chat', w: 380, h: 320, cls: 'ld-roomlist', build: x => { x.body.append(v, h('form', { class: 'ld-foot', onsubmit: e => { e.preventDefault(); if (own.value.trim()) { x.close(); w.join(own.value.trim()); } } }, own, h('button', { class: 'btn' }, 'Open it'))); } }); };
    const form = h('form', { class: 'ld-say', onsubmit: async e => { e.preventDefault(); const t = box.value.trim(); if (!t) return; box.value = ''; past.push(t); at = past.length; try { await call('chat.say', { text: t }); } catch (x) { add({ kind: 'sys', text: x.message, at: Date.now() }); end(); if (!box.value) box.value = t; } } }, box, h('button', { class: 'btn primary' }, 'Send'));
    box.addEventListener('keydown', e => { if (e.key === 'ArrowUp' && at > 0) { box.value = past[--at]; e.preventDefault(); } else if (e.key === 'ArrowDown' && at < past.length) { box.value = past[++at] || ''; e.preventDefault(); } });
    const subs = [on('chat', m => { if (m.kind !== 'whisper') { add(m); if (['say', 'act'].includes(m.kind)) { w.nudge(); if (desk.wm.active === w) setBadge('chat', 0); } } }), on('roster', d => { if (d.ch === w.room) { members = d.members; topic.textContent = d.topic || ''; topic.hidden = !d.topic; people(); } }), on('joined', d => enter(d, true)), on('kicked', () => { w.room = ''; members = []; people(); w.retitle('Chat'); add({ kind: 'sys', text: 'You are out of the channel. Pick another one.', at: Date.now() }); }), on('chat-del', d => log.querySelector(`[data-id="${CSS.escape(String(d.id))}"]`)?.remove()), on('prefill', t => { box.value = t; box.focus(); })];
    w.onclose = () => { for (const f of subs) f(); }; w.onfocus = () => setBadge('chat', 0);
    w.body.append(topic, log, h('div', { class: 'ld-side' }, count, side, h('div', { class: 'ld-foot up' }, btn('Channels', rooms), btn('Message', () => pick && pick !== me() ? im(pick) : askIm()), btn('Info', () => pick ? info(pick) : toast('Pick somebody first.')))), form); w.join(name);
  } });
}

/* ---------- Mail ---------- */
async function mailbox(tab) {
  const was = desk.wm.get('mail'); if (was) { was.focus(); if (tab) was.tab(tab); else was.load(); return; }
  desk.wm.open('mail', { title: 'Mail', icon: 'mail', w: 580, h: 390, cls: 'ld-mail', build: w => {
    let now_ = tab || 'new', rows = [], pick = null, more = false, turn = 0, busy = false; let loading = true; const T = { new: 'New mail', old: 'Read already', sent: 'Sent' }, tabs = h('div', { class: 'ld-tabs', role: 'tablist' }), list = h('div', { class: 'ld-list', role: 'listbox', 'aria-label': 'Letters', tabindex: 0 });
    const side = () => now_ === 'sent' ? 'out' : 'in'; const shown = () => rows, open = () => pick ? letter(pick, side()) : toast('Pick a letter first.');
    const draw = () => { tabs.replaceChildren(...Object.entries(T).map(([k, t]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === now_), onclick: () => w.tab(k) }, t, k === 'new' && unread() ? ` (${unread()})` : ''))); const l = shown();
      list.replaceChildren(...l.map(m => h('button', { class: 'ld-row ld-letter' + (m.id === pick ? ' on' : ''), type: 'button', role: 'option', 'aria-selected': String(m.id === pick), onclick: () => { pick = m.id; draw(); }, ondblclick: () => letter(m.id, side()) }, icon('mail', .67), h('span', { class: 'when' }, new Date(m.at).toLocaleDateString([], { month: 'short', day: 'numeric' })), h('span', { class: 'from' }, now_ === 'sent' ? m.to_name : m.from_name), h('span', { class: 'subj' }, m.subject, m.att ? h('small', {}, ` (${plural(m.att, 'file')})`) : ''), now_ === 'sent' && m.read_at ? h('small', {}, 'read') : null)), ...(l.length ? [] : [h('p', { class: 'quiet' }, loading ? 'Looking…' : { new: 'No new mail.', old: 'No letters here yet.', sent: 'You have not sent any mail.' }[now_])]), ...(more ? [btn('Older letters', () => w.load(true))] : [])); };
    // Only the answer to the last question counts. One that comes late, for a folder that is not on show any more, is let go.
    w.load = async older => { if (older && busy) return; const mine = ++turn; busy = true; const d = await act(() => call('mail.list', { box: now_ === 'sent' ? 'out' : 'in', only: now_ === 'sent' ? '' : now_, before: older ? rows.at(-1)?.id : 0 })); if (mine !== turn) return; busy = loading = false; if (!d?.rows) return draw(); rows = older ? [...rows, ...d.rows] : d.rows; more = d.more; if (!rows.some(m => m.id === pick)) pick = null; setBadge('mail', d.unread); draw(); redraw(); }; w.onclose = () => { turn++; }; w.tab = k => { now_ = k; pick = null; rows = []; more = false; loading = true; draw(); w.load(); }; w.draw = draw;
    w.body.append(tabs, list, h('div', { class: 'ld-foot' }, btn('Read', open, 'primary'), btn('Write', () => write({})), btn('Delete', async () => { if (!pick) return toast('Pick a letter first.'); if (await confirmBox('Delete this letter?', 'This cannot be undone.', 'Delete')) act(() => call('mail.remove', { ids: [pick], box: side() }), () => { pick = null; w.load(); }); }))); draw(); w.load();
  } });
}
const mailAgain = () => desk.wm.get('mail')?.load();
async function letter(id, box) {
  if (!id) return; const m = await act(() => call('mail.read', { id, box })); if (!m?.id) return; mailAgain(); const real = !m.from.includes('@');
  desk.wm.open('letter:' + (m.mine ? 'out:' : '') + id, { kind: 'letter', title: m.subject, icon: 'mail', w: 520, h: 400, cls: 'ld-letterbox', build: w => { w.body.append(h('dl', { class: 'ld-meta' }, h('dt', {}, 'From'), h('dd', {}, real ? person(m.from) : m.from), h('dt', {}, 'To'), h('dd', {}, m.to.map(t => t.to_name + (m.mine && t.read_at ? ' (read)' : '')).join(', ')), h('dt', {}, 'Date'), h('dd', {}, new Date(m.at).toLocaleString([], { dateStyle: 'long', timeStyle: 'short' }))), h('div', { class: 'ld-paper' }, prose(m.body), attachments(m.files)), h('div', { class: 'ld-foot' }, !m.mine && btn('Reply', () => write({ to: m.from, subject: /^re:/i.test(m.subject) ? m.subject : 'Re: ' + m.subject, reply_to: m.id, body: m.body.split('\n').slice(0, 12).map(x => '> ' + x).join('\n') + '\n\n' }), 'primary'), btn('Forward', () => write({ subject: /^fwd:/i.test(m.subject) ? m.subject : 'Fwd: ' + m.subject, body: `\n\nFrom ${m.from}:\n${m.body.split('\n').map(x => '> ' + x).join('\n')}` })), !m.mine && real && m.from !== me() && btn('Report', () => reportCaller(m.from, m.id)), btn('Delete', async () => { if (await confirmBox('Delete this letter?', 'This cannot be undone.', 'Delete')) act(() => call('mail.remove', { ids: [m.id], box: m.mine ? 'out' : 'in' }), () => { w.close(); mailAgain(); }); }))); } });
}
// Letters that are not finished are kept in this browser as they change, so a restart of the board or a closed tab costs nothing. Files are not.
const draftsAt = () => 'longline-desktop-drafts:' + who(), kept = () => json(store.get(draftsAt())) || {}, keepDraft = (id, d) => { const all = kept(); if (d) all[id] = d; else delete all[id]; store.set(draftsAt(), Object.keys(all).length ? JSON.stringify(all) : null); };
const unsent = () => desk?.wm.all().filter(w => w.kind === 'write' && w.unsent()) || [];
async function settleDrafts(what) {
  const l = unsent(); if (!l.length) return true; for (const w of l) w.save(); const files = l.reduce((n, w) => n + w.files(), 0), it = l.length > 1 ? 'them' : 'it';
  const v = await dialog(l.length > 1 ? `${l.length} letters are not sent` : 'A letter is not sent', h('div', {}, h('ul', { class: 'ld-drafts' }, l.map(w => h('li', {}, w.title))), h('p', {}, `Keep ${it} in this browser, and ${l.length > 1 ? 'they open' : 'it opens'} again when you come back to the desktop.${files ? ' Attached files are not kept.' : ''} On a computer you share, throw ${it} away.`)), [[`Keep, and ${what.toLowerCase()}`, 'keep'], ['Cancel', ''], ['Throw away', 'drop', 'danger']]);
  if (v === 'drop') for (const w of l) w.drop(); return v === 'keep' || v === 'drop';
}
const closeAll = async () => { const l = unsent(); if (l.length && !await confirmBox(l.length > 1 ? `Throw away ${l.length} letters?` : 'Throw this letter away?', l.length > 1 ? 'They have not been sent.' : 'It has not been sent.', 'Throw away')) return; for (const w of l) w.drop(); for (const w of desk.wm.all()) w.close(true); };
let drafts = 0;
function write({ to = '', subject = '', body = '', reply_to = 0, draft }) {
  if (!has('mail')) return toast('Mail is not open to you.', 'bad');
  desk.wm.open('write:' + ++drafts, { kind: 'write', title: draft?.subject || subject || 'Write mail', icon: 'write', w: 540, h: 430, cls: 'ld-write', build: w => {
    const list = h('datalist', { id: 'ld-to-' + drafts }, [...new Set([...desk.friends, ...others().map(x => x.name)])].map(n => h('option', { value: n }))), t = h('input', { value: draft?.to ?? to, list: 'ld-to-' + drafts, autocomplete: 'off', required: true }), s = h('input', { value: draft?.subject ?? subject, maxlength: 120, oninput: () => w.retitle(s.value.trim() || 'Write mail') }); let sent = false;
    const box = composer({ label: 'Send now', placeholder: 'Your letter', signature: state.me.settings.signature, init: body, onsend: async (text, files) => { const d = await call('mail.send', { to: t.value, subject: s.value, body: text, files, reply_to }); w.drop(); play('sent'); toast(`Sent to ${d.to.join(', ')}.`); w.close(); mailAgain(); } });
    // Closing a letter with something in it asks first.
    if (draft) box.box.value = draft.body; let asking = false, timer = 0; const id = draft?.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    w.unsent = () => !sent && (t.value.trim() !== to.trim() || s.value.trim() !== subject.trim() || box.changed()); w.files = () => box.files(); w.drop = () => { sent = true; clearTimeout(timer); keepDraft(id, null); };
    w.save = () => { clearTimeout(timer); if (!sent) keepDraft(id, w.unsent() ? { to: t.value, subject: s.value, body: box.box.value, base: { to, subject, body, reply_to }, at: Date.now() } : null); }; w.body.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(w.save, 500); }); w.onclose = () => { clearTimeout(timer); };
    w.leaving = () => { if (!w.unsent()) { w.drop(); return true; } if (!asking) { asking = true; confirmBox('Throw this letter away?', 'It has not been sent.', 'Throw away').then(y => { asking = false; if (y) { w.drop(); w.close(true); } }); } return false; };
    w.first = () => to ? subject ? box.box : s : t; w.body.append(h('div', { class: 'ld-to' }, h('label', {}, h('span', {}, 'To'), t), h('label', {}, h('span', {}, 'Subject'), s)), list, box); if (body && !draft) setTimeout(() => box.box.setSelectionRange(reply_to ? body.length : 0, reply_to ? body.length : 0));
  } });
}

/* ---------- keywords and places ---------- */
const BUILT = { welcome: 'home', home: 'home', friends: 'friends', message: 'im', im: 'im', write: 'mail/new', menu: 'menu', keywords: 'keywords', control: 'control', 'control panel': 'control', settings: 'control', help: 'help', people: 'who', members: 'registry', terminal: 'terminal' };
const PICS = { home: 'home', im: 'im', menu: 'menu', keywords: 'keyword', control: 'control', help: 'help', who: 'who' }, open2 = to => !NEEDS[split(to)[0]] || has(NEEDS[split(to)[0]]);
const hostOf = to => { try { return new URL(to).host; } catch { return ''; } };
function picOf(to) {
  if (/^https?:/i.test(to)) return 'url'; const r = split(to), a = plain(to), item = flat().find(m => !/^https?:/i.test(linkFor(m)) && plain(linkFor(m)) === a); if (r[0] === 'mail' && r[1] === 'new') return 'write'; if (item) return kindOf(item); if (r[0] === 'module') return r[1];
  return PICS[r[0]] || state.mods.find(m => m.views.includes(r[0]))?.id || (r[0] === 'forum' ? 'forums' : r[0]);
}
function kindName(to) { if (/^https?:/i.test(to)) return hostOf(to) || 'Website'; const [a, b] = split(to); if (a === 'door') return 'Door'; if (a === 'forums' && b) return 'Forum'; if (a === 'lib') return 'Files'; if (a === 'page') return 'Page'; const m = state.mods.find(x => a === 'module' ? x.id === b : x.views.includes(a)); return m?.kind === 'game' ? 'Game' : 'Board'; }
// Everywhere this member can go, best first: their own words, the sysop's, the menu, the parts of the board, and each forum and library.
function places() {
  const l = [], put = (word, to, kind) => { if (String(word).trim() && open2(to)) l.push({ word: String(word).trim(), to, kind: kind || kindName(to), pic: picOf(to) }); };
  for (const [w, to] of desk.mine.words || []) put(w, to, 'Yours'); for (const [w, to] of desk.words) put(w, to); for (const x of flat()) if (x.target !== 'module:desktop') put(x.label, linkFor(x)); for (const x of state.mods) if (x.web && !['desktop', 'notices', 'home'].includes(x.id)) put(x.name, '#/' + (x.views[0] || 'module/' + x.id));
  for (const [w, to] of Object.entries(BUILT)) if ((!['who', 'registry', 'terminal'].includes(to) || has(to)) && (to !== 'friends' || !guest())) put(w[0].toUpperCase() + w.slice(1), '#/' + to);
  for (const f of desk.forums) put(f.name, '#/forums/' + f.id); for (const f of desk.libs) put(f.name, '#/lib/' + f.id); return l;
}
const nameOf = to => { const a = plain(to), p = places().find(x => x.kind !== 'Yours' && (/^https?:/i.test(to) ? x.to === to : plain(x.to) === a)); if (p) return p.word; if (/^https?:/i.test(to)) return hostOf(to); const r = split(to); return r[0] === 'im' ? `Message ${r[1]}` : r[0] === 'mail' && r[2] ? `Write to ${r[2]}` : r[0] === 'registry' && r[1] ? r[1] : r.join(' '); };
const keyboard = () => desk.keys ??= keywords({ places, people: () => [...new Set([...desk.friends, ...others().map(x => x.name)])], may: v => ({ write: has('mail'), message: has('chat'), info: has('registry') })[v], go, list: () => keywordList(), none: t => toast(`There is no keyword “${t}”.`), get search() { return has('search'); } });
function keywordList() {
  desk.wm.open('keywords', { title: 'Keywords', icon: 'keyword', w: 420, h: 400, cls: 'ld-keywords', build: w => { const seen = new Set(), l = places().filter(p => !seen.has(low(p.word)) && seen.add(low(p.word))).sort((a, b) => a.word.localeCompare(b.word));
    w.body.append(h('p', {}, 'Type one of these in the box at the top, or its first letters, and choose. You can also type ', h('b', {}, 'write'), ', ', h('b', {}, 'message'), ' or ', h('b', {}, 'info'), ' and a name, ', h('b', {}, 'forum'), ' and its name, or ', h('b', {}, 'search'), ' and what to look for.'), h('ul', {}, l.map(p => h('li', {}, h('button', { class: 'link', type: 'button', title: p.kind, onclick: () => go(p.to) }, p.word)))), h('div', { class: 'ld-foot' }, !guest() && btn('Keywords of my own', () => control('words')))); } });
}
// A keyword of the member's own: a new one, or `i`, one to change.
async function wordBox({ word = '', to = '', i = -1, name = '' }) {
  const mine = desk.mine.words || [], v = await keyboard().choose({ title: i < 0 ? 'Add a keyword' : 'Change a keyword', name: 'Keyword', yes: 'Save', init: word || name, to, people: true, check: n => { const q = low(n).trim(); if (mine.some(([w], k) => k !== i && w === q)) return `You have the keyword “${n}” already. Pick another word.`; const hit = places().find(p => p.kind !== 'Yours' && low(p.word) === q); return hit ? `“${n}” already goes to ${nameOf(hit.to)}. Pick another word.` : ''; } });
  if (!v) return; const next = mine.map(x => [...x]), w = [low(v.name).trim(), v.to]; i < 0 ? next.push(w) : next.splice(i, 1, w); if (await keep('words', next)) { desk.wm.get('control')?.lists(); toast(`Type “${w[0]}” to go to ${nameOf(w[1])}.`); }
}

/* ---------- what a member keeps ---------- */
const look = () => ({ ...START, ...desk?.mine.look });
async function store_(part, value) { const v = guest() ? structuredClone(value) : await call('desktop.save', { part, value }); if (guest()) visitor[part] = v; if (desk) desk.mine[part] = v; }
// Says so when the board could not keep it, and offers to try again. What was there before stays until it can.
async function keep(part, value) { for (;;) { try { await store_(part, value); return true; } catch (e) { if (await dialog('That was not saved', h('p', {}, e.message), [['Try again', 'yes'], ['Cancel', '']]) !== 'yes') return false; } } }
const dress = () => { if (!desk) return; wear(look()); desk.fit(); desk.icons.draw(); };
const usual = () => { const gm = state.menu.find(m => m.target === 'menu' && /game/i.test(m.label)); return [has('mail') && ['Mail', '#/mail'], has('chat') && ['Chat', '#/chat'], !guest() && ['Friends', '#/friends'], has('forums') && ['Forums', '#/forums'], gm && ['Games', linkFor(gm)], ['Control Panel', '#/control']].filter(Boolean).map(([name, to]) => ({ name, to })); };
const shelf = () => desk.mine.icons || usual();
function openShortcut(x, remove) {
  if (/^https?:/i.test(x.to)) return open_(x.to); const r = split(x.to), there = NATIVE[r[0]] ? open2(x.to) && (r[0] !== 'menu' || !r[1] || flat().some(m => String(m.id) === r[1])) : r[0] === 'module' ? state.mods.some(m => m.id === r[1]) : ['door', 'page'].includes(r[0]) ? has(r[0] === 'door' ? 'doors' : 'pages') : !!boardViews[r[0]] || state.mods.some(m => m.views.includes(r[0]));
  if (there) return go(x.to); dialog(`${x.name} is not here now`, h('p', {}, 'It has been turned off, or is no longer open to you.'), [['Remove the shortcut', 'yes'], ['Leave it', '']]).then(v => v === 'yes' && remove());
}
async function pinPage(w) { const name = await promptBox('Add to the desktop', 'Name', (w.at.length > 1 && w.pageEl.querySelector('h1')?.textContent.trim() || w.title).slice(0, 40), 'Add'); if (name?.trim() && await desk.icons.add(name.trim(), '#/' + w.at.map(enc).join('/'))) toast(`${name.trim()} is on the desktop.`); }
async function addShortcut() { const v = await keyboard().choose({ title: 'Add a shortcut', name: 'Name', yes: 'Add', fill: true, people: !guest() }); if (v && await desk.icons.add(v.name, v.to)) toast(`${v.name} is on the desktop.`); }
const control = part => controlPanel({ look, keepLook: async l => { await store_('look', l); dress(); }, guest, dial: () => desk.dial, pref, wm: desk.wm, shortcuts: desk.icons, addShortcut, resetIcons: async () => { if (await keep('icons', null)) desk.icons.draw(); }, words: () => desk.mine.words || [], keepWords: async l => { if (await keep('words', l)) desk.wm.get('control')?.lists(); }, word: wordBox, nameOf, allWords: keywordList }, ['look', 'icons', 'words', 'sounds', 'start'].includes(part) ? part : 'look');

/* ---------- Help, and what each member can choose ---------- */
function help() {
  desk.wm.open('help', { title: 'Help', icon: 'help', w: 460, h: 440, cls: 'ld-help', build: w => {
    w.body.append(h('h1', {}, 'The desktop'), h('p', {}, 'This is the same board as the ordinary pages, SSH and Telnet show, with the same people on it. Only the look is different.'), h('ul', {}, ['Drag a window by its title. Drag an edge or a corner to size it. Double-click the title to fill the desktop.', 'Every open window has a button along the bottom. A yellow one has something new in it.', 'Double-click a name to send an instant message. It reaches people on Telnet and SSH too.', 'Type a keyword at the top to go straight somewhere. A few letters are enough, and then you choose.', 'The pictures on the desktop are shortcuts. Drag one to move it. Right-click one, or press the small arrow beside it, for more. With the keyboard, Alt and an arrow key move it.', 'To keep a page on the desktop, press the + in the title of its window.', 'Show desktop, at the bottom, puts every window away, and brings them back.', 'Fullscreen, at the top right, hides the rest of the browser. Press Esc to come back.', 'Leave the desktop, under Go, brings back the ordinary pages.'].map(x => h('li', {}, x))), h('h2', {}, 'Make it yours'), h('p', {}, 'Themes, wallpaper, bigger text, sounds, shortcuts, keywords of your own, and what opens when you sign in are in the Control Panel.'), h('div', { class: 'ld-foot' }, btn('Open the Control Panel', () => control()))); } });
}

/* ---------- fullscreen ---------- */
// The whole page goes, not only the desktop, so that notices and questions still show. Browsers allow it only when somebody presses something.
let wide = false, again_ = 0;
const enlarge = () => document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => { wide = true; }, () => toast('Your browser did not allow fullscreen.', 'bad'));
const fullscreen = () => document.fullscreenElement ? document.exitFullscreen().catch(() => {}) : enlarge();
// A terminal in a window has a fullscreen of its own. Leaving that one comes back to the desktop as it was.
const sizeChanged = b => { if (!document.fullscreenElement && wide && Date.now() - again_ < 1500) { again_ = 0; enlarge(); return; } if (!document.fullscreenElement) wide = false; b.textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen'; };

/* ---------- the frame around it all ---------- */
const menus = () => ({
  Go: [['Welcome', () => welcome()], ['Main menu', () => menuBox()], ['Keywords', () => keywordList()], ['Control Panel', () => control()], null, ...state.menu.filter(m => m.target !== 'module:desktop' && m.target !== 'module:home').map(m => [m.label, () => go(linkFor(m))]), null, ['Leave the desktop', leave]],
  Mail: has('mail') && [['Read mail', () => go('mail')], ['Write mail', () => write({})], ['Sent mail', () => go('mail/out')]],
  People: [has('chat') && ['Chat', () => go('chat')], has('chat') && ['Instant message', askIm], !guest() && ['Friends', friendsBox], has('who') && ['Who is online', () => go('who')], has('registry') && ['Registry', () => go('registry')]].filter(Boolean),
  Windows: [['Show desktop', () => desk.wm.bare()], ...(document.fullscreenEnabled ? [[document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen', fullscreen], null] : []), ['Side by side', () => desk.wm.tile()], ['One behind another', () => desk.wm.cascade()], ['Close all', closeAll], ...(desk.wm.all().length ? [null, ...desk.wm.all().map(w => [w.title, () => w.focus()])] : [])],
  Help: [['How it works', help], ['Keywords', keywordList], ['Control Panel', () => control()]],
});
function dropdown(b, name) {
  const open = b.getAttribute('aria-expanded') === 'true'; shutMenus(); if (open) return; const items = menus()[name], box = h('div', { class: 'ld-drop', role: 'menu' }, items.map(x => x ? h('button', { role: 'menuitem', type: 'button', onclick: () => { shutMenus(); x[1](); } }, x[0]) : h('hr'))); b.setAttribute('aria-expanded', 'true'); b.after(box); box.querySelector('button')?.focus();
  box.addEventListener('keydown', e => { const l = [...box.querySelectorAll('button')], i = l.indexOf(document.activeElement); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); l[(i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length].focus(); } if (e.key === 'Escape') { shutMenus(); b.focus(); } });
}
const shutMenus = () => { for (const x of desk?.root.querySelectorAll('.ld-menus .ld-drop') || []) x.remove(); for (const b of desk?.root.querySelectorAll('.ld-menus [aria-expanded=true]') || []) b.setAttribute('aria-expanded', 'false'); };
function redraw() {
  if (!desk) return; for (const w of desk.wm.all()) if (['welcome', 'friends', 'menu'].includes(w.key) || w.key.startsWith('menu:')) w.draw?.(); const n = unread(); desk.mailB?.classList.toggle('lit', n > 0); if (desk.mailN) { desk.mailN.textContent = n || ''; desk.mailN.hidden = !n; } desk.icons.count(); desk.count.textContent = `${plural(new Set(state.who.map(w => w.name)).size || 1, 'person', 'people')} online`;
}
function build() {
  const area = h('div', { class: 'ld-area' }), strip = h('div', { class: 'ld-strip', 'aria-label': 'Open windows' }), sky = h('canvas', { class: 'ld-sky', 'aria-hidden': 'true' }), count = h('span', { class: 'ld-on' }), time = h('span', { class: 'ld-time' }), tools = h('div', { class: 'ld-tools', role: 'toolbar', 'aria-label': 'Shortcuts' }), bar = h('div', { class: 'ld-menus' }), word = h('div', { class: 'ld-wordat' }), bare = h('button', { class: 'ld-chip ld-bare', type: 'button', 'aria-pressed': 'false', title: 'Put every window away, or bring them back', onclick: () => desk.wm.bare() }, icon('desktop', .67), h('span', {}, 'Show desktop'));
  const full = h('button', { class: 'ld-full', type: 'button', title: 'Press Esc to come back', hidden: !document.fullscreenEnabled, onclick: fullscreen }, 'Fullscreen');
  const root = h('div', { class: 'ld-root' }, h('div', { class: 'ld-top' }, h('div', { class: 'ld-head' }, bar, h('b', {}, state.name), full, h('button', { class: 'ld-off', type: 'button', onclick: signOff }, 'Sign off')), h('div', { class: 'ld-bar' }, tools, word)), h('div', { class: 'ld-out' }, sky, area), h('div', { class: 'ld-under' }, bare, strip, count, time));
  desk = { root, area, count, friends: [], words: [], forums: [], libs: [], mine: guest() ? visitor : {}, dial: true, up: true, stale: false, subs: [] }; desk.wm = windows(area, strip, { get: () => json(pref.get('windows')), set: v => pref.set('windows', JSON.stringify(v)) }, () => look().text);
  desk.icons = shortcuts({ list: shelf, keep: l => keep('icons', l), pic: picOf, open: openShortcut, count: to => { const r = split(to); return r.length === 1 && NEEDS[r[0]] ? state.badges[r[0]] || 0 : 0; }, look, wm: desk.wm, root: () => root, guest, word: x => wordBox({ to: x.to, name: x.name }), drawn: () => { desk.tools?.(); redraw(); } }); sky.after(desk.icons.el); word.replaceWith(keyboard().box());
  root.querySelector('.ld-out').addEventListener('contextmenu', e => { if (e.target.closest('.ld-win, .ld-icons > li')) return; e.preventDefault(); desk.icons.pop([['Add a shortcut', addShortcut], ['New folder', desk.icons.addFolder], null, ['Show desktop', () => desk.wm.bare()], ['Change the look', () => control('look')]], e.clientX, e.clientY); });
  desk.tools = () => { const gm = state.menu.find(m => m.target === 'menu' && /game/i.test(m.label)), t = (pic, label, fn) => h('button', { type: 'button', class: 'ld-tool', onclick: fn }, icon(pic), h('span', {}, label)); desk.mailN = h('i', { class: 'ld-n', hidden: true }); desk.mailB = has('mail') ? t('mail', 'Read', () => go('mail')) : null; desk.mailB?.append(desk.mailN);
    tools.replaceChildren(...[desk.mailB, has('mail') && t('write', 'Write', () => write({})), has('chat') && t('chat', 'Chat', () => go('chat')), has('chat') && t('im', 'Message', askIm), !guest() && t('friends', 'Friends', friendsBox), (!guest() || has('mail') || has('chat')) && h('hr'), has('forums') && t('forums', 'Forums', () => go('forums')), has('libs') && t('files', 'Files', () => go('libs')), has('videos') && t('videos', 'Videos', () => go('videos')), gm && t('games', 'Games', () => menuBox(gm.id)), t('menu', 'Menu', () => menuBox()), ...(() => { const l = shelf().flatMap(x => x.in || [x]).filter(x => x.bar); return l.length ? [h('hr'), ...l.map(x => t(picOf(x.to), x.name, () => openShortcut(x, () => desk.icons.change(all => { for (const y of all.flatMap(z => z.in || [z])) if (y.to === x.to) delete y.bar; }))))] : []; })()].filter(Boolean)); bar.replaceChildren(...Object.entries(menus()).filter(([, v]) => v).map(([k]) => h('span', {}, h('button', { type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: e => dropdown(e.currentTarget, k) }, k)))); };
  // Links inside a window open windows. Keys pressed here are not letters of the main menu.
  root.addEventListener('click', e => { if (!e.target.closest('.ld-menus')) shutMenus(); const a = e.target.closest('a[href]'); if (!a || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || a.target === '_blank') return; const to = a.getAttribute('href'); if (to.startsWith('#')) { e.preventDefault(); go(to); } });
  const keys = e => { if (desk?.up && !e.ctrlKey && !e.metaKey && !e.altKey) e.stopPropagation(); }, fit = () => { if (!desk?.up) return; paint(sky, area.clientWidth || innerWidth, area.clientHeight || innerHeight, look()); desk.wm.refit(); }; document.addEventListener('keydown', keys); addEventListener('resize', fit); desk.fit = fit; const asks = ['(prefers-color-scheme: dark)', '(prefers-contrast: more)', '(prefers-reduced-motion: reduce)'].map(q => matchMedia(q)); for (const q of asks) q.addEventListener('change', dress); const sized = () => sizeChanged(full); document.addEventListener('fullscreenchange', sized); sized(); root.addEventListener('click', e => { if (wide && e.target.closest('.termwrap.full .btn')) again_ = Date.now(); }, true);
  const tick = () => { time.textContent = clock(Date.now()); }; tick(); const timer = setInterval(tick, 5000), box = $('#toasts');
  // A message that has a window of its own needs no notice in the corner.
  const watch = new MutationObserver(l => { for (const r of l) for (const n of r.addedNodes) if (Date.now() - handled < 300 && /^.{1,40}? (says|whispers): /.test(n.textContent || '')) n.remove(); }); if (box) watch.observe(box, { childList: true });
  desk.subs.push(() => { for (const q of asks) q.removeEventListener('change', dress); desk.icons.done(); undress(); document.removeEventListener('keydown', keys); removeEventListener('resize', fit); document.removeEventListener('fullscreenchange', sized); if (wide && document.fullscreenElement) document.exitFullscreen().catch(() => {}); wide = false; clearInterval(timer); watch.disconnect(); },
    on('hello', () => { desk.stale = true; }), on('who', redraw), on('me', redraw), on('mail', d => { setBadge('mail', d.unread); if (d.from) { play('mail', state.me.settings.sounds ? 450 : 0); mailAgain(); } redraw(); }), on('chat', d => { if (d.kind === 'whisper') gotMessage(d.from, d); }), on('page', d => gotMessage(d.from, { from: d.from, to: me(), text: d.text, at: d.at })),
    on('presence', ({ name, on: here }) => { if (name === me()) return; const mine = desk.friends.some(f => low(f) === low(name)), w = desk.wm.get('im:' + low(name)); if (w) { talk(name).log.push({ note: `${name} has signed ${here ? 'on' : 'off'}.` }); w.draw(); } if (!mine) return; const say = here ? 'opened' : 'closed'; lately.set(name, say); play(here ? 'arrive' : 'leave'); setTimeout(redraw, 60); setTimeout(() => { if (lately.get(name) === say) { lately.delete(name); redraw(); } }, 9000); }));
  wear(look()); desk.icons.draw(); return desk;
}
function destroy() { if (!desk) return; const d = desk; hush(); d.up = false; for (const w of unsent()) w.save(); d.wm.clear(); for (const f of d.subs) f(); d.root.remove(); desk = null; if (!state.me || !guest()) visitor = {}; }

/* ---------- the call ---------- */
function dialing() {
  return new Promise(done => {
    const pic = h('canvas', { class: 'ld-call', role: 'img', 'aria-label': 'A call travelling along telephone wires from a house to the board' }), say = h('p', { class: 'ld-saying', role: 'status' }), still = calm(look()), total = still ? 900 : 5700; let over = false, raf = 0;
    const end = () => { if (over) return; over = true; cancelAnimationFrame(raf); hush(); el.remove(); done(); }, again = h('input', { type: 'checkbox', checked: true, onchange: () => pref.set('dial', again.checked ? '1' : '0') });
    const el = h('section', { class: 'ld-win on ld-dial', role: 'group', 'aria-label': 'Calling the board' }, h('header', { class: 'ld-title' }, h('span', { class: 'ld-pic' }, icon('desktop', .67)), h('h2', {}, `Calling ${state.name}`)), h('div', { class: 'ld-body' }, pic, say, h('div', { class: 'ld-foot' }, h('label', { class: 'check' }, again, h('span', {}, 'Show this each time')), btn('Skip', end, 'primary')))); desk.area.append(el); el.querySelector('.btn').focus();
    const STEPS = [[0, 'Dialing 555-0142…'], [.45, 'The modems are talking…'], [.82, `Signing on as ${me()}…`]], began = performance.now(); if (!still) play('dial');
    const draw = t => { const p = Math.min(1, (t - began) / total); callScene(pic, still ? 1 : p < .3 ? p * .4 : Math.min(1, .12 + (p - .3) * 1.35), t / 1000); say.textContent = STEPS.filter(s => p >= s[0]).at(-1)?.[1] || STEPS[0][1]; if (p >= 1) return end(); raf = requestAnimationFrame(draw); }; draw(began); setTimeout(end, total + 400); // a page in the background draws nothing, and still gets there
  });
}

/* ---------- the module's page ---------- */
async function desktop(c) {
  if (small() && !desk) { const go_ = await new Promise(ok => c.show(h('div', { class: 'form' }, h('h1', {}, 'The desktop'), h('p', {}, 'The desktop has windows to move about, so it needs a wider screen than this one. A tablet held sideways or a computer is best.'), h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => ok(true) }, 'Open it anyway'), h('a', { class: 'btn primary', href: '#/' }, 'Main menu'))))); if (c.gone || !go_) return; }
  const again = !!desk, d = desk || build(); d.up = true; if (!d.root.isConnected) { c.show(d.root); d.fit(); }
  // The page is drawn again after the connection drops for a moment. The windows stay, and the ones that need the board ask it again.
  c.cleanup(() => { d.up = home(); if (!d.up) destroy(); }); if (again && !d.stale) return; d.stale = false;
  // These two are asked first, so that the board says last that this member is at the desktop.
  const near = part => has(part) ? call(part + '.list').then(l => Array.isArray(l) ? l : [], () => []) : [], [fs, ls, o] = await Promise.all([near('forums'), near('libs'), call('desktop.open')]); if (c.gone || desk !== d) return; d.friends = o.friends; d.words = o.keywords; d.dial = o.dial; d.forums = fs; d.libs = ls; if (!guest()) d.mine = o.mine || {}; dress(); redraw();
  if (again) { for (const w of d.wm.all()) if (w.page) load(w, w.at); mailAgain(); return; }
  if (o.dial && !dialed && pref.get('dial') !== '0') { await dialing(); if (desk !== d) return; } dialed = true; if (d.root.isConnected) { play('welcome'); const l = look(); if (l.friends && !guest() && innerWidth > 1000) friendsBox(); if (l.welcome) welcome(); if (has('mail')) { const l = Object.entries(kept()).sort((a, b) => a[1].at - b[1].at); for (const [id, x] of l) write({ ...x.base, draft: { ...x, id } }); if (l.length) toast(l.length > 1 ? `Here are the ${l.length} letters you had not sent.` : 'Here is the letter you had not sent.'); } }
}
export const views = { desktop };
// Runs once after sign-in. People who like the desktop best start there.
export function start() { if (pref.get('auto') === '1' && !small() && ['', 'home'].includes(split(location.hash)[0])) location.hash = '#/desktop'; }
export const panel = () => h('section', { class: 'ld-offer' }, h('h2', {}, 'Desktop'), h('p', {}, 'See this board in windows, the way online services looked in the 1990s, with friends and instant messages. ', h('a', { href: '#/desktop' }, 'Open the desktop')));
