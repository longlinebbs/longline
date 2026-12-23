// The desktop on a small screen: one window at a time, the shortcuts as a home screen, and four buttons along the bottom.
import { h } from '/ui.js';
import { icon } from './icons.js';

export const phone = () => Math.min(screen.width, screen.height) < 600, narrow = () => phone() || innerWidth < 760;
const btn = (label, fn, cls = '') => h('button', { class: 'btn ' + cls, type: 'button', onclick: fn }, label), few = n => n > 99 ? '99+' : n;

// ctx: desk(), root, bare (the Show desktop button), pref, friends() opens the list or null, closeAll(), changed()
export function compactMode(ctx) {
  const { root, bare } = ctx, wm = () => ctx.desk().wm, seen = () => wm().all().filter(w => !w.sheet && !w.card);
  const n = h('i', { class: 'ld-n', hidden: true }), tab = (pic, label, fn) => h('button', { class: 'ld-chip ld-tab', type: 'button', onclick: fn }, icon(pic, .67), h('span', {}, label)), openB = tab('menu', 'Open', () => toggle('switch', box)), friendsB = ctx.friends && tab('friends', 'Friends', () => toggle('friends', ctx.friends)), scrim = h('div', { class: 'ld-scrim', onclick: () => off() }); openB.append(n);
  const toggle = (key, fn) => wm().active?.key === key ? off() : fn(), off = () => { const a = wm().active; if (a?.key === 'switch') a.close(true); else wm().unsheet(); };
  // The windows that are open. A yellow one has something new.
  function box() {
    wm().open('switch', { sheet: 'bottom', keep: false, title: 'Open windows', icon: 'menu', w: 360, h: 380, cls: 'ld-switch', build: w => { const list = h('div', { class: 'ld-list' }), foot = h('div', { class: 'ld-foot' }, btn('Close all', () => { w.close(true); ctx.closeAll(); }));
      w.draw = () => { const l = seen().sort((a, b) => b.z - a.z); foot.hidden = !l.length; list.replaceChildren(...(l.length ? l.map(x => h('div', { class: 'ld-open' + (x.wants ? ' wants' : '') }, h('button', { class: 'ld-row', type: 'button', onclick: () => { w.close(true); x.focus(); } }, icon(x.icon, 1), h('span', {}, x.title), x.count ? h('i', { class: 'ld-n' }, few(x.count)) : null), h('button', { class: 'ld-tb shut', type: 'button', 'aria-label': `Close ${x.title}`, onclick: () => { x.close(); if (wm().get('switch') && wm().active !== w) w.focus(); } }, h('i')))) : [h('p', { class: 'quiet' }, 'Nothing is open.')])); }; w.body.append(list, foot); w.draw(); } });
  }
  // The phone's own Back button: from a sheet to the window under it, back in a window that has been somewhere, then home, and only then out of the desktop.
  const inside = () => history.state?.ld === 1; let said = '', late = 0;
  const deeper = () => { if (!inside()) history.pushState({ ...history.state, ld: 1 }, ''); };
  const back = () => { const d = ctx.desk(); if (!d?.up || !d.wm.compact || inside() || !said) return; const a = d.wm.active; if (a?.sheet || a?.card) off(); else if (a && !a.back.hidden) a.onback(); else d.wm.home(); if (said) deeper(); };
  function drawn({ app, sheet }) {
    root.classList.toggle('app', app); root.classList.toggle('sheeted', sheet); if (!wm().compact) { said = ''; return; } const l = seen(), k = l.reduce((s, w) => s + (w.count || (w.wants ? 1 : 0)), 0); n.textContent = few(k); n.hidden = !k; openB.querySelector('span').textContent = l.length ? `Open (${l.length})` : 'Open'; openB.setAttribute('aria-label', `Open windows, ${l.length}${k ? `, ${k} new` : ''}`); bare.setAttribute('aria-pressed', String(!app && !sheet)); friendsB?.setAttribute('aria-pressed', String(wm().active?.key === 'friends'));
    said = sheet ? 'sheet' : app ? 'app' : ''; if (said) deeper(); wm().get('switch')?.draw?.(); clearTimeout(late); if (!said) late = setTimeout(() => { if (!said && inside()) history.back(); }, 300);
  }
  // With the keys of a phone up, the desktop is only as high as what is left, so that Send stays in reach.
  function measure() {
    const v = visualViewport, on = wm().compact; if (!on || !v || v.scale > 1.01) { root.style.height = root.style.top = ''; root.classList.toggle('low', on && innerHeight < 460); return; } const cut = innerHeight - v.height > 1; root.style.height = cut ? v.height + 'px' : ''; root.style.top = cut ? v.offsetTop + 'px' : ''; root.style.bottom = cut ? 'auto' : ''; root.classList.toggle('low', v.height < 460);
    const a = document.activeElement; if (a?.matches?.('input, textarea') && root.contains(a)) requestAnimationFrame(() => a.scrollIntoView({ block: 'nearest' }));
  }
  const want = () => ({ on: true, off: false })[ctx.pref.get('compact')] ?? narrow();
  function sync() { const on = want(), d = wm(); if (on !== d.compact) { d.get('switch')?.close(true); root.classList.toggle('compact', on); bare.querySelector('span').textContent = on ? 'Home' : 'Show desktop'; bare.title = on ? 'Your shortcuts' : 'Put every window away, or bring them back'; d.compact = on; ctx.changed(on); } measure(); }
  // Kept in this browser only. When the choice is what this screen would have had anyway, it goes on following the screen.
  const set = on => { ctx.pref.set('compact', on === narrow() ? 'auto' : on ? 'on' : 'off'); sync(); };
  addEventListener('popstate', back); visualViewport?.addEventListener('resize', measure); visualViewport?.addEventListener('scroll', measure); if (inside()) history.replaceState({ ...history.state, ld: 0 }, '');
  return { tabs: [openB, friendsB].filter(Boolean), scrim, drawn, sync, set, get on() { return wm().compact; }, done() { clearTimeout(late); root.classList.remove('compact'); removeEventListener('popstate', back); visualViewport?.removeEventListener('resize', measure); visualViewport?.removeEventListener('scroll', measure); } };
}
