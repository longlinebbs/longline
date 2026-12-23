// How the desktop looks and sounds for whoever is at it. The colors of each theme are in desktop.css, under the same names.
import { wallpaper } from './icons.js';
import { tune } from './sounds.js';

export const THEMES = { classic: 'Classic', midnight: 'Midnight', contrast: 'High contrast', auto: 'Automatic' }, WALLS = { lines: 'Night lines', dawn: 'First light', plain: 'Plain' };
export const TEXT = [[1, 'Ordinary'], [1.15, 'Larger'], [1.3, 'Largest']], SIZES = { small: 'Small', medium: 'Medium', large: 'Large' }, PIC = { small: 1.34, medium: 2, large: 2.67 };
export const START = { theme: 'classic', wall: 'lines', text: 1, icons: 'medium', still: false, volume: .8, quiet: [], welcome: true, friends: true, popup: true, times: false, hide: false };
const asks = q => matchMedia(q).matches;
export const themeOf = l => l.theme === 'auto' ? asks('(prefers-contrast: more)') ? 'contrast' : asks('(prefers-color-scheme: dark)') ? 'midnight' : 'classic' : l.theme;
export const calm = l => l.still || asks('(prefers-reduced-motion: reduce)');
export const paint = (canvas, w, h, l) => wallpaper(canvas, w, h, themeOf(l), l.wall);
// The theme goes on the whole page, not only the desktop, because questions and notices are drawn outside it.
export function wear(l) { const d = document.documentElement; d.dataset.desk = themeOf(l); d.style.setProperty('--ld-z', l.text); d.classList.toggle('ld-calm', calm(l)); tune(l); }
export function undress() { const d = document.documentElement; delete d.dataset.desk; d.style.removeProperty('--ld-z'); d.classList.remove('ld-calm'); }
