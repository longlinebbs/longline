// Everything that comes from other computers: streams, feeds and files. A sysop's own addresses can be anywhere. An address that somebody else's feed gives cannot lead into the network of the server.
import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { Cutter } from './mp3.js';
export class Trouble extends Error {}
const inner = a => { if (a.startsWith('::ffff:')) a = a.slice(7); if (net.isIPv4(a)) { const [x, y] = a.split('.').map(Number); return x === 0 || x === 10 || x === 127 || x >= 224 || x === 169 && y === 254 || x === 172 && y > 15 && y < 32 || x === 192 && y === 168 || x === 100 && y > 63 && y < 128; } return /^(::1?$|f[cde]|fe8)/i.test(a); };
const careful = (host, o, cb) => dns.lookup(host, { ...o, all: true }, (e, l) => { if (e) return cb(e); if (l.some(x => inner(x.address))) return cb(Object.assign(new Error('inside'), { code: 'INSIDE' })); o?.all ? cb(null, l) : cb(null, l[0].address, l[0].family); });
const why = (e, host) => e instanceof Trouble ? e : new Trouble(e.code === 'ENOTFOUND' || e.code === 'EAI_AGAIN' ? `There is no computer called ${host}.` : e.code === 'ECONNREFUSED' ? `${host} does not answer at that address.` : e.code === 'INSIDE' ? 'That address leads into the network of this server.' : e.code?.startsWith?.('HPE_') ? `${host} does not answer the way the web does.` : /CERT|SSL|TLS|ALT/i.test(e.code || '') ? `The certificate of ${host} is not right.` : `${host} could not be reached (${e.code || e.message}).`);
// Opens an address, and follows it if it leads on. Gives the answer as it comes in.
export function open(url, { headers = {}, trust = true, hops = 6, ms = 15000 } = {}) {
  return new Promise((ok, no) => {
    let u; try { u = new URL(url); if (!['http:', 'https:'].includes(u.protocol)) throw 0; } catch { return no(new Trouble('That is not a web address.')); } if (!trust && (net.isIP(u.hostname.replace(/^\[|\]$/g, '')) && inner(u.hostname.replace(/^\[|\]$/g, '')) || /^localhost$/i.test(u.hostname)) && process.env.RADIO_LOCAL !== '1') return no(new Trouble('That address leads into the network of this server.'));
    const r = (u.protocol === 'https:' ? https : http).get(u, { headers: { 'user-agent': 'Longline Radio (Longline BBS)', accept: '*/*', ...headers }, agent: false, ...(trust || process.env.RADIO_LOCAL === '1' ? {} : { lookup: careful }) }, a => { clearTimeout(t); if (a.statusCode >= 300 && a.statusCode < 400 && a.headers.location) { a.resume(); r.destroy(); if (!hops) return no(new Trouble(`${u.hostname} leads in circles.`)); let to; try { to = new URL(a.headers.location, u).href; } catch { return no(new Trouble(`${u.hostname} leads to an address that is not one.`)); } return open(to, { headers, trust, hops: hops - 1, ms }).then(ok, no); } if (a.statusCode !== 200) { r.destroy(); return no(new Trouble(a.statusCode === 404 ? `There is nothing at that address on ${u.hostname}.` : `${u.hostname} answered with error ${a.statusCode}.`)); } a.end_ = () => r.destroy(); ok(a); });
    const t = setTimeout(() => { r.destroy(); no(new Trouble(`${u.hostname} took too long to answer.`)); }, ms); r.on('error', e => { clearTimeout(t); no(why(e, u.hostname)); });
  });
}
// All of what an address gives, but never more than `most`. `quiet` is how long it may say nothing.
export async function fetched(url, { most, to, quiet = 30000, ...o }) { const a = await open(url, o), out = []; let n = 0; return new Promise((ok, no) => { const bad = m => { clearTimeout(t); a.end_(); no(m instanceof Error ? m : new Trouble(m)); }; let t = setTimeout(() => bad('It stopped in the middle.'), quiet); a.on('data', d => { clearTimeout(t); t = setTimeout(() => bad('It stopped in the middle.'), quiet); n += d.length; if (n > most) return bad(`It is bigger than ${Math.round(most / 1048576)} MB.`); try { to ? to(d) : out.push(d); } catch (e) { bad(e); } }); a.on('end', () => { clearTimeout(t); a.complete ? ok(Buffer.concat(out)) : bad('It stopped in the middle.'); }); a.on('error', () => bad('It stopped in the middle.')); a.on('aborted', () => bad('It stopped in the middle.')); }); }

