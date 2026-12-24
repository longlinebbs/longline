// What a catalog says about one release of a module, and whether a release suits a board. The Module Catalog and the developer kit both carry this file.
// A release comes from a file that somebody else wrote, so nothing in it is believed until it has been through clean().
export const FORMAT = 1, BIGGEST = 64 * 1048576, MOST = 5000, MOST_BYTES = 4 * 1048576, MOST_NEEDS = 50; // the most releases in a catalog, the most bytes in its file, and the most modules that one release can need
const word = (s, n) => typeof s === 'string' || typeof s === 'number' ? String(s).replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '';
const web = s => { try { const u = new URL(String(s)); return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password ? u.href.slice(0, 300) : ''; } catch { return ''; } }, list = (l, n, f) => (Array.isArray(l) ? l : []).slice(0, n).map(f).filter(Boolean);
export const isId = s => typeof s === 'string' && /^[a-z][\w-]{0,39}$/i.test(s), isVersion = s => typeof s === 'string' && /^\d{1,6}(\.\d{1,6}){0,3}(-[\w.]{1,20})?$/.test(s);

// 1.10 is newer than 1.9, 1.0 is 1.0.0, and 1.0-beta comes before 1.0. Below 0, 0 or above 0.
export function compare(a, b) {
  const cut = v => { const [n, ...t] = String(v ?? '').split('-'); return [n.split('.').map(x => parseInt(x, 10) || 0), t.join('-')]; }, [x, s] = cut(a), [y, t] = cut(b); for (let i = 0; i < 4; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return s === t ? 0 : !s ? 1 : !t ? -1 : s.localeCompare(t, 'en', { numeric: true });
}

// A release with only what is known and right in it, or a string that says what is wrong. `packed` is for one that has a file already.
// `strict` is for whoever writes it: then nothing is cut short or left out without a word. What a release needs is never cut short at all.
export function clean(r, { packed = true, strict = false } = {}) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return 'It is not written properly.'; const who = isId(r.id) ? r.id : 'A release', bad = s => `${who}: ${s}`;
  if (!isId(r.id)) return bad('it has no proper id.'); if (!isVersion(r.version)) return bad('its version should be a number such as 1.0.2.'); if (!word(r.name, 60)) return bad('it has no name.'); if (!Number.isInteger(r.api) || r.api < 1) return bad('api should be the number of the module api it was written for.');
  for (const k of ['longline', 'longlineBelow', 'node']) if (r[k] !== undefined && r[k] !== '' && !isVersion(r[k])) return bad(`${k} should be a version, such as 2.11.1.`); for (const x of Array.isArray(r.needs) ? r.needs : r.needs === undefined ? [] : [null]) if (!isId(x?.id) || x.version !== undefined && x.version !== '' && !isVersion(x.version)) return bad('needs should be a list of { id, version }.'); if (r.needs?.length > MOST_NEEDS) return bad(`it needs ${r.needs.length} other modules. The most is ${MOST_NEEDS}.`);
  const o = { id: r.id, version: r.version, name: word(r.name, 60), descr: word(r.descr, 200), author: word(r.author, 80), source: web(r.source), license: word(r.license, 60), date: /^\d{4}-\d\d-\d\d$/.test(r.date) ? r.date : '', tags: list(r.tags, 8, t => word(t, 24).toLowerCase()), sides: list(r.sides, 2, s => ['browser', 'terminal'].includes(s) && s), api: r.api, longline: r.longline || '', longlineBelow: r.longlineBelow || '', node: r.node || '',
    needs: list(r.needs, MOST_NEEDS, x => ({ id: x.id, version: x.version || '', name: word(x.name, 60) })), goesWith: list(r.goesWith, 20, x => isId(x) && x), saves: word(r.saves, 600), dataChange: word(r.dataChange, 600), goBack: word(r.goBack, 600), news: list(r.news, 20, s => word(s, 300)), withdrawn: r.withdrawn ? word(r.withdrawn, 300) || 'It does not say why.' : '' }; // whatever is written there, it is withdrawn
  if (strict) {
    const long = { name: 60, descr: 200, author: 80, license: 60, saves: 600, dataChange: 600, goBack: 600 }; for (const [k, n] of Object.entries(long)) if (r[k] && word(r[k], 1e6) !== o[k]) return bad(`${k} is too long. The most is ${n} letters.`); if (r.source && !o.source) return bad('source should be a web address.');
    for (const [k, n, what] of [['tags', 8, 'short words, 24 letters at most'], ['goesWith', 20, 'ids of modules'], ['news', 20, 'lines of 300 letters at most']]) { if (r[k] !== undefined && !Array.isArray(r[k])) return bad(`${k} should be a list.`); if ((r[k]?.length || 0) > n) return bad(`${k} has ${r[k].length} entries. The most is ${n}.`); if ((r[k] || []).some((x, i) => k === 'goesWith' ? !isId(x) : !x || word(x, 1e6).length > (k === 'tags' ? 24 : 300))) return bad(`${k} should be ${what}.`); }
  }
  if (packed) { if (!/^[\w][\w.-]{0,119}\.tar\.gz$/.test(r.file || '') || r.file.includes('..')) return bad('its file should be the plain name of a .tar.gz.'); if (!/^[0-9a-f]{64}$/.test(r.sha256 || '')) return bad('its SHA-256 is missing.'); if (!Number.isInteger(r.size) || r.size < 1 || r.size > BIGGEST) return bad('its size is missing, or too big.'); Object.assign(o, { file: r.file, sha256: r.sha256, size: r.size }); }
  return o;
}
export const plainly = v => { const [n, ...t] = v.split('-'); return [n.split('.').map(Number).join('.').replace(/(\.0)+$/, ''), ...t].join('-'); }; // 1.0.0 and 1.0 are the same version
// A whole catalog. What cannot be used is left out, and `left` says why.
export function cleanCatalog(j) {
  if (!j || typeof j !== 'object' || !Array.isArray(j.releases)) throw new Error('That is not a catalog of modules.'); if (j.format !== FORMAT) throw new Error(Number.isInteger(j.format) && j.format > FORMAT ? 'That catalog was made for a newer Module Catalog.' : 'That is not a catalog of modules.');
  if (j.releases.length > MOST) throw new Error(`That catalog lists ${j.releases.length.toLocaleString('en-US')} releases. The most is ${MOST.toLocaleString('en-US')}, so it was not used.`);
  const releases = [], left = [], seen = new Map(); for (const r of j.releases) { const x = clean(r); if (typeof x === 'string') { left.push(x); continue; } const k = `${x.id} ${plainly(x.version)}`; if (seen.has(k)) { left.push(`${x.id} ${x.version}: it is in there twice.`); seen.get(k).withdrawn ||= x.withdrawn; continue; } seen.set(k, x); releases.push(x); }
  return { name: word(j.name, 60) || 'A catalog', about: word(j.about, 300), date: /^\d{4}-\d\d-\d\d$/.test(j.date) ? j.date : '', releases: releases.sort((a, b) => a.id.localeCompare(b.id) || compare(b.version, a.version)), left: left.length > 50 ? [...left.slice(0, 50), `And ${left.length - 50} more.`] : left, bad: left.length };
}

