// The pictures. Each is 24 by 24 dots, made of boxes and lines, so there are no files to load and none came from anywhere else.
import { LINES, STYLE } from './themes.js';
const C = { k: '#10201f', w: '#ffffff', g: '#9aa8a5', d: '#55656a', t: '#0f6a66', T: '#5cc8bf', y: '#ffd75e', o: '#d9822b', r: '#c8313f', b: '#2f5fb0', B: '#8db8f0', n: '#7a4a1e', N: '#b98246', v: '#3f9b4f', V: '#9bdc7c', p: '#8a4fa3', P: '#e3a6e6', s: '#f2c79a', c: '#f4f1e4' };
// A box is [colour, x, y, width, height]. A line is [colour, x, y, x2, y2, 'l'].
const ART = {
  mail: [['k', 1, 5, 22, 15], ['c', 2, 6, 20, 13], ['g', 2, 18, 11, 11, 'l'], ['g', 21, 18, 12, 11, 'l'], ['k', 2, 6, 11, 14, 'l'], ['k', 21, 6, 12, 14, 'l'], ['r', 17, 7, 3, 3]],
  write: [['k', 2, 2, 15, 20], ['w', 3, 3, 13, 18], ['B', 5, 6, 9, 1], ['B', 5, 9, 9, 1], ['B', 5, 12, 6, 1], ['B', 5, 15, 4, 1], ['k', 21, 6, 11, 17, 'l'], ['y', 21, 7, 12, 17, 'l'], ['y', 20, 6, 11, 16, 'l'], ['o', 22, 7, 13, 17, 'l'], ['r', 20, 4, 3, 3], ['k', 10, 17, 2, 2]],
  chat: [['k', 1, 2, 15, 10], ['T', 2, 3, 13, 8], ['k', 4, 12, 3, 2], ['T', 4, 11, 2, 2], ['t', 4, 5, 9, 1], ['t', 4, 8, 6, 1], ['k', 8, 10, 15, 10], ['y', 9, 11, 13, 8], ['k', 17, 20, 3, 2], ['y', 18, 19, 1, 2], ['n', 11, 13, 9, 1], ['n', 11, 16, 6, 1]],
  im: [['k', 1, 3, 22, 14], ['w', 2, 4, 20, 12], ['k', 5, 17, 4, 4], ['w', 6, 16, 2, 4], ['y', 13, 5, 4, 4], ['y', 9, 9, 7, 2], ['o', 9, 10, 6, 1], ['y', 10, 11, 3, 2], ['y', 9, 13, 2, 2], ['o', 13, 5, 1, 4]],
  friends: [['k', 3, 3, 8, 8], ['s', 4, 4, 6, 6], ['n', 4, 3, 6, 2], ['k', 1, 12, 12, 10], ['t', 2, 13, 10, 9], ['k', 13, 5, 8, 8], ['s', 14, 6, 6, 6], ['y', 14, 5, 6, 2], ['k', 11, 14, 12, 8], ['r', 12, 15, 10, 7], ['k', 5, 6, 1, 1], ['k', 8, 6, 1, 1], ['k', 15, 8, 1, 1], ['k', 18, 8, 1, 1]],
  forums: [['n', 1, 2, 22, 18], ['N', 3, 4, 18, 14], ['w', 4, 5, 7, 6], ['g', 5, 7, 5, 1], ['g', 5, 9, 3, 1], ['y', 13, 5, 7, 5], ['V', 4, 12, 6, 5], ['B', 12, 11, 8, 6], ['g', 13, 13, 6, 1], ['g', 13, 15, 4, 1], ['r', 7, 5, 1, 1], ['r', 16, 5, 1, 1], ['n', 4, 20, 2, 3], ['n', 18, 20, 2, 3]],
  files: [['k', 2, 2, 20, 20], ['b', 3, 3, 18, 18], ['k', 21, 2, 1, 2], ['g', 7, 3, 10, 7], ['k', 13, 4, 3, 5], ['w', 5, 12, 14, 9], ['B', 7, 14, 10, 1], ['B', 7, 17, 7, 1]],
  games: [['k', 2, 15, 20, 7], ['d', 3, 16, 18, 5], ['r', 16, 14, 4, 2], ['k', 9, 7, 3, 9], ['g', 10, 8, 1, 8], ['k', 7, 1, 7, 7], ['r', 8, 2, 5, 5], ['P', 9, 3, 2, 1], ['y', 5, 18, 3, 1], ['T', 14, 18, 5, 1]],
  menu: [['k', 2, 2, 9, 9], ['T', 3, 3, 7, 7], ['k', 13, 2, 9, 9], ['y', 14, 3, 7, 7], ['k', 2, 13, 9, 9], ['r', 3, 14, 7, 7], ['k', 13, 13, 9, 9], ['B', 14, 14, 7, 7]],
  who: [['k', 7, 2, 10, 10], ['s', 8, 3, 8, 8], ['n', 8, 2, 8, 3], ['k', 10, 7, 1, 1], ['k', 13, 7, 1, 1], ['k', 4, 13, 16, 9], ['b', 5, 14, 14, 8], ['k', 16, 15, 7, 7], ['V', 17, 16, 5, 5]],
  help: [['k', 3, 2, 18, 20], ['b', 4, 3, 16, 18], ['w', 8, 5, 8, 2], ['w', 7, 6, 2, 3], ['w', 15, 6, 2, 5], ['w', 12, 10, 4, 2], ['w', 11, 11, 2, 4], ['w', 11, 17, 2, 2]],
  page: [['k', 4, 1, 16, 22], ['c', 5, 2, 14, 20], ['b', 11, 5, 3, 3], ['b', 9, 10, 5, 2], ['b', 11, 11, 3, 7], ['b', 9, 17, 7, 2]],
  art: [['k', 2, 4, 19, 15], ['N', 3, 5, 17, 13], ['k', 13, 13, 4, 3], ['c', 14, 14, 2, 2], ['r', 5, 7, 3, 3], ['y', 10, 6, 3, 3], ['T', 15, 7, 3, 3], ['V', 5, 13, 3, 3], ['k', 22, 1, 15, 12, 'l'], ['o', 22, 2, 16, 12, 'l']],
  music: [['k', 8, 2, 13, 4], ['b', 9, 3, 11, 2], ['k', 8, 2, 3, 16], ['b', 9, 3, 1, 13], ['k', 18, 2, 3, 14], ['b', 19, 3, 1, 11], ['k', 3, 14, 8, 7], ['T', 4, 15, 6, 5], ['w', 5, 16, 2, 1], ['k', 13, 12, 8, 7], ['T', 14, 13, 6, 5], ['w', 15, 14, 2, 1]],
  videos: [['k', 8, 5, 4, 1, 'l'], ['k', 15, 5, 20, 1, 'l'], ['n', 1, 5, 22, 16], ['k', 3, 7, 14, 12], ['T', 4, 8, 12, 10], ['w', 8, 10, 2, 6], ['w', 10, 11, 1, 4], ['w', 11, 12, 1, 2], ['y', 19, 8, 2, 2], ['g', 19, 12, 2, 2], ['k', 4, 21, 3, 2], ['k', 17, 21, 3, 2]],
  qwk: [['k', 1, 2, 22, 14], ['c', 2, 3, 20, 12], ['k', 2, 3, 11, 10, 'l'], ['k', 21, 3, 12, 10, 'l'], ['k', 9, 10, 6, 7], ['k', 6, 16, 12, 2], ['k', 8, 18, 8, 2], ['k', 10, 20, 4, 2], ['v', 10, 11, 4, 6], ['v', 8, 16, 8, 1], ['v', 9, 17, 6, 1], ['v', 10, 18, 4, 1], ['v', 11, 19, 2, 1]],
  polls: [['k', 2, 9, 20, 13], ['b', 3, 10, 18, 11], ['k', 7, 11, 10, 2], ['k', 7, 1, 10, 11], ['w', 8, 2, 8, 10], ['v', 9, 6, 11, 8, 'l'], ['v', 11, 8, 14, 4, 'l'], ['B', 6, 16, 12, 2]],
  doors: [['k', 5, 1, 14, 22], ['N', 6, 2, 12, 20], ['n', 8, 4, 8, 7], ['n', 8, 13, 8, 7], ['N', 9, 5, 6, 5], ['N', 9, 14, 6, 5], ['y', 15, 11, 2, 2]],
  search: [['k', 3, 2, 12, 12], ['g', 2, 4, 14, 8], ['B', 4, 4, 10, 8], ['w', 5, 5, 4, 2], ['k', 13, 13, 21, 21, 'l'], ['n', 14, 13, 22, 21, 'l'], ['n', 13, 14, 21, 22, 'l']],
  registry: [['k', 1, 4, 22, 17], ['c', 2, 5, 20, 15], ['r', 2, 5, 20, 2], ['k', 4, 9, 7, 8], ['s', 5, 10, 5, 6], ['n', 5, 10, 5, 2], ['g', 13, 10, 7, 1], ['g', 13, 13, 7, 1], ['g', 13, 16, 5, 1]],
  account: [['k', 2, 7, 10, 10], ['y', 3, 8, 8, 8], ['k', 5, 10, 4, 4], ['c', 6, 11, 2, 2], ['k', 11, 10, 12, 4], ['y', 11, 11, 11, 2], ['k', 16, 13, 3, 4], ['y', 17, 12, 1, 4], ['k', 20, 13, 3, 3], ['y', 21, 12, 1, 3]],
  admin: [['k', 2, 3, 20, 18], ['g', 3, 4, 18, 16], ['k', 6, 6, 2, 12], ['k', 11, 6, 2, 12], ['k', 16, 6, 2, 12], ['r', 5, 13, 4, 3], ['y', 10, 8, 4, 3], ['V', 15, 11, 4, 3]],
  terminal: [['k', 1, 2, 22, 16], ['g', 2, 3, 20, 14], ['k', 4, 5, 16, 10], ['V', 6, 7, 1, 1], ['V', 7, 8, 1, 1], ['V', 6, 9, 1, 1], ['V', 9, 10, 4, 1], ['k', 5, 19, 14, 3], ['g', 6, 20, 12, 1]],
  casino: [['k', 4, 3, 16, 18], ['k', 3, 6, 18, 12], ['r', 5, 4, 14, 16], ['r', 4, 7, 16, 10], ['w', 10, 4, 4, 3], ['w', 10, 17, 4, 3], ['w', 4, 10, 3, 4], ['w', 17, 10, 3, 4], ['w', 8, 8, 8, 8], ['r', 10, 10, 4, 4]],
  lantern: [['k', 9, 1, 6, 3], ['y', 10, 2, 4, 1], ['k', 6, 4, 12, 3], ['n', 7, 5, 10, 1], ['k', 5, 7, 14, 12], ['y', 6, 8, 12, 10], ['o', 10, 11, 4, 6], ['w', 11, 13, 2, 3], ['k', 11, 7, 1, 3], ['k', 4, 19, 16, 3], ['n', 5, 20, 14, 1]],
  star: [['k', 1, 1, 22, 22], ['b', 2, 2, 20, 20], ['y', 11, 5, 2, 14], ['y', 5, 11, 14, 2], ['w', 10, 10, 4, 4], ['w', 5, 5, 1, 1], ['w', 18, 6, 1, 1], ['w', 6, 18, 1, 1], ['P', 17, 17, 2, 2]],
  bounties: [['k', 7, 2, 10, 5], ['r', 8, 2, 3, 6], ['b', 13, 2, 3, 6], ['k', 6, 8, 12, 14], ['k', 5, 10, 14, 10], ['y', 7, 9, 10, 12], ['y', 6, 11, 12, 8], ['o', 11, 11, 2, 8], ['o', 10, 12, 1, 1]],
  keyword: [['k', 1, 6, 22, 13], ['g', 2, 7, 20, 11], ['w', 4, 9, 3, 2], ['w', 8, 9, 3, 2], ['w', 12, 9, 3, 2], ['w', 16, 9, 4, 2], ['w', 5, 12, 3, 2], ['w', 9, 12, 3, 2], ['w', 13, 12, 3, 2], ['w', 17, 12, 3, 2], ['y', 7, 15, 10, 2]],
  home: [['k', 11, 2, 1, 13, 'l'], ['k', 12, 2, 22, 13, 'l'], ['r', 10, 4, 4, 2], ['r', 7, 7, 10, 3], ['r', 4, 10, 16, 2], ['k', 3, 12, 18, 10], ['c', 4, 12, 16, 9], ['n', 10, 15, 4, 7], ['y', 6, 14, 3, 3], ['y', 16, 14, 3, 3]],
  desktop: [['k', 1, 3, 22, 18], ['T', 2, 4, 20, 16], ['k', 4, 6, 11, 9], ['w', 5, 9, 9, 5], ['t', 5, 7, 9, 2], ['k', 10, 10, 11, 9], ['w', 11, 13, 9, 5], ['r', 11, 11, 9, 2]],
  calendar: [['k', 2, 3, 20, 19], ['w', 3, 8, 18, 13], ['r', 3, 4, 18, 4], ['k', 6, 1, 2, 5], ['k', 16, 1, 2, 5], ['g', 5, 10, 3, 3], ['g', 10, 10, 3, 3], ['g', 15, 10, 3, 3], ['g', 5, 15, 3, 3], ['y', 10, 15, 3, 3], ['g', 15, 15, 3, 3]],
  notepad: [['k', 3, 2, 18, 20], ['y', 4, 5, 16, 16], ['d', 4, 3, 16, 3], ['w', 6, 3, 2, 2], ['w', 11, 3, 2, 2], ['w', 16, 3, 2, 2], ['n', 6, 9, 11, 1], ['n', 6, 12, 12, 1], ['n', 6, 15, 8, 1]],
  inbox: [['k', 2, 3, 20, 18], ['c', 3, 4, 18, 16], ['k', 3, 13, 18, 1], ['b', 3, 14, 18, 6], ['c', 8, 14, 8, 3], ['k', 8, 14, 1, 3], ['k', 15, 14, 1, 3], ['k', 8, 17, 8, 1], ['g', 6, 7, 12, 1], ['g', 6, 9, 12, 1]],
  sent: [['k', 2, 3, 20, 18], ['c', 3, 4, 18, 16], ['v', 7, 11, 8, 3], ['v', 13, 7, 2, 11], ['v', 15, 9, 2, 7], ['v', 17, 11, 2, 3]],
  trash: [['k', 9, 2, 6, 3], ['k', 4, 4, 16, 3], ['g', 5, 5, 14, 1], ['k', 6, 7, 12, 15], ['g', 7, 8, 10, 13], ['d', 9, 9, 1, 11], ['d', 12, 9, 1, 11], ['d', 14, 9, 1, 11]],
  starred: [['o', 11, 2, 2, 20], ['y', 10, 5, 4, 13], ['y', 2, 8, 20, 4], ['y', 5, 11, 14, 4], ['y', 6, 14, 5, 4], ['y', 13, 14, 5, 4], ['y', 5, 17, 3, 4], ['y', 16, 17, 3, 4], ['y', 11, 2, 2, 4]],
  notices: [['k', 10, 2, 4, 3], ['k', 6, 4, 12, 14], ['y', 7, 5, 10, 12], ['w', 8, 6, 2, 9], ['k', 3, 16, 18, 3], ['o', 4, 17, 16, 1], ['k', 9, 19, 6, 3], ['y', 10, 19, 4, 2]],
  folder: [['k', 1, 4, 10, 4], ['o', 2, 5, 8, 3], ['k', 1, 7, 22, 14], ['y', 2, 8, 20, 12], ['w', 2, 8, 20, 1], ['o', 2, 19, 20, 1]],
  control: [['k', 1, 2, 22, 20], ['g', 2, 3, 20, 18], ['k', 6, 5, 1, 14], ['k', 12, 5, 1, 14], ['k', 18, 5, 1, 14], ['r', 4, 13, 5, 3], ['y', 10, 7, 5, 3], ['T', 16, 11, 5, 3]],
  opened: [['k', 6, 2, 13, 21], ['T', 7, 3, 11, 19], ['k', 3, 4, 7, 19], ['N', 4, 5, 5, 17], ['y', 7, 13, 1, 2]],
  closed: [['k', 6, 2, 13, 21], ['n', 7, 3, 11, 19], ['N', 9, 5, 7, 7], ['N', 9, 14, 7, 7], ['y', 16, 12, 1, 2]],
};
const ALSO = { libs: 'files', lib: 'files', pages: 'page', forum: 'forums', mud: 'lantern', undertow: 'lantern', ashreach: 'lantern', trivia: 'help', dropfour: 'casino', wall: 'write', farports: 'star', door: 'doors', cosysop: 'admin', module: 'star', url: 'star' };
// Every picture knows what it is, so that it can be drawn again when the theme changes under it. A sample with a look of its own is drawn in that.
const made = new WeakMap(); let theme_ = 'classic';
function drawn(c, theme) {
  const { name, scale } = made.get(c), st = STYLE[theme] || {}, key = ART[name] ? name : ART[ALSO[name]] ? ALSO[name] : 'star'; c.classList.toggle('line', !!st.line);
  if (st.line) { const n = Math.ceil(24 * scale * 2), g = (c.width = c.height = n, c.getContext('2d')), [a, b] = LINES[key] || LINES.star; g.scale(n / 24, n / 24); g.fillStyle = st.tile; g.beginPath(); g.roundRect ? g.roundRect(.5, .5, 23, 23, st.round) : g.rect(.5, .5, 23, 23); g.fill(); g.lineWidth = scale < 1 ? 1.9 : 1.5; g.lineJoin = g.lineCap = 'round'; for (const [p, col] of [[a, st.line[0]], [b, st.line[1]]]) if (p) { g.strokeStyle = col; g.stroke(new Path2D(p)); } return; }
  c.width = c.height = 24; const g = c.getContext('2d'); for (const [col, x, y, a, b, line] of ART[key]) { g.fillStyle = C[col]; if (!line) { g.fillRect(x, y, a, b); continue; } const n = Math.max(Math.abs(a - x), Math.abs(b - y)); for (let i = 0; i <= n; i++) g.fillRect(Math.round(x + (a - x) * i / n), Math.round(y + (b - y) * i / n), 1, 1); }
  if (st.ramp) { const d = g.getImageData(0, 0, 24, 24), p = d.data, [lo, hi] = st.ramp; for (let i = 0; i < p.length; i += 4) { const k = (p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11) / 255; for (let n = 0; n < 3; n++) p[i + n] = lo[n] + (hi[n] - lo[n]) * k; } g.putImageData(d, 0, 0); }
}
export function icon(name, scale = 1) { if (name?.image) { const i = document.createElement('img'); i.className = 'ld-ico'; i.src = name.image; i.alt = ''; i.style.cssText = `width:${24 * scale}px;height:${24 * scale}px;object-fit:contain;image-rendering:auto`; return i; } const c = document.createElement('canvas'); c.className = 'ld-ico'; c.style.width = c.style.height = 24 * scale + 'px'; c.setAttribute('aria-hidden', 'true'); made.set(c, { name, scale }); drawn(c, theme_); return c; }
export function restyle(root, theme) { if (theme) { if (theme === theme_) return; theme_ = theme; } for (const c of root.querySelectorAll('.ld-ico')) if (made.has(c)) drawn(c, c.closest('[data-look]')?.dataset.look || theme_); }

