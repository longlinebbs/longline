// Where add-ons for Longline BBS hear of each other. Each add-on carries this same small file, and none of them needs another to be there.
//   hub().emit('event', { id, source, kind, user, name, at, audience, ... })   something happened, once. `id` is the same every time it is told.
//   hub().on('event', fn)                                                     and off() with the same fn when the module stops
// A listener that fails never spoils the game that told it.
export function hub() {
  const key = Symbol.for('longline.addons'); return globalThis[key] ??= (() => { const ears = new Map(); return { version: 1, on(ev, fn) { if (!ears.has(ev)) ears.set(ev, new Set()); ears.get(ev).add(fn); }, off(ev, fn) { ears.get(ev)?.delete(fn); }, emit(ev, d) { for (const fn of [...ears.get(ev) || []]) try { fn(d); } catch (e) { console.error('add-on, hearing ' + ev + ':', e); } } }; })();
}
