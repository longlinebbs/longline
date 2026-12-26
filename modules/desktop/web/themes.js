// What a theme is, beyond its colors, which are in desktop.css under the same name: the pictures it draws, the wallpaper it comes with and the sounds that go with it.
// Icons are the board's own dots; `ramp` puts them in the shades of one color, and `line` draws the same things as outlines on a small tile.
export const STYLE = {
  classic: {}, contrast: {}, classic95: {}, online96: {},
  midnight: { line: ['#dbe6ff', '#8fb2ff'], tile: '#1c2140', round: 5 },
  amber: { ramp: [[26, 15, 2], [255, 205, 110]] },
  green: { line: ['#7dff9d', '#c9ffd6'], tile: '#03170d', round: 0 },
  platinum: { ramp: [[38, 38, 40], [252, 252, 252]] },
  neon: { line: ['#48f5ff', '#ff66d6'], tile: '#190d35', round: 3 },
  modern: { line: ['#23324a', '#2455bd'], tile: '#e6edfb', round: 6 },
};
// Outlines on 24 by 24: what the thing is, and what is in it.
const person = 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 19c0-5 10-5 10 0z', star = 'M12 4l2.4 5.2 5.6.6-4.2 3.8 1.2 5.6-5-2.9-5 2.9 1.2-5.6L4 9.8l5.6-.6z', ring = 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16z';
export const LINES = {
  mail: ['M4 6.5h16v11H4z', 'M4 7l8 6 8-6'], write: ['M6 4h12v16H6z', 'M9 8h6M9 11h6M9 15h3'], chat: ['M4 5h12v8H9l-3 3v-3H4z', 'M18.500 9H20v7h-1v3l-3-3h-6'], im: ['M4 5h16v11h-8l-4 4v-4H4z', 'M8 9h8M8 12h5'], friends: [person, 'M15.500 11.500a2.700 2.700 0 1 0 0-5.400M16 14.500c3 0 4 2 4 4.500h-3'], forums: ['M4 5h16v12H4zM8 17v3M16 17v3', 'M7 8h4v3H7zM13.500 8H17M13.500 11H17M7 14h10'],
  files: ['M5 4h12l2 2v14H5z', 'M8 4v5h7V4M8 20v-6h8v6'], games: ['M5 14h14v5H5zM12 14V9', 'M12 9a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z'], menu: ['M4 4h7v7H4zM13 13h7v7h-7z', 'M13 4h7v7h-7zM4 13h7v7H4z'], who: [person, 'M17 6h3v3h-3zM17 13h3'], help: [ring, 'M9.500 10a2.500 2.500 0 1 1 3.500 2.300c-.8.4-1 .9-1 1.700M12 16.500v.500'], page: ['M6 4h12v16H6z', 'M9 8h6M9 11h6M9 14h4'],
  qwk: ['M4 5h16v9M4 5v9h4', 'M4 5.500l8 5 8-5M12 13v7M9 17l3 3 3-3'],
  art: ['M4 5h16v14H4z', 'M4 16l5-5 4 4 3-3 4 4M15 9h1'], music: ['M9 17V5h10v10', 'M9 17a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0zM19 15a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0z'], videos: ['M4 6h16v12H4z', 'M10 9l5 3-5 3z'], polls: ['M4 20h16', 'M7 20v-6M12 20V6M17 20v-9'], doors: ['M7 20V4h10v16M4 20h16', 'M14 12h.500'], search: ['M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13z', 'M15.500 15.500L20 20'], registry: ['M5 4h14v16H5z', 'M8.500 8h7v4h-7zM8.500 16h7'],
  account: ['M8 15.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z', 'M11.500 12H20v3M17 12v3'], admin: ['M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M12 4v3M12 17v3M4 12h3M17 12h3M6.500 6.500l2 2M15.500 15.500l2 2M17.500 6.500l-2 2M8.500 15.500l-2 2'], terminal: ['M4 5h16v14H4z', 'M7 9l3 3-3 3M12 15h5'], casino: [ring, 'M12 4v4M12 16v4M4 12h4M16 12h4'], lantern: ['M9 8h6l1 10H8zM12 4v4M7 20h10', 'M12 11v4'], star: [star, ''],
  bounties: ['M12 20a5 5 0 1 0 0-10 5 5 0 0 0 0 10z', 'M8 4l3 6M16 4l-3 6'], keyword: ['M3.500 7h17v10h-17z', 'M6.500 10h1M10 10h1M13.500 10h1M17 10h.500M8 14h8'], home: ['M6 11v9h12v-9M4 12l8-8 8 8', 'M10 20v-5h4v5'], desktop: ['M4 5h16v11H4zM9 20h6M12 16v4', 'M7 8h5v4H7z'], calendar: ['M4 6h16v14H4zM8 4v4M16 4v4', 'M4 10.500h16M8 14h2M14 14h2'], notepad: ['M6 5h12v15H6zM9 3.500v3M15 3.500v3', 'M9 11h6M9 14h6'],
  inbox: ['M4 13l3-8h10l3 8v6H4z', 'M4 13h5l1 2h4l1-2h5'], sent: ['M4 12L20 5l-5 15-4-6z', 'M11 14l9-9'], trash: ['M6 8h12l-1 12H7z', 'M4.500 8h15M10 5h4M10 11v6M14 11v6'], starred: [star, ''], notices: ['M6.500 16v-5a5.500 5.500 0 0 1 11 0v5l1.500 2H5z', 'M10 20.500h4'], folder: ['M4 6h6l2 2h8v11H4z', 'M4 11h16'], control: ['M6 4v16M12 4v16M18 4v16', 'M4 8h4M10 14h4M16 9h4'], opened: ['M9 4h10v16H9', 'M4 12h9M10 9l3 3-3 3'], closed: ['M7 4h10v16H7z', 'M14 12h.500'],
};

