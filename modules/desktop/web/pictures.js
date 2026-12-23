// Pictures that take a moment to come, such as the board's own wallpaper. Everybody who asks for the same one waits for the same answer. One that failed is
// forgotten, so that the next to ask tries again; nothing tries again by itself.
export function pictures(load) {
  const all = new Map(); // address -> { img, wait }
  return url => { let p = all.get(url); if (!p) { all.set(url, p = { img: null, wait: null }); p.wait = load(url).then(img => { p.img = img; return true; }, () => { all.delete(url); return false; }); } return p; };
}
// The last thing asked of each canvas. What comes late for an older one is not drawn over it.
export function turns() { const last = new WeakMap(); return canvas => { const mine = {}; last.set(canvas, mine); return () => last.get(canvas) === mine; }; }
