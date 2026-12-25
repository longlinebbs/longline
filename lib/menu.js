// The menu, and what the browser's shell needs to draw itself.
import { all, get } from './db.js';
import { int, me, online } from './core.js';
import { allowed, ask, forClient, modules, setting } from './modules.js';
import { inBrowser, rpc as screens } from './screens.js';
import { rpc as vars } from './vars.js';

// A submenu with nothing in it that is open to this member is left out, in the terminal as in the browser.
// A part of the board that has nothing in it for this member says so, and keeps its place on the menu for when it has.
const vacant = (l, id) => { try { return !!modules.get(id)?.x.vacant?.(l); } catch (e) { console.error(`module ${id}, vacant:`, e); return false; } };
export function menu(l, parent = 0, depth = 0) {
  return all('SELECT * FROM menu WHERE parent=? ORDER BY sort,id', int(parent)).filter(m => l.can(m.lock)).filter(m => {
    const [k, v] = m.target.split(/:(.*)/s); if (k === 'module') return allowed(l, v) && !vacant(l, v); if (k === 'page') return allowed(l, 'pages'); if (k === 'door') { const d = get('SELECT * FROM doors WHERE id=?', v); return allowed(l, 'doors') && !!d?.enabled && l.can(d.lock); } if (k === 'menu') return depth < 4 && menu(l, m.id, depth + 1).length > 0; return k !== 'admin' || l.can('OPERATOR');
  }).map(m => ({ id: m.id, hotkey: m.hotkey, label: m.label, descr: m.descr, target: m.target, web: m.target.startsWith('module:') ? !!modules.get(m.target.slice(7))?.web : undefined }));
}
export const menuTree = l => { const walk = (p, d) => d > 4 ? [] : menu(l, p, d).map(m => m.target === 'menu' ? { ...m, items: walk(m.id, d + 1), screen: inBrowser('menu:' + m.id) } : m).filter(m => m.target !== 'menu' || m.items.length); return walk(0, 0); };
export const rpc = { ...screens, ...vars, shell: l => ({ me: me(l.user), menu: menuTree(l), mods: forClient(l).map(m => ({ ...m, screen: inBrowser(m.id) })), theme: setting('account', 'theme'), terminal: ask(l, 'shell')[0]?.[1] || null, badges: Object.fromEntries(ask(l, 'badge').map(([m, n]) => [m.id, n])), who: online(l.user) }) };