/* ---------- the wallpaper that comes with each theme ---------- */
const some = seed => { let s = seed; return () => (s = s * 16807 % 2147483647) / 2147483647; }, size = (c, w, h) => { c.width = Math.ceil(w); c.height = Math.ceil(h); return c.getContext('2d'); };
const WALL = {
  // Clouds in a morning sky, in large dots.
  online96(c, w, h) { const g = size(c, w / 3, h / 3), W = c.width, H = c.height, sky = ['#1d55bd', '#2a66cc', '#3a78da', '#4d8ae4', '#639cec', '#7cb0f3', '#98c4f8', '#b4d6fc'], r = some(5), band = H / sky.length; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const f = y / band, i = Math.floor(f); g.fillStyle = sky[Math.min(7, i + (f - i > [[.15, .65], [.9, .4]][y & 1][x & 1] ? 1 : 0))]; g.fillRect(x, y, 1, 1); }
    for (let n = 0; n < Math.max(5, W * H / 9000); n++) { const x = r() * W, y = H * (.08 + r() * .8), s = 9 + r() * 16; for (const [col, up] of [['#a9ccf7', 2], ['#dcebff', 0]]) { g.fillStyle = col; for (let i = -2; i <= 2; i++) { const R = s * (1 - Math.abs(i) * .28) * .62; for (let k = -Math.floor(R); k <= 0; k++) { const half = Math.sqrt(R * R - k * k); g.fillRect(Math.round(x + i * s * .62 - half), Math.round(y + k * .75) + up, Math.round(half * 2), 1); } } } } },
  // A quiet sky full of stars, and no ground.
  midnight(c, w, h) { const g = size(c, w / 3, h / 3), W = c.width, H = c.height, r = some(9), sky = ['#0b1122', '#0d1427', '#10182b', '#131c33', '#17213c'], band = H / sky.length; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const f = y / band, i = Math.floor(f); g.fillStyle = sky[Math.min(4, i + (f - i > [[.15, .65], [.9, .4]][y & 1][x & 1] ? 1 : 0))]; g.fillRect(x, y, 1, 1); } for (let n = 0; n < W * H / 230; n++) { const k = r(), x = r() * W | 0, y = r() * H | 0; g.fillStyle = k > .96 ? '#f4f8ff' : k > .8 ? '#b9d8ff' : k > .45 ? '#56709c' : '#2d3b5c'; g.fillRect(x, y, 1, 1); if (k > .985) { g.fillStyle = '#6f8fc4'; g.fillRect(x - 1, y, 1, 1); g.fillRect(x + 1, y, 1, 1); g.fillRect(x, y - 1, 1, 1); g.fillRect(x, y + 1, 1, 1); } } },
  // A dark tube with faint lines across it.
  amber(c, w, h) { const g = size(c, w, h), b = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2); b.addColorStop(0, '#2a1b08'); b.addColorStop(1, '#120b03'); g.fillStyle = b; g.fillRect(0, 0, w, h); g.fillStyle = '#ffb74d0b'; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 2); return true; },
  green(c, w, h) { const g = size(c, w, h); g.fillStyle = '#03170d'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 32) { g.fillStyle = x % 160 ? '#0a2a18' : '#103d23'; g.fillRect(x, 0, 1, h); } for (let y = 0; y < h; y += 32) { g.fillStyle = y % 160 ? '#0a2a18' : '#103d23'; g.fillRect(0, y, w, 1); } return true; },
  platinum(c, w, h) { const g = size(c, w, h); g.fillStyle = '#b9bcc6'; g.fillRect(0, 0, w, h); g.fillStyle = '#c6c9d2'; for (let x = 0; x < w; x += 6) g.fillRect(x, 0, 2, h); g.fillStyle = '#adb0bb'; for (let x = 4; x < w; x += 6) g.fillRect(x, 0, 1, h); return true; },
  // A road of light to a low sun. It stands still.
  neon(c, w, h) { const g = size(c, w, h), y0 = Math.round(h * .62), sky = g.createLinearGradient(0, 0, 0, y0); sky.addColorStop(0, '#0d0620'); sky.addColorStop(.7, '#2a0f55'); sky.addColorStop(1, '#6a1f7a'); g.fillStyle = sky; g.fillRect(0, 0, w, y0); const r = some(3); for (let n = 0; n < w * h / 9000; n++) { g.fillStyle = r() > .7 ? '#48f5ff' : '#c9b2f0'; g.fillRect(r() * w | 0, r() * y0 * .8 | 0, 2, 2); }
    const R = Math.min(w, h) * .2, sun = g.createLinearGradient(0, y0 - R, 0, y0); sun.addColorStop(0, '#ffd27a'); sun.addColorStop(1, '#ff4fb8'); g.save(); g.beginPath(); g.arc(w / 2, y0, R, Math.PI, 0); g.clip(); g.fillStyle = sun; g.fillRect(w / 2 - R, y0 - R, R * 2, R); g.fillStyle = '#4a1868'; for (let i = 0; i < 5; i++) g.fillRect(w / 2 - R, y0 - R * .56 + i * R * .125, R * 2, 2 + i * 1.5); g.restore();
    g.fillStyle = '#12062a'; g.fillRect(0, y0, w, h - y0); g.strokeStyle = '#a03bb0'; g.lineWidth = 1.5; g.beginPath(); for (let i = 0; i < 12; i++) { const y = y0 + (h - y0) * (i / 11) ** 2.1; g.moveTo(0, y); g.lineTo(w, y); } for (let i = -22; i <= 22; i++) { g.moveTo(w / 2 + i * w * .022, y0); g.lineTo(w / 2 + i * w * .16, h); } g.stroke(); g.fillStyle = '#48f5ff'; g.fillRect(0, y0 - 1, w, 2); return true; },
  modern(c, w, h) { const g = size(c, w, h), b = g.createLinearGradient(0, 0, w, h); b.addColorStop(0, '#eef3fb'); b.addColorStop(1, '#d7e2f5'); g.fillStyle = b; g.fillRect(0, 0, w, h); const m = Math.max(w, h); for (const [x, y, s, col] of [[.82, .12, .34, '#c4d6f4'], [.95, .55, .24, '#b3c9f0'], [.2, .98, .36, '#cbdaf5'], [.52, 1.1, .3, '#e3ebfa']]) { g.fillStyle = col; g.beginPath(); g.arc(x * w, y * h, s * m, 0, 7); g.fill(); } return true; },
};
// Paints it, and says 'dots' or 'smooth'. False when the theme has none of its own to paint.
export const ownWall = (c, w, h, theme) => WALL[theme] ? WALL[theme](c, w, h) ? 'smooth' : 'dots' : '';

