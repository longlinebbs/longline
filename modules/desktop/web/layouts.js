// Layouts: which windows are open and where, under a name. Only places on the board are kept, never what is written in a window.
import { h, confirmBox, dialog, plural, promptBox, toast } from '/ui.js';
import { icon } from './icons.js';

const low = s => String(s).toLowerCase(), btn = (label, fn, cls = '') => h('button', { class: 'btn ' + cls, type: 'button', onclick: fn }, label), and = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`;
const PLACE = { welcome: 'home', friends: 'friends', chat: 'chat', mail: 'mail', control: 'control', keywords: 'keywords', help: 'help', notepad: 'notepad', menu: 'menu' }, DEEP = ['forums', 'thread', 'lib', 'registry', 'page', 'calendar', 'videos', 'video', 'music', 'song', 'art'];
// What a page can be opened at again. A door would start by itself, so it is left out, and so is anything half done.
const safe = r => r[0] === 'door' ? '' : r[0] === 'module' ? `module/${r[1]}` : DEEP.includes(r[0]) && !r.some(x => /^(new|edit)$/.test(x)) ? r.map(encodeURIComponent).join('/') : r[0];
const typed = new WeakSet(); // the boxes somebody has written in

// ctx: desk(), go(to), keep(part, value), pref, there(to), keyOf(to), nameOf(to), games() address of the games menu or '', has, guest(), dock(side)
export function layouts(ctx) {
  const wm = () => ctx.desk().wm, mine = () => ctx.desk().mine.layouts || [];
  const addressOf = w => PLACE[w.key] || (w.key.startsWith('menu:') ? 'menu/' + w.key.slice(5) : w.page ? safe(w.at) : '');
  const now = () => wm().shape().map(({ key, win, ...g }) => ({ to: addressOf(win), ...g })).filter(x => x.to).map(x => ({ ...x, to: '#/' + x.to }));
  function usual() {
    const g = ctx.games(), whole = { y: 0, h: 1 }, chat = ctx.has('chat'); return [
      chat && !ctx.guest() && { name: 'Social', wins: [{ to: '#/friends', ...whole, x: .74, w: .26 }, { to: '#/chat', ...whole, x: 0, w: .74 }] },
      ctx.has('forums') && ctx.has('mail') && { name: 'Reading', wins: [{ to: '#/mail', x: .3, y: .05, w: .6, h: .8, snap: 'right' }, { to: '#/forums', x: .05, y: .05, w: .6, h: .8, snap: 'left' }] },
      g && chat && { name: 'Gaming', wins: [{ to: '#/chat', ...whole, x: .56, w: .44 }, { to: g, ...whole, x: 0, w: .56 }] }].filter(Boolean).filter(l => !mine().some(m => low(m.name) === low(l.name)));
  }
  const all = () => [...usual(), ...mine()], find = n => all().find(l => low(l.name) === low(n));

  /* ---------- windows with something unfinished ---------- */
  const heard = e => { if (e.target.matches?.('textarea, input:not([type]), input[type=text]')) typed.add(e.target); };
  const half = w => w.unsent ? w.unsent() || w.busy?.() : w.unfinished ? w.unfinished() : !['mail', 'notepad'].includes(w.key) && [...w.body.querySelectorAll('textarea, input')].some(x => typed.has(x) && x.value.trim());
  // Asks before windows with something unfinished in them go. Answers with the windows that may, or null to leave everything as it is.
  async function letGo(list, title, easy) {
    const l = list.filter(half); if (!l.length) return list; const v = easy && l.every(w => w.unsent) ? 'go' : await dialog(title, h('div', {}, h('p', {}, l.length > 1 ? 'These are not finished:' : 'This is not finished:'), h('ul', { class: 'ld-drafts' }, l.map(w => h('li', {}, w.title))), h('p', {}, l.every(w => w.unsent) ? 'A letter goes to Drafts when it closes.' : 'What is written in a window is lost when it closes. A letter goes to Drafts.')), [[l.length > 1 ? 'Leave those open' : 'Leave it open', 'stay'], [l.length > 1 ? 'Close them' : 'Close it', 'go', 'danger'], ['Cancel', '']]);
    if (v === 'stay') return list.filter(w => !l.includes(w)); if (v !== 'go') return null;
    for (const w of l) if (w.unsent) { if (w.busy?.()) { toast('Wait for the files to finish uploading.'); return null; } if (!await w.keep()) { toast(`The board could not keep “${w.title}” in Drafts, so nothing was closed.`, 'bad'); return null; } } return list;
  }
  async function closeAll() { const l = await letGo(wm().all(), 'Close every window?', true); if (l) for (const w of l) w.close(true); }

  /* ---------- opening one ---------- */
  let turn = 0; async function lay(wins) {
    const mineTurn = ++turn, l = wins.filter(x => ctx.there(x.to)), gone = wins.filter(x => !l.includes(x)), at = new Map(l.map(x => [ctx.keyOf(x.to), x])), same = (w, x) => !w.page || '#/' + safe(w.at) === x.to, out = wm().all().filter(w => !at.has(w.key) || !same(w, at.get(w.key))), go = await letGo(out, 'Open the layout?'); if (!go) return false;
    for (const w of go) if (!at.has(w.key)) w.close(true); for (const w of out) if (!go.includes(w) && !at.has(w.key)) wm().minimize(w);
    for (const [key, x] of at) { const was = wm().get(key); if (!was || go.includes(was)) await ctx.go(x.to); if (!ctx.desk() || mineTurn !== turn) return false; const w = wm().get(key); if (!w) continue; if (key === 'friends' && (x.dock || w.dock)) ctx.dock(x.dock || ''); if (!w.dock) wm().place(w, { ...x, min: false }); wm().focus(w, false); }
    for (const [key, x] of at) if (x.min) { const w = wm().get(key); if (w) wm().minimize(w); } const last = [...at].filter(([, x]) => !x.min).at(-1), w = last && wm().get(last[0]); if (w) wm().focus(w);
    if (gone.length) toast(`${and([...new Set(gone.map(x => ctx.nameOf(x.to)))])} ${gone.length > 1 ? 'are' : 'is'} not here now. The rest is open.`); return true;
  }
  const open = async l => { if (await lay(l.wins)) ctx.pref.set('layout', l.name); };

  /* ---------- keeping one ---------- */
  const put = async (name, wins, was = name) => { const l = mine(), i = l.findIndex(x => low(x.name) === low(was)), it = { name, wins }; if (!await ctx.keep('layouts', i < 0 ? [...l, it] : l.with(i, it))) return false; ctx.pref.set('layout', name); wm().get('layouts')?.draw(); return true; };
  async function save() {
    const wins = now(); if (!wins.length) return toast('Open the windows you want first. Letters, messages and doors are not part of a layout.'); const at = ctx.pref.get('layout') || '', name = (await promptBox('Save these windows as a layout', 'Name', mine().some(l => l.name === at) ? at : '', 'Save'))?.trim().slice(0, 40); if (!name) return;
    if (mine().some(l => low(l.name) === low(name)) && !await confirmBox(`Replace the layout ${name}?`, 'It will have the windows that are open now.', 'Replace')) return; if (await put(name, wins)) toast(`${name} is saved. It is under Layouts.`);
  }
  async function rename(l) { const n = (await promptBox('Rename the layout', 'Name', l.name, 'Rename'))?.trim().slice(0, 40); if (!n || n === l.name) return; if (low(n) !== low(l.name) && mine().some(x => low(x.name) === low(n))) return toast(`There is a layout called ${n} already.`, 'bad'); await put(n, l.wins, l.name); }
  async function drop(l) { if (await confirmBox(`Remove the layout ${l.name}?`, 'The windows and what is in them stay as they are.', 'Remove') && await ctx.keep('layouts', mine().filter(x => x !== l))) wm().get('layouts')?.draw(); }
  function box() {
    wm().open('layouts', { title: 'Layouts', icon: 'desktop', w: 560, h: 380, cls: 'ld-layouts', build: w => { const list = h('ul', { class: 'ld-list' }), what = l => and([...new Set(l.wins.map(x => ctx.nameOf(x.to)))]);
      const row = (l, own) => h('li', {}, h('span', {}, h('b', {}, l.name), h('small', {}, what(l))), btn('Open', () => open(l), 'primary'), own && btn('Rename', () => rename(l)), own && btn('Remove', () => drop(l)));
      w.draw = () => list.replaceChildren(...usual().map(l => row(l, false)), ...mine().map(l => row(l, true))); w.body.append(h('p', {}, 'A layout opens a set of windows, each in its place. It fits itself to the screen you are at.'), list, h('div', { class: 'ld-foot' }, btn('Save the windows that are open', save))); w.draw(); } });
  }
  // What was open when the member left, kept in this browser. A small screen has nothing to say about it.
  const leaving = () => { const d = ctx.desk(); if (d?.settled && !d.wm.compact) ctx.pref.set('last', JSON.stringify(now())); if (d) d.settled = false; };
  // Opens what the member wants at the start. False when that is the usual Welcome and Friends.
  async function begin() { const v = ctx.pref.get('opens') || ''; if (!v) return false; let wins = null; try { wins = v === 'last' ? JSON.parse(ctx.pref.get('last') || 'null') : find(v.slice(2))?.wins; } catch { /* not readable */ } if (!wins?.length) return false; await lay(wins); return true; }
  const menu = () => [...usual().map(l => [l.name, () => open(l)]), ...(mine().length ? [null, ...mine().map(l => [l.name, () => open(l)])] : []), null, ['Save these windows', save], ['All layouts', box]];
  return { menu, box, save, open, closeAll, heard, leaving, begin, names: () => all().map(l => l.name), said: n => plural(n, 'window') };
}
