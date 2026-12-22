// Search in the browser. Each module draws its own results.
import { h, add, $, go, head, empty } from '/ui.js';
import { call } from '/app.js';
import { client } from '/app.js';

async function search(c) {
  const q0 = c.args[0] || '', box = h('input', { type: 'search', value: q0, placeholder: 'Search the whole board', 'aria-label': 'Search the board', autofocus: true }), out = h('div'); c.show(head('Search'), h('form', { class: 'row bar', onsubmit: e => { e.preventDefault(); if (box.value.trim()) go('#/search/' + encodeURIComponent(box.value.trim())); } }, box, h('button', { class: 'btn primary' }, 'Search')), out); box.focus(); if (!q0) return; const r = await call('search.find', { q: q0 }), parts = [];
  for (const [id, rows] of Object.entries(r)) if (rows.length) { const m = await client(id); if (m?.results) { const [title, el] = m.results(rows); parts.push(h('section', {}, h('h2', {}, title), el)); } } if (!c.gone) add(out, parts.length ? parts : empty(`Nothing matches “${q0}”. Try fewer or shorter words.`));
}

export const views = { search };
