// What `longline module new NAME --game` writes: a small game that runs in the browser only, and uses everything the board offers one.
export function starterGame(id, title) {
  const json = { name: title, version: '1.0', descr: 'Hit the dot as often as you can in twenty seconds.', author: '', page: 'index.html', size: [800, 500], stats: [{ key: 'hits', label: 'Most hits', type: 'points' }, { key: 'fastest', label: 'Fastest hit', type: 'time' }, { key: 'sharp', label: 'Ten in a row', type: 'done' }] };
  const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<style>html, body { margin: 0; height: 100%; background: #10201f; overflow: hidden; } canvas { display: block; width: 100%; height: 100%; object-fit: contain; cursor: crosshair; touch-action: none; }</style>
<script src="longline.js"></script></head>
<body><canvas width="800" height="500"></canvas>
<script type="module">
// Everything here is yours to change. The guide is docs/GAMES.md.
const board = await Longline.ready; // who is playing, and the settings that were kept on this computer
const cv = document.querySelector('canvas'), g = cv.getContext('2d'), LONG = 20000;
let on = false, round = 0, end = 0, hits = 0, row = 0, fast = Infinity, dot = { x: 400, y: 250 }, since = 0, last = await board.load('last'), top = await board.top('hits', 5), loud = board.settings.get('loud', true);

const beep = f => { if (!loud) return; const a = beep.a ??= new AudioContext(), o = a.createOscillator(), v = a.createGain(); o.frequency.value = f; v.gain.setValueAtTime(.1, a.currentTime); v.gain.exponentialRampToValueAtTime(.001, a.currentTime + .15); o.connect(v).connect(a.destination); o.start(); o.stop(a.currentTime + .15); };
const next = () => { dot = { x: 40 + Math.random() * 720, y: 60 + Math.random() * 400 }; since = performance.now(); };
const start = () => { on = true; round++; hits = row = 0; fast = Infinity; end = performance.now() + LONG; next(); };
async function over() {
  // Somebody may start again while the board answers. So this round's numbers are put aside first, and are not looked at again.
  const mine = round, got = hits, best = fast; on = false; last = { hits: got, at: Date.now() };
  await board.save('last', last);                                 // kept on the board, for this player
  if (got) { const r = await board.score('hits', got); if (r.record && mine === round) beep(880); }
  if (best < Infinity) await board.score('fastest', Math.round(best)); // a time is in thousandths of a second
  top = await board.top('hits', 5);
}
cv.onpointerdown = e => {
  if (e.button) return; // only the main button, or a finger
  const r = cv.getBoundingClientRect(), k = Math.min(r.width / 800, r.height / 500), x = (e.clientX - r.left - (r.width - 800 * k) / 2) / k, y = (e.clientY - r.top - (r.height - 500 * k) / 2) / k; // the picture keeps its shape, with bars beside it on another screen
  if (!on) return start();
  if (Math.hypot(x - dot.x, y - dot.y) < 26) { hits++; row++; fast = Math.min(fast, performance.now() - since); beep(440 + hits * 10); if (row === 10) board.score('sharp'); next(); } else { row = 0; beep(110); }
};
addEventListener('keydown', e => { if (e.key === 's') { loud = !loud; board.settings.set('loud', loud); } });
(function draw() {
  g.fillStyle = '#10201f'; g.fillRect(0, 0, 800, 500); g.fillStyle = '#ffdf8a'; g.font = '20px sans-serif'; g.textAlign = 'left';
  if (on) { const left = end - performance.now(); if (left <= 0) over(); g.fillText(\`Hits \${hits}\`, 20, 32); g.fillText(\`\${Math.max(0, left / 1000).toFixed(1)}\`, 730, 32); g.beginPath(); g.arc(dot.x, dot.y, 26, 0, 7); g.fillStyle = '#e8596c'; g.fill(); }
  else { g.textAlign = 'center'; g.font = '30px sans-serif'; g.fillText(\`Hello, \${board.player.name}. Press to start.\`, 400, 110); g.font = '18px sans-serif'; g.fillStyle = '#dfebe8'; if (last) g.fillText(\`Last time you hit it \${last.hits} times.\`, 400, 150); top.rows.forEach((r, i) => g.fillText(\`\${r.place}.  \${r.name}  \${r.value}\`, 400, 210 + i * 28)); g.fillText(\`S turns the sound \${loud ? 'off' : 'on'}\`, 400, 470); }
  requestAnimationFrame(draw);
})();
</script></body></html>
`;
  return new Map([['game.json', JSON.stringify(json, null, 2) + '\n'], ['assets/index.html', page]]);
}
