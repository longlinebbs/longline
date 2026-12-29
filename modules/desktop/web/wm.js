// Windows: opening, moving, sizing, stacking and putting them away. On a small screen (`compact`) one fills the desktop at a time.
import { h } from '/ui.js';
import { icon } from './icons.js';

const picture = (name, scale) => name && typeof name === 'object' && name.image
  ? h('img', { class: 'ld-ico', src: name.image, alt: '', style: `width:${24 * scale}px;height:${24 * scale}px;object-fit:contain;image-rendering:auto` })
  : icon(name, scale);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), OVER = 1e6;

// `saved` keeps where windows were: get() and set(all). `also`: menu(w, x, y, from) shows what can be done to a window, changed() hears of every change.
export function windows(area, strip, saved, zoom = () => 1, dock_ = null, also = {}) {
  const places = () => saved.get() || {}, keepPlace = (k, v) => saved.set({ ...places(), [k]: v });
  const all = new Map(); let top = 1, step = 0, active = null, compact = false, atHome = false; const ghost = h('div', { class: 'ld-ghost', hidden: true }); area.append(ghost);
  const room = () => ({ w: area.clientWidth || innerWidth, h: area.clientHeight || innerHeight - 140 });
  const lay = w => { w.el.style.zIndex = w.z + (w.top ? OVER : 0); }, half = (side, r) => { const n = Math.floor(r.w / 2); return side === 'left' ? { left: '0px', width: n + 'px' } : { left: n + 'px', width: r.w - n + 'px' }; };
  // Where a window floats is kept in x, y, w and h, also while it fills the desktop, half of it, or a small screen, so it can always go back.
  const put = w => {
    if (w.dock || compact) { w.el.removeAttribute('style'); if (compact) lay(w); return; } const r = room(); lay(w);
    if (w.max) return void Object.assign(w.el.style, { left: '0px', top: '0px', width: r.w + 'px', height: r.h + 'px' }); if (w.snap) return void Object.assign(w.el.style, { top: '0px', height: r.h + 'px', ...half(w.snap, r) });
    const W = Math.min(w.w, r.w), H = Math.min(w.h, r.h); w.x = clamp(w.x, 60 - W, r.w - 60); w.y = clamp(w.y, 0, Math.max(0, r.h - 30)); Object.assign(w.el.style, { left: w.x + 'px', top: w.y + 'px', width: W + 'px', height: H + 'px' });
  };
  // A sheet lies over the window in use on a small screen and leaves it in view: Friends at the side, the open windows and reminders.
  const lies = w => w.sheet || w.card, zed = w => w.z + (w.top ? OVER : 0), loose = () => [...all.values()].filter(w => !w.min && !w.dock);
  const front = () => compact ? atHome ? null : [...all.values()].filter(w => !w.min && !lies(w)).sort((a, b) => b.z - a.z)[0] || null : loose().sort((a, b) => zed(b) - zed(a))[0] || [...all.values()].find(w => !w.min) || null;
  const mark = () => {
    reserve(); if (compact && !active) atHome = true; const below = compact && active && lies(active) ? front() : null;
    for (const w of all.values()) { w.el.classList.toggle('on', w === active); w.el.hidden = !!w.min; w.el.classList.toggle('under', compact && w !== active && w !== below && !w.card); }
    strip.replaceChildren(...[...all.values()].map(w => h('button', { class: 'ld-chip' + (w === active ? ' on' : '') + (w.wants ? ' wants' : ''), title: w.title, 'aria-pressed': String(w === active), onclick: () => w === active ? minimize(w) : focus(w) }, picture(w.icon, .67), h('span', {}, w.title), w.count ? h('i', { class: 'ld-n' }, w.count > 99 ? '99+' : w.count) : null))); also.changed?.({ app: compact && !!(below || active && !lies(active)), sheet: compact && !!active && !!lies(active) });
  };
  // A window kept at a side has the whole height there, and the others share what is left. On a narrow screen it floats until there is room again.
  let kept = ''; function reserve() { if (!dock_) return; const w = [...all.values()].find(x => x.dock && !x.min), now = w ? w.dock + zoom() : ''; if (now === kept) return; kept = now; const out = dock_.el.parentNode; out.classList.toggle('left', w?.dock === 'left'); out.classList.toggle('right', w?.dock === 'right'); setTimeout(() => dock_.moved()); }
  function dock(w, side) { if (!w || !dock_) return; w.held = side; const fits = !compact && dock_.el.parentNode.clientWidth >= 860 * zoom(); side = fits ? side : ''; if ((w.dock || '') === side) return; if (side) { setMax(w, false); w.snap = ''; w.top = false; } w.dock = side; w.el.classList.toggle('docked', !!side); (side ? dock_.el : area).append(w.el); put(w); mark(); if (!side) fit(w); }

  // Brings a window wholly into view, where it fits. Dragging one partly off the edge is allowed; being left there by a smaller screen is not.
  const fit = w => { if (!compact) { const r = room(); w.x = clamp(w.x, 0, Math.max(0, r.w - Math.min(w.w, r.w))); w.y = clamp(w.y, 0, Math.max(0, r.h - Math.min(w.h, r.h))); } put(w); };
  const setMax = (w, on) => { w.max = on; if (on) w.snap = ''; w.el.classList.toggle('max', on); const say = on ? 'Make smaller again' : 'Fill the desktop'; w.grow.title = say; w.grow.setAttribute('aria-label', say); };
  function raise(w) { const was = active; if (was && was !== w) was.onblur?.(); w.min = false; w.wants = false; w.z = ++top; lay(w); active = w; if (!lies(w)) atHome = false; mark(); w.onraise?.(); }
  // A window that comes back has the keyboard where it was. On a small screen it does not go into a box by itself, because that brings up the keys.
  const typing = e => e?.matches?.('input:not([type=checkbox], [type=radio]), textarea, select');
  function focus(w, inside = true) { raise(w); if (inside && !w.el.contains(document.activeElement)) { const was = w.last?.isConnected && !w.last.disabled && w.el.contains(w.last) ? w.last : null, to = was || w.first?.() || w.el.querySelector('[autofocus]') || w.el; (compact && typing(to) ? w.el : to).focus({ preventScroll: true }); if (!w.el.contains(document.activeElement)) w.el.focus({ preventScroll: true }); } w.onfocus?.(); return w; }
  const next = () => { active = front(); active ? focus(active) : mark(); };
  function minimize(w) { w.min = true; active === w ? next() : mark(); }
  function maximize(w) { if (w.dock || compact) return; setMax(w, !w.max); put(w); raise(w); }
  function snap(w, side) { if (!w || w.dock || compact) return; if (side) setMax(w, false); w.snap = side; side ? put(w) : fit(w); focus(w); w.onsize?.(); }
  function onTop(w, on) { if (!w || w.dock) return; w.top = on; w.el.classList.toggle('atop', on); lay(w); focus(w); }
  function close(w, sure) { if (!all.has(w.key)) return; if (!sure && w.leaving?.() === false) return; all.delete(w.key); w.onclose?.(); w.el.remove(); active === w ? next() : mark(); }

  // `quiet` opens a window under the one in use (with `over`, on top of it) without taking the keyboard away from whatever the member is typing in.
  function open(key, o, quiet) {
    const was = all.get(key); if (was) { quiet ? was !== active && (was.wants = true, mark()) : focus(was); return was; }
    const r = compact ? { w: 1280, h: 700 } : room(), saved_ = o.keep === false ? null : places()[o.kind || key], w = { key, def: { w: (o.w || 560) * zoom(), h: (o.h || 400) * zoom() }, title: o.title, icon: o.icon || key, w: clamp(saved_?.w || (o.w || 560) * zoom(), 220, r.w), h: clamp(saved_?.h || (o.h || 400) * zoom(), 140, r.h), z: ++top, min: false, max: false, snap: '', top: false, sheet: o.sheet || '', card: !!o.over };
    if (saved_ && (!o.kind || ![...all.values()].some(x => x.kind === o.kind))) { w.x = saved_.x; w.y = saved_.y; } else { step = (step + 1) % 7; w.x = o.x ?? clamp((r.w - w.w) / 2 - 70 + step * 24, 4, Math.max(4, r.w - w.w)); w.y = o.y ?? clamp(14 + step * 24, 4, Math.max(4, r.h - w.h)); } w.kind = o.kind;
    const pop = (x, y) => also.menu?.(w, x, y, w.pic); w.name = h('h2', {}, o.title); w.body = h('div', { class: 'ld-body ' + (o.cls || '') }); w.pic = h('button', { class: 'ld-pic', type: 'button', 'aria-label': 'What to do with this window', title: 'What to do with this window', 'aria-haspopup': 'menu', onclick: () => { const q = w.pic.getBoundingClientRect(); pop(q.left, q.bottom); } }, picture(w.icon, .67));
    const b = (cls, label, fn) => h('button', { class: 'ld-tb ' + cls, 'aria-label': label, title: label, onclick: e => { e.stopPropagation(); fn(); } }, h('i')); w.grow = b('grow', 'Fill the desktop', () => maximize(w));
    w.back = b('back', 'Back', () => w.onback?.()); w.back.hidden = true; w.pin = b('pin', 'Add to the desktop', () => w.onpin?.()); w.pin.hidden = true; w.dockB = b('side', 'Keep at the side', () => { const r = w.dockB.getBoundingClientRect(); w.ondock?.(r.left, r.bottom, w.dockB); }); w.dockB.hidden = true; w.badge = n => { if ((w.count || 0) === n) return; w.count = n; mark(); };
    w.bar = h('header', { class: 'ld-title', ondblclick: e => { if (!e.target.closest('button')) maximize(w); }, oncontextmenu: e => { if (compact) return; e.preventDefault(); e.stopPropagation(); pop(e.clientX, e.clientY); } }, w.pic, w.back, w.name, w.pin, w.dockB, b('min', 'Put away', () => minimize(w)), w.grow, b('shut', 'Close', () => close(w)));
    w.el = h('section', { class: 'ld-win' + (w.sheet ? ' sheet ' + w.sheet : '') + (w.card ? ' card' : ''), role: 'group', 'aria-label': o.title, tabindex: -1 }, w.bar, w.body, ...['e', 's', 'se', 'w', 'sw'].map(d => h('span', { class: 'ld-size ' + d, 'data-d': d })));
    w.el.addEventListener('pointerdown', () => { if (active !== w) raise(w); }, true); w.el.addEventListener('focusin', e => { if (w.body.contains(e.target)) w.last = e.target; if (active !== w && !w.min) raise(w); });
    const moved = () => { if (!w.max && !w.snap && o.keep !== false) keepPlace(o.kind || key, { x: w.x, y: w.y, w: w.w, h: w.h }); };
    const drag = (el, begin, title) => el.addEventListener('pointerdown', e => {
      if (e.button || w.max || w.dock || compact || e.target.closest('button')) return; e.preventDefault(); const x = e.clientX, y = e.clientY, d = el.dataset.d, box = area.getBoundingClientRect(); let from = { x: w.x, y: w.y, w: w.w, h: w.h }, to = '', off = false; el.setPointerCapture(e.pointerId);
      const free = () => { if (!w.snap) return; const r = w.el.getBoundingClientRect(); if (title) { w.x = x - box.left - Math.min(w.w - 60, Math.max(40, (x - r.left) / r.width * w.w)); w.y = 0; } else { w.x = r.left - box.left; w.y = r.top - box.top; w.w = r.width; w.h = r.height; } w.snap = ''; from = { x: w.x, y: w.y, w: w.w, h: w.h }; };
      const go = m => { if (!off && Math.hypot(m.clientX - x, m.clientY - y) < 4) return; if (!off) { off = true; free(); } begin(from, m.clientX - x, m.clientY - y, d); put(w); if (!title) return; const r = room(); to = m.clientX <= box.left + 5 ? 'left' : m.clientX >= box.right - 5 ? 'right' : ''; ghost.hidden = !to; if (to) Object.assign(ghost.style, half(to, r)); };
      const end = m => { el.removeEventListener('pointermove', go); el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end); ghost.hidden = true; if (!off) return; if (to && m.type === 'pointerup') { Object.assign(w, from); return snap(w, to); } moved(); w.onsize?.(); }; el.addEventListener('pointermove', go); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    });
    drag(w.bar, (f, dx, dy) => { w.x = f.x + dx; w.y = f.y + dy; }, true); for (const g of w.el.querySelectorAll('.ld-size')) drag(g, (f, dx, dy, d) => { if (d.includes('e')) w.w = Math.max(240, f.w + dx); if (d.includes('w')) { w.w = Math.max(240, f.w - dx); w.x = f.x + f.w - w.w; } if (d.includes('s')) w.h = Math.max(140, f.h + dy); });
    w.retitle = (t, pic) => { w.title = t; w.name.textContent = t; w.el.setAttribute('aria-label', t); if (pic) { w.icon = pic; w.pic.replaceChildren(picture(pic, .67)); } mark(); }; w.close = sure => close(w, sure === true); w.focus = () => focus(w); w.nudge = () => { if (w !== active) { w.wants = true; mark(); } };
    all.set(key, w); area.append(w.el); saved_ ? fit(w) : put(w); o.build?.(w); if (key === 'friends' && dock_?.side()) dock(w, dock_.side()); if (quiet && active && o.over) { w.wants = true; w.z = ++top; lay(w); mark(); } else if (quiet && active) { w.wants = true; raiseUnder(w); mark(); } else if (quiet) { w.wants = true; mark(); } else focus(w); return w;
  }
  // A window that opens by itself goes just behind the one in use, so nobody's typing ends up in it. The strip below says it is there.
  function raiseUnder(w) { const a = active; w.z = ++top; lay(w); a.z = ++top; lay(a); }
  const home = () => { if (active) active.onblur?.(); active = null; atHome = true; document.activeElement?.blur?.(); mark(); };
  // Puts every window away, or brings back the ones that were put away together.
  let away = []; const bare = () => { if (compact) return home(); const v = loose().sort((a, b) => a.z - b.z); if (v.length) { away = v; for (const w of v) w.min = true; active = null; mark(); } else { const back = away.filter(w => all.has(w.key)); away = []; for (const w of back) raise(w); if (back.length) focus(back.at(-1)); } };
  // Brings back every window that was put away. The one in use stays in front.
  const restore = () => { const was = active; for (const w of [...all.values()].filter(x => x.min).sort((a, b) => a.z - b.z)) { w.min = false; w.wants = false; } away = []; const to = was || front(); to ? focus(to) : mark(); };
  const refit = () => { if (!compact) for (const w of all.values()) if (w.held) dock(w, w.held); for (const w of all.values()) fit(w); }, floats = w => { setMax(w, false); w.snap = ''; }, cascade = () => { loose().sort((a, b) => a.z - b.z).forEach((w, i) => { floats(w); w.x = 12 + i % 12 * 26; w.y = 10 + i % 12 * 26; fit(w); }); };
  return { open, close, get: k => all.get(k), get active() { return active; }, get compact() { return compact; }, all: () => [...all.values()], refit, focus, minimize, maximize, dock, snap, onTop, restore, home, area,
    tile() { const v = loose(), r = room(), n = v.length; if (!n) return; const cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols); v.forEach((w, i) => { floats(w); w.w = Math.floor(r.w / cols); w.h = Math.floor(r.h / rows); w.x = i % cols * w.w; w.y = Math.floor(i / cols) * w.h; put(w); }); },
    // Every window that is on the desktop, wholly in view.
    gather() { for (const w of loose()) fit(w); }, step(by) { const l = [...all.values()].filter(w => !w.sheet || !compact), i = l.indexOf(active); if (l.length) focus(l[(i + by + l.length + (i < 0 && by < 0 ? 1 : 0)) % l.length]); },
    unsheet() { if (!active || !lies(active)) return; next(); },
    // Where windows are, as parts of the whole, so that it means something on another screen too. Back to front.
    shape() { const r = room(), n = v => Math.round(v * 1e4) / 1e4; return [...all.values()].sort((a, b) => a.z - b.z).map(w => ({ key: w.key, win: w, x: n(Math.max(0, w.x) / r.w), y: n(w.y / r.h), w: n(Math.min(w.w, r.w) / r.w), h: n(Math.min(w.h, r.h) / r.h), max: w.max, min: w.min, top: w.top, snap: w.snap, dock: w.dock || '' })); },
    place(w, g) { const r = compact ? { w: 1280, h: 700 } : room(); setMax(w, !!g.max); w.snap = g.max ? '' : g.snap || ''; w.top = !!g.top; w.el.classList.toggle('atop', w.top); w.w = clamp(g.w * r.w, Math.min(240, r.w), r.w); w.h = clamp(g.h * r.h, Math.min(140, r.h), r.h); w.x = g.x * r.w; w.y = g.y * r.h; fit(w); w.min = !!g.min; if (w.min && active === w) active = front(); mark(); w.onsize?.(); },
    // Between windows and one at a time. Nothing that is known about where windows float is changed by it.
    set compact(on) { if (on === compact) return; const was = active; if (on) for (const w of all.values()) if (w.dock) { const side = w.held; dock(w, ''); w.held = side; } compact = on; atHome = on && (!was || lies(was)); if (on && was && lies(was)) active = null; if (!on) atHome = false; for (const w of all.values()) put(w); if (!on) { refit(); active ??= front(); } mark(); },
    cascade, bare, reset() { saved.set({}); for (const w of all.values()) Object.assign(w, w.def); cascade(); refit(); },
    clear() { for (const w of [...all.values()]) { all.delete(w.key); w.onclose?.(); w.el.remove(); } active = null; mark(); } };
}
