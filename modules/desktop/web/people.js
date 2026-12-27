// Friends, instant messages and notices: who is here, what they said, and what happened while you were looking elsewhere.
import { h, act, clock, confirmBox, dialog, inline, plural, promptBox, toast } from '/ui.js';
import { call, guest, has, moodText, on, porter, quiet, state } from '/app.js';
import { icon } from './icons.js';
import { play } from './sounds.js';

const low = s => String(s).toLowerCase(), same = (a, b) => low(a) === low(b), few = n => n > 99 ? '99+' : n || '';
const MOODS = { '': 'Available', away: 'Away', busy: 'Busy', dnd: 'Do not disturb' }, MAIN = 'Friends';
const btn = (label, fn, cls = '') => h('button', { class: 'btn ' + cls, type: 'button', onclick: fn }, label);
const badge = (n, dim) => h('i', { class: 'ld-n' + (dim ? ' dim' : ''), hidden: !n }, few(n));

// ctx: desk() with wm, friends (names) and about; go, write, info, keep(part, value), pref, look(), pop(items, x, y, from), redraw(), others(), whereIs(name)
export function people(ctx) {
  const desk = ctx.desk, me = () => state.me.name, isOn = n => !!ctx.whereIs(n), about = n => desk().about.find(f => same(f.name, n)), isFriend = n => desk().friends.some(f => same(f, n)), muted = n => (desk().mine.muted || []).some(m => same(m, n));
  const took = l => { desk().about = l; desk().friends = l.map(f => f.name); ctx.redraw(); }, again = names => { const was = desk().about; took(names.map(n => was.find(f => same(f.name, n)) || { name: n, group: '', watch: false })); };
  const addFriend = n => act(() => call('desktop.add', { name: n }), again), change = (name, a) => act(() => call('desktop.friend', { name, ...a }), took);
  const removeFriend = async n => { if (await confirmBox(`Take ${n} off the list?`, 'They are not told.', 'Remove')) act(() => call('desktop.remove', { name: n }), again); };
  const mute = async (n, yes) => { const l = (desk().mine.muted || []).filter(m => !same(m, n)); if (await ctx.keep('muted', yes ? [...l, n] : l)) { ctx.redraw(); desk().wm.get('im:' + low(n))?.draw(); desk().wm.get('control')?.lists(); } };

  /* ---------- Friends ---------- */
  const lately = new Map(), goneSoon = new Map(); // name -> 'opened' or 'closed' for a few seconds, and who has only just dropped off
  const groups = () => [...new Set(desk().about.map(f => f.group).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  async function groupBox(n) {
    const f = about(n), all = groups(), name = h('input', { maxlength: 24, placeholder: 'Name of the group' }), field = h('label', { class: 'field', hidden: true }, h('span', {}, 'New group'), name), pick = h('select', { onchange: () => { field.hidden = pick.value !== '+'; } }, h('option', { value: '' }, MAIN), all.map(g => h('option', { value: '=' + g, selected: g === f.group }, g)), h('option', { value: '+' }, 'A new group'));
    if (await dialog(`Put ${f.name} in a group`, h('div', {}, h('label', { class: 'field' }, h('span', {}, 'Group'), pick), field), [['Move', 'yes'], ['Cancel', '']]) !== 'yes') return; const g = pick.value === '+' ? name.value.trim() : pick.value.slice(1); change(f.name, { group: g === MAIN ? '' : g });
  }
  function menuFor(n, x, y, from) {
    const f = about(n), here = isOn(n); ctx.pop([has('chat') && here && ['Message', () => im(n)], has('mail') && ['Write mail', () => ctx.write({ to: n })], has('registry') && ['Info', () => ctx.info(n)], null, f && ['Put in a group', () => groupBox(n)], f && [f.watch ? 'Stop telling me when they sign on' : 'Tell me when they sign on', () => change(f.name, { watch: !f.watch })], talks.get(low(n))?.unread && ['Mark as read', () => seen(talks.get(low(n)))], has('chat') && (muted(n) ? ['Unmute', () => mute(n, false)] : ['Mute their messages', () => mute(n, true)]), f ? ['Remove from friends', () => removeFriend(f.name)] : ['Add to friends', () => addFriend(n)]], x, y, from);
  }
  function groupMenu(g, x, y, from) { ctx.pop([['Rename the group', async () => { const n = await promptBox('Rename the group', 'Name', g, 'Rename'); if (n?.trim() && n.trim() !== g) act(() => call('desktop.regroup', { from: g, to: n.trim() === MAIN ? '' : n.trim() }), took); }], ['Remove the group', async () => { if (await confirmBox(`Remove the group ${g}?`, 'The people in it stay in your list.', 'Remove')) act(() => call('desktop.regroup', { from: g, to: '' }), took); }]], x, y, from); }
  function friendsBox() {
    if (guest()) return toast('Create an account to keep a list of friends.'); let pick = null; const shut = new Set(JSON.parse(ctx.pref.get('shut') || '[]'));
    desk().wm.open('friends', { title: 'Friends', icon: 'friends', w: 248, h: 460, x: Math.max(20, desk().area.clientWidth - 248 * ctx.look().text - 20), y: 14, sheet: 'side', cls: 'ld-friends', build: w => {
      const list = h('div', { class: 'ld-list', role: 'group', 'aria-label': 'People' }), find = h('input', { type: 'search', class: 'ld-seek', placeholder: 'Find somebody', 'aria-label': 'Find somebody', maxlength: 40, oninput: () => w.draw(), onkeydown: e => { if (e.key === 'Escape' && find.value) { e.preventDefault(); find.value = ''; w.draw(); } const f = ['Enter', 'ArrowDown'].includes(e.key) && list.querySelector('.ld-row'); if (f) { e.preventDefault(); f.click(); list.querySelector('.ld-row.on')?.focus(); } } }), slim = h('button', { class: 'ld-slim', type: 'button', onclick: () => ctx.fold(false) }, icon('friends', 1), h('b', {}), h('i', { class: 'ld-n', hidden: true })), can = n => n && n !== me(), first = f => () => can(pick) ? f(pick) : toast('Pick somebody first.');
      const mood = h('select', { 'aria-label': 'What others see about you', onchange: () => setMood(mood.value, '') }, Object.entries(MOODS).map(([k, v]) => h('option', { value: k }, v))), why = h('input', { maxlength: 80, placeholder: 'Say why, if you like', 'aria-label': 'Say why, if you like', onchange: () => setMood(state.mood?.state || 'away', why.value) }), dot = h('i', {});
      const setMood = async (s, text) => { await act(() => call('chat.mood', { state: s, text })); w.draw(); };
      const dotOf = at => 'dot' + (at ? ' on ' + (at.mood || (at.away ? 'away' : '')) : '');
      const idle = /^(Online|Main menu|Desktop)$/, says = at => moodText(at) || (idle.test(at.where) ? '' : at.where);
      const row = n => { const at = ctx.whereIs(n), mark = lately.get(n), f = about(n), t = talks.get(low(n)), sub = at ? says(at) : ''; const go = h('button', { class: 'ld-row' + (n === pick ? ' on' : ''), type: 'button', 'data-name': n, 'aria-pressed': String(n === pick), title: at ? sub || 'Online' : 'Not online', onclick: () => { pick = n; w.draw(); }, ondblclick: () => at && has('chat') ? im(n) : has('mail') ? ctx.write({ to: n }) : ctx.info(n) }, mark ? icon(mark, .67) : h('i', { class: dotOf(at) }), h('span', {}, n, sub ? h('small', {}, sub) : null, h('b', { class: 'ld-unseen' }, at ? '' : ', not online')), f?.watch && !at ? h('small', { title: 'You will be told when they sign on' }, 'watching') : null, badge(t?.unread, muted(n)));
        return h('div', { class: 'ld-who' + (at ? '' : ' off'), oncontextmenu: e => { e.preventDefault(); e.stopPropagation(); const r = go.getBoundingClientRect(); menuFor(n, e.clientX || r.left, e.clientY || r.bottom, go); } }, go, h('button', { class: 'ld-more', type: 'button', 'aria-label': `What to do with ${n}`, 'aria-haspopup': 'menu', onclick: e => { const r = e.currentTarget.getBoundingClientRect(); menuFor(n, r.left, r.bottom, go); } }, h('i'))); };
      const group = (name, rows, count, own) => [h('div', { class: 'ld-who', oncontextmenu: own && (e => { e.preventDefault(); e.stopPropagation(); groupMenu(name, e.clientX, e.clientY, e.currentTarget.firstChild); }) || (() => {}) }, h('button', { class: 'ld-group', type: 'button', 'data-name': '#' + name, 'aria-expanded': String(!shut.has(name) || !!find.value.trim()), onclick: () => { shut.has(name) ? shut.delete(name) : shut.add(name); ctx.pref.set('shut', JSON.stringify([...shut])); w.draw(); } }, h('i', { class: shut.has(name) && !find.value.trim() ? 'tri' : 'tri down' }), `${name} (${count})`), own ? h('button', { class: 'ld-more', type: 'button', 'aria-label': `What to do with the group ${name}`, 'aria-haspopup': 'menu', onclick: e => { const r = e.currentTarget.getBoundingClientRect(); groupMenu(name, r.left, r.bottom, e.currentTarget); } }, h('i')) : null), ...(shut.has(name) && !find.value.trim() ? [] : rows.map(row))];
      w.draw = () => {
        const q = low(find.value.trim()), hit = n => !q || low(n).includes(q), f = desk().about.filter(x => hit(x.name)), here_ = desk().about.filter(x => isOn(x.name)).length, new_ = [...talks.values()].reduce((n, t) => n + (muted(t.name) ? 0 : t.unread), 0), there = x => isOn(x.name) || lately.get(x.name) === 'closed', part = g => { const l = f.filter(x => x.group === g); return [...l.filter(there), ...l.filter(x => !there(x))].map(x => x.name); }, count = l => `${l.filter(isOn).length} of ${l.length}`, rest = ctx.others().map(x => x.name).filter(n => !isFriend(n) && hit(n)), was = list.scrollTop, held = list.contains(document.activeElement) && document.activeElement.dataset.name, s = state.mood?.state || '', main = part('');
        if (document.activeElement !== mood) mood.value = s; why.hidden = !s; if (document.activeElement !== why) why.value = state.mood?.text && state.mood.text !== { away: 'away', busy: 'busy', dnd: 'do not disturb' }[s] ? state.mood.text : ''; dot.className = 'dot on ' + s;
        slim.querySelector('b').textContent = `${here_} on`; slim.querySelector('.ld-n').textContent = few(new_); slim.querySelector('.ld-n').hidden = !new_; slim.setAttribute('aria-label', `Show Friends, ${here_} online${new_ ? `, ${plural(new_, 'new message')}` : ''}`); slim.title = 'Show Friends';
        list.replaceChildren(...(q && !f.length && !rest.length ? [h('p', { class: 'quiet' }, `Nobody here is called “${find.value.trim()}”.`)] : []), ...(main.length || !q && !desk().about.length ? group(MAIN, main, count(main)) : []), ...(q || desk().about.length ? [] : [h('p', { class: 'quiet' }, 'Pick somebody below and press Add, or press Add and type a username.')]), ...groups().flatMap(g => { const l = part(g); return q && !l.length ? [] : group(g, l, count(l), true); }), ...(rest.length ? group('Also here', rest, rest.length) : [])); list.scrollTop = was; if (held) list.querySelector(`[data-name="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
      };
      list.addEventListener('keydown', e => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const all = [...list.querySelectorAll('.ld-row, .ld-group')], i = all.indexOf(document.activeElement); all[(i + d + all.length) % all.length]?.focus(); });
      w.dockB.hidden = false; w.ondock = (x, y, from) => { const side = w.dock; ctx.pop([side !== 'right' && ['Keep on the right side', () => ctx.dock('right')], side !== 'left' && ['Keep on the left side', () => ctx.dock('left')], side && ['Fold it away', () => ctx.fold(true)], side && ['Let it float', () => ctx.dock('')]], x, y, from); };
      w.body.append(...[has('chat') && h('div', { class: 'ld-mood' }, dot, mood, why), find, list, h('div', { class: 'ld-foot' }, has('chat') && btn('Message', () => can(pick) ? im(pick) : askIm()), btn('Info', first(ctx.info)), btn('Add', async () => { const n = pick && !isFriend(pick) ? pick : await promptBox('Add a friend', 'Their username', '', 'Add'); if (n) addFriend(n); }), btn('Remove', () => { const n = desk().friends.find(f => f === pick); if (!n) return toast('Pick a friend first.'); removeFriend(n); }))].filter(Boolean)); w.el.append(slim); w.draw();
    } });
  }

  /* ---------- instant messages ---------- */
  // They are the board's own whispers, so they reach people on Telnet, SSH and the ordinary pages too. Nothing here is stored: it goes when the page does.
  const talks = new Map(), talk = n => { const k = low(n); if (!talks.has(k)) talks.set(k, { name: n, log: [], unread: 0, at: 0 }); return talks.get(k); };
  const unread = () => [...talks.values()].reduce((n, t) => n + (muted(t.name) ? 0 : t.unread), 0);
  const looking = w => w && desk().wm.active === w && !w.min && !document.hidden && desk().up && w.atEnd?.() !== false;
  function seen(t) { if (!t.unread) return; t.unread = 0; desk().wm.get('im:' + low(t.name))?.badge(0); noted(); ctx.redraw(); }
  async function askIm() { const list = h('datalist', { id: 'ld-people' }, ctx.others().map(w => h('option', { value: w.name }))), i = h('input', { list: 'ld-people', autofocus: true, maxlength: 40, autocomplete: 'off' }), v = await dialog('Send an instant message', h('div', {}, h('label', { class: 'field' }, h('span', {}, 'To'), i, h('small', {}, ctx.others().length ? 'They have to be online.' : 'Nobody else is online just now.')), list), [['Write it', 'yes'], ['Cancel', '']]); if (v === 'yes' && i.value.trim()) im(i.value.trim()); }
  // Sending. What could not be sent stays in the conversation, with a way to try again, whatever has been typed since. Nothing is sent again by itself.
  async function deliver(t, text) {
    const w = () => desk()?.wm.get('im:' + low(t.name)); try { await call('chat.whisper', { to: t.name, text }); play('sent'); }
    catch (e) { t.log.push({ note: e.unsure ? 'The connection was lost while this was being sent. It may have arrived.' : `This was not sent. ${e.message}`, failed: true, unsure: !!e.unsure, text, at: Date.now() }); w()?.draw(true); if (!w() && desk()) toast(`Your message to ${t.name} was not sent.`, 'bad', ['See it', () => im(t.name)]); }
  }
  async function resend(t, m) { if (m.unsure && !await confirmBox('Send it again?', `${t.name} may have it already.`, 'Send again')) return; if (!t.log.includes(m)) return; t.log.splice(t.log.indexOf(m), 1); desk()?.wm.get('im:' + low(t.name))?.draw(); await deliver(t, m.text); }
  const copy = text => navigator.clipboard?.writeText(text).then(() => toast('Copied.'), () => toast('Your browser did not allow copying. Select the words instead.', 'bad')), mailTo = (n, text) => ctx.write({ to: n, body: text || '' }), sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
  function im(name, softly) {
    if (same(name, me())) return toast('That is you.'); name = ctx.whereIs(name)?.name || desk().friends.find(f => same(f, name)) || name; const t = talk(name);
    return desk().wm.open('im:' + low(name), { kind: 'im', title: `Message with ${name}`, icon: 'im', w: 380, h: 330, cls: 'ld-im', build: w => {
      const log = h('ol', { class: 'ld-log', 'aria-live': 'polite', 'aria-label': `What you and ${name} said`, tabindex: 0 }), box = h('textarea', { rows: 3, maxlength: 1000, 'aria-label': `Message to ${name}`, placeholder: 'Type here. Enter sends.', oninput: () => { t.draft = box.value; w.state(); } }), hush = btn('Mute', () => mute(name, !muted(name))), say = h('p', { class: 'ld-state', hidden: true }), jump = h('button', { class: 'btn ld-jump', type: 'button', hidden: true, onclick: () => { end(); log.focus({ preventScroll: true }); } }); box.value = t.draft || '';
      const send = async () => { const text = box.value.trim(); if (!text) return; box.value = t.draft = ''; w.state(); end(); await deliver(t, text); };
      // The newest message is in view. While somebody reads further up, the list stays where it is, and what comes is counted.
      const low_ = () => log.scrollHeight - log.scrollTop - log.clientHeight < 40, end = () => { log.scrollTop = log.scrollHeight; look_(); }, look_ = () => { jump.hidden = low_(); jump.textContent = t.unread ? `${plural(t.unread, 'new message')} below` : 'Jump to the latest'; if (looking(w)) seen(t); }; w.atEnd = low_; log.addEventListener('scroll', () => look_()); w.onsize = () => { if (jump.hidden) end(); };
      box.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } }); w.first = () => box; let mark = null; // where the unread ones began, so the line stays while they are read
      w.fresh = n => { mark ??= n; }; w.state = () => { const at = ctx.whereIs(name), s = at && moodText(at), text = box.value.trim(); say.replaceChildren(...(!at ? [`${name} is not online, and gets no messages until they are. `, has('mail') ? h('button', { class: 'link', type: 'button', onclick: () => mailTo(name, box.value.trim()) }, text ? 'Put this in a letter' : 'Write mail') : null].filter(Boolean) : s ? [`${name}: ${s}`] : [])); say.hidden = !say.childNodes.length; hush.textContent = muted(name) ? 'Unmute' : 'Mute'; };
      const lost = m => h('li', { class: 'ld-lost' }, h('p', {}, m.text), h('p', { class: 'bad' }, m.note), h('div', { class: 'ld-foot' }, btn(m.unsure ? 'Send again' : 'Try again', () => resend(t, m)), btn('Copy', () => copy(m.text)), has('mail') && btn('Put in a letter', () => mailTo(name, m.text)), btn('Forget it', () => { t.log.splice(t.log.indexOf(m), 1); w.draw(); })));
      w.draw = toEnd => { const times = ctx.look().times, stay = !toEnd && log.isConnected && log.childElementCount && !low_() ? log.scrollTop : null; let day = null; log.replaceChildren(...t.log.flatMap((m, i) => { const turn = m.at && day !== null && !sameDay(day, m.at); if (m.at) day = m.at; return [turn ? h('li', { class: 'note ld-date' }, new Date(m.at).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })) : null, i === mark ? h('li', { class: 'note new' }, 'New') : null, m.failed ? lost(m) : m.note ? h('li', { class: 'note' + (m.bad ? ' bad' : '') }, m.note) : h('li', { class: m.from === me() ? 'mine' : '', title: new Date(m.at).toLocaleString() }, times ? h('small', {}, clock(m.at)) : null, h('b', {}, m.from + ':'), ' ', inline(m.text))]; }).filter(Boolean)); if (stay === null) log.scrollTop = log.scrollHeight; else log.scrollTop = stay; look_(); w.state(); };
      w.trim = () => { if (mark) mark--; }; w.onraise = () => setTimeout(() => looking(w) && seen(t)); w.onblur = () => { mark = null; }; w.unfinished = () => false; // closing keeps what is in the box, for as long as this visit lasts
      if (t.unread) { let k = t.unread; mark = t.log.findLastIndex(m => !m.note && !same(m.from, me()) && !--k); if (mark < 0) mark = null; }
      w.body.append(...[say, h('div', { class: 'ld-logbox' }, log, jump), box, h('div', { class: 'ld-foot' }, btn('Send', send, 'primary'), btn('Info', () => ctx.info(name)), has('mail') && btn('Write mail', () => mailTo(name)), hush, !guest() && !isFriend(name) && btn('Add friend', async e => { const b = e.target; await addFriend(name); if (isFriend(name)) b.remove(); }))].filter(Boolean)); w.draw(true); w.badge(t.unread);
    } }, softly);
  }
  // Words that have not been sent: in a box, or in a message that failed.
  const unsaid = () => [...talks.values()].filter(t => t.draft?.trim() || t.log.some(m => m.failed)).map(t => t.name);
  function got(from, m) {
    const mine = same(m.from, me()), other = mine ? m.to : from, t = talk(other); let w = desk().wm.get('im:' + low(other)); const saw = !mine && looking(w); t.log.push(m); t.at = m.at || Date.now(); if (t.log.length > 300) { t.log.shift(); w?.trim(); }
    if (mine) { w?.draw(); return listed(); } const still = muted(other), soft = still || quiet(), l = ctx.look(); t.told = false;
    if (!saw) { if (!t.unread) w?.fresh(t.log.length - 1); t.unread++; }
    if (ctx.compact()) { if (!soft && !saw && desk().wm.active !== w) toast(l.hide ? `There is a message from ${other}.` : `${other}: ${m.text}`, 'loud', ['Read', () => im(other)]); } else if (!w && !soft && l.popup && !l.hide) { const many = desk().wm.all().filter(x => x.kind === 'im').length; w = im(other, true); if (many > 8) desk().wm.minimize(w); }
    else if (!soft && !w) toast(l.hide ? `There is a message from ${other}.` : `Message from ${other}: ${m.text}`, 'loud', ['Read', () => im(other)]);
    if (w) { w.draw(); w.badge(t.unread); if (t.unread && !soft) w.nudge(); } if (!soft) play('message', state.me.settings.sounds ? 450 : 0); noted(); ctx.redraw();
  }
  const listed = () => desk().wm.get('talks')?.draw();
  // Every conversation of this visit, newest first.
  function talksBox() {
    if (!talks.size) return askIm();
    desk().wm.open('talks', { title: 'Messages', icon: 'im', w: 360, h: 300, cls: 'ld-talks', build: w => { const list = h('div', { class: 'ld-list' });
      w.draw = () => { const held = list.contains(document.activeElement) && document.activeElement.dataset.name; list.replaceChildren(...[...talks.values()].filter(t => t.log.length).sort((a, b) => b.at - a.at).map(t => { const m = t.log.findLast(x => !x.note), hide = ctx.look().hide; return h('button', { class: 'ld-row ld-talk', type: 'button', 'data-name': t.name, onclick: () => im(t.name), oncontextmenu: e => { e.preventDefault(); e.stopPropagation(); menuFor(t.name, e.clientX, e.clientY, e.currentTarget); } }, h('i', { class: isOn(t.name) ? 'dot on' : 'dot' }), h('span', {}, h('b', {}, t.name), muted(t.name) ? ' (muted)' : '', h('small', {}, !m ? '' : hide ? 'Message hidden' : (same(m.from, me()) ? 'You: ' : '') + m.text)), m ? h('small', {}, clock(m.at)) : null, badge(t.unread, muted(t.name))); })); if (held) list.querySelector(`[data-name="${CSS.escape(held)}"]`)?.focus({ preventScroll: true }); };
      w.body.append(list, h('div', { class: 'ld-foot' }, btn('New message', askIm), btn('Mark all as read', () => { for (const t of talks.values()) seen(t); }))); w.draw(); } });
  }

  /* ---------- notices ---------- */
  // What happened, for as long as this page is open. Messages are one line for each person, and go when they are read.
  const notes = []; let fresh = 0, noteB = null;
  const waiting = () => [...talks.values()].filter(t => t.unread && !muted(t.name) && !t.told), count = () => fresh + waiting().reduce((n, t) => n + t.unread, 0);
  function noted() { if (noteB) { const n = count(), i = noteB.querySelector('.ld-n'); i.textContent = few(n); i.hidden = !n; noteB.setAttribute('aria-label', n ? `Notices, ${n} new` : 'Notices'); } desk()?.wm.get('notes')?.draw(); listed(); }
  function note(text, action, pic = 'notices') { notes.unshift({ text, action, pic, at: Date.now() }); if (notes.length > 50) notes.pop(); if (!looking(desk().wm.get('notes'))) fresh++; noted(); }
  function notesBox() {
    fresh = 0; desk().wm.open('notes', { title: 'Notices', icon: 'notices', w: 360, h: 300, cls: 'ld-notes', build: w => { const list = h('ul', { class: 'ld-list' });
      w.draw = () => { const wait = waiting(), line = (pic, text, at, go, off, read) => h('li', {}, h('button', { class: 'ld-row ld-talk', type: 'button', disabled: !go, onclick: go }, icon(pic, .67), h('span', { title: text }, text), h('small', {}, clock(at))), read ? btn('Mark as read', read) : null, h('button', { class: 'ld-tb shut', type: 'button', 'aria-label': `Clear: ${text}`, title: 'Clear this notice', onclick: off }, h('i'))); list.replaceChildren(...wait.map(t => line('im', `${plural(t.unread, 'message')} from ${t.name}`, t.at, () => im(t.name), () => { t.told = true; noted(); }, () => seen(t))), ...notes.map(n => line(n.pic, n.text, n.at, n.action?.[1], () => { notes.splice(notes.indexOf(n), 1); noted(); })), ...(wait.length + notes.length ? [] : [h('li', { class: 'quiet' }, 'Nothing new. Replies, mail and messages show here.')])); };
      w.onraise = () => { if (fresh) { fresh = 0; setTimeout(noted); } }; w.body.append(list, h('div', { class: 'ld-foot' }, btn('Clear all', () => { notes.length = 0; fresh = 0; for (const t of waiting()) t.told = true; noted(); }), quiet() ? h('p', { class: 'quiet' }, 'Do not disturb is on.') : null)); w.draw(); } }); noted();
  }

  /* ---------- what the board tells ---------- */
  let known = new Set(), settling = 0;
  function start() {
    known = new Set(state.who.map(w => low(w.name)));
    porter.knock = d => {
      if (d.from) return true; note(d.text, d.action, d.what ? 'calendar' : /^Mail from /.test(d.text) ? 'mail' : /replied in /.test(d.text) ? 'forums' : 'notices'); if (d.what !== 'remind' || quiet()) return false;
      // A reminder stays until somebody has seen it, and takes the keyboard from nobody.
      const r = document.querySelector('.ld-area').getBoundingClientRect(), area = { w: r.width, h: r.height }, z = ctx.look().text, open = document.querySelectorAll('.ld-remind').length % 6;
      desk().wm.open('remind:' + d.text, { kind: 'remind', keep: false, over: true, title: 'Reminder', icon: 'calendar', w: 340, h: 150, x: Math.max(0, area.w - 340 * z - 16), y: Math.max(0, area.h - (250 + 34 * open) * z), cls: 'ld-remind', build: w => { w.body.append(h('div', { class: 'ld-foot' }, icon('calendar', 1.5), h('p', {}, h('b', {}, d.text))), h('div', { class: 'ld-foot' }, d.action && btn(d.action[0], () => { w.close(); d.action[1](); }, 'primary'), btn('Close', () => w.close()))); } }, true); play('welcome'); return true;
    }; // messages are told by got()
    porter.ping = d => d.from && muted(d.from) ? false : d.from && ctx.look().hide ? { body: '' } : null;
    const back = () => { const w = desk()?.wm.active; if (w?.kind === 'im' && looking(w)) w.onraise(); }; document.addEventListener('visibilitychange', back);
    return [() => { porter.knock = porter.ping = null; document.removeEventListener('visibilitychange', back); for (const t of goneSoon.values()) clearTimeout(t); goneSoon.clear(); }, on('mood', () => { ctx.redraw(); desk().wm.get('notes')?.draw(); }),
      on('chat', d => { if (d.kind === 'whisper') got(d.from, d); }), on('page', d => got(d.from, { from: d.from, to: me(), text: d.text, at: d.at })),
      on('who', l => { if (Date.now() > settling) known = new Set(l.map(x => low(x.name))); }), on('hello', () => { settling = Date.now() + 20000; }),
      on('presence', ({ name, on: here }) => { if (same(name, me())) return;
        // After this connection was lost, or the board started again, the ones who were here before are only coming back.
        if (here && Date.now() < settling && known.has(low(name))) { clearTimeout(goneSoon.get(name)); goneSoon.delete(name); return ctx.redraw(); }
        // Somebody whose connection drops for a moment has neither left nor come.
        if (here && goneSoon.has(name)) { clearTimeout(goneSoon.get(name)); goneSoon.delete(name); return; } if (!here) { clearTimeout(goneSoon.get(name)); goneSoon.set(name, setTimeout(() => { goneSoon.delete(name); if (desk()?.up) moved(name, false); }, 6000)); return; } moved(name, true); })];
  }
  function moved(name, here) {
    const w = desk().wm.get('im:' + low(name)); if (w) { talk(name).log.push({ note: `${name} has signed ${here ? 'on' : 'off'}.` }); w.draw(); } const f = about(name); if (!f) return;
    const say = here ? 'opened' : 'closed'; lately.set(f.name, say); if (!quiet()) play(here ? 'arrive' : 'leave'); setTimeout(ctx.redraw, 60); setTimeout(() => { if (lately.get(f.name) === say) { lately.delete(f.name); ctx.redraw(); } }, 9000);
    if (here && f.watch) { const go = has('chat') ? ['Message', () => im(f.name)] : undefined; note(`${f.name} signed on.`, go, 'friends'); if (!quiet()) toast(`${f.name} has signed on.`, 'loud', go); }
  }
  return { float: (side = '') => ctx.dock(side), unsaid, friendsBox, im, askIm, talksBox, notesBox, unread, start, mute, noteButton: () => (noteB = h('button', { class: 'ld-chip ld-bare ld-noteb', type: 'button', onclick: notesBox }, icon('notices', .67), h('span', {}, 'Notices'), badge(0))), refresh() { for (const w of desk().wm.all()) if (w.kind === 'im') w.state?.(); listed(); noted(); } };
}
