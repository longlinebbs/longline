// How the desktop looks and sounds for whoever is at it. The colors of each theme are in desktop.css, under the same names.
import { wallpaper } from './icons.js';
import { tune } from './sounds.js';

// The first is called classic in what is saved, from when it was the only one.
export const THEMES = { classic: 'Longline', classic95: 'Classic 95', midnight: 'Midnight', amber: 'Amber', contrast: 'High contrast', auto: 'Automatic' }, WALLS = { lines: 'Night lines', dawn: 'First light', snow: 'Snow', plain: 'Plain' };
export const TEXT = [[1, 'Ordinary'], [1.15, 'Larger'], [1.3, 'Largest']], SIZES = { small: 'Small', medium: 'Medium', large: 'Large' }, PIC = { small: 1.34, medium: 2, large: 2.67 };
export const START = { theme: 'classic', wall: 'lines', text: 1, icons: 'medium', still: false, volume: .8, quiet: [], welcome: true, friends: true, popup: true, times: false, hide: false };
// Classic 95 belongs on plain teal, so it brings that along, and takes it away again. A wallpaper that somebody chose stays.
export const wallFor = (theme, was, wall) => theme === 'classic95' && was !== theme && wall === 'lines' ? 'plain' : was === 'classic95' && theme !== was && wall === 'plain' ? 'lines' : wall;
const asks = q => matchMedia(q).matches;

/* ---------- the board's own look ---------- */
// What the sysop chose. A member whose theme or wallpaper is "board" sees that, with its seasons.
let board = null; const pictures = new Map(); // address -> an image that has loaded, or null while it has not
const today = (d = new Date()) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const seasonOf = (d = board, at = today()) => d?.seasons?.find(s => s.from <= s.to ? at >= s.from && at <= s.to : at >= s.from || at <= s.to) || null;
export const boardLook = (d = board) => { const s = seasonOf(d) || d || START; return { theme: s.theme || 'classic', wall: s.wall || 'lines' }; }, bannerOf = (d = board) => seasonOf(d)?.banner || d?.banner || '';
export const picUrl = (slot, d = board) => d?.pics?.[slot] ? `/dpic/${d.pics[slot]}` : '';
export function picture(url, then) { if (!url) return null; if (pictures.has(url)) return pictures.get(url); pictures.set(url, null); const i = new Image(); i.onload = () => { pictures.set(url, i); then?.(); }; i.onerror = () => {}; i.src = url; return null; }
export const setBoard = d => { board = d; };

export const themeOf = l => l.theme === 'board' ? asks('(prefers-contrast: more)') ? 'contrast' : themeOf(boardLook()) : l.theme === 'auto' ? asks('(prefers-contrast: more)') ? 'contrast' : asks('(prefers-color-scheme: dark)') ? 'midnight' : 'classic' : l.theme;
export const calm = l => l.still || asks('(prefers-reduced-motion: reduce)');
// `own` is the picture for a wallpaper of the board's own. Until it has come, the night shows.
export function paint(canvas, w, h, l, own = picUrl('wall')) {
  const t = themeOf(l), wall = l.wall === 'board' ? boardLook().wall : l.wall, img = wall === 'own' && t !== 'contrast' ? picture(own, () => canvas.isConnected && paint(canvas, w, h, l, own)) : null; canvas.classList.toggle('smooth', !!img); if (!img) return wallpaper(canvas, w, h, t, wall === 'own' ? 'lines' : wall);
  canvas.width = w; canvas.height = h; const k = Math.max(w / img.width, h / img.height), W = img.width * k, H = img.height * k; canvas.getContext('2d').drawImage(img, (w - W) / 2, (h - H) / 2, W, H);
}
// The theme goes on the whole page, not only the desktop, because questions and notices are drawn outside it.
export function wear(l) { const d = document.documentElement; d.dataset.desk = themeOf(l); d.style.setProperty('--ld-z', l.text); d.classList.toggle('ld-calm', calm(l)); tune(l); }
export function undress() { const d = document.documentElement; delete d.dataset.desk; d.style.removeProperty('--ld-z'); d.classList.remove('ld-calm'); }