/* ---------- the telephone line: behind the windows, and on the dial-up screen ---------- */
const pole = (g, x, foot, tall) => { g.fillStyle = '#6d4014'; g.fillRect(x, foot - tall, 3, tall); g.fillStyle = '#8f581f'; g.fillRect(x, foot - tall, 1, tall); g.fillStyle = '#7a4917'; g.fillRect(x - 9, foot - tall + 4, 21, 2); g.fillRect(x - 7, foot - tall + 11, 17, 2); g.fillStyle = '#c9d6d3'; for (const i of [-9, 10]) g.fillRect(x + i, foot - tall + 2, 2, 2); };
const sag = (x, a, b, y, deep) => { const t = (x - a) / (b - a); return y + deep * 4 * t * (1 - t); };
// Paints the outside, a third of its real size: the night, or first light, in the colors of the theme.
const PLAIN = { classic: '#0f4a48', classic95: '#008080', online96: '#3a78da', midnight: '#191d3a', amber: '#160f06', green: '#03170d', platinum: '#b9bcc6', neon: '#190d35', modern: '#e4ebf8', contrast: '#000000' };
// The telephone line in the colors of a theme that has only a few: what a dot becomes, from how bright it is.
const TINT = { amber: k => [18 + k * 300, 10 + k * 175, 2 + k * 40], green: k => [3 + k * 110, 20 + k * 300, 12 + k * 160], platinum: k => [150 + k * 150, 152 + k * 150, 160 + k * 145], neon: k => [22 + k * 230, 10 + k * 110, 48 + k * 250] }, SNOW = { amber: ['#ffd99a', '#c98a35'], midnight: ['#e4e6ff', '#8f95c8'], green: ['#c9ffd6', '#4fae6c'], neon: ['#f0dcff', '#9a6bd6'], platinum: ['#ffffff', '#cfd2da'] };
export function wallpaper(c, w, h, theme = 'classic', wall = 'lines') {
  if (wall === 'plain' || theme === 'contrast') { c.width = c.height = 1; const g = c.getContext('2d'); g.fillStyle = PLAIN[theme]; g.fillRect(0, 0, 1, 1); return; }
  night(c, w, h); const g = c.getContext('2d'), W = c.width, H = c.height; const tint = TINT[theme], day = !tint && theme !== 'midnight'; if (!day || wall === 'dawn') {
    const d = g.getImageData(0, 0, W, H), p = d.data, dim = day ? 1 : .72;
    for (let i = 0; i < p.length; i += 4) { const k = (p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11) / 255; if (tint) { const q = tint(k); p[i] = q[0]; p[i + 1] = q[1]; p[i + 2] = q[2]; } else if (wall === 'dawn') { const y = (i / 4 / W) / H; p[i] = (p[i] * .8 + 150 * y) * dim; p[i + 1] = (p[i + 1] * .7 + 70 * y) * dim; p[i + 2] = (p[i + 2] * .8 + 60 * (1 - y)) * dim; } else { p[i] = p[i] * .55 + k * 90; p[i + 1] = p[i + 1] * .45 + k * 40; p[i + 2] = p[i + 2] * .8 + 34 + k * 60; } } g.putImageData(d, 0, 0);
  }
  if (wall === 'snow') snow(g, W, H, SNOW[theme] || ['#f2f7f6', '#9dbcba']);
}
// Snow on the ground and on the arms of the poles, and some still coming down.
function snow(g, W, H, [bright, soft]) {
  const ground = H - 14, deep = x => 5 + Math.sin(x / 23) * 2 + Math.sin(x / 9 + 1) * 1.2; for (let x = 0; x < W; x++) { const y = Math.round(deep(x)); g.fillStyle = soft; g.fillRect(x, ground - y, 1, H - ground + y); g.fillStyle = bright; g.fillRect(x, ground - y, 1, y + 3 + (x * 7 % 3)); }
  const gap = 92; g.fillStyle = bright; for (let x = -30; x < W + gap; x += gap) { g.fillRect(x - 9, ground + 4 - 66 + 3, 21, 1); g.fillRect(x - 7, ground + 4 - 66 + 10, 17, 1); g.fillRect(x, ground + 4 - 66 - 1, 3, 1); }
  let s = 11; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < W * H / 260; i++) { g.fillStyle = rnd() > .6 ? bright : soft; const n = rnd() > .9 ? 2 : 1; g.fillRect(rnd() * W | 0, rnd() * ground | 0, n, n); }
}
function night(c, w, h) {
  const W = c.width = Math.ceil(w / 3), H = c.height = Math.ceil(h / 3), g = c.getContext('2d'), sky = ['#071d26', '#08242c', '#0a2c33', '#0c353a', '#0f3f41', '#164b48', '#24584b', '#45664a'], ground = H - 14, band = Math.ceil(ground / sky.length);
  for (let y = 0; y < ground; y++) for (let x = 0; x < W; x++) { const f = y / band, i = Math.floor(f), m = [[.1, .6], [.85, .35]][y & 1][x & 1]; g.fillStyle = sky[Math.min(sky.length - 1, i + (f - i > m ? 1 : 0))]; g.fillRect(x, y, 1, 1); }
  let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < W * H / 900; i++) { g.fillStyle = rnd() > .8 ? '#ffdf8a' : '#8fb3b4'; g.fillRect(rnd() * W | 0, rnd() * ground * .7 | 0, 1, 1); }
  g.fillStyle = '#0a2422'; for (let x = 0; x < W; x++) { const y = 6 + Math.sin(x / 37) * 4 + Math.sin(x / 13) * 2; g.fillRect(x, ground - y, 1, y); } g.fillStyle = '#061716'; g.fillRect(0, ground, W, H - ground);
  const gap = 92; for (let x = -30; x < W + gap; x += gap) for (const [d, o] of [[0, 2], [0, 9]]) { g.fillStyle = '#5b6f6e'; for (let i = 0; i < gap; i++) g.fillRect(x + i, Math.round(sag(i, 0, gap, ground - 62 + o + 1, 7)) + d, 1, 1); } for (let x = -30; x < W + gap; x += gap) pole(g, x, ground + 4, 66);
}
// The call going through: from a house, along the wires, to the board. `at` runs from 0 to 1.
export function callScene(c, at, t) {
  const W = c.width = 220, H = c.height = 76, g = c.getContext('2d'), foot = 68; g.fillStyle = '#08242c'; g.fillRect(0, 0, W, H); g.fillStyle = '#0c353a'; g.fillRect(0, 38, W, 30); g.fillStyle = '#8fb3b4'; for (const [x, y] of [[14, 8], [52, 14], [88, 5], [121, 17], [160, 9], [203, 14], [139, 6], [30, 22]]) g.fillRect(x, y, 1, 1); g.fillStyle = '#061716'; g.fillRect(0, foot, W, H - foot);
  g.fillStyle = '#5a2b24'; for (let i = 0; i < 12; i++) g.fillRect(17 - i, 38 + i, 2 + i * 2, 1); g.fillStyle = '#35504e'; g.fillRect(8, 50, 20, 18); g.fillStyle = at > 0 ? '#ffd75e' : '#1b302f'; g.fillRect(12, 54, 6, 6); g.fillStyle = '#12211f'; g.fillRect(21, 57, 5, 11);
  g.fillStyle = '#35504e'; g.fillRect(188, 34, 24, 34); g.fillStyle = '#4b6d6a'; g.fillRect(188, 34, 24, 2); for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) { g.fillStyle = at >= 1 ? '#ffd75e' : at > .66 && (x + y + Math.floor(t * 6)) % 3 === 0 ? '#5cc8bf' : '#12211f'; g.fillRect(191 + x * 7, 39 + y * 7, 4, 4); }
  const pts = [[28, 52], [62, 28], [112, 28], [162, 28], [188, 40]], y = x => { for (let i = 0; i < 4; i++) { const [a, ya] = pts[i], [b, yb] = pts[i + 1]; if (x <= b) { const k = (x - a) / (b - a); return ya + (yb - ya) * k + 5 * 4 * k * (1 - k); } } return 40; }, end = 28 + 160 * Math.min(1, at);
  for (let x = 28; x < 188; x++) { g.fillStyle = x < end ? '#ffd75e' : '#5b6f6e'; g.fillRect(x, Math.round(y(x)), 1, 1); } for (const x of [61, 111, 161]) pole(g, x, foot, 44); if (at > 0 && at < 1) { g.fillStyle = '#fff'; g.fillRect(Math.round(end) - 1, Math.round(y(end)) - 1, 3, 3); }
}
