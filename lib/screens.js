// The drawing at the top of the terminal's main menu, of each submenu, and of every module. The board comes with one for each; the sysop can draw others.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { all, get, run } from './db.js';
import { audit, broadcast, limit, need, now, str, text } from './core.js';
import { allowed, modules, saveSettings, setting } from './modules.js';
import { bare, safe, wrap } from './term/term.js';
import { fill } from './vars.js';

const HERE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'screens'), files = new Map(), NONE = new Set(['home', 'notices', 'cosysop', 'terminal', 'qwknet', 'ftnet']); // these have nothing to open in a terminal, or are the menu itself
const read = f => { if (!files.has(f)) files.set(f, existsSync(f) ? readFileSync(f, 'utf8').replace(/\s+$/, '') : ''); return files.get(f); };
const submenu = id => get(`SELECT * FROM menu WHERE id=? AND target='menu'`, Number(String(id).slice(5)) || 0);
const original = id => {
  if (id === 'main') return read(path.join(HERE, 'main.txt')); if (id === 'login') return read(path.join(HERE, 'login.txt'));
  if (id.startsWith('menu:')) { const m = submenu(id); return !m ? '' : /game/i.test(m.label) ? read(path.join(HERE, 'games.txt')) : /door/i.test(m.label) ? read(path.join(modules.get('doors')?.dir || HERE, 'screen.txt')) : /info/i.test(m.label) ? read(path.join(modules.get('pages')?.dir || HERE, 'screen.txt')) : ''; } const m = modules.get(id); return m ? read(path.join(m.dir, 'screen.txt')) : '';
};
const row = id => get('SELECT * FROM screens WHERE id=?', id), welcome = () => { const s = setting('pages', 'login'); return s ? get('SELECT * FROM pages WHERE slug=?', s) : null; };
// What is kept for one place: the words, and where it shows: 'both', 'terminal' or 'off'. The newspaper has a name of its own at the top of its page, so its drawing is for terminals until the sysop says otherwise. `list` is whether the choices are listed under a menu.
export function screen(id) { const r = row(id), first = original(id); return { body: r?.body ?? first, place: r?.place || (id === 'main' || id === 'daily' && !r?.body ? 'terminal' : 'both'), list: r?.list ?? 1, own: r?.body !== null && r?.body !== undefined, original: first, style: r?.style || 'ansi', lock: r?.lock || '', name: r?.title || '' }; }
export const inBrowser = id => { const s = screen(id); return s.place === 'both' && !!s.body; };

// The terminal goes back to grey after every line, and a colour in a drawing lasts until the next one, so each line starts with the colours the last one ended on.
export const carry = body => { let fg = '', bg = ''; return String(body).split('\n').map(x => { const r = fg + bg + x; for (const [c, n] of x.matchAll(/\|([01]\d|2[0-3])/g)) if (+n > 15) bg = c; else { fg = c; if (+n < 8) bg = ''; } return r; }).join('\n'); };
// Filled in for somebody who is opening this place, and so is as good as in it.
const filled = (body, l, id) => { l.opening = id; try { return fill(body, l); } finally { l.opening = ''; } };
// Shows a drawing in a terminal.
export async function showArt(t, body) { const b = carry(body), full = t.colour && b.split('\n').some(x => bare(x).length >= t.cols); if (full) t.text('\x1b[?7l'); /* or some terminals start a new line by themselves after the last column */ try { await t.page(b); } finally { if (full) t.text('\x1b[?7h'); } }
// The welcome, before anyone signs in. It is one of the sysop's pages, but it shows whether or not the Information module is on.
export const front = () => { const w = welcome(); return w && w.body.trim() ? { title: w.title, kind: w.kind, body: fill(w.body) } : null; };
export async function showFront(t) { const p = front(); if (!p) return; if (p.kind === 'ansi') await showArt(t, p.body); else { t.rule(safe(p.title)); await t.page(safe(p.body).split('\n').flatMap(x => wrap(x, Math.min(t.cols, 80) - 1))); } }
// Shows the one for this place. False when there is none, or the window is too narrow for it.
export async function showScreen(l, t, id) { const s = screen(id); if (s.place === 'off' || !s.body || !l.can(s.lock)) return false; const b = filled(s.body, l, id);
  if (s.style === 'text') { t.say(); await t.page(safe(b).split('\n').flatMap(x => wrap(x, Math.min(t.cols, 80) - 1))); return true; }
  if (Math.max(...b.split('\n').map(x => bare(x).trimEnd().length)) > t.cols) return false; t.say(); await showArt(t, b); return true; }

/* ---------- in the browser ---------- */
function forPage(l, { id }) { id = str(id, 60); if (id.startsWith('menu:')) { const m = submenu(id); need(m && l.can(m.lock), 'There is no such menu.', 404); } else need(!NONE.has(id) && allowed(l, id), 'That is not open to you.', 403); const s = screen(id), raw = inBrowser(id) && l.can(s.lock) ? s.body : '', body = filled(raw, l, id); return { body, kind: s.style, live: body !== raw }; } // live: it holds something that changes

