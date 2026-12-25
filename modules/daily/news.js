// News from the world outside: which subjects the sysop wants, headlines from feeds, and the weather. Only headlines, the name of the source and a link are
// taken from a feed, never the story. Nothing here asks another computer for anything until the sysop has chosen a feed or a place.
export const SUBJECTS = { space: 'Space and science', tech: 'Technology', retro: 'Retro computing and BBSes', games: 'Games', world: 'World news', us: 'US news', local: 'Local news', politics: 'Politics', business: 'Business', sports: 'Sports', shows: 'Movies, music and TV', health: 'Health' };
export const IDEAS = [['NASA', 'https://www.nasa.gov/news-release/feed/', 'space'], ['Spaceflight Now', 'https://spaceflightnow.com/feed/', 'space'], ['Hackaday', 'https://hackaday.com/feed/', 'tech']];
const HOUR = 36e5, START = { on: ['space', 'tech', 'retro', 'games'], own: [], count: 5, feeds: true, articles: true, list: [], words: [], sites: [], draw: true, who: 'all', choose: true, place: null, weather: true };
const line = (v, n) => String(typeof v === 'string' ? v : '').replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export const siteOf = u => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };
const TAGS = { lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ', amp: '&' }, decode = s => s.replace(/&(#x?[0-9a-f]+|lt|gt|quot|apos|nbsp|amp);/gi, (m, e) => TAGS[e.toLowerCase()] ?? (e[0] === '#' ? (n => n > 31 && n < 0x110000 && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : ' ')(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : m));
const plain = s => line(decode(decode(String(s ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (m, x) => x.replace(/&(?!#|\w+;)/g, '&amp;').replace(/</g, '&lt;'))).replace(/<\/?[a-z][^>]*>/gi, ' ')), 300);

// An address in a feed, whole. Only what a feed has to write in another way is put back, such as &amp; for &.
const address = s => decode(String(s ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).trim(), LONGEST = 2000;
// The headlines in a feed, RSS or Atom. `long` is how many were left out because their address is too long to keep whole.
export function headlines(xml, now = Date.now()) {
  xml = String(xml); if (!/<(rss|feed|rdf:RDF|channel)[\s>]/i.test(xml.slice(0, 5000))) return null; const out = [];
  for (const [b] of xml.matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi)) {
    const inside = n => b.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, 'i'))?.[1], tag = n => plain(inside(n)), links = [...b.matchAll(/<link\s[^>]*>/gi)].map(m => m[0]), far = links.find(x => /rel\s*=\s*["']alternate/i.test(x)) || links.find(x => !/\srel\s*=/i.test(x)), href = address(inside('link')) || address(far?.match(/\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/i)?.slice(1).find(x => x !== undefined)), t = tag('title'), at = Date.parse(tag('pubDate') || tag('published') || tag('updated') || tag('dc:date'));
    if (t && /^https?:\/\/[^\s"<>]+$/.test(href)) if (href.length > LONGEST) out.long = (out.long || 0) + 1; else out.push({ t: t.slice(0, 200), href, at: Number.isFinite(at) ? Math.min(at, now) : 0 }); if (out.length >= 100) break;
  } return out;
}
export function textOf(b) { const kind = /^[^>]*encoding\s*=\s*["']([\w-]+)["']/i.exec(b.subarray(0, 200).toString('latin1'))?.[1] || 'utf-8'; try { return new TextDecoder(kind).decode(b); } catch { return b.toString('utf8'); } }

// What comes down, in the words of the forecast. When it names nothing, the temperature decides, and near freezing it may be either.
export function falls(said, t) { const x = String(said).toLowerCase(), l = []; if (/thunder|drizzle|rain|shower/.test(x.replace(/freezing (rain|drizzle)|(snow|sleet) showers?/g, ''))) l.push('rain'); if (/freezing (rain|drizzle)/.test(x)) l.push('freezing rain'); if (/sleet/.test(x)) l.push('sleet'); if (/snow|flurr|blizzard/.test(x)) l.push('snow'); if (!l.length) l.push(...(t >= 38 ? ['rain'] : t <= 28 ? ['snow'] : ['rain', 'snow'])); const s = l.length < 2 ? l[0] : `${l.slice(0, -1).join(', ')} or ${l.at(-1)}`; return s[0].toUpperCase() + s.slice(1); }
export function newsdesk({ store, now = Date.now, need, get }) {
  const raw = () => ({ ...START, ...store.get('news', {}) }), names = s => ({ ...SUBJECTS, ...Object.fromEntries(s.own.map(x => [x.k, x.name])) });
  const has = (s, t) => s.words.some(w => ` ${t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `.includes(` ${w.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `)), barred = (s, u) => { const h = siteOf(u); return s.sites.some(x => h === x || h.endsWith('.' + x)); };
  let busy = false; const note = new Map(); // what the last look at each feed came to
  const api = {
    raw, names, on: () => { const s = raw(), n = names(s); return s.on.filter(k => n[k] && (k !== 'local' || s.place)).map(k => ({ k, name: n[k] })); }, name: k => names(raw())[k] || '', barred: u => barred(raw(), u), worded: t => has(raw(), t),
    show: () => { const s = raw(); return { ...s, subjects: Object.entries(names(s)).map(([k, name]) => ({ k, name, on: s.on.includes(k), own: !SUBJECTS[k] })), list: s.list.map(f => ({ ...f, ...(note.get(f.url) || {}) })), ideas: IDEAS.filter(([, u]) => !s.list.some(f => f.url === u)), weatherSays: note.get('weather')?.why || '' }; },
    save(d) {
      const s = raw(), was = JSON.stringify(s), list = (v, n, len) => [...new Set([].concat(typeof v === 'string' ? v.split('\n') : v || []).map(x => line(x, len)).filter(Boolean))].slice(0, n);
      if (d.own !== undefined) { const old = s.own; let n = Math.max(0, ...old.map(x => Number(x.k.slice(1)) || 0)); s.own = list(d.own, 20, 40).filter(x => !Object.values(SUBJECTS).some(y => y.toLowerCase() === x.toLowerCase())).map(name => old.find(x => x.name.toLowerCase() === name.toLowerCase()) || { k: 'o' + ++n, name, fresh: true }); s.on.push(...s.own.filter(x => x.fresh).map(x => x.k)); for (const x of s.own) delete x.fresh; }
      const known = names(s); if (d.on !== undefined) { need(Array.isArray(d.on), 'Choose the subjects from the list.'); s.on = [...d.on.map(String).filter(k => Object.hasOwn(known, k)), ...(d.own !== undefined ? s.own.filter(x => !store.get('news', {}).own?.some(y => y.k === x.k)).map(x => x.k) : [])]; } s.on = [...new Set(s.on)].filter(k => Object.hasOwn(known, k));
      if (d.count !== undefined) { const n = Number(d.count); need(Number.isInteger(n) && n >= 0 && n <= 10, 'There can be 0 to 10 news stories in a paper.'); s.count = n; } for (const k of ['feeds', 'articles', 'draw', 'choose', 'weather']) if (d[k] !== undefined) s[k] = !!d[k]; if (d.who !== undefined) s.who = d.who === 'members' ? 'members' : 'all'; if (d.words !== undefined) s.words = list(d.words, 100, 60);
      if (d.sites !== undefined) s.sites = list(d.sites, 100, 200).map(x => siteOf(/^https?:/i.test(x) ? x : 'https://' + x)).filter(Boolean);
      if (d.list !== undefined) { need(Array.isArray(d.list) && d.list.length <= 30, 'There can be 30 feeds at most.'); s.list = d.list.map(f => { const url = line(f?.url, 1e5); need(url.length <= 2000, 'The address of a feed can have 2,000 letters at most.'); need(/^https?:\/\/[^\s"<>]+$/.test(url), `This is not the address of a feed: ${url.slice(0, 60) || 'nothing'}`); need(Object.hasOwn(known, f.subj), 'Choose a subject for each feed.'); return { url, name: line(f.name, 60) || siteOf(url), subj: f.subj }; }); need(new Set(s.list.map(f => f.url)).size === s.list.length, 'One of the feeds is in the list twice.'); }
      if (d.place !== undefined) { const p = d.place; if (!p) s.place = null; else { const lat = Number(p.lat), lon = Number(p.lon); need(line(p.name, 80) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180, 'Choose the place from the list.'); s.place = { name: line(p.name, 80), lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100, us: !!p.us }; } }
      store.set('news', s); if (JSON.stringify(s) !== was) store.set('news-due', true); return s;
    },
    // Looks a town up by name. The answer leaves out everything that is not needed.
    async places(q) { q = line(q, 80); need(q.length >= 2, 'Type the name of a town.'); const d = await get(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q.split(',')[0])}&count=20&language=en&format=json`, 300000), want = q.split(',').slice(1).join(' ').trim().toLowerCase(), l = (JSON.parse(d.toString('utf8')).results || []).map(x => ({ name: line([x.name, x.admin1, x.country_code === 'US' ? '' : x.country].filter(Boolean).join(', '), 80), lat: x.latitude, lon: x.longitude, us: x.country_code === 'US' })); return (want ? [...l.filter(x => x.name.toLowerCase().includes(want)), ...l.filter(x => !x.name.toLowerCase().includes(want))] : l).slice(0, 8); },
    // Headlines for a paper: each subject and each source gets a turn, the newest first, and nothing older than a day and a half.
    pick() {
      const s = raw(), on = new Set(api.on().map(x => x.k)), t = now(), seen = new Set(), rows = s.feeds ? s.list.filter(f => on.has(f.subj)).map(f => (store.get('fd:' + f.url, []) || []).filter(x => x.at > t - 36 * HOUR && !has(s, x.t) && !barred(s, x.href)).map(x => ({ ...x, src: f.name, subj: f.subj }))) : [], out = [];
      for (let n = 0; out.length < s.count && rows.some(l => l[n]); n++) for (const x of rows.map(l => l[n]).filter(Boolean).sort((a, b) => b.at - a.at)) { const k = x.t.toLowerCase(); if (out.length < s.count && !seen.has(k)) { seen.add(k); out.push(x); } } return out;
    },
    // A forecast is for a point on the map. Two towns can have the same name.
    weather: () => { const s = raw(), w = store.get('weather'); return s.weather && s.place && w && (w.lat === undefined ? w.place === s.place.name : w.lat === s.place.lat && w.lon === s.place.lon) && w.at > now() - 18 * HOUR ? { ...w, place: s.place.name } : null; },
    // Asks each feed, and the weather service. What cannot be reached keeps what it had.
    async refresh() {
      if (busy) return false; busy = true; store.del('news-due'); try { const s = raw(), on = new Set(api.on().map(x => x.k));
        for (const [k] of store.list('fd:')) if (!s.list.some(f => 'fd:' + f.url === k)) store.del(k);
        if (s.feeds && s.count) for (const f of s.list) if (on.has(f.subj)) try { const l = headlines(textOf(await get(f.url, 3e6)), now()); if (!l) throw new Error('What is at that address is not a news feed.'); store.set('fd:' + f.url, l.sort((a, b) => b.at - a.at).slice(0, 30)); note.set(f.url, { ok: now(), n: l.length, ...(l.long ? { long: l.long } : {}) }); } catch (e) { note.set(f.url, { why: line(e.message, 200) || 'It could not be read.' }); }
        if (s.weather && s.place) try {
          need(s.place.us, 'The National Weather Service covers only the United States.'); const j = async u => JSON.parse((await get(u, 2e6)).toString('utf8')).properties, p = await j(`https://api.weather.gov/points/${s.place.lat},${s.place.lon}`); need(/^https:\/\/api\.weather\.gov\//.test(p?.forecast), 'There is no forecast for that place.'); const l = ((await j(p.forecast)).periods || []).filter(x => Number.isFinite(Date.parse(x.startTime))).map(x => ({ d: line(x.name, 30), day: !!x.isDaytime, t: Math.round(Number(x.temperature)), u: line(x.temperatureUnit, 2), sky: line(x.shortForecast, 80), wet: Number(x.probabilityOfPrecipitation?.value) || 0, falls: falls(`${x.shortForecast || ''}. ${x.detailedForecast || ''}`, x.temperature) })); need(l.length, 'There is no forecast for that place.');
          const days = []; for (let i = 0; i < l.length && days.length < 4; i++) if (l[i].day) { days.push({ d: l[i].d, sky: l[i].sky, wet: l[i].wet, wetn: l[i + 1]?.wet || 0, falls: l[i].falls, fallsn: l[i + 1]?.falls || '', hi: l[i].t, lo: l[i + 1] ? l[i + 1].t : null }); i++; } store.set('weather', { place: s.place.name, lat: s.place.lat, lon: s.place.lon, at: now(), u: l[0].u, next: l[0], days }); note.delete('weather');
        } catch (e) { note.set('weather', { why: line(e.message, 200) }); } return true;
      } finally { busy = false; }
    },
  }; return api;
}
