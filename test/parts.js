// For the tests of the larger parts: a real board, and a place to keep things that lasts as long as the test.
import path from 'node:path'; import * as H from './helpers.js'; export { H }; export const LL = path.join(import.meta.dirname, '..');
export async function boardWith(ids, config = {}, more = {}) { const b = await H.board(config, more); b.mod = (c, id) => (fn, args = {}) => c.call('module.call', { id, fn, args }); return b; }
export function memory() { const m = new Map(); return { get: (k, d = null) => m.has(k) ? JSON.parse(m.get(k)) : d, set: (k, v) => void m.set(k, JSON.stringify(v)), del: k => m.delete(k), list: (p = '') => [...m].filter(([k]) => k.startsWith(p)).sort().map(([k, v]) => [k, JSON.parse(v)]) }; }