/* ---------- the sounds that go with each theme ---------- */
// k says how much there is to say: 1 for a message, 2 for mail, 3 for Welcome, and 0 for a message sent. t, b and x are tone, bell and hiss, from sounds.js.
export const TONES = {
  classic95: (k, { t, b }) => k ? [880, 1109, 1319].slice(0, k).forEach((f, i) => b(f, i * .14, .45, .1)) : t(880, 0, .05, .05, 'triangle'),
  online96: (k, { t }) => { const go = (f, at, d) => { t(f, at, d, .06, 'triangle'); t(f * 2, at, d, .02, 'sine'); }; if (!k) return go(988, 0, .05); for (let i = 0; i < k; i++) { go(784, i * .3, .1); go(1175, i * .3 + .11, .16); } },
  midnight: (k, { t, b }) => k ? [330, 247, 392].slice(0, k).forEach((f, i) => b(f, i * .26, 1.1, .12)) : t(330, 0, .08, .05),
  amber: (k, { t }) => { for (let i = 0; i < (k || 1); i++) t(k ? 880 : 660, i * .17, k ? .11 : .05, .07, 'sine'); },
  green: (k, { t, x }) => { for (let i = 0; i < (k ? k * 2 : 1); i++) { x(i * .07, .018, .35, 2600, 2); t(1900, i * .07, .014, .04, 'square'); } },
  platinum: (k, { t, x }) => { for (let i = 0; i < (k || 1); i++) { x(i * .13, .02, .5, 3400, 1.5); t(1500, i * .13 + .015, .02, .06, 'triangle'); x(i * .13 + .05, .015, .25, 2200, 1.5); } },
  neon: (k, { t }) => { const l = [523, 659, 784, 1047, 1319, 1568]; if (!k) return t(1047, 0, .05, .04, 'square'); l.slice(0, 2 + k + (k > 2 ? 1 : 0)).forEach((f, i) => t(f, i * .065, .06, .045, 'square')); },
  modern: (k, { t }) => { for (let i = 0; i < (k > 1 ? 2 : 1); i++) t([740, 988][i], i * .13, k ? .2 : .06, .06, 'sine'); },
};
