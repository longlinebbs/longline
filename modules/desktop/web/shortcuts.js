// The pictures on the desktop: opening, naming, ordering and putting them in folders. They always stand in columns, in the order the member
// gave them, so none can end up out of reach on a smaller screen.
import { h, confirmBox, dialog, promptBox } from '/ui.js';
import { icon } from './icons.js';
import { PIC } from './look.js';

// ctx: list() what there is now, keep(list) saves it and says if it went well, pic(to), open(item), count(to), look(), wm, add(), word(item), sky menu entries.
const few = n => n > 99 ? '99+' : n || '';
export function shortcuts(ctx) {
  const el = h('ol', { class: 'ld-icons', 'aria-label': 'Desktop' }); let menu = null, dragging = false;
  const copy = () => structuredClone(ctx.list()), home = (all, box) => box === undefined ? all : all[box].in;
  // Works on a copy and shows it only when the board has it.
  async function change(fn) { const all = copy(); if (fn(all) === false) return false; const ok = await ctx.keep(all); draw(); return ok; }
  const focusOn = (i, box) => (box === undefined ? el : ctx.wm.get('folder:' + ctx.list()[box]?.name)?.body)?.querySelectorAll('.ld-go')[i]?.focus();
  const free = (name, all = ctx.list()) => { let n = name.trim().slice(0, 36), k = 2; const has = x => all.some(y => y.in && y.name === x); if (!has(n)) return n; while (has(`${n} ${k}`)) k++; return `${n} ${k}`; };
  const move = async (i, by, box) => { const n = home(ctx.list(), box).length, to = Math.max(0, Math.min(n - 1, i + by)); if (to !== i && await change(all => { const l = home(all, box); l.splice(to, 0, l.splice(i, 1)[0]); })) focusOn(to, box); };
  const rename = async (i, box) => { const x = home(ctx.list(), box)[i], n = await promptBox('Rename', 'Name', x.name, 'Rename'); if (n?.trim() && n.trim() !== x.name) { const open = x.in && ctx.wm.get('folder:' + x.name); if (await change(all => { home(all, box)[i].name = x.in ? free(n) : n.trim().slice(0, 40); }) && open) { open.close(true); folder(i); } } };
  const drop = async (i, box) => { const x = home(ctx.list(), box)[i]; if (x.in?.length && !await confirmBox(`Remove the folder ${x.name}?`, 'What is in it goes back on the desktop.', 'Remove')) return; if (x.in) ctx.wm.get('folder:' + x.name)?.close(true); change(all => { home(all, box).splice(i, 1, ...(x.in || [])); }); };
  async function into(i) {
    const all = ctx.list(), boxes = all.map((x, n) => [x, n]).filter(([x]) => x.in); let to = boxes[0]?.[1] ?? 'new'; const name = h('input', { maxlength: 40, placeholder: 'Name of the folder' }), field = h('label', { class: 'field', hidden: !!boxes.length }, h('span', {}, 'New folder'), name);
    const pick = h('select', { onchange: () => { to = pick.value === 'new' ? 'new' : +pick.value; field.hidden = to !== 'new'; } }, boxes.map(([x, n]) => h('option', { value: n }, x.name)), h('option', { value: 'new' }, 'A new folder'));
    if (await dialog(`Put ${all[i].name} in a folder`, h('div', {}, boxes.length ? h('label', { class: 'field' }, h('span', {}, 'Folder'), pick) : null, field), [['Move it', 'yes'], ['Cancel', '']]) !== 'yes') return;
    if (to === 'new') { const n = free(name.value.trim() || 'Folder'); return change(l => { l.splice(i, 1, { name: n, in: [l[i]] }); }); } change(l => { const [x] = l.splice(i, 1); l[to > i ? to - 1 : to].in.push(x); });
  }

  const shut = back => { if (!menu) return; const m = menu; menu = null; m.el.remove(); if (back) m.from?.focus?.(); };
  function pop(items, x, y, from) {
    shut(); const box = h('div', { class: 'ld-drop ld-pop', role: 'menu' }, items.filter(i => i !== false).map(i => i ? h('button', { type: 'button', role: 'menuitem', onclick: () => { shut(true); i[1](); } }, i[0]) : h('hr'))); menu = { el: box, from }; ctx.root().append(box);
    const r = box.getBoundingClientRect(), z = ctx.look().text; box.style.left = Math.max(2, Math.min(x, innerWidth - r.width - 4)) / z + 'px'; box.style.top = Math.max(2, Math.min(y, innerHeight - r.height - 4)) / z + 'px'; box.querySelector('button')?.focus();
    box.addEventListener('keydown', e => { const l = [...box.querySelectorAll('button')], i = l.indexOf(document.activeElement), d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); l[(i + d + l.length) % l.length].focus(); } if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); shut(true); } });
  }
  function actions(i, box, x, y, from) {
    const l = home(ctx.list(), box), it = l[i], loose = box === undefined; pop([['Open', () => run(i, box)], null, ['Rename', () => rename(i, box)], i > 0 && ['Move earlier', () => move(i, -1, box)], i < l.length - 1 && ['Move later', () => move(i, 1, box)],
      loose && !it.in && ['Put in a folder', () => into(i)], !loose && ['Put back on the desktop', () => change(all => { all.push(all[box].in.splice(i, 1)[0]); })], !it.in && [it.bar ? 'Take off the toolbar' : 'Show on the toolbar', () => change(all => { const t = home(all, box)[i]; if (t.bar) delete t.bar; else t.bar = true; })], !it.in && !ctx.guest() && ['Give it a keyword', () => ctx.word(it)], null, [it.in ? 'Remove folder' : 'Remove shortcut', () => drop(i, box)]], x, y, from);
  }
  const run = (i, box) => { const x = home(ctx.list(), box)[i]; x.in ? folder(i) : ctx.open(x, () => change(all => { home(all, box).splice(i, 1); })); };

  function one(x, i, box) {
    const n = x.to ? ctx.count(x.to) : 0, under = e => { const r = e.currentTarget.getBoundingClientRect(); actions(i, box, r.left, r.bottom, e.currentTarget.parentNode.querySelector('.ld-go')); };
    const go = h('button', { class: 'ld-go', type: 'button', title: x.name, 'aria-label': [x.name, x.in ? `folder with ${x.in.length}` : '', n ? `${n} new` : ''].filter(Boolean).join(', '), onclick: () => { if (!dragging) run(i, box); }, onkeydown: e => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); if (e.altKey) return move(i, d, box); const all = [...e.currentTarget.closest('.ld-icons, .ld-body').querySelectorAll('.ld-go')]; all[(all.indexOf(e.currentTarget) + d + all.length) % all.length].focus(); } }, h('span', { class: 'ld-big-ico' }, icon(x.in ? 'folder' : ctx.pic(x.to), PIC[ctx.look().icons]), h('i', { class: 'ld-n', hidden: !n }, few(n))), h('span', { class: 'ld-name' }, x.name));
    const li = h('li', { 'data-i': i, oncontextmenu: e => { e.preventDefault(); e.stopPropagation(); const r = go.getBoundingClientRect(); actions(i, box, e.clientX || r.left, e.clientY || r.bottom, go); } }, go, h('button', { class: 'ld-more', type: 'button', 'aria-label': `What to do with ${x.name}`, 'aria-haspopup': 'menu', onclick: under }, h('i')));
    if (box === undefined) drag(li, i); return li;
  }
  // Drag a picture between two others to order it, or onto a folder to put it in. A finger scrolls instead, and has the menu.
  function drag(li, i) {
    li.addEventListener('pointerdown', e => {
      if (e.button || e.pointerType === 'touch' || e.target.closest('.ld-more')) return; const x = e.clientX, y = e.clientY, z = ctx.look().text; let on = false, over = null, put = null;
      const step = m => { if (!on && Math.hypot(m.clientX - x, m.clientY - y) < 7) return; if (!on) { on = dragging = true; li.classList.add('drag'); } li.style.translate = `${(m.clientX - x) / z}px ${(m.clientY - y) / z}px`; over?.classList.remove('before', 'after', 'into'); over = document.elementFromPoint(m.clientX, m.clientY)?.closest('.ld-icons > li') || null; put = null; if (!over || over === li) return; const r = over.getBoundingClientRect(), k = (m.clientY - r.top) / r.height, box = ctx.list()[+over.dataset.i].in && !ctx.list()[i].in; put = box && k > .2 && k < .8 ? 'into' : k < .5 ? 'before' : 'after'; over.classList.add(put); };
      const end = m => { removeEventListener('pointermove', step); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); if (!on) return; setTimeout(() => { dragging = false; }); li.classList.remove('drag'); li.style.translate = ''; over?.classList.remove('before', 'after', 'into'); if (m.type === 'pointercancel') return; const t = over && over !== li ? +over.dataset.i : null; if (t === null && (over === li || m.target.closest?.('.ld-win, .ld-top, .ld-under'))) return;
        change(all => { const [it] = all.splice(i, 1); if (t === null) { all.push(it); return; } const at = t > i ? t - 1 : t; if (put === 'into') all[at].in.push(it); else all.splice(at + (put === 'after' ? 1 : 0), 0, it); }); };
      addEventListener('pointermove', step); addEventListener('pointerup', end); addEventListener('pointercancel', end);
    }); li.addEventListener('dragstart', e => e.preventDefault());
  }
  function folder(i) {
    const name = ctx.list()[i].name; ctx.wm.open('folder:' + name, { kind: 'folder', title: name, icon: 'folder', w: 400, h: 280, cls: 'ld-folder', build: w => { w.draw = () => { const n = ctx.list().findIndex(x => x.in && x.name === name); if (n < 0) return w.close(true); const l = ctx.list()[n].in; w.body.replaceChildren(l.length ? h('ol', { class: 'ld-shelf' }, l.map((x, k) => one(x, k, n))) : h('p', { class: 'quiet' }, 'Nothing here yet. Drag a shortcut onto the folder, or choose “Put in a folder” from its menu.')); }; w.draw(); } });
  }
  function draw() { shut(); el.dataset.size = ctx.look().icons; el.replaceChildren(...ctx.list().map((x, i) => one(x, i))); for (const w of ctx.wm.all()) if (w.kind === 'folder') w.draw(); ctx.drawn?.(); }
  // New letters and the like, without drawing everything again under somebody's fingers.
  const count = () => { for (const li of el.children) { const x = ctx.list()[+li.dataset.i], n = x?.to ? ctx.count(x.to) : 0, i = li.querySelector('.ld-n'); i.textContent = few(n); i.hidden = !n; } };
  const away = e => { if (menu && !menu.el.contains(e.target)) shut(); }; addEventListener('pointerdown', away, true);
  return { el, draw, count, pop, change, done: () => { shut(); removeEventListener('pointerdown', away, true); },
    add: async (name, to) => change(all => { all.push({ name: name.slice(0, 40), to }); }), addFolder: async () => { const n = await promptBox('New folder', 'Name', '', 'Make it'); if (n?.trim()) change(all => { all.push({ name: free(n), in: [] }); }); } };
}
