// HTTP: the browser client, sign-in, uploads, downloads, and the two WebSockets (/ws for the app, /term for the terminal).
import { WIN } from './platform.js';
import http from 'node:http';
import https from 'node:https';
import { accessSync, constants, createReadStream, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { authenticate, blocked, cfg, createGuest, createUser, guestsOpen, isGuest, keepGuest, endSession, Fail, hasKey, hasSysop, int, isLocal, Line, limit, me, need, netOf, newSession, online, sessionUser, signup, signupQuestion, VERSION, whileWaiting } from './core.js';
import { upgrade } from './ws.js';
import { reachBack } from './reach.js';
import { Term, Hangup } from './term/term.js';
import { onEvent, session as termSession } from './term/screens.js';
import * as assets from './assets.js'; import { fence } from './games.js';
import { front } from './screens.js'; import * as uploads from './uploads.js'; import * as admin from './admin.js'; import * as menus from './menu.js'; import * as mods from './modules.js';

const rpc = Object.assign(Object.create(null), admin.rpc, menus.rpc, mods.rpc); // everything else is module.call under its short name, such as forums.list
const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm', '.mjs': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm' };
const INLINE = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };
const CSP = "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

let opts = {}; let named = null; export let setupCode = null;
export const requireSetup = () => { setupCode = crypto.randomBytes(5).toString('hex'); return setupCode; };
// The sysop may also be made at the command line while the board runs, and then the code is no longer wanted.
const settingUp = () => { if (setupCode && hasSysop()) setupCode = null; return !!setupCode; };
const peer = req => (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
// A proxy runs on this machine or beside it. A stranger who reaches the board directly cannot pose as one.
const near = ip => isLocal(ip) || /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|f[cd][0-9a-f]{2}:|fe80:)/i.test(ip), proxied = req => opts.trustProxy && near(peer(req)); let warned = false;
const ipOf = req => { const direct = peer(req), f = String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean); if (proxied(req)) return (f.at(-1) || direct).replace(/^::ffff:/, '').slice(0, 45); if (f.length && near(direct) && !opts.trustProxy && !warned) { warned = true; console.error('A proxy is in front of the board, but LONGLINE_TRUST_PROXY is not set. Every member seems to come from one address, so the sign-in limits cannot work properly.'); } return direct; };
const secure = req => !!req.socket.encrypted || (proxied(req) && req.headers['x-forwarded-proto'] === 'https');
// The board's own pages can ask for a microphone, for modules that broadcast or record. The browser still asks whoever sits there, every time that it would anywhere else. Everything else stays closed, and so do pages from elsewhere.
const guard = (req, res) => { for (const [k, v] of Object.entries({ 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'same-origin', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-resource-policy': 'same-origin', 'permissions-policy': 'camera=(), microphone=(self), geolocation=(), payment=(), usb=()' })) res.setHeader(k, v); if (secure(req)) res.setHeader('strict-transport-security', 'max-age=15552000'); };
const cookie = req => String(req.headers.cookie || '').match(/(?:^|;\s*)ll_session=([\w-]+)/)?.[1];
const sameOrigin = req => { const o = req.headers.origin; if (!o) return true; try { return new URL(o).host === (proxied(req) && req.headers['x-forwarded-host'] || req.headers.host); } catch { return false; } };
const json = (res, code, d, h = {}) => { const b = JSON.stringify(d ?? null); res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', ...h }); res.end(b); };
const body = req => new Promise((ok, no) => { let s = '', n = 0; const slow = setTimeout(() => { no(new Fail('That took too long.', 408)); req.destroy(); }, 15000); req.on('close', () => clearTimeout(slow)); req.setEncoding('utf8'); req.on('data', c => { n += c.length; if (n > 100000) { no(new Fail('Too much data.', 413)); req.destroy(); } else s += c; }); req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch { no(new Fail('That was not understood.')); } }); req.on('error', no); });
const setCookie = (req, t, days = 30) => `ll_session=${t}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${t ? days * 86400 : 0}${secure(req) ? '; Secure' : ''}`;
// Permission checks need a Line-like object; plain HTTP requests have no line of their own.
const asLine = u => ({ user: u, can: k => hasKey(u, k), at() {}, event() {} });

function sendFile(req, res, f, inline) {
  if (f.body !== undefined) { const b = Buffer.from(f.body); res.writeHead(200, { 'content-type': f.type, 'content-length': b.length, 'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(f.name).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16))}`, 'cache-control': 'private, no-cache', 'content-security-policy': "default-src 'none'; sandbox" }); return res.end(req.method === 'HEAD' ? undefined : b); }
  const ext = path.extname(f.name).toLowerCase(), type = f.type || (inline && INLINE[ext]); let st; try { st = statSync(f.path); } catch (e) { if (e.code !== 'ENOENT') throw e; console.error(`A file is on the board's lists and not on its disk: ${f.name} (${f.path})`); throw new Fail('The board has this file on its lists, but the file itself is missing. The sysop may be able to bring it back from a full backup.', 404); }
  const tag = `"${st.size.toString(36)}-${st.mtimeMs.toString(36)}"`;
  const h = { 'content-type': type || 'application/octet-stream', 'content-disposition': `${type ? 'inline' : 'attachment'}; filename="${f.name.replace(/[^\x20-\x7e]|["\\]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(f.name).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16))}`, 'accept-ranges': 'bytes', etag: tag, 'cache-control': f.type ? 'private, max-age=3600' : 'private, no-cache', 'content-security-policy': "default-src 'none'; sandbox", 'x-content-type-options': 'nosniff' };
  let a = 0, b = st.size - 1, code = 200; const r = String(req.headers.range || '').match(/^bytes=(\d*)-(\d*)$/);
  if (r && (r[1] || r[2]) && (!req.headers['if-range'] || req.headers['if-range'] === tag)) { if (r[1]) { a = +r[1]; if (r[2]) b = Math.min(b, +r[2]); } else a = Math.max(0, st.size - +r[2]); if (a > b) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }); return res.end(); } code = 206; h['content-range'] = `bytes ${a}-${b}/${st.size}`; }
  if (req.method !== 'HEAD') { accessSync(f.path, constants.R_OK); f.taken?.(); } // paid for once there is something to send, and before any of it goes
  h['content-length'] = b - a + 1; res.writeHead(code, h); if (!st.size) return res.end(); if (req.method === 'HEAD') return res.end(); pipeline(createReadStream(f.path, { start: a, end: b }), res, () => {}); // closes the file too when a viewer skips ahead
}
const cache = new Map(), BOOT = crypto.randomUUID(); // tells the pages of a practice board that it has started again
function serveStatic(req, res, file) {
  const text = /\.(js|css|html|svg|webmanifest)$/.test(file); if (!text && !cache.has(file)) { let s; try { s = statSync(file); } catch { return false; } if (s.isFile() && s.size > 1048576) return big(req, res, { name: file, size: s.size, tag: `${s.size.toString(36)}-${s.mtimeMs.toString(36)}`, part: (a, b) => createReadStream(file, { start: a, end: b }) }); }
  let c = cache.get(file); if (!c || opts.dev) { let b; try { b = readFileSync(file); } catch { return false; } cache.set(file, c = ready(b, text)); }
  return reply(req, res, file, c);
}
// A big file goes straight from the disk or from assets.db to whoever asked, and is never kept in memory. A part of one can be asked for too.
// `packed` is a smaller copy for browsers that take one, and `kept` says that this address will never lead to anything else.
function big(req, res, f) {
  const small = f.packed && !req.headers.range && /\bgzip\b/.test(req.headers['accept-encoding'] || ''), tag = `"${f.tag}${small ? '-z' : ''}"`, h = { 'content-type': TYPES[path.extname(f.name).toLowerCase()] || 'application/octet-stream', etag: tag, 'cache-control': f.kept ? 'public, max-age=31536000, immutable' : 'no-cache', 'content-security-policy': f.fence || CSP, 'accept-ranges': 'bytes', ...(f.packed ? { vary: 'accept-encoding' } : {}) };
  if (String(req.headers['if-none-match'] || '').split(/,\s*/).includes(tag)) { res.writeHead(304, h); res.end(); return true; }
  let a = 0, b = f.size - 1, code = 200; const r = String(req.headers.range || '').match(/^bytes=(\d*)-(\d*)$/);
  if (r && (r[1] || r[2]) && (!req.headers['if-range'] || req.headers['if-range'] === tag)) { if (r[1]) { a = Number(r[1]); if (r[2]) b = Math.min(b, Number(r[2])); } else a = Math.max(0, f.size - Number(r[2])); if (a > b || !f.size) { res.writeHead(416, { 'content-range': `bytes */${f.size}` }); res.end(); return true; } code = 206; h['content-range'] = `bytes ${a}-${b}/${f.size}`; }
  if (small) h['content-encoding'] = 'gzip'; h['content-length'] = small ? f.packed : b - a + 1; res.writeHead(code, h); if (req.method === 'HEAD' || !f.size) { res.end(); return true; } pipeline(small ? f.whole() : f.part(a, b), res, () => {}); return true;
}
// One of the big files of a module, as /assets/mygame@KEY/level1.pck. The key is that of the version the page began with.
function asset(req, res, m, key, name) {
  // The files of a game that runs in a frame. To them the board is somebody else's website, so they may only be read if that is said here.
  let wall = {}; if (m.play) { const host = String(proxied(req) && req.headers['x-forwarded-host'] || req.headers.host || ''); need(/^[\w.:[\]-]+$/.test(host), 'Not found.', 404); wall = { fence: fence(`${secure(req) ? 'https' : 'http'}://${host}/assets/${m.id}${key ? '@' + key : ''}/`, m.play.net) }; res.removeHeader('x-frame-options'); res.setHeader('cross-origin-resource-policy', 'cross-origin'); res.setHeader('access-control-allow-origin', '*'); res.setHeader('access-control-expose-headers', 'content-length, content-range, etag'); }
  if (m.play && /(^|\/)longline\.js$/.test(name)) { const f = path.join(WEB, 'longline-game.js'), s = statSync(f); return big(req, res, { ...wall, name, size: s.size, tag: `${s.size.toString(36)}-${s.mtimeMs.toString(36)}`, part: (a, b) => createReadStream(f, { start: a, end: b }) }); }
  if (m.big?.dir) { const f = under(m.big.dir, name); let s; try { s = f && statSync(f); } catch { /* there is none */ } return !!s?.isFile() && big(req, res, { ...wall, name, size: s.size, tag: `${s.size.toString(36)}-${s.mtimeMs.toString(36)}`, part: (a, b) => createReadStream(f, { start: a, end: b }) }); }
  let n; try { n = decodeURIComponent(name); } catch { return false; } const f = (key || m.big) && assets.find(m.id, key || m.big.key, n); return !!f && big(req, res, { ...wall, name: n, size: f.size, tag: f.sha.slice(0, 24), packed: f.packed, kept: !!key, part: (a, b) => assets.stream(f, a, b), whole: () => assets.squeezed(f) });
}
const ready = (b, pack) => ({ b, z: pack ? gzipSync(b) : null, tag: `"${crypto.createHash('sha1').update(b).digest('base64url').slice(0, 16)}"` });
// The page that everything starts from. The board's own name and line are written into it, for search engines, for links shared
// elsewhere and for anybody without JavaScript. It holds nothing that the sign-in page does not say to everyone.
let first = null; const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function frontPage(req, res, desk) {
  const name = cfg('board_name'), line = String(cfg('tagline')).trim(), about = `${line}${line && !/[.!?]$/.test(line) ? '.' : ''} A bulletin board you can open in a browser${guestsOpen() && !settingUp() ? '. Guests are welcome' : ''}.`.trim(), at = /\/\/(localhost|127\.|\[::1)/.test(cfg('public_url')) ? '' : cfg('public_url'), soft = cfg('software_link'), key = JSON.stringify([name, about, at, soft]);
  if (first?.key !== key || opts.dev) {
    const tags = [`<title>${esc(name)}</title>`, `<meta name="description" content="${esc(about)}">`, '<meta property="og:type" content="website">', `<meta property="og:title" content="${esc(name)}">`, `<meta property="og:description" content="${esc(about)}">`, ...(at ? [`<link rel="canonical" href="${esc(at)}/">`, `<meta property="og:url" content="${esc(at)}/">`, `<meta property="og:image" content="${esc(at)}/icon-512.png">`] : [])].join('\n');
    first = { key, ...ready(Buffer.from(readFileSync(path.join(WEB, 'index.html'), 'utf8').replace(/<title>.*<\/title>/, () => tags).replace('<noscript>', () => `<noscript><h1>${esc(name)}</h1><p>${esc(about)}</p>${soft ? '<p><a href="https://www.longlinebbs.tech/">Runs on Longline BBS</a></p>' : ''}`)), true) };
  }
  if (desk) { first.desk ||= ready(Buffer.from(first.b.toString('utf8').replace('/app.webmanifest', '/desktop.webmanifest').replace('/icon.svg', '/icon-desktop.svg')), true); return reply(req, res, 'index.html', first.desk); }
  return reply(req, res, 'index.html', first);
}
function reply(req, res, file, c) {
  const h = { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', etag: c.tag, 'cache-control': /\.(woff2|ttf)$/.test(file) ? 'public, max-age=31536000' : 'no-cache', 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', vary: 'accept-encoding' };
  if (req.headers['if-none-match'] === c.tag) { res.writeHead(304, h); res.end(); return true; } const gz = c.z && /\bgzip\b/.test(req.headers['accept-encoding'] || ''); if (gz) h['content-encoding'] = 'gzip'; const b = gz ? c.z : c.b; h['content-length'] = b.length; res.writeHead(200, h); res.end(req.method === 'HEAD' ? undefined : b); return true;
}
const under = (root, p) => { let d; try { d = decodeURIComponent(p); } catch { return null; } const f = path.normalize(path.join(root, d)); return f.startsWith(root + path.sep) && !d.includes('\0') ? f : null; };

// A board with a name and a certificate of its own. Whoever comes from outside without encryption is sent on to where there is some; at home both work.
const lock = req => named?.on && !secure(req) && !near(peer(req)) ? `https://${named.name}${named.port === 443 ? '' : `:${named.port}`}` : '';
const proof = (p, res) => { const t = named?.proof && p.match(/^\/\.well-known\/acme-challenge\/([\w-]{1,200})$/)?.[1]; if (!t) return false; let b; try { b = readFileSync(path.join(named.proof, t)); } catch { res.writeHead(404); res.end(); return true; } res.writeHead(200, { 'content-type': 'application/octet-stream' }); res.end(b); return true; }; // shows a certificate authority that the name is ours
const sendOn = (to, req, res) => { req.resume(); if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(403, { connection: 'close' }); return res.end('This board wants encryption. Use https.\n'); } res.writeHead(308, { location: to + (req.url.startsWith('/') ? req.url : '/'), 'content-length': 0 }); res.end(); };
async function handle(req, res) {
  const url = new URL(req.url, 'http://x'), p = url.pathname, ip = ipOf(req); guard(req, res); if (proof(p, res)) return; const on = lock(req); if (on && p !== '/api/health') return sendOn(on, req, res);
  need(!blocked(ip), 'This address has been blocked from the board.', 403);
  const co = mods.modules.get('cosysop'); if (co?.enabled && co.x.answers?.(p)) return co.x.http(req, res, { p, url, ip, json, sameOrigin, page: () => frontPage(req, res) }); // an assistant that helps the sysop
  if (p.startsWith('/api/')) {
    if (p === '/api/health') { const me_ = peer(req); return json(res, 200, { ok: true, ...(!req.headers['x-forwarded-for'] && (isLocal(me_) || me_ === (req.socket.localAddress || '').replace(/^::ffff:/, '')) ? { version: VERSION } : {}) }); } // which version, for install.sh on this machine, and for nobody else
    if (!isLocal(ip)) limit('api:' + netOf(ip), 300, 60000, 'Too many requests. Wait a minute and try again.');
    const note = mods.modules.get('notices'), mail = note?.enabled && note.x;
    if (p.startsWith('/api/stop/') && req.method === 'POST') { need(mail, 'No such address.', 404); limit('stop:' + netOf(ip), 30, 600000); mail.noMore(p.slice(10)); req.resume(); return json(res, 200, {}); } // the Unsubscribe button of a mail program, which comes from elsewhere
    if (req.method !== 'GET') need(sameOrigin(req), 'That request came from another site.', 403);
    if (p === '/api/front') { const pm = mods.modules.get('pages'), pg = front(), u = sessionUser(cookie(req)); return json(res, 200, { name: cfg('board_name'), tagline: cfg('tagline'), signup: cfg('signup'), question: signupQuestion(), contact: cfg('contact'), software: !!cfg('software_link'), windows: WIN || undefined, client: !!cfg('client_link') && !settingUp(), pages: pm?.enabled ? pm.x.open() : [], page: pg, online: new Set(online(null).map(x => x.name)).size, setup: settingUp(), guests: guestsOpen() && !settingUp(), email: !!mail && mail.mailReady(), forgot: !!mail && mail.resetReady(), user: u ? u.name : null }); }
    if (req.method === 'GET' && p.startsWith('/api/page/')) { const pm = mods.modules.get('pages'), pg = pm?.enabled && pm.x.openPage(p.slice(10)); need(pg, 'That page does not exist.', 404); return json(res, 200, pg); }
    if (req.method === 'GET' && p === '/api/mydata') { const u = sessionUser(cookie(req)); need(u, 'Sign in first.', 401); return json(res, 200, mods.modules.get('account').x.mydata(u), { 'content-disposition': 'attachment; filename="my-data.json"' }); }
    need(req.method === 'POST', 'Use POST.', 405);
    if (p === '/api/reach') { need(cfg('reach_check'), 'This board does not check that.', 404); limit('reach:' + netOf(ip), 12, 600000); limit('reach', 200, 600000, 'Too many are asking. Try again in a few minutes.'); return json(res, 200, await reachBack(ip, (await body(req)).ports)); } // for boards at home: can the Internet reach you?
    if (p === '/api/login') { const a = await body(req), u = await authenticate(a.name, a.pass, a.code, ip); return json(res, 200, { user: me(u) }, { 'set-cookie': setCookie(req, newSession(u.id, ip, req.headers['user-agent'])) }); }
    if (p === '/api/signup') { const a = await body(req); if (a.website) return json(res, 200, { pending: true }); /* a box people cannot see, so only a program fills it in */ mail?.checkJoin(a.email, ip); const u = await signup(a, ip); mail?.joined(u, a.email); return u.status === 'pending' ? json(res, 200, { pending: true }) : json(res, 200, { user: me(u) }, { 'set-cookie': setCookie(req, newSession(u.id, ip, req.headers['user-agent'])) }); }
    if (p === '/api/forgot') { need(mail, 'This board cannot send e-mail. Ask the sysop for a new password.', 404); return json(res, 200, mail.forgot(await body(req), ip)); }
    if (p === '/api/reset') { need(mail, 'No such address.', 404); return json(res, 200, await mail.reset(await body(req), ip)); }
    if (p === '/api/stop') { need(mail, 'No such address.', 404); limit('stop:' + netOf(ip), 30, 600000); const a = await body(req); return json(res, 200, mail.noMore(a.token, !a.yes)); }
    if (p === '/api/guest') { need(!settingUp(), 'This board is still being set up.', 403); const old = sessionUser(cookie(req)); if (old) return json(res, 200, { user: me(old) }); const u = createGuest(ip); return json(res, 200, { user: me(u) }, { 'set-cookie': setCookie(req, newSession(u.id, ip, req.headers['user-agent'], 1), 1) }); }
    if (p === '/api/keep') { const g = sessionUser(cookie(req)); need(g, 'Your visit has ended. Create an account from the sign-in page.', 401); const a = await body(req); mail?.checkJoin(a.email, ip); const u = await keepGuest(g, a, ip); mail?.joined(u, a.email); return json(res, 200, { user: me(u) }, { 'set-cookie': setCookie(req, newSession(u.id, ip, req.headers['user-agent'])) }); }
    if (p === '/api/setup') { const a = await body(req); need(!setupCode || settingUp(), 'This board already has a sysop. Reload the page to sign in.', 403); const right = setupCode && a.code && String(a.code).trim().toLowerCase() === setupCode; if (!right) limit('setup:' + netOf(ip), 10, 600000); /* only wrong codes count */ need(right, 'That setup code is wrong. It is in the board\u2019s log, and changes each time the board starts.', 403); const u = await createUser({ name: a.name, pass: a.pass, cls: 'SYSOP' }, true); setupCode = null; return json(res, 200, { user: me(u) }, { 'set-cookie': setCookie(req, newSession(u.id, ip, req.headers['user-agent'])) }); }
    if (p === '/api/logout') { endSession(cookie(req)); return json(res, 200, {}, { 'set-cookie': setCookie(req, '') }); }
    const u = sessionUser(cookie(req)); need(u, 'Sign in first.', 401);
    if (p === '/api/upload') { // a module that takes its own kind of upload says so; the rest are attachments and library files
      const as = url.searchParams.get('as'); need(!as || int(as) === u.id, `This browser is now signed in as ${u.name}, in another tab. Reload this page, and sign in again if that is not you.`, 409);
      const l = asLine(u), len = int(req.headers['content-length']), kind = url.searchParams.get('kind'), name = url.searchParams.get('name');
      if (kind) { const m = [...mods.modules.values()].find(x => Object.hasOwn(x.x.intake || {}, kind)); need(m, 'This board does not take that kind of upload.', 404); mods.moduleFor(l, m.id); need(len > 0, 'The size of the upload is missing.', 411); return json(res, 200, await uploads.receive(u, name, req, len, m.x.intake[kind](l, len), true)); }
      need(l.can('UPLOAD') || l.can('POST') || l.can('MAIL'), 'You cannot upload files.', 403); return json(res, 200, await uploads.receive(u, name, req, len, Math.max(1, ...mods.ask(l, 'maxUpload').map(([, n]) => n))));
    }
    throw new Fail('No such address.', 404);
  }
  need(req.method === 'GET' || req.method === 'HEAD', 'Use GET.', 405); need(!p.startsWith('/.well-known/'), 'Not found.', 404); let m;
  if ((m = p.match(/^\/dl\/([\w-]+)$/))) { const lib = mods.modules.get('libs'), { u, id } = lib.x.dl(m[1]), l = asLine(u); mods.moduleFor(l, 'libs'); return sendFile(req, res, lib.x.serve.file(l, id)); }
  if ((m = p.match(/^\/(\w+)\/(\d+)(?:\/|$)/))) { // files that modules hand out, such as /video/12, and attachments
    const x = m[1] === 'att' ? null : [...mods.modules.values()].find(y => Object.hasOwn(y.x.serve || {}, m[1])); if (m[1] === 'att' || x) {
      const u = sessionUser(cookie(req)); need(u, 'Sign in first, then open the file again.', 401); const l = asLine(u); if (x) { mods.moduleFor(l, x.id); return sendFile(req, res, x.x.serve[m[1]](l, m[2])); }
      const f = uploads.row(m[2]), own = f && [...mods.modules.values()].find(y => Object.hasOwn(y.x.attach || {}, f.kind)); need(f && (own ? mods.allowed(l, own.id) && own.x.attach[f.kind](l, f.ref) : f.uid === u.id && !f.kind), 'That file is gone.', 404); return sendFile(req, res, { name: f.name, path: uploads.full(f.path) }, !url.searchParams.has('save'));
    }
  }
  if ((m = p.match(/^\/modules\/([\w-]+)(?:@\w+)?\/(.+)$/))) { const x = mods.modules.get(m[1]), f = x?.enabled && x.web && under(path.join(x.dir, 'web'), m[2]); if (f && serveStatic(req, res, f)) return; throw new Fail('Not found.', 404); }
  if ((m = p.match(/^\/assets\/([\w-]+)(?:@(\w+))?\/(.+)$/))) { const x = mods.modules.get(m[1]); if (x?.enabled && asset(req, res, x, m[2], m[3])) return; throw new Fail('Not found.', 404); }
  if (p === '/app.webmanifest') { const m = JSON.parse(readFileSync(path.join(WEB, p.slice(1)), 'utf8')), n = cfg('board_name'); res.writeHead(200, { 'content-type': TYPES['.webmanifest'], 'cache-control': 'no-cache' }); return res.end(JSON.stringify({ ...m, name: n, short_name: n, ...(mods.modules.get('desktop')?.enabled ? { shortcuts: [{ name: 'Desktop', url: '/#/desktop', icons: [{ src: '/icon-desktop-192.png', sizes: '192x192', type: 'image/png' }] }] } : {}) })); } // the name under the icon on a phone
  // The desktop has an address of its own, so that it can be installed as an app of its own. It is the same page, and opens in windows.
  const desk = !!mods.modules.get('desktop')?.enabled; if (p === '/desktop.webmanifest' && desk) { const m = JSON.parse(readFileSync(path.join(WEB, 'app.webmanifest'), 'utf8')), n = `${cfg('board_name')} Desktop`; res.writeHead(200, { 'content-type': TYPES['.webmanifest'], 'cache-control': 'no-cache' }); return res.end(JSON.stringify({ ...m, id: '/desktop/', start_url: '/desktop/', scope: '/desktop/', name: n, short_name: n, icons: [[192, 'any'], [512, 'any'], [512, 'maskable']].map(([s, purpose]) => ({ src: `/icon-desktop-${purpose === 'any' ? s : 'mask'}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose })) })); }
  if (p === '/desktop' && desk) { res.writeHead(302, { location: '/desktop/' }); return res.end(); }
  if (p === '/' || p === '/index.html') return frontPage(req, res); if (p === '/desktop/' && desk) return frontPage(req, res, true); const f = under(WEB, p.slice(1)); if (f && serveStatic(req, res, f)) return; if (!path.extname(p)) return frontPage(req, res); throw new Fail('Not found.', 404);
}

const JOIN = 'Guests can look around and play. Create an account to do that.';
function appSocket(ws, req, u, tok) {
  let line; const send = d => ws.send(JSON.stringify(d));
  try { line = new Line({ kind: 'web', ip: ipOf(req), onEvent: (ev, d) => send({ ev, d }), hangup: () => setTimeout(() => ws.close(4001), 30) }); line.session = tok; line.login(u); } catch (e) { send({ ev: 'bye', d: { text: e.message, refused: true } }); line?.close(); return setTimeout(() => ws.close(4002), 30); }
  send({ ev: 'hello', d: { me: me(line.user), line: line.num, name: cfg('board_name'), version: VERSION, boot: opts.dev ? BOOT : undefined, mood: { state: line.mood, text: line.away } } }); send({ ev: 'who', d: online(line.user) });
  let n = 0, t0 = Date.now();
  ws.on('message', async raw => {
    if (line.closed || typeof raw !== 'string') return; let q; try { q = JSON.parse(raw); } catch { return; } if (!q || typeof q.m !== 'string') return;
    if (Date.now() - t0 > 10000) { t0 = Date.now(); n = 0; } if (++n > 200) return send({ id: q.id, e: 'Too many requests. Wait a few seconds.', code: 429 });
    line.last = Date.now(); const beat = setInterval(() => { if (line.closed) clearInterval(beat); else send({ p: q.id }); }, 10000); beat.unref(); // so that the page knows it is still being worked on
    try { need(line.user?.status === 'active' || isGuest(line.user), 'Sign in again.', 401); const a = q.a && typeof q.a === 'object' ? q.a : {}, f = rpc[q.m], i = q.m.indexOf('.'); need(f || i > 0, 'No such call.', 404); need(!f || !isGuest(line.user) || ['shell', 'screen', 'module.call', 'module.info'].includes(q.m), JOIN, 403); const r = await whileWaiting((s, part) => { if (!line.closed) send({ p: q.id, s, part }); }, async () => f ? f(line, a) : mods.callModule(line, q.m.slice(0, i), q.m.slice(i + 1), a)); send({ id: q.id, r: r ?? null }); }
    catch (e) { if (!(e instanceof Fail) && !e.code) console.error(q.m, e); if (e instanceof Fail && isGuest(line.user) && (e.code === 403 || /\bkey\b/.test(e.message))) e = new Fail(JOIN, 403); send({ id: q.id, e: e instanceof Fail ? e.message : 'Something went wrong on the board. The sysop can find it in the log.', code: e instanceof Fail ? e.code : 500 }); } finally { clearInterval(beat); }
  });
  ws.on('close', () => line.close());
}
async function termSocket(ws, req, u, url, tok) {
  let line; const t = new Term({ write: b => ws.send(b), charset: 'utf8', cols: Math.min(200, Math.max(40, int(url.searchParams.get('cols')) || 80)), rows: Math.min(100, Math.max(12, int(url.searchParams.get('rows')) || 25)) }); t.cells = true; // every character has one place there
  ws.on('message', d => t.input(String(d))); ws.on('close', () => { line?.close(); t.kill(); });
  try {
    line = new Line({ kind: 'terminal', ip: ipOf(req), hangup: () => setTimeout(() => ws.close(4001), 50) }); line.onEvent = onEvent(line, t); line.session = tok; t.fx = true; line.login(u); need(mods.allowed(line, 'terminal'), 'The browser terminal is turned off on this board.', 403); const go = url.searchParams.get('go'); if (isGuest(line.user)) need(go?.startsWith('module:') && mods.modules.get(go.slice(7))?.x.guest === true, JOIN, 403); if (go) need(/^(module|door|dial):[\w-]+$/.test(go), 'No such service.'); await termSession(line, t, go);
  } catch (e) { if (e instanceof Fail) t.say('|12' + e.message); else if (!(e instanceof Hangup)) console.error('terminal:', e); }
  line?.close(); setTimeout(() => ws.close(), 50);
}

export const setNamed = o => { named = o; };
// Port 80, for whoever types the name without https in front, and for the certificate authority.
export function listenPlain(port, host) { const srv = http.createServer((req, res) => { let p = ''; try { p = new URL(req.url, 'http://x').pathname; } catch { /* nothing of ours */ } if (proof(p, res)) return; if (p === '/api/health') { req.resume(); return res.writeHead(200, { 'content-type': 'application/json', connection: 'close' }).end('{"ok":true}'); } /* for the check from outside */ if (!named?.on) { req.resume(); res.writeHead(404, { connection: 'close' }); return res.end(); } sendOn(`https://${named.name}${named.port === 443 ? '' : `:${named.port}`}`, req, res); }); srv.requestTimeout = 20000; srv.headersTimeout = 10000; srv.maxConnections = 200; srv.listen(port, host); return srv; }
// Somebody who leaves out https in front comes without encryption to a port that wants it, and a browser then only says that the page isn't working.
// So the first byte is looked at: encryption begins with 22, and everybody else is told the same address with https. The plain health line is for
// the check from outside, which on older boards knows no HTTPS.
function bothWays(srv) {
  const plain = http.createServer((req, res) => {
    const h = String(req.headers.host || ''); req.resume(); res.setHeader('connection', 'close'); res.setHeader('cache-control', 'no-store'); if (req.url === '/api/health') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"ok":true}'); }
    if (!['GET', 'HEAD'].includes(req.method) || !/^([a-z0-9.-]+|\[[0-9a-f:.]+\])(:\d{1,5})?$/i.test(h)) { res.writeHead(403); return res.end('This board wants encryption. Use https.\n'); } res.writeHead(307, { location: `https://${h}${req.url.startsWith('/') ? req.url : '/'}`, 'content-length': 0 }); res.end();
  }); plain.requestTimeout = 20000; plain.headersTimeout = 10000; plain.on('upgrade', (req, s) => s.destroy());
  const tls = srv.listeners('connection'); srv.removeAllListeners('connection');
  srv.on('connection', s => { const drop = () => s.destroy(); s.setTimeout(20000, drop); s.on('error', drop); s.once('data', b => { s.pause(); s.setTimeout(0); s.off('timeout', drop); s.unshift(b); if (b[0] === 22) for (const f of tls) f.call(srv, s); else { plain.emit('connection', s); s.resume(); } }); });
}
export function listenHttp(port, host, o = {}) {
  if (!o.second) opts = o; const on = (req, res) => handle(req, res).catch(e => { if (!(e instanceof Fail)) console.error(req.method, req.url.split('?')[0], e); if (res.headersSent) return res.destroy(); const code = e instanceof Fail && e.code >= 400 && e.code < 600 ? e.code : 500, msg = e instanceof Fail ? e.message : 'Something went wrong on the board.'; if (req.url.startsWith('/api/')) json(res, code, { error: msg, code }); else { res.writeHead(code, { 'content-type': 'text/plain; charset=utf-8' }); res.end(msg + '\n'); } });
  const srv = o.cert ? https.createServer({ cert: readFileSync(o.cert), key: readFileSync(o.key) }, on) : http.createServer(on); srv.requestTimeout = 3600000; srv.headersTimeout = 20000; srv.keepAliveTimeout = 130000; /* longer than a browser or a proxy such as Caddy keeps a quiet connection, so that neither sends something into one that has just been closed */ srv.maxConnections = 4000;
  srv.on('upgrade', (req, sock, head) => {
    sock.on('error', () => {}); const url = new URL(req.url, 'http://x'), tok = cookie(req), u = sessionUser(tok); const no = (c, m) => sock.end(`HTTP/1.1 ${c} ${m}\r\nConnection: close\r\n\r\n`);
    const ip = ipOf(req); if (blocked(ip)) return no(403, 'Forbidden'); try { if (!isLocal(ip)) limit('ws:' + netOf(ip), 120, 60000); } catch { return no(429, 'Too Many Requests'); }
    if (lock(req) || !req.headers.origin || !sameOrigin(req)) return no(403, 'Forbidden'); if (!u) return no(401, 'Unauthorized'); if (!['/ws', '/term'].includes(url.pathname)) return no(404, 'Not Found');
    const ws = upgrade(req, sock, head); if (ws) url.pathname === '/ws' ? appSocket(ws, req, u, tok) : termSocket(ws, req, u, url, tok);
  });
  if (o.cert) bothWays(srv); srv.listen(port, host); return srv;
}