/* ---- an outside station ---- */
// Is open only while somebody listens. Cuts what comes in into pieces and gives each to `piece`.
export class Relay {
  constructor(r, { piece, told = () => {}, now = Date.now }) { Object.assign(this, { r, piece, told, now, want: false, state: 'idle', why: '', title: '', heard: 0, tries: 0, fails: 0, at: 0, n: 0, body: null }); }
  on(yes) { if (yes === this.want) return; this.want = yes; if (yes) { this.tries = 0; this.start(); } else { this.stop(); this.set(this.heard ? 'idle' : this.state === 'off' ? 'off' : 'idle'); } }
  set(s, why = '') { if (s === this.state && why === this.why) return; this.state = s; this.why = why; this.told(); }
  stop() { clearTimeout(this.t); clearTimeout(this.q); this.n++; this.body?.end_(); this.body = null; }
  again(why) { this.stop(); this.title = ''; this.fails++; this.set('off', why); if (this.want) this.t = setTimeout(() => this.start(), [3000, 10000, 30000, 60000][Math.min(3, this.tries++)]); this.t?.unref?.(); }
  async start(url = this.r.url, deep = 0) {
    this.stop(); const me = this.n; if (this.state !== 'off') this.set('opening'); try {
      const a = await open(url, { headers: { 'icy-metadata': '1' } }); if (me !== this.n) return a.end_(); const type = String(a.headers['content-type'] || '').toLowerCase().split(';')[0], every = Number(a.headers['icy-metaint']) || 0;
      if (/scpls|mpegurl|x-pls/.test(type) || /\.(pls|m3u)(\?|$)/i.test(url)) { let s = ''; a.setEncoding('utf8'); for await (const d of a) { s += d; if (s.length > 20000) break; } a.end_(); if (/#EXT-X-/.test(s)) throw new Trouble('That is a stream in HLS form, which this station cannot pass on. It needs an MP3 stream.'); const to = s.match(/https?:\/\/[^\s"]+/)?.[0]; if (!to || deep > 2) throw new Trouble('There is no stream in that list.'); return me === this.n && this.start(to, deep + 1); }
      if (type && !/^(audio\/(mpeg|mp3|x-mpeg|mpg)|application\/octet-stream|binary\/octet-stream)$/.test(type)) { a.end_(); throw new Trouble(/^text|html/.test(type) ? 'That is a web page, and not a stream.' : `That stream is ${type}. This station can only pass on MP3.`); }
      this.body = a; const quiet = () => { clearTimeout(this.q); this.q = setTimeout(() => this.again('It stopped sending.'), 12000); }; quiet(); const cut = new Cutter(p => { if (me !== this.n) return; this.heard = this.now(); this.tries = 0; quiet(); this.set('on'); this.piece(p); }); let left = every, meta = null, need = 0;
      const eat = d => { while (d.length) { if (!every) return cut.push(d); if (meta) { const x = d.subarray(0, need - meta.length); meta = Buffer.concat([meta, x]); d = d.subarray(x.length); if (meta.length === need) { const m = /StreamTitle='(.*?)';/.exec(meta.toString('utf8').replace(/\0+$/, '')); if (m && m[1] !== this.title) { this.title = m[1].replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, 140); this.told(); } meta = null; left = every; } } else if (!left) { need = d[0] * 16; d = d.subarray(1); if (need) meta = Buffer.alloc(0); else left = every; } else { const x = d.subarray(0, left); cut.push(x); left -= x.length; d = d.subarray(x.length); } } };
      a.on('data', d => { if (me !== this.n) return; eat(d); if (cut.lost > 400000) this.again('What it sends is not MP3.'); }); const over = () => { if (me === this.n) this.again('It stopped sending.'); }; a.on('end', over); a.on('error', over); a.on('aborted', over);
    } catch (e) { if (me === this.n) this.again(e instanceof Trouble ? e.message : `Something went wrong: ${e.message}`); if (!(e instanceof Trouble)) console.error('radio:', e); }
  }
}

/* ---- podcasts ---- */
const plain = s => { s = String(s ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (m, x) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;')); const de = x => x.replace(/&(#x?[0-9a-f]+|lt|gt|quot|apos|nbsp|amp);/gi, (m, e) => ({ lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ', amp: '&' })[e.toLowerCase()] ?? (e[0] === '#' ? (() => { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return n > 31 && n < 0x110000 && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : ' '; })() : m)); return de(de(s).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim(); };
export function feed(xml) {
  if (!/<rss|<channel/i.test(xml.slice(0, 5000))) throw new Trouble('What is at that address is not a podcast feed.'); const l = []; for (const m of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) { const b = m[0], tag = n => plain(b.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, 'i'))?.[1]), e = b.match(/<enclosure\s[^>]*>/i)?.[0], at = n => plain(e?.match(new RegExp(`\\s${n}\\s*=\\s*["']([^"']*)["']`, 'i'))?.[1]), url = at('url'); if (!url || !(/mpeg|mp3/i.test(at('type')) || /\.mp3(\?|$)/i.test(url))) continue; const t = Date.parse(tag('pubDate')); l.push({ url, guid: (tag('guid') || url).slice(0, 300), title: tag('title').slice(0, 100) || 'An episode', about: tag('description').slice(0, 600), link: /^https?:/.test(tag('link')) ? tag('link').slice(0, 400) : '', at: Number.isFinite(t) ? Math.min(t, Date.now()) : 0 }); if (l.length >= 300) break; }
  return l.sort((a, b) => b.at - a.at);
}
