// The desktop. It draws Welcome, Chat, Mail, Friends and instant messages itself. Everything else on the board
// opens in a window with the page that part of the board already has, so nothing here has to know about it.
import { $, h, act, clock, composer, confirmBox, attachments, dialog, inline, person, plural, promptBox, prose, stamp, toast } from '/ui.js';
import { exit, call, client, emit, fileOf, guest, has, install, linkFor, on, onModule, quiet, reportCaller, setBadge, signOut, state, style } from '/app.js';
import { views as boardViews } from '/views.js';
import { sound } from '/sound.js';
import { icon } from './icons.js';
import { begin as visit, goodbye, visited } from './bye.js';
import { designer } from './designer.js';
import { dialing } from './dial.js';
import { keywords } from './keys.js';
import { START, bannerOf, boardLook, plainLook, paint, picUrl, seasonOf, setBoard, undress, wear } from './look.js';
import { controlPanel } from './panel.js';
import { mailRoom } from './mail.js';
import { people } from './people.js';
import { shortcuts } from './shortcuts.js';
import { hush, play } from './sounds.js';
import { notebook } from './notes.js';
import { choosePart, welcomeWindow } from './welcome.js';
import { compactMode, narrow } from './compact.js';
import { layouts } from './layouts.js';
import { windows } from './wm.js';

// What each member chose, kept in this browser under their number, so two people who share a computer do not share it. Guests are one person here.
// Until somebody has chosen, what this browser had before there were numbers still counts.
const who = () => guest() ? 'guest' : state.me.id, store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private window */ } } }, json = s => { try { return JSON.parse(s); } catch { return null; } };
const pref = { get: k => store.get(`longline-desktop-${k}:${who()}`) ?? (guest() ? null : store.get('longline-desktop-' + k)), set: (k, v) => store.set(`longline-desktop-${k}:${who()}`, v), keeper() { const id = who(); return (k, v) => store.set(`longline-desktop-${k}:${id}`, v); } };
const enc = encodeURIComponent, low = s => String(s).toLowerCase(), me = () => state.me.name;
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
const signOff = async () => { if (!await settleDrafts('Sign off')) return; letGo = true; hush(); desk.layouts.leaving(); const show = pref.get('bye') !== '0', keep_ = pref.keeper(); called.yes = false; await signOut(show ? goodbye({ name: boardName(), bye: desk.design.bye, logo: logoNow(), again: v => keep_('bye', v ? '1' : '0') }) : undefined); setTimeout(() => { letGo = false; }, 1500); };

