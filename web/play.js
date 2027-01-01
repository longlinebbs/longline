// The page of a game that runs in a frame. The frame has an origin of its own: it cannot see this page, its cookie or anything else of the board, and
// asks for what it needs with messages. Only the calls below exist for it, and each of them is about this game and this player alone.
import { h, head, plural, size, stamp } from './ui.js';
import { assetOf, call, onModule, state } from './app.js';

const SANDBOX = 'allow-scripts allow-pointer-lock', MOST = 65536, two = n => String(n).padStart(2, '0'), weight = v => new TextEncoder().encode(JSON.stringify(v)).length;
const KINDS = ['CSSStyleRule', 'CSSMediaRule', 'CSSSupportsRule', 'CSSContainerRule', 'CSSKeyframesRule'];
async function sealed(url, id) {
  try {
    const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const raw = new CSSStyleSheet(), out = new CSSStyleSheet(), key = `[data-game="${id}"]`;
    const css = (await r.text()).replace(/url\(\s*(['"]?)(?![a-z]+:|\/|#)([^'")]+)\1\s*\)/gi, (_, q, u) => `url("${new URL(u, r.url).href}")`);
    await raw.replace(css);
    // The names of animations hold for the whole page, so those of a game get its own in front.
    const own = new Set([...raw.cssRules].filter(x => x.constructor.name === 'CSSKeyframesRule').map(x => x.name)), named = n => `game-${id}-${n}`;
    const rename = list => { for (const x of list) { if (x.constructor.name === 'CSSKeyframesRule') { x.name = named(x.name); continue; } const n = x.style?.animationName; if (n) x.style.setProperty('animation-name', n.split(', ').map(k => own.has(k) ? named(k) : k).join(', '), x.style.getPropertyPriority('animation-name')); if (x.cssRules) rename(x.cssRules); } }; rename(raw.cssRules);
    const rules = [...raw.cssRules].filter(x => KINDS.includes(x.constructor.name)).map(x => x.cssText).join('\n');
    await out.replace(`@scope (${key}) {\n${rules.replaceAll(key, ':scope')}\n}`);
    return out;
  } catch (e) { console.error('Could not load the game stylesheet:', e); return null; }
}
const shown = (s, v) => { if (s.type !== 'time') return Number(v).toLocaleString(undefined, { maximumFractionDigits: 2 }); const c = Math.round(v / 10), hr = Math.floor(c / 360000), m = Math.floor(c / 6000) % 60; return `${hr ? `${hr}:${two(m)}` : m}:${two(Math.floor(c / 100) % 60)}.${two(c % 100)}`; };
export async function play(c, i) {
  const g = i.play, ask = (fn, args) => call('module.call', { id: i.id, fn, args }), me = await ask('hello'); if (c.gone) return; const guest = me.guest, box = `ll-game:${i.id}:${guest ? 'guest' : me.id}`; let frame = null, tables = {}, sent = [];
  const contain = c.el.style.contain; c.el.style.contain = 'layout paint'; c.el.dataset.game = i.id;
  c.cleanup(() => { c.el.style.contain = contain; delete c.el.dataset.game; });
  if (g.css) {
    const sheet = await sealed(assetOf(i, g.css), i.id); if (c.gone) return;
    if (sheet) { document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; c.cleanup(() => { document.adoptedStyleSheets = document.adoptedStyleSheets.filter(x => x !== sheet); }); }
  }
  // Settings stay on this computer. Where the browser keeps nothing, they last as long as the page.
  let set = {}; try { set = JSON.parse(localStorage.getItem(box) || '{}') || {}; } catch { /* none */ } const saveSet = () => { try { localStorage.setItem(box, JSON.stringify(set)); } catch { /* full, or not allowed */ } };
  // A game that asks without end must not use up what its player may ask of the board.
  const often = () => { const t = Date.now(); sent = sent.filter(x => t - x < 10000); if (sent.length >= 60) throw new Error('Too many requests. A game can make 60 in ten seconds.'); sent.push(t); }, small = v => { if (weight(v ?? null) > MOST) throw new Error('That is too much at once. The most is 64 KB.'); return v; }, key = k => { if (typeof k !== 'string' || !/^[\w.-]{1,60}$/.test(k)) throw new Error('A key has up to 60 letters, numbers, dots, dashes and underscores.'); return k; };
  const several = k => g.stats.find(s => s.key === k && s.type === 'run')?.columns; // the columns of a run
  const calls = {
    hello: () => ({ player: { id: me.id, name: me.name, guest }, board: state.name, settings: set }),
    set(k, v) { key(k); const next = { ...set, [k]: small(v) }; if (weight(next) > MOST) throw new Error('The settings of a game can take 64 KB.'); set = next; saveSet(); return true; },
    // Nothing of a guest is kept. The game hears that, and goes on.
    save: (k, v) => guest ? false : (often(), ask('save', { key: key(k), value: small(v) })), load: k => guest ? null : (often(), ask('load', { key: key(k) })), keys: () => guest ? [] : (often(), ask('keys')), remove: k => guest ? false : (often(), ask('remove', { key: key(k) })),
    score: (k, v) => guest ? { best: v, record: false, ...(several(k) ? { records: [], places: Object.fromEntries(several(k).map(c => [c.key, null])) } : {}), place: null, count: 0, saved: false } : (often(), ask('score', { key: key(k), value: v }).then(r => ({ ...r, saved: true }))), top: (k, n, by) => (often(), ask('top', { key: key(k), n: Number(n) || 10, by: by ?? undefined })),
  };
  const heard = async e => {
    if (!frame || e.source !== frame.contentWindow) return; const d = e.data; if (!d || d.longline !== 1) return; if (d.what === 'stop') return stop(); if (!Number.isInteger(d.id)) return; const say = x => e.source.postMessage({ longline: 1, id: d.id, ...x }, '*');
    try { if (typeof d.what !== 'string' || !Object.hasOwn(calls, d.what)) throw new Error('There is no such call.'); say({ value: await calls[d.what](...(Array.isArray(d.args) ? d.args.slice(0, 4) : [])) }); } catch (x) { say({ error: String(x.message || x) }); }
  };
  addEventListener('message', heard); c.cleanup(() => { removeEventListener('message', heard); frame?.remove(); frame = null; });

  const stage = h('div', { class: 'playbox', style: `--w:${g.size[0]};--h:${g.size[1]}` }), poster = g.poster && h('img', { class: 'playposter', src: assetOf(i, g.poster), alt: '' }), full = h('button', { class: 'btn game-button', hidden: true, onclick: () => { stage.requestFullscreen?.().then(() => frame?.focus(), () => {}); } }, 'Full screen'), again = h('button', { class: 'btn game-button', hidden: true, onclick: () => start() }, 'Start again'), end = h('button', { class: 'btn game-button', hidden: true, onclick: () => stop() }, 'Stop');
  const start = () => { frame = h('iframe', { title: i.name, sandbox: SANDBOX, allow: 'fullscreen *; autoplay *; gamepad *', referrerpolicy: 'no-referrer', src: assetOf(i, g.page) }); frame.addEventListener('load', () => frame?.focus()); stage.replaceChildren(frame); for (const b of [full, again, end]) b.hidden = false; };
  const stop = () => { if (document.fullscreenElement === stage) document.exitFullscreen().catch(() => {}); frame = null; for (const b of [full, again, end]) b.hidden = true; stage.replaceChildren(...[poster, h('div', { class: 'playstart' }, h('button', { class: 'btn primary game-button', onclick: start }, 'Play'), h('p', {}, [g.bytes ? 'First download — up to ' + size(g.bytes) : '', g.net.length ? 'Also fetches from ' + g.net.map(u => new URL(u).host).join(' and ') : ''].filter(Boolean).join('. ')))].filter(Boolean)); };
  // A run has several numbers in a row. A press on the name of a column sorts by it, the best first. The names stay where nobody has anything in
  // that column yet, as after a game has got a new one, so that there is a way back.
  const sorted = {}, runs = s => {
    const by = s.columns.find(c => c.key === sorted[s.key]) || s.columns[0], all = tables[s.key]?.by || {}, t = all[by.key];
    const title = c => h('th', { class: 'num', 'aria-sort': c === by ? (c.best === 'low' ? 'ascending' : 'descending') : 'none' }, h('button', { class: 'link', 'data-column': `${s.key}/${c.key}`, title: `Sort by ${c.label}`, onclick: () => { sorted[s.key] = c.key; draw(); } }, c.label, c === by ? (c.best === 'low' ? ' ▲' : ' ▼') : ''));
    return h('section', { class: 'playruns' }, h('h2', {}, s.label), Object.values(all).some(x => x.rows.length) ? h('div', { class: 'scrollx' }, h('table', { class: 'grid' }, h('thead', {}, h('tr', {}, h('th', {}, '#'), h('th', {}, 'Player'), ...s.columns.map(title), h('th', { class: 'wide' }, 'When'))), h('tbody', {}, !t?.rows.length ? h('tr', {}, h('td', { class: 'quiet', colspan: s.columns.length + 3 }, `No scores for ${by.label} yet.`)) : [...t.rows, ...(t.mine && t.mine.place > t.rows.length ? [t.mine] : [])].map(r => h('tr', { class: r.me ? 'mine' : '' }, h('td', { class: 'num' }, r.place), h('td', {}, r.name), ...s.columns.map(c => h('td', { class: 'num' }, Object.hasOwn(r.value, c.key) ? shown(c, r.value[c.key]) : '–')), h('td', { class: 'quiet wide' }, stamp(r.at))))))) : h('p', { class: 'quiet' }, 'No scores yet.'));
  };
  const scores = h('div', { class: 'playstats' }), draw = () => {
    const l = g.stats.filter(s => s.type !== 'done'), done = g.stats.filter(s => s.type === 'done'), mine = done.filter(s => tables[s.key]?.mine).length;
    // Another score can come while somebody is at a column with the keyboard, so that they stay there.
    const at = scores.contains?.(document.activeElement) ? document.activeElement.dataset.column : null;
    scores.replaceChildren(...l.map(s => { if (s.type === 'run') return runs(s); const t = tables[s.key]; return h('section', {}, h('h2', {}, s.label), t?.rows.length ? h('table', { class: 'grid' }, h('tbody', {}, [...t.rows, ...(t.mine && t.mine.place > t.rows.length ? [t.mine] : [])].map(r => h('tr', { class: r.me ? 'mine' : '' }, h('td', { class: 'num' }, r.place), h('td', {}, r.name), h('td', { class: 'num' }, shown(s, r.value)), h('td', { class: 'quiet' }, stamp(r.at)))))) : h('p', { class: 'quiet' }, 'No scores yet.')); }),
      ...(done.length ? [h('section', {}, h('h2', {}, 'Achievements'), guest ? null : h('p', { class: 'quiet' }, `You have ${mine} of ${done.length}.`), h('ul', { class: 'playdone' }, done.map(s => { const t = tables[s.key]; return h('li', { class: t?.mine ? 'have' : '' }, h('b', {}, s.label), h('span', { class: 'quiet' }, `${t?.mine ? 'Unlocked. ' : ''}${t?.count ? `${plural(t.count, 'player')} so far` : 'No one has unlocked this yet.'}`)); })))] : []));
    if (at) [...scores.querySelectorAll('[data-column]')].find(x => x.dataset.column === at)?.focus();
  }, load = async () => { if (!g.stats.length) return; try { tables = await ask('tables'); if (!c.gone) draw(); } catch { /* the next one will do */ } };
  // Several can come at once. The tables are read again once, and the game hears of each of them.
  let due = null; const news = new Set(); c.cleanup(onModule(i.id, d => { if (d.stat === undefined) return; news.add(d.stat); due ??= setTimeout(() => { const l = [...news]; news.clear(); due = null; if (c.gone) return; load(); for (const data of l) frame?.contentWindow?.postMessage({ longline: 1, event: 'scores', data }, '*'); }, 800); })); c.cleanup(() => clearTimeout(due));
  // As large as fits in what is seen of the page, or of its window on the desktop.
  const fit = () => { let p = stage.parentElement; while (p && !/auto|scroll/.test(getComputedStyle(p).overflowY)) p = p.parentElement; const seen = p && p !== document.body && p !== document.documentElement ? [p.clientHeight, p.getBoundingClientRect().top - p.scrollTop] : [innerHeight, -scrollY]; stage.style.setProperty('--room', `${Math.max(160, seen[0] - (stage.getBoundingClientRect().top - seen[1]) - 16)}px`); return p; };
  // The page does not hear a click inside the frame, only that it has lost the keyboard to it. Its window comes to the front then, as for any other click.
  const into = () => setTimeout(() => { if (frame && document.activeElement === frame) stage.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }); addEventListener('blur', into); addEventListener('resize', fit); let eye = null; c.cleanup(() => { removeEventListener('blur', into); removeEventListener('resize', fit); eye?.disconnect(); });
  const author = g.authorUrl ? h('a', { class: 'game-author', href: g.authorUrl, target: '_blank', rel: 'noopener noreferrer' }, g.author || g.authorUrl) : g.author;
  stop(); c.show(head(i.name, end, again, full), author ? h('p', { class: 'quiet' }, 'By ', author) : null, h('p', { class: 'quiet' }, i.descr), guest ? h('p', { class: 'quiet' }, 'Guest scores and progress won’t be saved.') : null, stage, scores); const around = fit(); if (around) { eye = new ResizeObserver(() => fit()); eye.observe(around); } await load();
}
