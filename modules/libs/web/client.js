// File libraries in the browser.
import { h, $, toast, dialog, confirmBox, ago, stamp, size, plural, person, inline, field, fileTray, act, head, empty, crumb, go } from '/ui.js';
import { call, guest, joinHint } from '/app.js';

export const panel = fs => h('section', {}, h('h2', {}, 'New files'), h('ul', { class: 'rows' }, fs.map(f => h('li', {}, h('a', { class: 'grow', href: `#/lib/${f.lib}` }, f.name, h('small', {}, `${f.lname}, ${size(f.size)}`)), h('span', { class: 'quiet' }, stamp(f.at))))));
export const results = rows => ['Files', h('ul', { class: 'rows' }, rows.map(f => h('li', {}, h('a', { class: 'grow', href: `#/lib/${f.lib}` }, h('b', {}, f.name), h('small', {}, f.descr)), h('span', { class: 'quiet' }, `${f.where}, ${size(f.size)}`))))];

async function libs(c) { const l = await call('libs.list'); c.show(head('File libraries'), l.length ? h('ul', { class: 'rows' }, l.map(b => h('li', {}, h('a', { class: 'grow', href: `#/lib/${b.id}` }, h('b', {}, b.name), h('small', {}, b.descr)), b.waiting ? h('span', { class: 'cnt' }, `${b.waiting} to approve`) : null, h('span', { class: 'quiet' }, `${plural(b.n, 'file')}, ${size(b.bytes)}`)))) : empty('There are no libraries open to you.')); }
// Files still on their way once the box has closed. They stay at the top of their library's page, and go in by themselves when they arrive.
const going = new Map(), shown = new Map(); let left = 0; addEventListener('beforeunload', e => { if (left) e.preventDefault(); });
const arrivals = id => { if (!going.has(id)) going.set(id, h('div', { class: 'arrivals' })); return going.get(id); };
async function into(id, library, name, tray, descr) {
  const box = h('div', {}, h('p', { class: 'quiet' }, 'This goes into the library as soon as it has uploaded. You can leave this page.'), tray.el); if (tray.busy) arrivals(id).append(box); left++;
  try { while (tray.busy) await new Promise(r => setTimeout(r, 150)); if (tray.ids[0]) await act(() => call('libs.add', { lib: id, upload: tray.ids[0], descr }), r => { const here = shown.get(id); toast(r.approved ? `${name} is in ${library}.` : `${name} is waiting for approval.`, '', here ? undefined : ['See it', () => go(`#/lib/${id}`)]); here?.(); }); } finally { left--; box.remove(); }
}
async function lib(c) {
  const id = +c.args[0]; let sort = 'new', q = '', d = await call('libs.files', { lib: id }); const list = h('ul', { class: 'rows files' }), load = async () => { d = await call('libs.files', { lib: id, sort, q }); draw(); };
  const edit = async f => { const n = h('input', { value: f.name }), de = h('textarea', { rows: 4 }), co = h('input', { type: 'number', min: 0, value: f.cost }); de.value = f.descr; if (await dialog('Change ' + f.name, h('div', {}, field('Name', n), field('Description', de), d.lib.mod && field('Cost in credits', co)), [['Save changes', 'yes'], ['Cancel', '']]) === 'yes') act(() => call('libs.edit', { id: f.id, name: n.value, descr: de.value, cost: +co.value }), load); };
  const draw = () => list.replaceChildren(...(d.rows.length ? d.rows.map(f => h('li', { class: f.approved ? '' : 'waiting' }, h('div', { class: 'grow' }, guest() ? h('b', {}, f.name) : h('a', { href: `/file/${f.id}`, download: f.name }, h('b', {}, f.name)), f.descr ? h('p', {}, f.descr) : null, h('small', {}, `${size(f.size)}, from `, person(f.who), ` ${ago(f.at)}, ${plural(f.downloads, 'download')}`, f.approved ? '' : ', waiting for approval', ', ', h('span', { class: 'hash', title: f.sha }, `SHA-256 ${f.sha.slice(0, 12)}…`))), f.cost ? h('span', { class: 'flag' }, plural(f.cost, 'credit')) : null, d.lib.mod && !f.approved ? h('button', { class: 'btn primary', onclick: () => act(() => call('libs.approve', { id: f.id }), () => { toast(`${f.name} approved.`); load(); }) }, 'Approve') : null, d.lib.mod || f.mine ? [h('button', { class: 'link', onclick: () => edit(f) }, 'Change'), h('button', { class: 'link', onclick: async () => { if (await confirmBox(`Remove ${f.name}?`, 'The file is deleted from the board for good.', 'Remove file')) act(() => call('libs.remove', { id: f.id }), load); } }, 'Remove')] : null)) : [empty(q ? 'No files match that.' : 'No files yet.', d.lib.write && !q ? h('p', {}, 'Drop one here to start.') : null)]));
  const addFiles = async files => {
    for (const [i, f] of files.entries()) {
      const tray = fileTray(), de = h('textarea', { rows: 3, placeholder: 'What is it, and who is it for?', autofocus: true }); tray.take([f]);
      if (await dialog(files.length > 1 ? `Add a file (${i + 1} of ${files.length})` : 'Add a file', h('div', {}, tray.el, field('Description', de)), [['Add to library', 'yes'], ['Cancel', '']], true) !== 'yes') { tray.stop(); continue; }
      into(id, d.lib.name, f.name, tray, de.value);
    }
  };
  const pick = h('input', { type: 'file', multiple: true, class: 'hide', tabindex: -1, 'aria-hidden': 'true', onchange: e => { addFiles([...e.target.files]); e.target.value = ''; } }); let t; const find = h('input', { type: 'search', placeholder: 'Find a file', 'aria-label': 'Find a file', oninput: () => { clearTimeout(t); t = setTimeout(() => { q = find.value; load(); }, 250); } });
  const wrap = h('div', { class: 'dropzone' }, crumb('#/libs', 'File libraries'), head(d.lib.name, d.lib.write && h('button', { class: 'btn primary', onclick: () => pick.click() }, 'Add files')), h('p', { class: 'quiet' }, d.lib.descr + (d.lib.descr && !/[.!?]$/.test(d.lib.descr) ? '.' : ''), d.lib.reward && d.lib.write ? ` Each approved upload earns ${plural(d.lib.reward, 'credit')}.` : ''), joinHint('to download these'), pick, h('div', { class: 'row bar' }, find, h('label', { class: 'inline' }, 'Sort by ', h('select', { onchange: e => { sort = e.target.value; load(); } }, h('option', { value: 'new' }, 'newest'), h('option', { value: 'name' }, 'name'), h('option', { value: 'top' }, 'most downloaded')))), arrivals(id), list); shown.set(id, load); c.cleanup(() => { if (shown.get(id) === load) shown.delete(id); });
  if (d.lib.write) { wrap.addEventListener('dragover', e => { e.preventDefault(); wrap.classList.add('over'); }); wrap.addEventListener('dragleave', () => wrap.classList.remove('over')); wrap.addEventListener('drop', e => { e.preventDefault(); wrap.classList.remove('over'); addFiles([...e.dataTransfer.files]); }); } draw(); c.show(wrap);
}

export const views = { libs, lib };
