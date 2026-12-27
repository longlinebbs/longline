// The Notepad and the sticky notes. They are the same notes: what is typed in one shows in the other. The board keeps them, and only for whoever wrote them.
import { h, act, clock, confirmBox, dialog, toast } from '/ui.js';
import { call } from '/app.js';
import { icon } from './icons.js';

const COLORS = { yellow: 'Yellow', green: 'Green', blue: 'Blue', pink: 'Pink' }, btn = (label, fn, cls = '') => h('button', { class: 'btn ' + cls, type: 'button', onclick: fn }, label);
const titleOf = n => n.body.trim().split('\n')[0].slice(0, 60) || 'Empty note';

// ctx: desk(), pref, look(), pop(items, x, y, from), guest(), room() the part of the screen where notes may be
export function notebook(ctx) {
  let notes = null; const layer = h('div', { class: 'ld-notes-on' }), ears = new Set(), live = () => !!ctx.desk();
  const changed = (n, from) => { for (const f of ears) f(n, from); };
  const load = async () => { const l = await call('desktop.notes'); const was = new Map((notes || []).map(n => [n.id, n])); notes = l.map(n => { const o = was.get(n.id); if (!o) return n; if (!o.dirty) Object.assign(o, n); return o; }); for (const o of was.values()) if (!o.id || o.dirty && !notes.includes(o)) notes.unshift(o); draw(); return notes; };
  const ready = async () => notes || load();

  /* ---------- keeping them ---------- */
  function touch(n, from) { n.dirty = true; n.state = ''; changed(n, from); clearTimeout(n.timer); n.timer = setTimeout(() => save(n), 700); }
  async function save(n) {
    clearTimeout(n.timer); while (n.running) await n.running; if (!n.dirty || n.gone) return true; if (!n.id && !n.body.trim()) { n.dirty = false; return true; }
    n.running = (async () => { n.dirty = false; n.state = 'saving'; changed(n, 'state'); const sent = n.body; try { const r = await call('desktop.note.save', n.id ? { id: n.id, at: n.at, body: sent } : { body: sent, color: n.color, pin: n.pin, shut: n.shut }); if (r.clash) { n.state = 'clash'; n.dirty = true; settle(n, r.clash); return false; } n.id = r.note.id; n.at = r.note.at; looks(n, r.note); if (!n.dirty) n.state = 'saved'; return true; } catch (e) { n.dirty = true; n.state = 'failed'; n.why = e.message; return false; } finally { changed(n, 'state'); } })();
    try { return await n.running; } finally { n.running = null; }
  }
  // How a note looks may have been changed in another window. A change that is on its way from this one comes first.
  function looks(n, m) { if (n.setting || ['color', 'pin', 'shut'].every(k => n[k] === m[k])) return; for (const k of ['color', 'pin', 'shut']) n[k] = m[k]; changed(n, 'look'); if (!layer.contains(document.activeElement)) draw(); }
  // Somebody, this member most likely, changed the same note in another window. Neither is thrown away without asking.
  async function settle(n, other) {
    if (n.asking) return; n.asking = true; const v = await dialog('This note was changed somewhere else', h('div', { class: 'ld-clash' }, h('p', {}, 'In another window or on another computer. The other one says:'), h('pre', {}, other.body.slice(0, 600) || '(nothing)')), [['Keep both', 'both'], ['Use the other one', 'other'], ['Use this one', 'mine']]); n.asking = false; if (!live()) return;
    if (v === 'mine') { n.at = other.at; return save(n); } if (v === 'other') { Object.assign(n, other, { dirty: false, state: 'saved' }); return changed(n, 'load'); }
    const copy = { id: 0, body: n.body, color: n.color, pin: false, shut: false, at: 0, dirty: true, state: '' }; Object.assign(n, other, { dirty: false, state: 'saved' }); notes.unshift(copy); await save(copy); changed(n, 'load'); draw(); toast('Both are in the Notepad.');
  }
  // Color, sticking and folding go at once, and by themselves, so that they never bring back older words.
  async function set(n, a) { const was = {}; for (const k of Object.keys(a)) { was[k] = n[k]; n[k] = a[k]; } if (!n.id) { n.dirty = true; if (n.body.trim()) await save(n); } else { n.setting = (n.setting || 0) + 1; const r = await act(() => call('desktop.note.save', { id: n.id, ...a })); n.setting--; if (!r) Object.assign(n, was); else looks(n, r.note); } changed(n, 'load'); draw(); }
  async function drop(n) { if (n.body.trim() && !await confirmBox('Delete this note?', 'This cannot be undone.', 'Delete')) return false; n.gone = true; clearTimeout(n.timer); while (n.running) await n.running; if (n.id && !await act(() => call('desktop.note.drop', { id: n.id }))) { n.gone = false; return false; } notes = notes.filter(x => x !== n); draw(); changed(n, 'gone'); return true; }
  const fresh = pin => { const n = { id: 0, body: '', color: 'yellow', pin: !!pin, shut: false, at: 0, dirty: false, state: '' }; notes.unshift(n); return n; };
  const says = n => n.state === 'saving' ? ['Saving…'] : n.state === 'saved' ? [`Saved at ${clock(n.at)}`] : n.state === 'failed' ? [`Not saved. ${n.why} `, h('button', { class: 'link', type: 'button', onclick: () => save(n) }, 'Try again')] : n.state === 'clash' ? ['Changed somewhere else.'] : n.dirty ? ['…'] : n.id ? [`Saved at ${clock(n.at)}`] : [];

  /* ---------- on the desktop ---------- */
  const places = () => { try { return JSON.parse(ctx.pref.get('stickies')) || {}; } catch { return {}; } }, hidden = () => ctx.pref.get('stickiesoff') === '1';
  const put = (el, p) => { const r = ctx.room(), z = ctx.look().text, w = 190 * z; const x = Math.max(0, Math.min(p.x, r.w - w)), y = Math.max(0, Math.min(p.y, r.h - 34 * z)); el.style.left = x / z + 'px'; el.style.top = y / z + 'px'; return { x, y }; };
  function sticky(n, i) {
    const r = ctx.room(), start = places()[n.id] || { x: r.w - 480 - (i % 3) * 24, y: 300 + (i % 6) * 46 }; let at = start;
    const keep = () => { if (n.id) ctx.pref.set('stickies', JSON.stringify({ ...places(), [n.id]: at })); }, box = h('textarea', { rows: 5, maxlength: 20000, 'aria-label': 'Note', spellcheck: 'true', oninput: () => { n.body = box.value; name.textContent = titleOf(n); touch(n, el); } }), state = h('p', { class: 'ld-stick-state', role: 'status', hidden: true }), name = h('b', {}, titleOf(n)); box.value = n.body;
    const more = e => { const b = e.currentTarget.getBoundingClientRect?.() || { left: e.clientX, bottom: e.clientY }; ctx.pop([['Open in the Notepad', () => pad(n)], null, ...Object.entries(COLORS).filter(([k]) => k !== n.color).map(([k, t]) => [`Make it ${t.toLowerCase()}`, () => set(n, { color: k })]), null, ['Take off the desktop', () => set(n, { pin: false })], ['Hide all notes', () => hide(true)], ['Delete', () => drop(n)]], e.type === 'contextmenu' ? e.clientX : b.left, e.type === 'contextmenu' ? e.clientY : b.bottom, grip); };
    const fold = h('button', { class: 'ld-stick-b', type: 'button', 'aria-label': n.shut ? 'Unfold' : 'Fold', title: n.shut ? 'Unfold' : 'Fold', 'aria-expanded': String(!n.shut), onclick: () => set(n, { shut: !n.shut }) }, n.shut ? '+' : '–'), dots = h('button', { class: 'ld-stick-b', type: 'button', 'aria-label': 'What to do with this note', 'aria-haspopup': 'menu', onclick: more }, '▾');
    const grip = h('div', { class: 'ld-stick-top', tabindex: 0, title: 'Drag to move. With the keyboard, the arrow keys.', onkeydown: e => { const d = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[e.key]; if (d && e.target === grip) { e.preventDefault(); at = put(el, { x: at.x + d[0], y: at.y + d[1] }); keep(); } } }, name, fold, dots);
    const el = h('section', { class: 'ld-stick ' + n.color + (n.shut ? ' shut' : ''), 'aria-label': 'A note on the desktop', oncontextmenu: e => { if (e.target === box) return e.stopPropagation(); e.preventDefault(); e.stopPropagation(); more(e); } }, grip, n.shut ? null : box, n.shut ? null : state);
    grip.addEventListener('pointerdown', e => { if (e.button || e.target.closest('button')) return; const x = e.clientX, y = e.clientY, from = at; grip.setPointerCapture(e.pointerId); el.style.zIndex = ++top; const go = m => { at = put(el, { x: from.x + m.clientX - x, y: from.y + m.clientY - y }); }, end = () => { grip.removeEventListener('pointermove', go); grip.removeEventListener('pointerup', end); grip.removeEventListener('pointercancel', end); keep(); }; grip.addEventListener('pointermove', go); grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end); });
    const hear = (m, from) => { if (m !== n) return; if (!el.isConnected) return ears.delete(hear); for (const c of Object.keys(COLORS)) el.classList.toggle(c, c === n.color); if (from !== el && from !== 'state' && box.value !== n.body) { box.value = n.body; name.textContent = titleOf(n); } const bad = n.state === 'failed' || n.state === 'clash'; state.hidden = !bad; if (bad) state.replaceChildren(...says(n)); if (n.id && !places()[n.id]) keep(); }; ears.add(hear);
    el.place = () => { at = put(el, at); }; at = put(el, start); return el;
  }
  // Drawn again only when a note comes, goes or changes its look, and never under somebody who is typing in one.
  function draw() { const held = layer.contains(document.activeElement) && document.activeElement.closest('.ld-stick')?.note; layer.hidden = hidden(); layer.replaceChildren(...(notes || []).filter(n => n.pin && !n.gone).map((n, i) => Object.assign(sticky(n, i), { note: n }))); if (held) [...layer.children].find(e => e.note === held)?.querySelector('.ld-stick-top').focus(); }
  let top = 0;
  const hide = on => { ctx.pref.set('stickiesoff', on ? '1' : '0'); draw(); if (on) toast('Notes are hidden. Right-click the desktop to show them.', '', ['Show them', () => hide(false)]); };
  async function stick() { if (ctx.guest()) return toast('Create an account to keep notes.'); await ready(); if (ctx.desk().wm.compact) return pad(fresh(false)); if (hidden()) hide(false); const n = fresh(true); draw(); layer.firstChild?.querySelector('textarea')?.focus(); return n; }

  /* ---------- the Notepad ---------- */
  async function pad(open) {
    if (ctx.guest()) return toast('Create an account to keep notes.'); const l = await act(ready); if (!l || !live()) return; const was = ctx.desk().wm.get('notepad'); if (was) { was.focus(); if (open) was.pick(open); return; }
    ctx.desk().wm.open('notepad', { title: 'Notepad', icon: 'notepad', w: 600, h: 400, cls: 'ld-pad', build: w => {
      let cur = open || notes[0] || null; const list = h('div', { class: 'ld-list' }), box = h('textarea', { class: 'ld-paper', maxlength: 20000, 'aria-label': 'Note', placeholder: 'Write something. It saves itself.', oninput: () => { if (!cur) { cur = fresh(); } cur.body = box.value; touch(cur, w); rows(); } }), state = h('p', { class: 'ld-saved', role: 'status' }), color = h('select', { 'aria-label': 'Color', onchange: () => cur && set(cur, { color: color.value }) }, Object.entries(COLORS).map(([k, t]) => h('option', { value: k }, t))), pinB = btn('', () => cur && cur.body.trim() && set(cur, { pin: !cur.pin })), del = btn('Delete', async () => { const n = cur; if (n && await drop(n)) { w.pick(notes[0] || null); } });
      const rows = () => list.replaceChildren(...notes.filter(n => !n.gone && (n.body.trim() || n === cur)).map(n => h('button', { class: 'ld-row ld-noterow' + (n === cur ? ' on' : ''), type: 'button', 'aria-pressed': String(n === cur), onclick: () => w.pick(n) }, h('i', { class: 'ld-swatch ' + n.color }), h('span', {}, titleOf(n), h('small', {}, n.at ? new Date(n.at).toLocaleDateString([], { month: 'short', day: 'numeric' }) : 'New', n.pin ? ', on the desktop' : ''))))), foot = () => { state.replaceChildren(...(cur ? says(cur) : [])); state.classList.toggle('ld-sorry', cur?.state === 'failed' || cur?.state === 'clash'); pinB.textContent = cur?.pin ? 'Take off the desktop' : 'Stick on the desktop'; pinB.disabled = del.disabled = !cur?.body.trim(); color.disabled = !cur; if (cur) color.value = cur.color; w.retitle(cur ? `Notepad: ${titleOf(cur)}` : 'Notepad'); };
      w.pick = n => { if (cur && cur !== n && cur.dirty) save(cur); cur = n; box.value = n?.body || ''; rows(); foot(); box.focus(); }; const hear = (n, from) => { if (from === 'gone' && n === cur) return w.pick(notes[0] || null); if (n === cur && from !== w && from !== 'state' && box.value !== n.body) box.value = n.body; rows(); foot(); }; ears.add(hear); w.onclose = () => { ears.delete(hear); if (cur?.dirty) save(cur); };
      w.body.append(list, box, h('div', { class: 'ld-foot' }, btn('New note', () => w.pick(notes.find(n => !n.id && !n.body) || fresh()), 'primary'), pinB, color, del, state)); w.first = () => box; box.value = cur?.body || ''; rows(); foot();
    } });
  }
  return { layer, pad, stick, hide, hidden, load: () => ctx.guest() ? null : load().catch(() => {}), fit: () => { for (const e of layer.children) e.place(); }, some: () => !!notes?.some(n => n.pin), dirty: () => (notes || []).filter(n => n.dirty && n.body.trim()), saveAll: async () => (await Promise.all((notes || []).filter(n => n.dirty).map(save))).every(Boolean) };
}
