// How a game talks to the board it runs on. Put  <script src="longline.js"></script>  in its page, and the board gives this file.
// The game is shut off from the board, so it can only ask. Every call gives a promise. See docs/GAMES.md.
(() => {
  const alone = window.parent === window, waits = new Map(), ears = {}; let seq = 0;
  // Opened without a board, while somebody works on it: everything is kept in the page, and is gone when that closes.
  const kept = {}, set = {}, best = {}, home = { hello: () => ({ player: { id: 0, name: 'Player', guest: false }, board: '', settings: set }), save: (k, v) => { kept[k] = v; return true; }, load: k => kept[k] ?? null, keys: () => Object.keys(kept), remove: k => delete kept[k], score: (k, v) => { const r = !(k in best) || v > best[k]; if (r) best[k] = v; return { best: best[k], record: r, place: 1, count: 1, saved: true }; }, top: k => ({ rows: k in best ? [{ place: 1, name: 'Player', value: best[k], me: true }] : [], count: k in best ? 1 : 0, mine: null }), set: (k, v) => { set[k] = v; return true; } };
  const ask = (what, ...args) => alone ? Promise.resolve().then(() => home[what](...args)) : new Promise((ok, no) => { const id = ++seq; waits.set(id, [ok, no]); window.parent.postMessage({ longline: 1, id, what, args: JSON.parse(JSON.stringify(args)) }, '*'); });
  const stop = () => { if (alone) return Promise.resolve(false); window.parent.postMessage({ longline: 1, what: 'stop' }, '*'); return Promise.resolve(true); };
  addEventListener('message', e => {
    const d = e.data; if (e.source !== window.parent || !d || d.longline !== 1) return; if (d.event) return void (ears[d.event] || []).forEach(f => f(d.data));
    const w = waits.get(d.id); if (!w) return; waits.delete(d.id); d.error === undefined ? w[0](d.value) : w[1](new Error(d.error));
  });
  // A setting is here at once. If the board does not take it, the one before it comes back, unless a later one has been set meanwhile.
  let held = {}, settings = {}; const under = new Map(); // what the board has, what the game sees, and what is on its way
  const see = key => { const l = under.get(key); if (l?.length) settings[key] = l.at(-1).value; else if (Object.hasOwn(held, key)) settings[key] = held[key]; else delete settings[key]; };
  const setOne = (key, value) => { const x = { value: value === undefined ? null : JSON.parse(JSON.stringify(value)) }; under.set(key, [...(under.get(key) || []), x]); see(key); const done = ok => { if (ok) held[key] = x.value; under.set(key, under.get(key).filter(y => y !== x)); see(key); }; return ask('set', key, x.value).then(v => { done(true); return v; }, e => { done(false); throw e; }); };
  const api = {
    alone, player: null, board: '', version: 1, stop,
    save: (key, value) => ask('save', key, value), load: key => ask('load', key), keys: () => ask('keys'), remove: key => ask('remove', key),
    score: (key, value = true) => ask('score', key, value), top: (key, n = 10) => ask('top', key, n),
    // These stay on this computer, and are here at once.
    settings: { get: (key, other = null) => Object.hasOwn(settings, key) ? settings[key] : other, set: setOne },
    on: (event, fn) => { (ears[event] ??= []).push(fn); }, // 'scores': somebody has reached something
    // For engines that cannot wait for a promise, such as Godot: the call by its name, what goes with it as JSON, and a function that gets whether it went well
    // and the answer as JSON. `who` is what `ready` waits for, and `set` keeps a setting.
    ask: (what, args, fn) => { const l = JSON.parse(args || '[]'), f = { save: api.save, load: api.load, keys: api.keys, remove: api.remove, score: api.score, top: api.top, stop: api.stop, set: api.settings.set, get: (...a) => api.ready.then(() => api.settings.get(...a)), who: () => api.ready.then(() => ({ player: api.player, board: api.board, settings })) }[what]; (f ? Promise.resolve().then(() => f(...l)) : Promise.reject(new Error(`There is no call ${what}.`))).then(v => fn?.(true, JSON.stringify(v ?? null)), e => fn?.(false, JSON.stringify(e.message))); },
  };
  api.ready = ask('hello').then(d => { api.player = d.player; api.board = d.board; held = { ...d.settings, ...held }; settings = { ...held, ...settings }; return api; });
  window.Longline = api;
})();