const NATIVE = {
  '': () => { const a = desk.wm.active; a?.page ? a.close() : welcome(); }, home: () => welcome(), desktop: () => welcome(),
  chat: ([name]) => chatRoom(name), friends: () => friendsBox(), im: ([name]) => name ? im(name) : askIm(), keywords: () => keywordList(), control: ([part]) => control(part), notepad: () => desk.notes.pad(), layouts: () => desk.layouts.box(), design: () => state.me.sysop ? design() : toast('Only the sysop can do that.', 'bad'), help: () => help(), menu: ([id]) => menuBox(id),
  mail: ([what, ref, box]) => what === 'new' ? write({ to: ref || '' }) : what === 'read' ? letter(Number(ref), ['in', 'out'].includes(box) ? box : undefined) : mailbox(what === 'out' ? 'sent' : what || ''),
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
  desk.wm.open(d.key, { title: d.title, icon: d.pic, w: d.w, h: d.h, cls: 'ld-pagebody', build: w => { const played = r[0] === 'module' && state.mods.find(m => m.id === r[1])?.kind === 'game'; if (played) visited(d.title); w.page = true; w.trail = []; w.at = r; w.pageEl = h('div', { class: 'ld-page' }); w.body.append(w.pageEl); const tall = new ResizeObserver(() => w.pageEl.style.setProperty('--tall', w.pageEl.clientHeight + 'px')); tall.observe(w.pageEl); w.pin.hidden = false; w.onpin = () => pinPage(w); w.onback = () => { const p = w.trail.pop(); if (p) load(w, p); }; w.onclose = () => { tall.disconnect(); w.stop?.(); }; load(w, r); } });
}
function show(w, r) { if (JSON.stringify(w.at) !== JSON.stringify(r)) { w.trail.push(w.at); if (w.trail.length > 40) w.trail.shift(); } load(w, r); }
// Gives a page of the board what it expects of the main page: its address, a place to draw, and ears that end with it.
async function load(w, r) {
  w.stop?.(); let gone = false; const subs = [], el = w.pageEl, d = describe(r); w.at = r; w.back.hidden = !w.trail.length; if (d.key === w.key) w.retitle(d.title);
  w.stop = () => { gone = true; w.stop = null; for (const f of subs.splice(0)) try { f(); } catch (e) { console.error('desktop:', e); } };
  const c = { el, args: r.slice(1), listen: (ev, fn) => subs.push(on(ev, x => !gone && fn(x))), cleanup: f => gone ? f() : subs.push(f), get gone() { return gone; }, moved: a => { if (!gone) w.at = [r[0], ...a]; }, show: (...k) => { if (!gone) { el.replaceChildren(...k.flat(Infinity).filter(x => x)); el.scrollTop = 0; w.body.scrollTop = 0; } } };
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
const boardName = () => desk?.design.name || state.name, logoNow = () => { const i = desk?.logo; if (!i?.width) return ''; try { const c = h('canvas', { width: i.width, height: i.height }); c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL(); } catch { return ''; } }; // kept as a picture, because the board hands out files only to people who are signed in
// What the sysop chose, and whether this member goes by it.
function given(o) { desk.design = o.design; desk.board = o.board; desk.offer = o.offer; desk.first = o.first; setBoard(o.design); desk.nameB.textContent = boardName(); if (picUrl('logo') && desk.logo?.dataset.u !== picUrl('logo')) { desk.logo = new Image(); desk.logo.dataset.u = picUrl('logo'); desk.logo.src = picUrl('logo'); } else if (!picUrl('logo')) desk.logo = null; desk.season = seasonOf()?.name || ''; }
const again2 = async () => { const o = await call('desktop.look').catch(() => null); if (!o || !desk) return; given(o); dress(); desk.wm.get('welcome')?.draw(); };
// Somebody who was here before the board had a look says yes or no to it. What they chose for themselves in the meantime goes only with a yes.
async function take(yes) { if (!await keep('board', yes)) return; desk.offer = false; desk.board = yes; if (yes && desk.mine.look && !await keep('look', { ...look(), theme: 'board', wall: 'board' })) return; dress(); desk.wm.get('welcome')?.draw(); toast(yes ? 'You have the board’s own look. The Control Panel changes it back.' : 'Yours stays as it is. The board’s own is in the Control Panel.'); }
const noSteps = async () => { if (await keep('steps', { ...desk.mine.steps, hide: true })) { desk.first = null; desk.wm.get('welcome')?.draw(); } };
const design = () => designer({ wm: desk.wm, design: () => ({ ...desk.design }), reach, usual, mine: shelf, pic: picOf, nameOf, choose: o => keyboard().choose(o), boardName: state.name, me, area: () => desk.area, look });
const front = () => ({ desk: () => desk, name: boardName, design: () => desk.design, banner: () => desk.board || !seasonOf()?.banner ? bannerOf() : desk.design.banner, logo: () => picUrl('logo'), there, picOf, nameOf, offer: () => desk.offer, take, steps: () => desk.first, noSteps, me, go, friends: () => desk.friends, im, others, isOn, whereIs, control, choose: () => choosePart(front()), keep, front: () => desk.mine.front, openAccount: () => { letGo = true; location.hash = '#/account'; setTimeout(() => { letGo = false; }, 500); }, starts: () => look().welcome, setStarts: v => keep('look', { ...look(), welcome: v }), x: () => desk.icons.el.offsetWidth ? Math.round(desk.icons.el.offsetWidth * look().text) + 14 : 24 });
const welcome = () => welcomeWindow(front());

/* ---------- the menus of the board ---------- */
function menuBox(id) {
  const m = id && flat().find(x => String(x.id) === String(id)), key = m ? 'menu:' + m.id : 'menu', list = () => (m ? flat().find(x => x.id === m.id)?.items || [] : state.menu).filter(x => x.target !== 'module:desktop');
  desk.wm.open(key, { title: m?.label || 'Main menu', icon: m ? kindOf(m) : 'menu', w: 560, h: 380, cls: 'ld-menubox', build: w => { w.draw = () => w.body.replaceChildren(h('div', { class: 'ld-tiles' }, list().map(x => tile(kindOf(x), x.label, () => go(linkFor(x)), x.descr)))); w.draw(); } });
}

/* ---------- Friends, instant messages and notices: see people.js ---------- */
const write_ = a => write(a), folk = () => desk.folk ??= people({ desk: () => desk, go, write: write_, info, keep, pref, look, redraw, others, whereIs, pop: (...a) => desk.icons.pop(...a), dock: side => { pref.set('dockfold', '0'); pref.set('dock', side); desk.wm.dock(desk.wm.get('friends'), side); desk.fit(); }, fold: on => { pref.set('dockfold', on ? '1' : '0'); desk.fit(); const w = desk.wm.get('friends'); on ? w?.el.querySelector('.ld-slim')?.focus() : w?.focus(); }, compact: () => desk.wm.compact });
// How wide the list at the side is, kept for this screen, or a narrow strip when it is folded away.
function dockSize(px) { const w = desk?.wm.get('friends'), folded = !!w?.dock && pref.get('dockfold') === '1', z = look().text; document.documentElement.style.setProperty('--ld-dock', Math.round((folded ? 46 : Math.max(200, Math.min(420, px || +pref.get('dockw') || 250))) * z) + 'px'); desk.root.querySelector('.ld-out').classList.toggle('folded', folded); }
function dockGrip() {
  const now = () => Math.round(desk.root.querySelector('.ld-dock').clientWidth / look().text), keep_ = w => { pref.set('dockw', String(Math.max(200, Math.min(420, Math.round(w))))); desk.fit(); grip.setAttribute('aria-valuenow', now()); };
  const grip = h('div', { class: 'ld-grip', role: 'separator', tabindex: 0, 'aria-orientation': 'vertical', 'aria-label': 'Width of the list', 'aria-valuemin': 200, 'aria-valuemax': 420, title: 'Drag to change the width', onkeydown: e => { const d = { ArrowLeft: -16, ArrowRight: 16 }[e.key]; if (!d) return; e.preventDefault(); keep_(now() + (desk.wm.get('friends')?.dock === 'left' ? d : -d)); } });
  grip.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); const x = e.clientX, was = now(), way = desk.wm.get('friends')?.dock === 'left' ? 1 : -1; let w = was; grip.setPointerCapture(e.pointerId); const go = m => { w = was + (m.clientX - x) / look().text * way; dockSize(w); desk.wm.refit(); }, end = () => { grip.removeEventListener('pointermove', go); grip.removeEventListener('pointerup', end); grip.removeEventListener('pointercancel', end); keep_(w); }; grip.addEventListener('pointermove', go); grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end); }); return grip;
}
const friendsBox = () => { if (pref.get('dockfold') === '1' && desk.wm.get('friends')?.dock) { pref.set('dockfold', '0'); desk.fit(); } folk().friendsBox(); }, askIm = () => folk().askIm(), im = n => folk().im(n);