// Why a release does not suit a board: a list of sentences, empty if it does. `host` is { longline, api, oldest, node, builtIn(id), modules: Map(id -> { version, name, enabled, error }) }.
export function suits(r, host) {
  const no = []; if (host.builtIn?.(r.id)) no.push(`${r.name} comes with this Longline BBS already.`); if (r.api > host.api) no.push(`It was written for module api ${r.api}, and this board has ${host.api}. Upgrade Longline BBS first.`); else if (r.api < (host.oldest || 1)) no.push(`It was written for module api ${r.api}, which this Longline BBS no longer has.`);
  if (r.longline && compare(host.longline, r.longline) < 0) no.push(`It needs Longline BBS ${r.longline} or newer. This board has ${host.longline}.`); if (r.longlineBelow && compare(host.longline, r.longlineBelow) >= 0) no.push(`It works only up to Longline BBS ${r.longlineBelow}, and not with that one or newer. This board has ${host.longline}.`); if (r.node && compare(host.node, r.node) < 0) no.push(`It needs Node.js ${r.node} or newer. This board runs on ${host.node}.`);
  for (const n of r.needs) { const m = host.modules.get(n.id), name = n.name || m?.name || n.id; if (!m) no.push(`It needs ${name}${n.version ? ` ${n.version}` : ''}, which is not on this board.`); else if (m.error) no.push(`It needs ${name}, and that does not start here.`); else if (n.version && compare(m.version, n.version) < 0) no.push(`It needs ${name} ${n.version} or newer. This board has ${m.version || 'an older one'}.`); else if (!m.enabled) no.push(`It needs ${name}, which is turned off.`); }
  return no;
}