/* ---------- the Console ---------- */
const sys = l => need(l.can('SYSOP'), 'Only the sysop can do that.', 403);
function places() {
  const mods = [...modules.values()].filter(m => !m.error && !NONE.has(m.id) && (m.terminal || m.views.length || m.web)).sort((a, b) => (b.kind === 'service') - (a.kind === 'service') || a.name.localeCompare(b.name)), on = m => !m.enabled ? 'This part of the board is turned off' : get('SELECT 1 FROM menu WHERE target=?', 'module:' + m.id) ? '' : 'No menu item opens this one';
  return [{ id: 'login', title: 'Welcome', note: 'Before signing in' }, { id: 'main', title: 'Main menu', note: 'Terminal, Telnet and SSH only' }, ...all(`SELECT id,label FROM menu WHERE target='menu' ORDER BY parent,sort,id`).map(m => ({ id: 'menu:' + m.id, title: m.label, note: 'A submenu' })), ...mods.map(m => ({ id: m.id, title: m.name, note: on(m) }))];
}
const show = p => { if (p.id === 'login') { const w = welcome(); return { ...p, kind: 'login', body: w?.kind === 'ansi' ? w.body : '', place: w ? 'both' : 'off', own: !!w && w.body.trimEnd() !== original('login'), original: !!original('login'), text: !!w && w.kind !== 'ansi' }; } const s = screen(p.id), words = s.style === 'text'; return { ...p, title: s.name || p.title, kind: p.id === 'main' || p.id.startsWith('menu:') ? 'menu' : 'module', body: words ? '' : s.body, text: words && !!s.body, place: s.place, list: !!s.list, own: s.own, original: !!s.original }; };
const find = id => { const p = places().find(x => x.id === str(id, 60)); need(p, 'There is no such screen.', 404); return p; };
function keep(l, p, set) { run(`INSERT INTO screens(id,at) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET at=excluded.at`, p.id, now()); for (const [k, v] of Object.entries(set)) run(`UPDATE screens SET ${k}=? WHERE id=?`, v, p.id); broadcast('menu', {}); }
// The same drawings as rows among the sysop's own pages, to be changed in the same box. A key with a colon in it is never the short name of a page.
const KEY = 'screen:', plain = p => p.id.startsWith('menu:') ? `${p.title} menu` : p.title, slug = s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
const about = p => p.id === 'main' ? 'Shown above the main menu, in the terminal and over Telnet and SSH.' : p.id.startsWith('menu:') ? `Shown when somebody opens the ${p.title} menu.` : `Shown when somebody opens ${p.title}.`;
export const asPages = {
  has: id => String(id).startsWith(KEY),
  list: () => places().filter(p => p.id !== 'login').map(p => { const s = screen(p.id); return { key: KEY + p.id, slug: slug(plain(p)), title: s.name || plain(p), kind: s.style, body: s.body, lock: s.lock, own: !!s.original && (s.own || s.style !== 'ansi'), about: `${about(p)} Where it shows is under Screens.` }; }),
  save(l, key, row) {
    const p = find(String(key).slice(KEY.length)), was = screen(p.id), set = {}; if (row.kind !== undefined) { need(['text', 'ansi'].includes(row.kind), 'Choose text or ansi.'); if (row.kind !== was.style) set.style = row.kind; }
    if (row.title !== undefined) { const t = str(row.title, 60); need(t, 'Give it a title.'); if (t !== (was.name || plain(p))) set.title = t === plain(p) ? '' : t; } if (row.lock !== undefined) { const k = str(row.lock, 100).toUpperCase(); if (k !== was.lock) set.lock = k; }
    if (row.body !== undefined) { const b = text(row.body, 200001); need(b.length <= 200000, 'That page is too large.', 413); if (b.trimEnd() !== text(was.body, 200001).trimEnd()) set.body = b.trim() ? b : ''; } // one left as it came goes on following the original
    if (Object.keys(set).length) { keep(l, p, set); audit(l.user.name, `Changed page ${set.title || was.name || plain(p)}`); } return { id: key };
  },
  remove(l, key) { rpc['admin.screen.reset'](l, { id: String(key).slice(KEY.length) }); },
};
export const rpc = {
  screen: forPage,
  'admin.screens': l => { sys(l); return places().map(show); },
  'admin.screen.save': (l, a) => {
    sys(l); const p = find(a.id), did = []; limit('screens', 300, 600000); if (a.body !== undefined) { const b = text(a.body, 200001); need(b.length <= 200000, 'That drawing is too large.', 413);
      if (p.id === 'login') { need(b.trim(), 'Draw something first.'); let w = welcome(); if (!w) { need(get(`SELECT 1 FROM pages WHERE slug='welcome'`) || run(`INSERT INTO pages(slug,title,kind,body,at) VALUES('welcome','Welcome','ansi','',?)`, now()), ''); saveSettings('pages', { login: 'welcome' }); w = welcome(); } run(`UPDATE pages SET kind='ansi', body=?, at=? WHERE slug=?`, b, now(), w.slug); } else keep(l, p, { body: b.trim() ? b : '', style: 'ansi' }); did.push('changed'); }
    if (p.id !== 'login') { if (a.place !== undefined) { need(['both', 'terminal', 'off'].includes(a.place) && !(p.id === 'main' && a.place === 'both'), 'Choose where it shows.'); keep(l, p, { place: a.place }); did.push(a.place === 'off' ? 'turned off' : `shown ${a.place === 'both' ? 'everywhere' : 'in the terminal'}`); } if (a.list !== undefined) { keep(l, p, { list: a.list ? 1 : 0 }); did.push(a.list ? 'lists its choices' : 'hides the list of choices'); } }
    if (did.length) audit(l.user.name, `Screen of ${p.title}: ${did.join(', ')}`); return show(p);
  },
  'admin.screen.reset': (l, { id }) => { sys(l); const p = find(id); need(original(p.id), 'The board came without one for this.'); if (p.id === 'login') { const w = welcome(); need(w, 'There is no welcome page.'); run(`UPDATE pages SET kind='ansi', body=?, at=? WHERE slug=?`, original('login'), now(), w.slug); } else { run('DELETE FROM screens WHERE id=?', p.id); broadcast('menu', {}); } audit(l.user.name, `Screen of ${p.title}: put back to the original`); return show(p); },
};