/* ---------- Chat ---------- */
async function chatRoom(name) {
  const was = desk.wm.get('chat'); if (was) { was.focus(); if (name && low(name) !== low(was.room || '')) was.join(name); return; }
  desk.wm.open('chat', { title: 'Chat', icon: 'chat', w: 640, h: 430, cls: 'ld-chat', build: w => {
    const log = h('ol', { class: 'ld-log', 'aria-live': 'polite', 'aria-label': 'Conversation', tabindex: 0 }), side = h('div', { class: 'ld-people' }), count = h('p', { class: 'ld-count' }), topic = h('p', { class: 'ld-topic' }), box = h('input', { 'aria-label': 'Say something', maxlength: 1500, autocomplete: 'off', enterkeyhint: 'send' }), past = []; let at = 0, members = [], mod = false, pick = null; w.first = () => box;
    const line = m => { const x = mod && m.id ? h('button', { class: 'x', 'aria-label': 'Remove this message', onclick: () => act(() => call('chat.remove', { id: m.id })) }, '×') : null, a = { 'data-id': m.id, title: clock(m.at) }, does = m.id ? h('span', { class: 'does' }, h('button', { class: 'link', type: 'button', onclick: () => answer(m) }, 'Reply'), x) : x, re = m.re ? h('small', { class: 'quoted', 'data-re': m.re.id }, m.re.gone ? 'That line is gone.' : m.re.early ? 'A line from before you came in' : `${m.re.from}: ${m.re.text}`) : null; if (m.kind === 'say') return h('li', { ...a, class: m.from === me() ? 'mine' : '' }, h('b', {}, m.from + ':'), h('span', {}, re, inline(m.text)), does); if (m.kind === 'act') return h('li', { ...a, class: 'act' }, h('span', {}, re, m.from, ' ', inline(m.text)), does); return h('li', { class: 'note' }, m.from ? `${m.from} has ${m.kind === 'join' ? 'come in' : m.kind === 'part' ? 'left' : m.text}.` : m.text); };
    let to = null; const bar = h('div', { class: 'ld-answer', hidden: true }), answer = m => { to = m; bar.hidden = !m; if (m) { bar.replaceChildren(h('span', {}, `Reply to ${m.from}: ${m.text}`), h('button', { class: 'x', type: 'button', 'aria-label': 'Do not reply to this line', onclick: () => answer(null) }, '×')); box.focus(); } };
    const end = () => { log.scrollTop = log.scrollHeight; }, add = m => { const low_ = log.scrollHeight - log.scrollTop - log.clientHeight < 60; log.append(line(m)); while (log.children.length > 500) log.firstChild.remove(); if (low_ || m.from === me()) end(); };
    const people = () => { count.textContent = `${plural(members.length, 'person', 'people')} here`; side.replaceChildren(...members.map(m => h('button', { class: 'ld-row' + (m.name === pick ? ' on' : '') + (m.away ? ' away' : ''), type: 'button', title: m.ai ? 'An AI assistant' : m.away ? `Away: ${m.away}` : 'Double-click to send a message', onclick: () => { pick = m.name; people(); }, ondblclick: () => m.name === me() ? null : m.ai ? (box.value = `${m.name}: `, box.focus()) : im(m.name) }, h('span', {}, m.name), m.ai ? h('small', {}, 'AI') : m.op ? h('small', {}, 'mod') : null))); };
    let last = 0, tellT; const saw = () => { if (last && !document.hidden && desk.wm.active === w && !guest()) { clearTimeout(tellT); const at = last; tellT = setTimeout(() => call('chat.seen', { at }).catch(() => {}), 1000); } };
    const enter = (d, fresh) => { w.room = d.ch; members = d.members; mod = d.mod; w.retitle(`Chat: ${d.ch}`); topic.textContent = d.topic || ''; topic.hidden = !d.topic; if (fresh) { log.replaceChildren(h('li', { class: 'note' }, `You are in ${d.ch}.`), ...(d.history || []).map(line)); const n = d.seen ? (d.history || []).findIndex(m => m.at > d.seen && m.from !== me() && ['say', 'act'].includes(m.kind)) : -1; if (n >= 0) log.children[n + 1].before(h('li', { class: 'note since', role: 'separator' }, 'New since you were here')); last = d.history?.at(-1)?.at || 0; end(); saw(); } people(); };
    w.join = async n => { const d = await act(() => call('chat.join', { name: n || '' })); if (d?.ch) emit('joined', d); };
    const rooms = async () => { const l = await act(() => call('chat.list')); if (!l) return; const v = h('div', { class: 'ld-rooms' }, l.map(c => h('button', { class: 'ld-row', type: 'button', onclick: () => { box2.close(); w.join(c.name); } }, icon('chat', .67), h('span', {}, h('b', {}, c.name), ' ', c.topic), h('small', {}, c.n || '')))), own = h('input', { placeholder: 'Name for a channel of your own', maxlength: 24, 'aria-label': 'Name for a channel of your own' }); const box2 = desk.wm.open('rooms', { title: 'Chat channels', icon: 'chat', w: 380, h: 320, cls: 'ld-roomlist', build: x => { x.body.append(v, h('form', { class: 'ld-foot', onsubmit: e => { e.preventDefault(); if (own.value.trim()) { x.close(); w.join(own.value.trim()); } } }, own, h('button', { class: 'btn' }, 'Open it'))); } }); };
    const form = h('form', { class: 'ld-say', onsubmit: async e => { e.preventDefault(); const t = box.value.trim(); if (!t) return; const m = to; box.value = ''; answer(null); past.push(t); at = past.length; try { await call('chat.say', { text: t, re: m?.id }); } catch (x) { add({ kind: 'sys', text: x.message, at: Date.now() }); end(); if (!box.value) { box.value = t; if (m && !/gone/.test(x.message)) answer(m); } } } }, bar, box, h('button', { class: 'btn primary' }, 'Send'));
    box.addEventListener('keydown', e => { if (e.key === 'ArrowUp' && at > 0) { box.value = past[--at]; e.preventDefault(); } else if (e.key === 'ArrowDown' && at < past.length) { box.value = past[++at] || ''; e.preventDefault(); } });
    const subs = [on('chat', m => { if (m.kind !== 'whisper') { add(m); last = m.at; saw(); if (['say', 'act'].includes(m.kind)) { w.nudge(); if (desk.wm.active === w) setBadge('chat', 0); } } }), on('roster', d => { if (d.ch === w.room) { members = d.members; topic.textContent = d.topic || ''; topic.hidden = !d.topic; people(); } }), on('joined', d => enter(d, true)), on('kicked', () => { w.room = ''; members = []; people(); w.retitle('Chat'); add({ kind: 'sys', text: 'You are out of the channel. Pick another one.', at: Date.now() }); }), on('chat-del', d => { log.querySelector(`[data-id="${CSS.escape(String(d.id))}"]`)?.remove(); for (const q of log.querySelectorAll(`[data-re="${CSS.escape(String(d.id))}"]`)) q.textContent = 'That line is gone.'; if (to?.id === d.id) answer(null); }), on('prefill', t => { box.value = t; box.focus(); })];
    w.onclose = () => { for (const f of subs) f(); }; w.onfocus = () => { setBadge('chat', 0); saw(); };
    w.body.append(topic, btn('Who is here', () => w.body.classList.toggle('here'), 'ld-herb'), log, h('div', { class: 'ld-side' }, count, side, h('div', { class: 'ld-foot up' }, btn('Channels', rooms), btn('Message', () => pick && pick !== me() ? im(pick) : askIm()), btn('Info', () => pick ? info(pick) : toast('Pick somebody first.')))), form); w.join(name);
  } });
}

