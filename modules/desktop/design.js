// What the sysop made of the desktop: its name and logo, the look and shortcuts people begin with, and the call. Members choose for themselves
// after that, and what they chose is theirs. Nothing here changes it.
import { get } from '../../lib/db.js';
import { audit, cfg, hasKey, int, isGuest, need, now, str, text, userById } from '../../lib/core.js';
import { allowed, forClient, modules } from '../../lib/modules.js';
import { menuTree } from '../../lib/menu.js';
let api, parts, THEMES, WALLS; export function init(a, p) { api = a; ({ parts, THEMES, WALLS } = p); }

const SPEEDS = ['instant', 'classic', '2400', '14400', '33600', '56000'], SLOTS = ['logo', 'wall', 'call'], NEW = 30 * 864e5;
const one = (list, v, d) => list.includes(v) ? v : d, sys = l => need(l.can('SYSOP'), 'Only the sysop can do that.', 403), pic = id => api.store.get('pic:' + int(id), null);
const kept = () => api.store.get('design', null), BLANK = { name: '', banner: '', featured: null, steps: true, hello: '', theme: 'classic', wall: 'lines', seasons: [], icons: null, number: '', welcome: '', speed: 'classic', bye: '', pics: {}, since: 0 };
export const now_ = () => ({ ...BLANK, ...kept() });
// A day of the year, as 12-01. February 29 is allowed, and in other years means the day after the 28th.
const day = v => { const m = String(v).match(/^(\d\d)-(\d\d)$/); need(m && +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m[1] - 1], 'A season needs the day it begins and the day it ends.'); return v; };
const wallOf = (v, pics) => { const w = one([...WALLS, 'own'], v, 'lines'); need(w !== 'own' || pics.wall, 'Choose a picture for the wallpaper first.'); return w; };
const hasLook = d => d.theme !== 'classic' || !['lines', 'theme'].includes(d.wall) || !!d.icons || d.seasons.length > 0;

