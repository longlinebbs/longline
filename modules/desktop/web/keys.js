// The keyword box: what can be typed there, what it suggests, and picking a place from a list.
import { h, dialog } from '/ui.js';
import { icon } from './icons.js';

const low = s => String(s).toLowerCase().trim();
// ctx: places() everything a member can go to, best first: { word, to, kind, pic }. people() names worth offering. go(to), search(text) or null, list() shows all.
export function keywords(ctx) {
  const COMMANDS = { write: n => 'mail/new/' + encodeURIComponent(n), message: n => 'im/' + encodeURIComponent(n), info: n => 'registry/' + encodeURIComponent(n) };
  const unique = l => { const seen = new Set(); return l.filter(p => { const k = p.to + '|' + (p.kind === 'Yours' ? p.word : ''); return !seen.has(k) && seen.add(k); }); };
  const exact = q => ctx.places().find(p => low(p.word) === q);
  // "write raven" and "forum general". A place that is called just that comes first.
  function command(text) {
    const m = text.trim().match(/^(\w+)\s+(.+)$/); if (!m) return null; const verb = low(m[1]), rest = m[2].trim();
    if (verb === 'search' && ctx.search) return { sure: { word: `Search for “${rest}”`, to: 'search/' + encodeURIComponent(rest), kind: 'Search', pic: 'search' }, more: [] };
    if (verb === 'forum') { const l = ctx.places().filter(p => p.kind === 'Forum'), q = low(rest), hit = l.find(p => low(p.word) === q), some = l.filter(p => begins(p.word, q)); return hit || some.length ? { sure: hit || (some.length === 1 ? some[0] : null), more: hit ? [hit] : some } : null; }
    if (!Object.hasOwn(COMMANDS, verb) || !ctx.may(verb)) return null; const q = low(rest), all = ctx.people(), hit = all.find(n => low(n) === q), some = all.filter(n => begins(n, q)), say = { write: 'Write to', message: 'Message', info: 'About' }[verb], put = n => ({ word: `${say} ${n}`, to: COMMANDS[verb](n), kind: 'Member', pic: { write: 'write', message: 'im', info: 'registry' }[verb] });
    return hit ? { sure: put(hit), more: [put(hit)] } : some.length ? { sure: some.length === 1 ? put(some[0]) : null, more: some.map(put) } : { sure: put(rest), more: [put(rest)] };
  }
  const begins = (word, q) => low(word).startsWith(q) || low(word).split(/[^\p{L}\p{N}]+/u).some(w => w.startsWith(q));
  function matches(text) {
    const q = low(text); if (!q) return []; const c = command(text), all = ctx.places(), l = [...all.filter(p => low(p.word) === q), ...(c?.more || (c?.sure ? [c.sure] : [])), ...all.filter(p => low(p.word).startsWith(q)), ...all.filter(p => begins(p.word, q))]; return unique(l);
  }
  // Where the text leads if there is only one place it can mean.
  const meant = text => { const q = low(text), hit = exact(q); if (hit) return hit; const c = command(text); if (c?.sure) return c.sure; if (c) return null; const l = matches(text); return l.length === 1 ? l[0] : null; };

  function box() {
    const input = h('input', { 'aria-label': 'Keyword', placeholder: 'Type a keyword', autocomplete: 'off', maxlength: 80, role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'ld-hints', 'aria-autocomplete': 'list' }), list = h('ul', { class: 'ld-drop ld-hints', id: 'ld-hints', role: 'listbox', 'aria-label': 'Places', hidden: true }), said = h('p', { class: 'ld-said', role: 'status' }); let at = -1, rows = [];
    const shut = () => { list.hidden = true; at = -1; rows = []; said.textContent = ''; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
    const mark = () => { [...list.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === at))); if (at >= 0) { input.setAttribute('aria-activedescendant', 'ld-hint-' + at); list.children[at].scrollIntoView({ block: 'nearest' }); } else input.removeAttribute('aria-activedescendant'); };
    const take = p => { input.value = ''; shut(); ctx.go(p.to); };
    function show() {
      const t = input.value; at = -1; const found = matches(t); rows = found.slice(0, 9); if (!low(t)) return shut(); if (ctx.search && !/^search\s/i.test(t.trim())) rows.push({ word: `Search the board for “${t.trim()}”`, to: 'search/' + encodeURIComponent(t.trim()), kind: '', pic: 'search' }); if (!rows.length) return shut();
      list.replaceChildren(...rows.map((p, i) => h('li', { id: 'ld-hint-' + i, role: 'option', 'aria-selected': 'false', onpointerdown: e => e.preventDefault(), onclick: () => take(p) }, icon(p.pic, .67), h('span', {}, p.word), h('small', {}, p.kind)))); list.hidden = false; input.setAttribute('aria-expanded', 'true'); said.textContent = found.length === 1 ? '1 place' : `${found.length} places`;
    }
    function enter() { const t = input.value.trim(); if (!t) return ctx.list(); if (at >= 0) return take(rows[at]); const p = meant(t); if (p) return take(p); if (!matches(t).length) { if (!ctx.search) return ctx.none(t); return take({ to: 'search/' + encodeURIComponent(t) }); } if (list.hidden) show(); at = 0; mark(); input.focus(); said.textContent = 'More than one place begins like that. Choose one with the arrow keys and press Enter.'; }
    input.addEventListener('input', show); input.addEventListener('focus', () => input.value && show()); input.addEventListener('blur', () => setTimeout(() => document.activeElement !== input && shut(), 80));
    input.addEventListener('keydown', e => { if (e.key === 'Escape' && !list.hidden) { e.preventDefault(); e.stopPropagation(); shut(); } const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); if (list.hidden) show(); if (rows.length) { at = at < 0 && d < 0 ? rows.length - 1 : (at + d + rows.length) % rows.length; mark(); } } });
    return h('form', { class: 'ld-word', onsubmit: e => { e.preventDefault(); enter(); } }, input, h('button', { class: 'btn' }, 'Go'), list, said);
  }

  // Asks for a place and a name for it. `check(name)` says what is wrong with the name, or nothing.
  async function choose({ title, name: call_, yes, init = '', to = '', fill = false, check, people = false }) {
    let sorry = '', name = init, typed = !!init;
    for (;;) {
      const all = [...unique(ctx.places().filter(p => p.kind !== 'Yours')), ...(people ? ctx.people().flatMap(n => ['message', 'write'].filter(ctx.may).map(v => ({ word: `${v === 'write' ? 'Write to' : 'Message'} ${n}`, to: '#/' + COMMANDS[v](n), kind: 'Member' }))) : [])]; if (to && !all.some(p => p.to === to)) all.unshift({ word: decodeURIComponent(to.replace(/^#\//, '')), to, kind: 'Now' });
      const n = h('input', { value: name, maxlength: 40, autocomplete: 'off', oninput: () => { typed = true; } }), pick = h('select', { size: 9, class: 'ld-pick', onchange: () => named() }), named = () => { if (fill && !typed) n.value = (pick.selectedOptions[0]?.dataset.word || '').slice(0, 40); }, find = h('input', { placeholder: 'Type to find it', autofocus: true, autocomplete: 'off', oninput: () => fillIn(find.value) });
      const fillIn = q => { const was = pick.value || to; pick.replaceChildren(...all.filter(p => !low(q) || low(p.word).includes(low(q)) || low(p.kind).startsWith(low(q))).map(p => h('option', { value: p.to, 'data-word': p.word, selected: p.to === was }, p.kind ? `${p.word}  (${p.kind})` : p.word))); if (pick.selectedIndex < 0 && low(q)) pick.selectedIndex = 0; named(); }; fillIn('');
      const v = await dialog(title, h('div', { class: 'ld-choose' }, h('label', { class: 'field' }, h('span', {}, 'Where it goes'), find), h('label', {}, h('span', { class: 'ld-unseen' }, 'Places'), pick), h('label', { class: 'field' }, h('span', {}, call_), n), sorry ? h('p', { class: 'ld-sorry', role: 'alert' }, sorry) : null), [[yes, 'yes'], ['Cancel', '']]);
      if (v !== 'yes') return null; to = pick.value; name = n.value.trim(); typed = true; sorry = !to ? 'Pick where it goes.' : !name ? 'Give it a name.' : check?.(name) || ''; if (!sorry) return { name, to };
    }
  }
  return { box, choose, exact, matches, meant };
}
