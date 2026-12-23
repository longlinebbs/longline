// Windows: opening, moving, sizing, stacking and putting them away.
import { h } from '/ui.js';
import { icon } from './icons.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// `saved` keeps where windows were: get() and set(all).
export function windows(area, strip, saved, zoom = () => 1, dock_ = null) {
  const places = () => saved.get() || {}, keepPlace = (k, v) => saved.set({ ...places(), [k]: v });
  const all = new Map(); let top = 1, step = 0, active = null;
  const room = () => ({ w: area.clientWidth || innerWidth, h: area.clientHeight || innerHeight - 140 });
  const put = w => { if (w.dock) { w.el.removeAttribute('style'); return; } const r = room(), W = Math.min(w.w, r.w), H = Math.min(w.h, r.h); w.x = clamp(w.x, 60 - W, r.w - 60); w.y = clamp(w.y, 0, Math.max(0, r.h - 30)); Object.assign(w.el.style, w.max ? { left: '0px', top: '0px', width: r.w + 'px', height: r.h + 'px' } : { left: w.x + 'px', top: w.y + 'px', width: W + 'px', height: H + 'px' }); };
  const loose = () => [...all.values()].filter(w => !w.min && !w.dock), front = () => loose().sort((a, b) => b.z - a.z)[0] || [...all.values()].find(w => !w.min) || null;
  const mark = () => { reserve(); for (const w of all.values()) { w.el.classList.toggle('on', w === active); w.el.hidden = !!w.min; } strip.replaceChildren(...[...all.values()].map(w => h('button', { class: 'ld-chip' + (w === active ? ' on' : '') + (w.wants ? ' wants' : ''), title: w.title, 'aria-pressed': String(w === active), onclick: () => w === active ? minimize(w) : focus(w) }, icon(w.icon, .67), h('span', {}, w.title), w.count ? h('i', { class: 'ld-n' }, w.count > 99 ? '99+' : w.count) : null))); };
  // A window kept at a side has the whole height there, and the others share what is left. On a narrow screen it floats until there is room again.
  let kept = ''; function reserve() { if (!dock_) return; const w = [...all.values()].find(x => x.dock && !x.min), now = w ? w.dock + zoom() : ''; if (now === kept) return; kept = now; const out = dock_.el.parentNode; out.classList.toggle('left', w?.dock === 'left'); out.classList.toggle('right', w?.dock === 'right'); setTimeout(() => dock_.moved()); }
  function dock(w, side) { if (!w || !dock_) return; w.held = side; const fits = dock_.el.parentNode.clientWidth >= 860 * zoom(); side = fits ? side : ''; if ((w.dock || '') === side) return; if (side) setMax(w, false); w.dock = side; w.el.classList.toggle('docked', !!side); (side ? dock_.el : area).append(w.el); if (!side) w.el.style.zIndex = w.z; put(w); mark(); if (!side) fit(w); }

  // Brings a window wholly into view, where it fits. Dragging one partly off the edge is allowed; being left there by a smaller screen is not.
  const fit = w => { const r = room(); w.x = clamp(w.x, 0, Math.max(0, r.w - Math.min(w.w, r.w))); w.y = clamp(w.y, 0, Math.max(0, r.h - Math.min(w.h, r.h))); put(w); };
  const setMax = (w, on) => { w.max = on; w.el.classList.toggle('max', on); const say = on ? 'Make smaller again' : 'Fill the desktop'; w.grow.title = say; w.grow.setAttribute('aria-label', say); };
  function raise(w) { const was = active; if (was && was !== w) was.onblur?.(); w.min = false; w.wants = false; w.z = ++top; w.el.style.zIndex = w.z; active = w; mark(); w.onraise?.(); }
  function focus(w, inside = true) { raise(w); if (inside && !w.el.contains(document.activeElement)) (w.first?.() || w.el.querySelector('[autofocus]') || w.el).focus({ preventScroll: true }); w.onfocus?.(); return w; }
  function minimize(w) { w.min = true; if (active === w) { w.min = true; active = front(); } mark(); active?.el.focus({ preventScroll: true }); }
  function maximize(w) { if (w.dock) return; setMax(w, !w.max); put(w); raise(w); }
  function close(w, sure) { if (!all.has(w.key)) return; if (!sure && w.leaving?.() === false) return; all.delete(w.key); w.onclose?.(); w.el.remove(); if (active === w) active = front(); mark(); active?.el.focus({ preventScroll: true }); }

  // `quiet` opens a window under the one in use (with `over`, on top of it) without taking the keyboard away from whatever the member is typing in.
  function open(key, o, quiet) {
    const was = all.get(key); if (was) { quiet ? was !== active && (was.wants = true, mark()) : focus(was); return was; }
    const r = room(), saved_ = o.keep === false ? null : places()[o.kind || key], w = { key, def: { w: (o.w || 560) * zoom(), h: (o.h || 400) * zoom() }, title: o.title, icon: o.icon || key, w: clamp(saved_?.w || (o.w || 560) * zoom(), 220, r.w), h: clamp(saved_?.h || (o.h || 400) * zoom(), 140, r.h), z: ++top, min: false, max: false };
    if (saved_ && (!o.kind || ![...all.values()].some(x => x.kind === o.kind))) { w.x = saved_.x; w.y = saved_.y; } else { step = (step + 1) % 7; w.x = o.x ?? clamp((r.w - w.w) / 2 - 70 + step * 24, 4, Math.max(4, r.w - w.w)); w.y = o.y ?? clamp(14 + step * 24, 4, Math.max(4, r.h - w.h)); } w.kind = o.kind;
    w.name = h('h2', {}, o.title); w.body = h('div', { class: 'ld-body ' + (o.cls || '') }); w.pic = h('span', { class: 'ld-pic' }, icon(w.icon, .67));
    const b = (cls, label, fn) => h('button', { class: 'ld-tb ' + cls, 'aria-label': label, title: label, onclick: e => { e.stopPropagation(); fn(); } }, h('i')); w.grow = b('grow', 'Fill the desktop', () => maximize(w));
    w.back = b('back', 'Back', () => w.onback?.()); w.back.hidden = true; w.pin = b('pin', 'Add to the desktop', () => w.onpin?.()); w.pin.hidden = true; w.dockB = b('side', 'Keep at the side', () => { const r = w.dockB.getBoundingClientRect(); w.ondock?.(r.left, r.bottom, w.dockB); }); w.dockB.hidden = true; w.badge = n => { if ((w.count || 0) === n) return; w.count = n; mark(); };
    w.bar = h('header', { class: 'ld-title', ondblclick: e => { if (!e.target.closest('button')) maximize(w); } }, w.pic, w.back, w.name, w.pin, w.dockB, b('min', 'Put away', () => minimize(w)), w.grow, b('shut', 'Close', () => close(w)));
    w.el = h('section', { class: 'ld-win', role: 'group', 'aria-label': o.title, tabindex: -1 }, w.bar, w.body, ...['e', 's', 'se', 'w', 'sw'].map(d => h('span', { class: 'ld-size ' + d, 'data-d': d })));
    w.el.addEventListener('pointerdown', () => { if (active !== w) raise(w); }, true); w.el.addEventListener('focusin', () => { if (active !== w && !w.min) raise(w); });
    const moved = () => { if (!w.max && o.keep !== false) keepPlace(o.kind || key, { x: w.x, y: w.y, w: w.w, h: w.h }); };
    const drag = (el, begin) => el.addEventListener('pointerdown', e => { if (e.button || w.max || w.dock || e.target.closest('button')) return; e.preventDefault(); const x = e.clientX, y = e.clientY, from = { x: w.x, y: w.y, w: w.w, h: w.h }, d = el.dataset.d; el.setPointerCapture(e.pointerId); const go = m => { begin(from, m.clientX - x, m.clientY - y, d); put(w); }, end = () => { el.removeEventListener('pointermove', go); el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end); moved(); w.onsize?.(); }; el.addEventListener('pointermove', go); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); });
    drag(w.bar, (f, dx, dy) => { w.x = f.x + dx; w.y = f.y + dy; }); for (const g of w.el.querySelectorAll('.ld-size')) drag(g, (f, dx, dy, d) => { if (d.includes('e')) w.w = Math.max(240, f.w + dx); if (d.includes('w')) { w.w = Math.max(240, f.w - dx); w.x = f.x + f.w - w.w; } if (d.includes('s')) w.h = Math.max(140, f.h + dy); });
    w.retitle = (t, pic) => { w.title = t; w.name.textContent = t; w.el.setAttribute('aria-label', t); if (pic) { w.icon = pic; w.pic.replaceChildren(icon(pic, .67)); } mark(); }; w.close = sure => close(w, sure === true); w.focus = () => focus(w); w.nudge = () => { if (w !== active) { w.wants = true; mark(); } };
    all.set(key, w); area.append(w.el); saved_ ? fit(w) : put(w); w.el.style.zIndex = w.z; o.build?.(w); if (key === 'friends' && dock_?.side()) dock(w, dock_.side()); if (quiet && active && o.over) { w.wants = true; w.z = ++top; w.el.style.zIndex = w.z; mark(); } else if (quiet && active) { w.wants = true; w.z = 0; w.el.style.zIndex = active.z; raiseUnder(w); mark(); } else if (quiet) { w.wants = true; mark(); } else focus(w); return w;
  }
  // A window that opens by itself goes just behind the one in use, so nobody's typing ends up in it. The strip below says it is there.
  function raiseUnder(w) { const a = active; w.z = ++top; w.el.style.zIndex = w.z; a.z = ++top; a.el.style.zIndex = a.z; }
  // Puts every window away, or brings back the ones that were put away together.
  let away = []; const bare = () => { const v = loose().sort((a, b) => a.z - b.z); if (v.length) { away = v; for (const w of v) w.min = true; active = null; mark(); } else { const back = away.filter(w => all.has(w.key)); away = []; for (const w of back) raise(w); if (back.length) focus(back.at(-1)); } };
  const refit = () => { for (const w of all.values()) if (w.held) dock(w, w.held); for (const w of all.values()) fit(w); }, cascade = () => { loose().sort((a, b) => a.z - b.z).forEach((w, i) => { setMax(w, false); w.x = 12 + i % 12 * 26; w.y = 10 + i % 12 * 26; fit(w); }); };
  return { open, close, get: k => all.get(k), get active() { return active; }, all: () => [...all.values()], refit, focus, minimize, dock,
    tile() { const v = loose(), r = room(), n = v.length; if (!n) return; const cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols); v.forEach((w, i) => { setMax(w, false); w.w = Math.floor(r.w / cols); w.h = Math.floor(r.h / rows); w.x = i % cols * w.w; w.y = Math.floor(i / cols) * w.h; put(w); }); },
    cascade, bare, reset() { saved.set({}); for (const w of all.values()) Object.assign(w, w.def); cascade(); refit(); },
    clear() { for (const w of [...all.values()]) { all.delete(w.key); w.onclose?.(); w.el.remove(); } active = null; mark(); } };
}
