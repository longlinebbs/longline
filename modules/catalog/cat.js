// What is in the catalogs, and what of it this board has or could have. It knows nothing of screens, and it never runs or unpacks anything.
import { createHash } from 'node:crypto';
import { cleanCatalog, compare, isId, isVersion, suits } from './release.js';
export class No extends Error {}
export const need = (ok, why) => { if (!ok) throw new No(why); }, HOME = 'https://www.longlinebbs.tech/modules/catalog.json', DAY = 864e5;
const keyOf = u => createHash('sha256').update(u).digest('hex').slice(0, 10);
export function address(s, local = false) { let u; try { u = new URL(String(s).trim()); } catch { return null; } return (u.protocol === 'https:' || local && u.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(u.hostname)) && !u.username && !u.password && !u.search && !u.hash && /\.json$/.test(u.pathname) ? u.href : null; }

export function shelves({ store, cfg, host, text, now = Date.now, local = false }) {
  const sources = () => [...new Set(String(cfg('sources') || '').split('\n').map(l => address(l, local)).filter(Boolean))].slice(0, 10).map(url => ({ k: keyOf(url), url })), kept = s => { const x = store.get('src:' + s.k); return x && x.url === s.url ? x : { url: s.url, at: 0, tried: 0, error: '', cat: null }; };
  const from = () => store.get('from', {}), skipped = () => store.get('skip', {}); let going = null;
  // Reads every catalog again. One that cannot be read keeps what it said last time.
  const refresh = () => going ??= (async () => {
    try {
      const l = sources(), was = new Set(updates().map(u => u.id + u.version)); for (const s of l) { const x = kept(s); try { x.cat = cleanCatalog(JSON.parse(await text(s.url).then(t => { if (/^\s*</.test(t)) throw new Error('There is a web page at that address, and not a catalog.'); return t; }))); x.at = now(); x.error = ''; } catch (e) { x.error = e instanceof SyntaxError ? 'What is at that address cannot be read as a catalog.' : String(e.message || e).slice(0, 200); } x.tried = now(); store.set('src:' + s.k, x); }
      for (const [k] of store.list('src:')) if (!sources().some(s => 'src:' + s.k === k)) store.del(k); return updates().filter(u => !was.has(u.id + u.version));
    } finally { going = null; }
  })();
  const due = () => { const l = sources().map(kept); return l.some(x => now() - x.tried > (x.error ? DAY / 4 : DAY)); };

  // Everything about one module in one catalog.
  function about(s, id, H = host()) {
    const c = kept(s).cat, rels = (c?.releases || []).filter(r => r.id === id); if (!rels.length) return null; const m = H.modules.get(id), here = m && !H.builtIn(id) ? m : null, f = from()[id], first = sources().find(x => kept(x).cat?.releases.some(r => r.id === id)), mine = !!here && (f ? f.src === s.url : first?.k === s.k);
    const L = rels.map(r => ({ ...r, no: suits(r, H) })), good = L.filter(r => !r.withdrawn && !r.no.length), best = good[0] || null, top = L.find(r => !r.withdrawn) || L[0], newer = !!here && mine && !!best && compare(best.version, here.version) > 0, now_ = here && mine ? L.find(r => compare(r.version, here.version) === 0) : null, high = best && here && mine && compare(here.version, best.version) > 0 ? here.version : best?.version || (here && mine ? here.version : '0');
    const called = i => H.modules.get(i)?.name || c.releases.find(r => r.id === i)?.name || i; return { k: s.k, src: s.url, from: c.name, id, ...pick(best || top), has: here ? here.version || '?' : '', goes: (best || top).goesWith.map(called), off: !!here && !here.enabled, error: here?.error || '', other: here && !mine ? f ? new URL(f.src).host : 'somewhere else' : '', unknown: !!here && mine && !f, state: H.builtIn(id) ? 'part' : here && !mine ? 'other' : newer ? skipped()[id] === best.version ? 'skipped' : 'newer' : here ? 'same' : best ? 'new' : 'no', offer: best ? best.version : '', pulled: now_?.withdrawn || '', waits: top && compare(top.version, high) > 0 && top.no.length ? { version: top.version, no: top.no } : null, all: L };
  }
  const pick = ({ id, no, file, sha256, ...r }) => r, every = () => { const H = host(); return sources().flatMap(s => [...new Set((kept(s).cat?.releases || []).map(r => r.id))].map(id => about(s, id, H))).filter(Boolean); };
  const updates = () => every().filter(x => x.state === 'newer').map(x => ({ k: x.k, id: x.id, name: x.name, has: x.has, version: x.offer, news: x.news })), pulled = () => every().filter(x => x.pulled).map(x => ({ k: x.k, id: x.id, name: x.name, has: x.has, why: x.pulled, version: x.state === 'newer' || x.state === 'skipped' ? x.offer : '' }));
  const find = (k, id) => { const s = sources().find(x => x.k === k), x = s && isId(id) && about(s, id); need(x, 'That is not in the catalog any more.'); return x; };
  return {
    sources: () => sources().map(s => { const x = kept(s); return { k: s.k, url: s.url, name: x.cat?.name || new URL(s.url).host, about: x.cat?.about || '', at: x.at, tried: x.tried, error: x.error, n: new Set((x.cat?.releases || []).map(r => r.id)).size, left: x.cat?.left || [], bad: x.cat?.bad ?? x.cat?.left?.length ?? 0 }; }), refresh, due, updates, pulled, find,
    list({ q = '', tag = '', only = '' } = {}) {
      const T = String(q).toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8), l = every(), tags = {}; for (const x of l) for (const t of x.tags) tags[t] = (tags[t] || 0) + 1;
      return { tags: Object.entries(tags).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t), n: l.length, l: l.filter(x => (!tag || x.tags.includes(tag)) && (only !== 'fits' || x.offer && ['new', 'newer', 'same', 'skipped'].includes(x.state)) && (only !== 'here' || x.has) && T.every(t => `${x.name} ${x.id} ${x.descr} ${x.author} ${x.tags.join(' ')}`.toLowerCase().includes(t))).map(({ all, ...x }) => x).sort((a, b) => a.name.localeCompare(b.name) || a.from.localeCompare(b.from)) };
    },
    // The release that is asked for, if this board may have it now.
    offer(k, id, version) { const x = find(k, id), r = x.all.find(y => y.version === version); need(r, 'That release is not in the catalog any more.'); need(!r.withdrawn, `${r.name} ${r.version} has been withdrawn: ${r.withdrawn}`); need(!r.no.length, r.no.join(' ')); need(!x.other, `There is a module called ${id} on this board that came from ${x.other}. Take that one off first.`); return { x, r }; },
    skip(id, version) { need(isId(id) && (version === '' || isVersion(version)), 'There is no such release.'); const s = skipped(); if (version) s[id] = version; else delete s[id]; store.set('skip', s); },
    came(id, src) { const f = from(); if (src) f[id] = { src, at: now() }; else delete f[id]; store.set('from', f); const s = skipped(); delete s[id]; store.set('skip', s); }, fromOf: id => from()[id]?.src || '',
  };
}
