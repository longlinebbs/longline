// Gets a free certificate for HTTPS from Let's Encrypt, or from another authority that speaks ACME (RFC 8555). Nothing but Node is needed for it.
import crypto from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import { Fail } from './core.js';

export const LETSENCRYPT = 'https://acme-v02.api.letsencrypt.org/directory', TERMS = 'https://letsencrypt.org/repository/';
const b64 = x => Buffer.from(x).toString('base64url'), wait = ms => new Promise(ok => setTimeout(ok, ms));

/* ---------- the request for a certificate, in the old binary form that all authorities want ---------- */
const der = (tag, ...parts) => { const b = Buffer.concat(parts), n = b.length, l = n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255]; return Buffer.concat([Buffer.from([tag, ...l]), b]); };
const oid = s => { const [a, b, ...r] = s.split('.').map(Number), out = [a * 40 + b]; for (let n of r) { const p = [n & 127]; while (n >>= 7) p.unshift(n & 127 | 128); out.push(...p); } return der(6, Buffer.from(out)); };
export function csr(key, name) {
  const san = der(0x30, oid('2.5.29.17'), der(4, der(0x30, der(0x82, Buffer.from(name, 'ascii'))))), about = der(0x30, der(2, Buffer.from([0])), der(0x30), crypto.createPublicKey(key).export({ type: 'spki', format: 'der' }), der(0xa0, der(0x30, oid('1.2.840.113549.1.9.14'), der(0x31, der(0x30, san)))));
  return der(0x30, about, der(0x30, oid('1.2.840.10045.4.3.2')), der(3, Buffer.from([0]), crypto.sign('sha256', about, key)));
}
export const newKey = () => crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' });

/* ---------- talking to the authority ---------- */
const plain = (url, { method = 'GET', headers = {}, body } = {}) => new Promise((ok, no) => {
  const q = (url.startsWith('http:') ? http : https).request(url, { method, timeout: 30000, headers: { ...headers, ...(body ? { 'content-length': Buffer.byteLength(body) } : {}) } }, r => { let b = ''; r.setEncoding('utf8'); r.on('data', d => { b += d; if (b.length > 1e6) q.destroy(new Error('too long')); }); r.on('error', no); r.on('end', () => ok({ ok: r.statusCode >= 200 && r.statusCode < 300, status: r.statusCode, headers: { get: k => r.headers[k] ?? null }, text: async () => b, json: async () => JSON.parse(b) })); });
  q.on('timeout', () => q.destroy(new Error('no answer'))); q.on('error', no); q.end(body);
});
// account: the key of the account, as text. prove(kind, {token, text, name}) puts the proof in place and returns what takes it away again.
export async function certificate({ name, account, kinds, prove, directory = LETSENCRYPT, say = () => {}, get = plain, patience = 180000 }) {
  const key = crypto.createPrivateKey(account), { crv, kty, x, y } = crypto.createPublicKey(key).export({ format: 'jwk' }), jwk = { crv, kty, x, y }, thumb = crypto.createHash('sha256').update(JSON.stringify(jwk)).digest('base64url'); let nonce = '', kid = '';
  const net = async (url, o = {}) => { try { return await get(url, { ...o, headers: { 'user-agent': 'Longline BBS (www.longlinebbs.tech)', ...o.headers } }); } catch (e) { throw new Fail(`The certificate authority cannot be reached (${e.code || e.message}).`); } };
  const r0 = await net(directory); if (!r0.ok) throw new Fail(`The certificate authority answered ${r0.status}. Try again later.`); const dir = await r0.json();
  const post = async (url, body, raw) => {
    for (let n = 0; ; n++) {
      if (!nonce) nonce = (await net(dir.newNonce, { method: 'HEAD' })).headers.get('replay-nonce') || ''; const head = b64(JSON.stringify({ alg: 'ES256', nonce, url, ...(kid ? { kid } : { jwk }) })), load = body === null ? '' : b64(JSON.stringify(body)), signature = b64(crypto.sign('sha256', Buffer.from(`${head}.${load}`), { key, dsaEncoding: 'ieee-p1363' }));
      const r = await net(url, { method: 'POST', headers: { 'content-type': 'application/jose+json', ...(raw ? { accept: 'application/pem-certificate-chain' } : {}) }, body: JSON.stringify({ protected: head, payload: load, signature }) }); nonce = r.headers.get('replay-nonce') || ''; const text = await r.text(); if (r.ok) return { at: r.headers.get('location') || '', later: Number(r.headers.get('retry-after')) || 0, body: raw ? text : text ? JSON.parse(text) : {} };
      let e = {}; try { e = JSON.parse(text); } catch { /* no reason given */ } if (/:badNonce$/.test(e.type) && n < 4) continue; if (/:rateLimited$/.test(e.type)) throw new Fail(`Let's Encrypt has given out as many certificates for this name as it does in a week, or there were too many tries. Try again later. (${e.detail || ''})`); throw new Fail(`The certificate authority said no: ${e.detail || `answer ${r.status}`}`);
    }
  };
  const until = async (url, done) => { for (const end = Date.now() + patience; ;) { const r = await post(url, null); if (done(r.body)) return r.body; if (Date.now() > end) throw new Fail('The certificate authority took too long. Try again in a while.'); await wait(Math.min(15, Math.max(r.later, patience < 5000 ? 0.05 : 2)) * 1000); } };
  kid = (await post(dir.newAccount, { termsOfServiceAgreed: true })).at; const order = await post(dir.newOrder, { identifiers: [{ type: 'dns', value: name }] }), undo = [];
  try {
    for (const u of order.body.authorizations) {
      const a = (await post(u, null)).body; if (a.status === 'valid') continue; const c = kinds.map(k => a.challenges.find(z => z.type === k)).find(Boolean); if (!c) throw new Fail('The certificate authority wants a proof that Longline cannot give.'); const text = `${c.token}.${thumb}`; say('Showing that the name is yours.'); undo.push(await prove(c.type, { name, token: c.token, text, record: crypto.createHash('sha256').update(text).digest('base64url') }));
      await post(c.url, {}); const v = await until(u, z => z.status !== 'pending'); if (v.status !== 'valid') throw new Fail(`Let's Encrypt could not see that the name is yours: ${v.challenges?.find(z => z.error)?.error.detail || v.status}`);
    }
    say('Making the certificate.'); const mine = newKey(); await post(order.body.finalize, { csr: csr(crypto.createPrivateKey(mine), name).toString('base64url') }); const o = await until(order.at, z => !['pending', 'ready', 'processing'].includes(z.status)); if (o.status !== 'valid') throw new Fail(`The certificate was not made: ${o.error?.detail || o.status}`);
    const cert = (await post(o.certificate, null, true)).body; if (!new crypto.X509Certificate(cert).checkPrivateKey(crypto.createPrivateKey(mine))) throw new Fail('The certificate that came does not fit its key.'); return { cert, key: mine };
  } finally { for (const f of undo) try { await f?.(); } catch { /* it does no harm */ } }
}
// When two thirds of its time are over, whatever that time is. It gets shorter over the years.
export function lifeOf(pem, now = Date.now()) { const c = new crypto.X509Certificate(pem), from = Date.parse(c.validFrom), to = Date.parse(c.validTo); return { from, to, names: String(c.subjectAltName || '').split(/,\s*/).map(x => x.replace(/^DNS:/, '')), due: now > from + (to - from) * 2 / 3, over: now > to }; }