/* ---------- Mail: see mail.js ---------- */
// The board keeps drafts. This browser holds one only while the board cannot, and hands it over as soon as it can.
const draftsAt = () => 'longline-desktop-drafts:' + who(), kept = () => json(store.get(draftsAt())) || {}, spare = { all: () => Object.entries(kept()), put(id, d) { const all = kept(), had = id in all; if (d) all[id] = d; else delete all[id]; if (d || had) store.set(draftsAt(), Object.keys(all).length ? JSON.stringify(all) : null); } }, run_ = Date.now().toString(36);
const post = () => desk.post ??= mailRoom({ desk: () => desk, compact: () => desk.wm.compact, pref, me, redraw, near: () => [...new Set([...desk.friends, ...others().map(x => x.name)])], spare: { all: spare.all, put: (n, d) => spare.put(run_ + n, d), drop: id => spare.put(id, null) } });
const letter = (id, box) => post().letter(id, box), write = a => post().write(a), mailbox = f => post().mailbox(f), mailAgain = () => post().again(), unsent = () => post().unsent(), settleDrafts = async what => (guest() || await desk.notes.saveAll() || await confirmBox('A note could not be saved', `The board could not keep ${desk.notes.dirty().length > 1 ? 'some of your notes' : 'one of your notes'}. What you changed in it will be lost.`, what)) && await settleTalks(what) && (!has('mail') || post().settle(what)), settleTalks = async what => { const l = desk.folk?.unsaid() || []; return !l.length || await confirmBox(l.length > 1 ? 'Some messages were not sent' : 'A message was not sent', `What you wrote to ${l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l.at(-1) : l[0]} is lost when you go.`, what); };
const closeAll = () => desk.layouts.closeAll();

/* ---------- keywords and places ---------- */
const BUILT = { welcome: 'home', home: 'home', friends: 'friends', message: 'im', im: 'im', write: 'mail/new', drafts: 'mail/drafts', menu: 'menu', keywords: 'keywords', control: 'control', 'control panel': 'control', settings: 'control', help: 'help', notepad: 'notepad', notes: 'notepad', layouts: 'layouts', people: 'who', members: 'registry', terminal: 'terminal' };
const PICS = { home: 'home', im: 'im', menu: 'menu', keywords: 'keyword', control: 'control', help: 'help', who: 'who', notepad: 'notepad', layouts: 'desktop' }, open2 = to => !NEEDS[split(to)[0]] || has(NEEDS[split(to)[0]]);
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
  for (const [w, to] of Object.entries(BUILT)) if ((!['who', 'registry', 'terminal'].includes(to) || has(to)) && (!['friends', 'notepad'].includes(to) || !guest())) put(w[0].toUpperCase() + w.slice(1), '#/' + to);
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
const usualLook = () => ({ ...START, ...(desk?.board ? { theme: 'board', wall: 'board' } : {}) }), look = () => ({ ...usualLook(), ...desk?.mine.look });
async function store_(part, value) { const v = guest() ? structuredClone(value) : await call('desktop.save', { part, value }); if (guest()) visitor[part] = v; if (desk) desk.mine[part] = v; }
// Says so when the board could not keep it, and offers to try again. What was there before stays until it can.
async function keep(part, value) { for (;;) { try { await store_(part, value); return true; } catch (e) { if (await dialog('That was not saved', h('p', {}, e.message), [['Try again', 'yes'], ['Cancel', '']]) !== 'yes') return false; } } }
const dress = () => { if (!desk) return; wear(look()); desk.fit(); desk.icons.draw(); };
const usual = ({ mods, menu, guest: g } = { mods: state.mods, menu: state.menu, guest: guest() }) => { const gm = (menu || []).find(m => m.target === 'menu' && /game/i.test(m.label)), has = id => (mods || []).some(m => m.id === id), guest = () => g; return [has('mail') && ['Mail', '#/mail'], has('chat') && ['Chat', '#/chat'], !guest() && ['Friends', '#/friends'], has('forums') && ['Forums', '#/forums'], gm && ['Games', linkFor(gm)], !guest() && ['Notepad', '#/notepad'], ['Control Panel', '#/control']].filter(Boolean).map(([name, to]) => ({ name, to })); };
// The board's own shortcuts leave out what this member cannot open.
const given_ = () => desk.board && desk.design?.icons?.map(x => x.in ? { ...x, in: x.in.filter(y => there(y.to)) } : x).filter(x => x.in ? x.in.length : there(x.to)), shelf = () => { if (desk.mine.icons) return desk.mine.icons; const l = given_(); return l?.length ? l : usual(); };
// Whether a place is still on the board, and open to this member.
function reach(to, { mods = [], menu = [], guest: g = false, forums = null, libs = null }) {
  if (/^https?:/i.test(to)) return true; const r = split(to); if (r[0] === 'forums' && +r[1] && forums || r[0] === 'lib' && forums) return (r[0] === 'lib' ? libs : forums).includes(+r[1]); const has_ = id => mods.some(m => m.id === id); if (r[0] === 'design' || r[0] === 'admin') return !g && !!state.me.sysop && mods === state.mods;
  return NATIVE[r[0]] ? (!NEEDS[r[0]] || has_(NEEDS[r[0]])) && (r[0] !== 'menu' || !r[1] || flat(menu).some(m => String(m.id) === r[1])) && (!['friends', 'notepad'].includes(r[0]) || !g) : r[0] === 'module' ? has_(r[1]) : ['door', 'page'].includes(r[0]) ? has_(r[0] === 'door' ? 'doors' : 'pages') : !!boardViews[r[0]] || mods.some(m => m.views.includes(r[0]));
}
const there = to => reach(to, { mods: state.mods, menu: state.menu, guest: guest() });
const keyOf = to => { const r = split(to); return NATIVE[r[0]] ? r[0] === 'menu' && r[1] ? 'menu:' + r[1] : ['', 'home', 'desktop'].includes(r[0]) ? 'welcome' : r[0] : describe(r).key; };
function openShortcut(x, remove) {
  if (/^https?:/i.test(x.to)) return open_(x.to);
  if (there(x.to)) return go(x.to); dialog(`${x.name} is not here now`, h('p', {}, 'It has been turned off, or is no longer open to you.'), [['Remove the shortcut', 'yes'], ['Leave it', '']]).then(v => v === 'yes' && remove());
}
async function pinPage(w) { const name = await promptBox('Add to the desktop', 'Name', (w.at.length > 1 && w.pageEl.querySelector('h1')?.textContent.trim() || w.title).slice(0, 40), 'Add'); if (name?.trim() && await desk.icons.add(name.trim(), '#/' + w.at.map(enc).join('/'))) toast(`${name.trim()} is on the desktop.`); }
async function addShortcut() { const v = await keyboard().choose({ title: 'Add a shortcut', name: 'Name', yes: 'Add', fill: true, people: !guest() }); if (v && await desk.icons.add(v.name, v.to)) toast(`${v.name} is on the desktop.`); }
const control = part => controlPanel({ install, client: !!exit, app: install.app, alone, auto, setAuto: v => pref.set(autoKey(), v ? '1' : '0'), look, keepLook: async l => { await store_('look', l); dress(); }, guest, dial: () => desk.dial, speed, setSpeed: v => { pref.set('dial', '1'); pref.set('speed', v); }, boardSpeed: () => desk.design.speed || 'classic', usualLook, hasLook: () => { const l = boardLook({ ...desk.design, seasons: [] }); return !plainLook(l) || !!desk.design.seasons.length; }, pref, wm: desk.wm, shortcuts: desk.icons, addShortcut, resetIcons: async () => { if (await keep('icons', null)) desk.icons.draw(); }, words: () => desk.mine.words || [], keepWords: async l => { if (await keep('words', l)) desk.wm.get('control')?.lists(); }, word: wordBox, nameOf, allWords: keywordList, muted: () => desk.mine.muted || [], unmute: n => folk().mute(n, false), nodoing: () => !!state.me.settings.nodoing, quiet, setDoing: async v => { state.me = await call('account.settings', { nodoing: v }); }, layouts: () => desk.layouts.names(), compact: () => desk.compact.on, setCompact: v => desk.compact.set(v) }, ['look', 'icons', 'words', 'talk', 'sounds', 'start'].includes(part) ? part : 'look');

