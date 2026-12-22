// Notices on phones and computers, also while the board is closed there. The browser's maker passes them on (Google, Mozilla,
// Apple or Microsoft), but each one is sealed for that one browser first (RFC 8291), so they cannot read it.
import crypto from 'node:crypto';
import { need } from './core.js';

// Only the services real browsers use. Anything else would let a member make the board send requests wherever they like.
export const tune = { hosts: [/^fcm\.googleapis\.com$/, /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/, /^([a-z0-9-]+\.)*push\.apple\.com$/, /^([a-z0-9-]+\.)*notify\.windows\.com$/], fetch: (...a) => fetch(...a) };
const b64 = b => Buffer.from(b).toString('base64url'), raw = s => Buffer.from(String(s || ''), 'base64url');
export function checkSub(s) {
  let u; try { u = new URL(s.endpoint); } catch { /* below */ } need(u && s.endpoint.length < 1000 && u.protocol === 'https:' && !u.username && !u.port && tune.hosts.some(r => r.test(u.hostname)), 'This browser uses a notice service the board does not know.');
  const key = raw(s.keys?.p256dh), auth = raw(s.keys?.auth); need(key.length === 65 && key[0] === 4 && auth.length === 16, 'The browser gave keys the board cannot use.'); try { crypto.ECDH.convertKey(key, 'prime256v1'); } catch { need(false, 'The browser gave keys the board cannot use.'); }
  return { endpoint: u.href, p256dh: b64(key), auth: b64(auth) };
}
export const newKeys = () => { const k = crypto.createECDH('prime256v1'); k.generateKeys(); return { pub: b64(k.getPublicKey()), priv: b64(Buffer.concat([Buffer.alloc(32), k.getPrivateKey()]).subarray(-32)) }; };

const hkdf = (secret, salt, info, n) => Buffer.from(crypto.hkdfSync('sha256', secret, salt, info, n));
export function seal(sub, text, fixed = {}) {
  const me = crypto.createECDH('prime256v1'); if (fixed.priv) me.setPrivateKey(raw(fixed.priv)); else me.generateKeys(); const mine = me.getPublicKey(), theirs = raw(sub.p256dh), salt = fixed.salt ? raw(fixed.salt) : crypto.randomBytes(16);
  const ikm = hkdf(me.computeSecret(theirs), raw(sub.auth), Buffer.concat([Buffer.from('WebPush: info\0'), theirs, mine]), 32), c = crypto.createCipheriv('aes-128-gcm', hkdf(ikm, salt, 'Content-Encoding: aes128gcm\0', 16), hkdf(ikm, salt, 'Content-Encoding: nonce\0', 12));
  const head = Buffer.alloc(21); salt.copy(head); head.writeUInt32BE(4096, 16); head[20] = 65; return Buffer.concat([head, mine, c.update(Buffer.from(text)), c.update(Buffer.from([2])), c.final(), c.getAuthTag()]);
}
// Proves to the service that the notice comes from the board the member said yes to (RFC 8292).
const passes = new Map();
export function pass(keys, origin, sub) {
  const at = Math.floor(Date.now() / 1000), k = `${keys.pub} ${origin} ${sub}`, had = passes.get(k); if (had && had.exp - at > 3600) return had.v; if (passes.size > 50) passes.clear();
  const p = raw(keys.pub), key = crypto.createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: b64(p.subarray(1, 33)), y: b64(p.subarray(33)), d: keys.priv } }), exp = at + 12 * 3600, body = `${b64('{"typ":"JWT","alg":"ES256"}')}.${b64(JSON.stringify({ aud: origin, exp, sub }))}`;
  const v = `vapid t=${body}.${b64(crypto.sign('sha256', Buffer.from(body), { key, dsaEncoding: 'ieee-p1363' }))}, k=${keys.pub}`; passes.set(k, { v, exp }); return v;
}
// Answers 'ok', 'gone' when the browser no longer wants notices, or 'later' when the service could not take it now.
export async function push(sub, data, { keys, who, topic }) {
  const u = new URL(sub.endpoint); let r; try { r = await tune.fetch(sub.endpoint, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(15000), headers: { authorization: pass(keys, u.origin, who), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '259200', urgency: 'normal', ...(topic ? { topic } : {}) }, body: seal(sub, JSON.stringify(data)) }); } catch { return 'later'; }
  const said = r.ok ? '' : (await r.text().catch(() => '')).slice(0, 200); if (r.ok) { r.body?.cancel?.().catch(() => {}); return 'ok'; } if (r.status === 404 || r.status === 410) return 'gone'; if (r.status === 429 || r.status >= 500) return 'later'; throw new Error(`${u.hostname} answered ${r.status} ${said}`);
}
