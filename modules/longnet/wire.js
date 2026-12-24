// What boards say to each other, and how they know that it is true. Every board has a key of its own, and its number is made from that key, so no board can pose as another.
// Requests, answers and every single item are signed. Letters are closed as well, so that the board in the middle cannot read them.
import crypto from 'node:crypto';
export class No extends Error {}
export const need = (ok, why, at) => { if (!ok) throw Object.assign(new No(why), { at }); };
const b64 = b => Buffer.from(b).toString('base64url'), raw = s => Buffer.from(String(s), 'base64url'), pub = k => crypto.createPublicKey({ key: raw(k), format: 'der', type: 'spki' }), priv = k => crypto.createPrivateKey({ key: raw(k), format: 'der', type: 'pkcs8' });
export const sha = s => crypto.createHash('sha256').update(s).digest('hex'), rnd = (n = 16) => b64(crypto.randomBytes(n));
// The same thing always gives the same text, whatever order it was written in.
export const canon = x => Array.isArray(x) ? `[${x.map(y => canon(y === undefined ? null : y)).join()}]` : x && typeof x === 'object' ? `{${Object.keys(x).filter(k => x[k] !== undefined).sort().map(k => `${JSON.stringify(k)}:${canon(x[k])}`).join()}}` : JSON.stringify(x ?? null);
export const idOf = key => { const A = 'abcdefghijkmnpqrstuvwxyz23456789', h = crypto.createHash('sha256').update(raw(key)).digest(); return [...h.subarray(0, 16)].map(b => A[b & 31]).join(''); };
export function makeKeys() { const s = crypto.generateKeyPairSync('ed25519'), x = crypto.generateKeyPairSync('x25519'), d = k => b64(k.export({ format: 'der', type: k.type === 'public' ? 'spki' : 'pkcs8' })); const key = d(s.publicKey); return { id: idOf(key), key, secret: d(s.privateKey), box: d(x.publicKey), open: d(x.privateKey) }; }
export const sign = (secret, what, text) => b64(crypto.sign(null, Buffer.from(`${what}\n${text}`), priv(secret)));
export const checks = (key, what, text, sig) => { try { return typeof sig === 'string' && crypto.verify(null, Buffer.from(`${what}\n${text}`), pub(key), raw(sig)); } catch { return false; } };
// An item is one post, one edit, one line of chat or one move. It is signed once, by the board it comes from, and passed on as it is.
const body = e => canon({ id: e.id, area: e.area, t: e.t, at: e.at, by: e.by, d: e.d });
export const signItem = (secret, e) => ({ ...e, sig: sign(secret, 'longnet-item', body(e)) }), itemOk = (key, e) => checks(key, 'longnet-item', body(e), e.sig), itemHash = e => sha(body(e)).slice(0, 20);
export const origin = id => String(id).split(':')[0], ITEM = /^[a-z2-9]{16}:[1-9]\d{0,14}$/;
// What a board says about itself.
const say = c => canon({ id: c.id, key: c.key, box: c.box, tag: c.tag, name: c.name, url: c.url, about: c.about, at: c.at });
export const signCard = (k, c) => { const x = { id: k.id, key: k.key, box: k.box, ...c }; return { ...x, sig: sign(k.secret, 'longnet-card', say(x)) }; };
export const TAG = /^[A-Za-z][A-Za-z0-9]{1,11}$/;
export function cardOk(c) { if (!c || typeof c !== 'object') return false; const s = (v, n) => typeof v === 'string' && v.length <= n && !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(v); return s(c.key, 200) && s(c.box, 200) && c.id === idOf(c.key) && s(c.tag, 12) && TAG.test(c.tag) && s(c.name, 60) && !!c.name && s(c.url, 200) && (!c.url || /^https?:\/\/[^\s"<>]+$/.test(c.url)) && s(c.about, 300) && Number.isFinite(c.at) && checks(c.key, 'longnet-card', say(c), c.sig); }
export const trimCard = c => ({ id: c.id, key: c.key, box: c.box, tag: c.tag, name: c.name, url: c.url, about: c.about, at: c.at, sig: c.sig });
/* ---- closed letters ---- */
const mix = (secret, a, b) => crypto.hkdfSync('sha256', secret, Buffer.concat([raw(a), raw(b)]), 'longnet-letter', 32);
export function seal(box, x) { const e = crypto.generateKeyPairSync('x25519'), eph = b64(e.publicKey.export({ format: 'der', type: 'spki' })), key = Buffer.from(mix(crypto.diffieHellman({ privateKey: e.privateKey, publicKey: pub(box) }), eph, box)), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv), t = Buffer.concat([c.update(JSON.stringify(x)), c.final()]); return { e: eph, i: b64(iv), t: b64(t), g: b64(c.getAuthTag()) }; }
export function unseal(k, s) { try { const key = Buffer.from(mix(crypto.diffieHellman({ privateKey: priv(k.open), publicKey: pub(s.e) }), s.e, k.box)), c = crypto.createDecipheriv('aes-256-gcm', key, raw(s.i)); c.setAuthTag(raw(s.g)); return JSON.parse(Buffer.concat([c.update(raw(s.t)), c.final()])); } catch { return null; } }
const mbody = m => canon({ id: m.id, to: m.to, at: m.at, box: m.box }); export const signMail = (secret, m) => ({ ...m, sig: sign(secret, 'longnet-mail', mbody(m)) }), mailOk = (key, m) => checks(key, 'longnet-mail', mbody(m), m.sig);
/* ---- invitations ---- */
export const invite = x => 'LONGNET-' + b64(JSON.stringify(x));
export function readInvite(s) { let x = null; try { x = JSON.parse(raw(String(s).replace(/\s+/g, '').replace(/^LONGNET-/i, ''))); } catch { /* said below */ } need(x && typeof x.u === 'string' && /^https?:\/\/[^\s"<>]+$/.test(x.u) && typeof x.k === 'string' && idOf(x.k) === x.h && typeof x.s === 'string', 'That is not a whole invitation. Copy all of it, from LONGNET- to the end.'); return x; }