/* ---------- Help, and what each member can choose ---------- */
function help() {
  desk.wm.open('help', { title: 'Help', icon: 'help', w: 460, h: 440, cls: 'ld-help', build: w => {
    w.body.append(h('h1', {}, 'The desktop'), h('p', {}, 'This is the same board that you see on its ordinary pages, over SSH and over Telnet, with the same people on it. The desktop shows it in windows.'), h('ul', {}, ['Drag a window by its title. Drag an edge or a corner to size it. Double-click the title to fill the desktop.', 'Every open window has a button along the bottom. A yellow one has something new in it.', 'Double-click a name to send an instant message. It reaches people on Telnet and SSH too. Right-click it, or press the small arrow beside it, for more.', 'The button beside the title of Friends keeps the list at the side of the screen. At its top you can say that you are away or busy, or ask not to be disturbed: then nothing sounds or opens, and messages are counted for later.', 'Right-click the desktop for a sticky note. The Notepad, under Go, has all your notes. They save themselves, and nobody else can see them.', 'Notices, at the bottom right, keeps what happened while you were looking elsewhere. How many messages are unread is counted for this visit, on this screen.', 'Closing a message window keeps what you typed in it until you sign off. A message that could not be sent stays there too, with a way to try again.', 'Type a keyword at the top to go straight somewhere. A few letters are enough, and then you choose.', 'The pictures on the desktop are shortcuts. Drag one to move it. Right-click one, or press the small arrow beside it, for more. With the keyboard, Alt and an arrow key move it.', 'To keep a page on the desktop, press the + in the title of its window.', 'Press the picture at the left of a title, or right-click the title, to keep a window on top or give it half of the screen. Dragging a title to the left or right edge does that too.', 'Ctrl and ` (the key under Esc) go to the next window, with Shift to the one before.', 'Layouts, at the top, opens a set of windows in their places, and saves the ones you have open under a name.', 'Show desktop, at the bottom, puts every window away, and brings them back.', 'On a phone one window shows at a time. Home has your shortcuts, and Open has the windows you have open.', 'Fullscreen, at the top right, hides the rest of the browser. Press Esc to come back.', 'Sign off shows what you did on this visit, if you like. It is counted here and nowhere else.', 'Leave the desktop, under Go, brings back the ordinary pages.'].map(x => h('li', {}, x))), h('h2', {}, 'Make it yours'), h('p', {}, 'Themes, wallpaper, bigger text, sounds, shortcuts, keywords of your own, the modem, and what opens when you sign in are in the Control Panel.'), h('div', { class: 'ld-foot' }, btn('Open the Control Panel', () => control()))); } });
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
  Go: [['Welcome', () => welcome()], ['Main menu', () => menuBox()], ['Keywords', () => keywordList()], ['Control Panel', () => control()], ...(guest() ? [] : [['Notepad', () => desk.notes.pad()]]), null, ...state.menu.filter(m => m.target !== 'module:desktop' && m.target !== 'module:home').map(m => [m.label, () => go(linkFor(m))]), null, desk.compact.on ? ['Use the full desktop', () => desk.compact.set(false)] : ['Use the compact desktop', () => desk.compact.set(true)], ...(state.me.sysop ? [['Design the desktop', design]] : []), ['Leave the desktop', leave]],
  Mail: has('mail') && [['Read mail', () => go('mail')], ['Write mail', () => write({})], ['Drafts', () => go('mail/drafts')], ['Sent mail', () => go('mail/out')], ['Trash', () => go('mail/trash')]],
  People: [has('chat') && ['Chat', () => go('chat')], has('chat') && ['Instant message', askIm], has('chat') && desk.compact.on && ['Conversations', () => folk().talksBox()], !guest() && ['Friends', friendsBox], has('who') && ['Who is online', () => go('who')], has('registry') && ['Registry', () => go('registry')]].filter(Boolean),
  Windows: !desk.compact.on && [['Show desktop', () => desk.wm.bare()], ['Restore all windows', () => desk.wm.restore()], ['Next window (Ctrl+`)', () => desk.wm.step(1)], null, ...(desk.wm.active && !desk.wm.active.dock ? [...windowItems(desk.wm.active).slice(0, 4).filter(Boolean), null] : []), ...(document.fullscreenEnabled ? [[document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen', fullscreen], null] : []), ['Side by side', () => desk.wm.tile()], ['One behind another', () => desk.wm.cascade()], ['Bring all into view', () => desk.wm.gather()], ['Close all', closeAll], ...(desk.wm.all().length ? [null, ...desk.wm.all().map(w => [w.title, () => w.focus()])] : [])],
  Layouts: !desk.compact.on && desk.layouts.menu(),
  Help: [['How it works', help], ['Keywords', keywordList], ['Control Panel', () => control()]],
});
// What can be done to one window: from the picture in its title, a right click there, and the Windows menu.
const windowItems = w => { const m = desk.wm; return [...(w.dock ? [['Let it float', () => folk().float()], null] : [w.max || w.snap ? ['Make smaller again', () => w.max ? m.maximize(w) : m.snap(w, '')] : ['Fill the desktop', () => m.maximize(w)], w.snap !== 'left' && ['Left half', () => m.snap(w, 'left')], w.snap !== 'right' && ['Right half', () => m.snap(w, 'right')], [w.top ? 'Stop keeping on top' : 'Keep on top', () => m.onTop(w, !w.top)], null]), ['Put away', () => m.minimize(w)], ['Close', () => w.close()]]; };
function dropdown(b, name) {
  const open = b.getAttribute('aria-expanded') === 'true'; shutMenus(); if (open) return; const items = menus()[name], box = h('div', { class: 'ld-drop', role: 'menu' }, items.map(x => x ? h('button', { role: 'menuitem', type: 'button', onclick: () => { shutMenus(); x[1](); } }, x[0]) : h('hr'))); b.setAttribute('aria-expanded', 'true'); b.after(box); box.querySelector('button')?.focus();
  box.addEventListener('keydown', e => { const l = [...box.querySelectorAll('button')], i = l.indexOf(document.activeElement); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); l[(i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length].focus(); } if (e.key === 'Escape') { shutMenus(); b.focus(); } });
}
const shutMenus = () => { for (const x of desk?.root.querySelectorAll('.ld-menus .ld-drop') || []) x.remove(); for (const b of desk?.root.querySelectorAll('.ld-menus [aria-expanded=true]') || []) b.setAttribute('aria-expanded', 'false'); };
function redraw() {
  if (!desk) return; for (const w of desk.wm.all()) if (['welcome', 'friends', 'menu'].includes(w.key) || w.key.startsWith('menu:')) w.draw?.(); const n = unread(); desk.mailB?.classList.toggle('lit', n > 0); if (desk.mailN) { desk.mailN.textContent = n || ''; desk.mailN.hidden = !n; } if (desk.imN) { const k = folk().unread(); desk.imN.textContent = k > 99 ? '99+' : k || ''; desk.imN.hidden = !k; } desk.icons.count(); folk().refresh(); desk.count.textContent = `${plural(new Set(state.who.map(w => w.name)).size || 1, 'person', 'people')} online`;
}
function build() {
  const area = h('div', { class: 'ld-area' }), dock = h('div', { class: 'ld-dock' }), strip = h('div', { class: 'ld-strip', 'aria-label': 'Open windows' }), sky = h('canvas', { class: 'ld-sky', 'aria-hidden': 'true' }), count = h('span', { class: 'ld-on' }), time = h('span', { class: 'ld-time' }), tools = h('div', { class: 'ld-tools', role: 'toolbar', 'aria-label': 'Shortcuts' }), bar = h('div', { class: 'ld-menus' }), word = h('div', { class: 'ld-wordat' }), bare = h('button', { class: 'ld-chip ld-bare', type: 'button', 'aria-pressed': 'false', title: 'Put every window away, or bring them back', onclick: () => desk.wm.bare() }, icon('desktop', .67), h('span', {}, 'Show desktop'));
  const nameB = h('b', {}, state.name); let folk0; const full = h('button', { class: 'ld-full', type: 'button', title: 'Press Esc to come back', hidden: !document.fullscreenEnabled, onclick: fullscreen }, 'Fullscreen');
  const root = h('div', { class: 'ld-root' }, h('div', { class: 'ld-top' }, h('div', { class: 'ld-head' }, bar, nameB, full, h('button', { class: 'ld-off', type: 'button', onclick: signOff }, 'Sign off')), h('div', { class: 'ld-bar' }, tools, word)), h('div', { class: 'ld-out' }, sky, h('div', { class: 'ld-room' }, area), dock), h('div', { class: 'ld-under' }, bare, strip, folk0 = h('span', {}), count, time));
  desk = { root, area, count, nameB, design: { pics: {}, seasons: [] }, board: false, friends: [], about: [], words: [], forums: [], libs: [], mine: guest() ? visitor : {}, dial: true, up: true, stale: false, subs: [] }; desk.wm = windows(area, strip, { get: () => json(pref.get('windows')), set: v => pref.set('windows', JSON.stringify(v)) }, () => look().text, { el: dock, side: () => pref.get('dock') || '', moved: () => desk?.fit?.() }, { menu: (w, x, y, from) => { if (!desk.wm.compact) desk.icons.pop(windowItems(w), x, y, from); }, changed: s => desk?.compact?.drawn(s) });
  desk.icons = shortcuts({ list: shelf, keep: l => keep('icons', l), pic: picOf, open: openShortcut, count: to => { const r = split(to); return r.length === 1 && NEEDS[r[0]] ? state.badges[r[0]] || 0 : 0; }, look, wm: desk.wm, root: () => root, guest, word: x => wordBox({ to: x.to, name: x.name }), drawn: () => { desk.tools?.(); redraw(); } }); area.before(desk.icons.el); desk.notes = notebook({ desk: () => desk, pref, look, guest, pop: (...a) => desk.icons.pop(...a), room: () => ({ w: area.clientWidth, h: area.clientHeight }) }); area.before(desk.notes.layer); folk0.replaceWith(folk().noteButton());
  desk.layouts = layouts({ desk: () => desk, go, keep, pref, there, keyOf, nameOf, games: () => { const g = state.menu.find(m => m.target === 'menu' && /game/i.test(m.label)); return g ? '#/menu/' + g.id : ''; }, has, guest, dock: side => folk().float(side) }); area.addEventListener('input', desk.layouts.heard); dock.addEventListener('input', desk.layouts.heard);
  desk.compact = compactMode({ desk: () => desk, root, bare, pref, friends: guest() ? null : friendsBox, closeAll, changed: () => { shutMenus(); desk.tools?.(); redraw(); } }); area.before(desk.compact.scrim); dock.append(dockGrip()); strip.after(...desk.compact.tabs);
   word.replaceWith(keyboard().box());
  root.querySelector('.ld-out').addEventListener('contextmenu', e => { if (e.target.closest('.ld-win, .ld-icons > li, .ld-stick')) return; e.preventDefault(); desk.icons.pop([['Add a shortcut', addShortcut], ['New folder', desk.icons.addFolder], ...(guest() ? [] : [['New sticky note', () => desk.notes.stick()], ...(desk.notes.hidden() ? [['Show my notes', () => desk.notes.hide(false)]] : desk.notes.some() ? [['Hide my notes', () => desk.notes.hide(true)]] : [])]), null, ['Show desktop', () => desk.wm.bare()], ['Change the look', () => control('look')]], e.clientX, e.clientY); });
  desk.tools = () => { const gm = state.menu.find(m => m.target === 'menu' && /game/i.test(m.label)), t = (pic, label, fn) => h('button', { type: 'button', class: 'ld-tool', onclick: fn }, icon(pic), h('span', {}, label)); desk.mailN = h('i', { class: 'ld-n', hidden: true }); desk.mailB = has('mail') ? t('mail', 'Read', () => go('mail')) : null; desk.mailB?.append(desk.mailN); desk.imN = h('i', { class: 'ld-n', hidden: true }); desk.imB = t('im', 'Message', () => folk().talksBox()); desk.imB.append(desk.imN);
    tools.replaceChildren(...[desk.mailB, has('mail') && t('write', 'Write', () => write({})), has('chat') && t('chat', 'Chat', () => go('chat')), has('chat') && desk.imB, !guest() && t('friends', 'Friends', friendsBox), (!guest() || has('mail') || has('chat')) && h('hr'), has('forums') && t('forums', 'Forums', () => go('forums')), has('libs') && t('files', 'Files', () => go('libs')), has('videos') && t('videos', 'Videos', () => go('videos')), gm && t('games', 'Games', () => menuBox(gm.id)), t('menu', 'Menu', () => menuBox()), ...(() => { const l = shelf().flatMap(x => x.in || [x]).filter(x => x.bar); return l.length ? [h('hr'), ...l.map(x => t(picOf(x.to), x.name, () => openShortcut(x, () => desk.icons.change(all => { for (const y of all.flatMap(z => z.in || [z])) if (y.to === x.to) delete y.bar; }))))] : []; })()].filter(Boolean)); bar.replaceChildren(...Object.entries(menus()).filter(([, v]) => v).map(([k]) => h('span', {}, h('button', { type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: e => dropdown(e.currentTarget, k) }, k)))); };
  // Links inside a window open windows. Keys pressed here are not letters of the main menu.
  root.addEventListener('click', e => { if (!e.target.closest('.ld-menus')) shutMenus(); const a = e.target.closest('a[href]'); if (!a || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || a.target === '_blank') return; const to = a.getAttribute('href'); if (to.startsWith('#')) { e.preventDefault(); go(to); } });
  const keys = e => { if (desk?.up && !e.ctrlKey && !e.metaKey && !e.altKey) e.stopPropagation(); }, fit = () => { if (!desk?.up) return; desk.compact.sync(); dockSize(); paint(sky, sky.clientWidth || innerWidth, sky.clientHeight || innerHeight, look()); desk.wm.refit(); desk.notes?.fit(); }; document.addEventListener('keydown', keys); addEventListener('resize', fit); const hold = () => { const s = desk?.settled; desk?.layouts.leaving(); if (desk) desk.settled = s; desk?.post?.spareNow(); }, turn = e => { if (desk?.up && e.ctrlKey && !e.altKey && !e.metaKey && e.code === 'Backquote' && !document.querySelector('dialog[open]')) { e.preventDefault(); e.stopPropagation(); desk.wm.step(e.shiftKey ? -1 : 1); } }; document.addEventListener('keydown', turn, true); addEventListener('pagehide', hold); desk.fit = fit; const asks = ['(prefers-color-scheme: dark)', '(prefers-contrast: more)', '(prefers-reduced-motion: reduce)'].map(q => matchMedia(q)); for (const q of asks) q.addEventListener('change', dress); const sized = () => sizeChanged(full); document.addEventListener('fullscreenchange', sized); sized(); root.addEventListener('click', e => { if (wide && e.target.closest('.termwrap.full .btn')) again_ = Date.now(); }, true);
  const tick = () => { time.textContent = clock(Date.now()); if (desk?.season !== undefined && desk.season !== (seasonOf()?.name || '')) { desk.season = seasonOf()?.name || ''; dress(); desk.wm.get('welcome')?.draw(); } }; tick(); const timer = setInterval(tick, 5000);
  desk.subs.push(() => { for (const q of asks) q.removeEventListener('change', dress); desk.icons.done(); undress(); document.documentElement.style.removeProperty('--ld-dock'); desk.compact.done(); document.removeEventListener('keydown', turn, true); document.removeEventListener('keydown', keys); removeEventListener('resize', fit); removeEventListener('pagehide', hold); document.removeEventListener('fullscreenchange', sized); if (wide && document.fullscreenElement) document.exitFullscreen().catch(() => {}); wide = false; clearInterval(timer); },
    on('hello', () => { desk.stale = true; setTimeout(() => desk?.post?.retry(), 1500); }), on('who', redraw), on('me', redraw), onModule('desktop', d => d.design && again2()), on('called', m => { if (!desk?.first) return; if (m === 'chat.say' && !desk.first.chat) { desk.first.chat = true; store_('steps', { ...desk.mine.steps, done: ['chat'] }).catch(() => {}); desk.wm.get('welcome')?.draw(); } else if (['forums.start', 'forums.reply', 'registry.save', 'desktop.add'].includes(m) || m === 'desktop.save' && !desk.first.look) again2(); }), onModule('calendar', () => { clearTimeout(desk.calT); desk.calT = setTimeout(() => desk?.wm.get('welcome')?.load(), 400); }), on('mail', d => { setBadge('mail', d.unread); if (d.from) { if (!quiet()) play('mail', state.me.settings.sounds ? 450 : 0); mailAgain(); } redraw(); }), ...folk().start());
  wear(look()); desk.icons.draw(); return desk;
}
function destroy() { if (!desk) return; const d = desk; hush(); d.layouts.leaving(); d.up = false; if (has('mail')) { d.post?.spareNow(); d.post?.keepAll(); } d.notes?.saveAll(); d.wm.clear(); for (const f of d.subs) f(); d.root.remove(); desk = null; if (!state.me || !guest()) visitor = {}; }

/* ---------- the call ---------- */
const speed = () => pref.get('speed') ?? (pref.get('dial') === '0' ? 'instant' : ''), called = { key: () => 'longline-called:' + who(), get yes() { try { return !!sessionStorage.getItem(this.key()); } catch { return dialed; } }, set yes(v) { try { v ? sessionStorage.setItem(this.key(), '1') : sessionStorage.removeItem(this.key()); } catch { /* a private window */ } } };
// Once for each time somebody signs on, and not again when the page is loaded again or the connection drops.
async function ring() { const how = !desk.dial ? 'instant' : speed() || desk.design.speed || 'classic', d = desk.design; if (called.yes || dialed) return; dialed = called.yes = true; if (how !== 'instant') await dialing(desk.area, { name: boardName(), me: me(), number: d.number, welcome: d.welcome, art: picUrl('call'), speed: how, look: look(), off: no => pref.set('speed', no ? 'instant' : '') }); }

/* ---------- the module's page ---------- */
async function desktop(c) {
  if (c.args.length) history.replaceState(history.state, '', '#/desktop'); // at once, so that no way back leads to it again
  if (narrow() && !desk && !pref.get('compact')) { const go_ = await new Promise(ok => c.show(h('div', { class: 'form' }, h('h1', {}, 'The desktop'), h('p', {}, 'On a small screen the compact desktop shows one window at a time, with your shortcuts as a home screen. The full desktop has windows to move about, and is best on a tablet held sideways or a computer.'), h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => { pref.set('compact', 'auto'); ok(true); } }, 'Compact desktop'), h('button', { class: 'btn', onclick: () => { pref.set('compact', 'off'); ok(true); } }, 'Full desktop'), h('a', { class: 'btn', href: '#/' }, 'Main menu')), h('p', { class: 'quiet' }, 'You can change this later, under Go.')))); if (c.gone || !go_) return; }
  const again = !!desk, d = desk || build(); d.up = true; if (!d.root.isConnected) { c.show(d.root); d.fit(); }
  // The page is drawn again after the connection drops for a moment. The windows stay, and the ones that need the board ask it again.
  c.cleanup(() => { d.up = home(); if (!d.up) destroy(); }); if (again && !d.stale) return wanted(c); d.stale = false;
  // These two are asked first, so that the board says last that this member is at the desktop.
  const near = part => has(part) ? call(part + '.list').then(l => Array.isArray(l) ? l : [], () => []) : [], [fs, ls, o] = await Promise.all([near('forums'), near('libs'), call('desktop.open')]); if (c.gone || desk !== d) return; d.friends = o.friends; d.about = o.about; d.words = o.keywords; d.dial = o.dial; given(o); d.forums = fs; d.libs = ls; if (!guest()) d.mine = o.mine || {}; dress(); redraw();
  if (again) { for (const w of d.wm.all()) if (w.page) load(w, w.at); mailAgain(); d.notes.load(); d.wm.get('welcome')?.load(); return; }
  d.notes.load(); if (c.args[0] !== 'design') await ring(); if (desk !== d) return; if (d.root.isConnected) { play('welcome'); const l = look(); if (desk.compact.on || !await d.layouts.begin()) { if (desk !== d) return; if (l.friends && !guest() && innerWidth > 1000 && !desk.compact.on) friendsBox(); if (l.welcome) welcome(); } if (desk !== d) return; d.settled = true; if (has('mail')) post().greet(); } wanted(c);
}
// The Console leads here, to the window where the sysop designs the desktop.
const wanted = c => { if (c.args[0] === 'design' && desk) go('design'); };
export const views = { desktop };
// Runs once after sign-in. People who like the desktop best start there.
// In an app, that is a choice of its own: the board in the app can open here while a page in the browser does not. At /desktop/ it always does.
const alone = () => location.pathname.startsWith('/desktop'), autoKey = () => install.app() ? 'app' : 'auto', auto = () => (pref.get(autoKey()) ?? pref.get('auto')) === '1';
export function start() { visit(); if (alone() && ['', 'home'].includes(split(location.hash)[0])) { location.hash = '#/desktop'; return; } if (auto() && (!narrow() || pref.get('compact')) && ['', 'home'].includes(split(location.hash)[0])) location.hash = '#/desktop'; }
export const panel = () => h('section', { class: 'ld-offer' }, h('h2', {}, 'Desktop'), h('p', {}, 'See this board in windows, the way online services looked in the 1990s, with friends and instant messages. ', h('a', { href: '#/desktop' }, 'Open the desktop')));