export function save(l, { value }) {
  sys(l); const was = now_(), v = Object(value), pics = {}; for (const s of SLOTS) if (v.pics?.[s]) { need(pic(v.pics[s])?.slot === s, 'That picture is gone. Choose it again.'); pics[s] = int(v.pics[s]); }
  const number = str(v.number, 24); need(/^[\d() +.-]*$/.test(number) && (!number || (number.match(/\d/g) || []).length >= 3), 'A telephone number has digits, spaces and dashes.'); const f = v.featured && str(v.featured.to, 300) ? { to: parts.address(v.featured.to), text: str(v.featured.text, 80) } : null;
  need(!v.seasons || Array.isArray(v.seasons) && v.seasons.length <= 12, 'You can have 12 seasons.'); const seasons = (v.seasons || []).map(s => ({ name: parts.label(s?.name), from: day(s.from), to: day(s.to), theme: one(THEMES, s.theme, 'classic'), wall: wallOf(s.wall, pics), banner: str(s.banner, 160) }));
  const d = { name: str(v.name, 40), banner: str(v.banner, 160), featured: f, steps: v.steps !== false, hello: text(v.hello, 400), theme: one(THEMES, v.theme, 'classic'), wall: wallOf(v.wall, pics), seasons, icons: Array.isArray(v.icons) && v.icons.length ? parts.icons(v.icons) : null, number, welcome: text(v.welcome, 600), speed: one(SPEEDS, v.speed, 'classic'), bye: str(v.bye, 160), pics };
  d.since = hasLook(d) ? was.since || now() : 0; api.store.set('design', d); tidy(d); audit(l.user.name, 'Changed the design of the desktop'); api.broadcast({ design: true }); return d;
}
export function reset(l) { sys(l); api.store.del('design'); tidy(BLANK); audit(l.user.name, 'Put the design of the desktop back to normal'); api.broadcast({ design: true }); return now_(); }
// Pictures that were tried and not kept go when a design is saved.
function tidy(d) { const used = Object.values(d.pics); for (const [k] of api.store.list('pic:')) if (!used.includes(int(k.slice(4)))) api.store.del(k); }
// The browser has made the picture small and plain already. It is held here until the design that uses it is saved.
export function picture(l, { slot, data }) {
  sys(l); need(SLOTS.includes(slot), 'There is no place for that picture.'); const m = String(data).slice(0, 750000).match(/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/), b = m && Buffer.from(m[2], 'base64');
  need(b && String(data).length < 750000 && (m[1] === 'png' ? b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' : b[0] === 0xff && b[1] === 0xd8), 'That is not a picture the board can use.'); need(api.store.list('pic:').length < 40, 'Too many pictures were tried. Save the design, and try again.');
  const id = Math.max(now(), ...api.store.list('pic:').map(([k]) => int(k.slice(4)) + 1)); api.store.set('pic:' + id, { slot, type: 'image/' + m[1], data: m[2] }); return { id };
}
export function serve(l, id) { const p = pic(id); need(p && (Object.values(now_().pics).includes(int(id)) || l.can('SYSOP')), 'That picture is gone.', 404); return { name: `${p.slot}.${p.type === 'image/png' ? 'png' : 'jpg'}`, type: p.type, body: Buffer.from(p.data, 'base64') }; }

// What somebody can open, and whether an address is among it. A shortcut to a place that is closed to them is not even sent, because its name may say something.
const listed = (l, id) => { try { return allowed(l, id) ? modules.get(id).x.rpc.list(l, {}).map(x => x.id) : []; } catch { return []; } };
const sees = l => ({ guest: isGuest(l.user), mods: forClient(l).map(m => ({ id: m.id, name: m.name, kind: m.kind, views: m.views })), menu: menuTree(l), forums: listed(l, 'forums'), libs: listed(l, 'libs') });
function reach(to, s) {
  if (/^https?:/i.test(to)) return true; const [a, b] = to.replace(/^#\/?/, '').split('/'), id = { im: 'chat', door: 'doors' }[a] || a, has = x => s.mods.some(m => m.id === x), items = l => l.flatMap(m => [m, ...items(m.items || [])]);
  if (a === 'forums' && +b) return s.forums.includes(+b); if (a === 'lib' && +b) return s.libs.includes(+b); if (a === 'menu' && b) return items(s.menu).some(m => String(m.id) === b); if (a === 'door' || a === 'page') return items(s.menu).some(m => m.target === `${a}:${b}`); if (a === 'module') return has(b); if (['friends', 'notepad'].includes(a)) return !s.guest; if (['admin', 'design'].includes(a)) return false;
  return ['', 'home', 'desktop', 'menu', 'keywords', 'control', 'help', 'layouts'].includes(a) || has(id) || s.mods.some(m => m.views.includes(a));
}
function forEyes(l, d) { if (l.can('SYSOP') || !d.icons && !d.featured) return d; const s = sees(l), icons = d.icons?.map(x => x.in ? { ...x, in: x.in.filter(y => reach(y.to, s)) } : x).filter(x => x.in ? x.in.length : reach(x.to, s)); return { ...d, icons: icons?.length ? icons : null, featured: d.featured && reach(d.featured.to, s) ? d.featured : null }; }
// Whoever joined after the board got its look begins with it. Whoever was here before is asked, once.
export function forMember(l, mine) {
  const { since, ...d } = now_(), g = isGuest(l.user), board = !!since && (g || mine?.board === true || mine?.board === undefined && l.user.created >= since); return { design: forEyes(l, d), board, offer: !!since && !board && mine?.board === undefined };
}
// What somebody new has done already. After a month, or when they put it away, it is not asked any more.
export function steps(l, mine, friends) {
  const u = userById(l.user.id); if (!u || isGuest(u) || !now_().steps || mine?.steps?.hide || now() - u.created > NEW) return null; const done = mine?.steps?.done || [];
  return { chat: done.includes('chat'), post: !!get('SELECT 1 FROM posts WHERE uid=? AND deleted=0 LIMIT 1', u.id), about: Object.entries(u.profile || {}).some(([k, v]) => k !== 'location' && String(v).trim()), look: !!mine?.look, friend: friends > 0 };
}
// What the board holds for somebody else, so that the sysop can see the desktop as they will.
export function preview(l, { as }) {
  sys(l); const guest = as === 'guest', u = { id: 0, name: guest ? 'Guest 1234' : 'New member', status: guest ? 'guest' : 'active', class: guest ? 'GUEST' : cfg('new_class'), credits: 0, keys: '', keyset: new Set(), settings: {}, profile: {}, created: now() }, line = { user: u, can: k => hasKey(u, k), at() {}, event() {} };
  return { ...sees(line), name: u.name };
}
