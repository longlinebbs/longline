// The name of a board at home on the Internet, and its certificate. The name is a free one from DuckDNS, which follows the address of the PC, or one that
// the sysop owns. Everything about it is in one folder, tls, which is not part of a backup: another computer gets its own.
import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { certificate, LETSENCRYPT, lifeOf, newKey } from './acme.js';
import { Fail } from './core.js';

const read = f => { try { return readFileSync(f, 'utf8'); } catch { return ''; } }, keep = (f, s) => { mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 }); writeFileSync(`${f}.new`, s, { mode: 0o600 }); renameSync(`${f}.new`, f); };
export const files = dir => ({ cert: path.join(dir, 'cert.pem'), key: path.join(dir, 'key.pem'), account: path.join(dir, 'account.pem'), duck: path.join(dir, 'duckdns.key'), proof: path.join(dir, 'proof') });
export const duck = name => String(name || '').match(/^([a-z0-9-]{1,63})\.duckdns\.org$/)?.[1] || '';
// What somebody types: with or without the end, capitals or https:// in front.
export function tidy(name, free) { let n = String(name || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/:].*$/, '').replace(/\.$/, ''); if (free) { n = n.replace(/\.duckdns\.org$/, ''); if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(n)) throw new Fail('A DuckDNS domain has letters, digits and hyphens only, such as myboard.'); return `${n}.duckdns.org`; } if (!/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(n) || n.length > 253) throw new Fail('That is not a domain name, such as bbs.example.com.'); return n; }
// Over IPv4, because DuckDNS takes the address that the call comes from.
const call = q => new Promise((ok, no) => { const at = process.env.LONGLINE_DUCKDNS || 'https://www.duckdns.org', r = (at.startsWith('http:') ? http : https).get(`${at}/update?${new URLSearchParams(q)}`, { family: 4, timeout: 20000 }, a => { let b = ''; a.on('data', d => { b += d; }); a.on('end', () => ok(b.trim())); a.on('error', no); }); r.on('timeout', () => r.destroy(new Error('no answer'))); r.on('error', no); });
export async function tellDuck(name, token, more = {}, ask = call) { let a; try { a = await ask({ domains: duck(name), token, ...more }); } catch (e) { throw new Fail(`DuckDNS cannot be reached (${e.code || e.message}).`); } if (!/^OK/.test(a)) throw new Fail('DuckDNS did not take that. Check the domain and the token: the domain has to be in the list on your page at duckdns.org, and the token is at the top of that page.'); return a; }
export const token = dir => read(files(dir).duck).trim();
// Waits until the proof can be seen from elsewhere. If it cannot after a while, the authority is asked anyway.
async function seen(name, text, look, most) { const r = new dns.promises.Resolver({ timeout: 4000, tries: 1 }); r.setServers(['1.1.1.1', '8.8.8.8']); look ??= n => r.resolveTxt(n); for (const end = Date.now() + most; Date.now() < end;) { try { if ((await look(`_acme-challenge.${name}`)).some(x => x.join('') === text)) return true; } catch { /* not there yet */ } await new Promise(ok => setTimeout(ok, most < 5000 ? 20 : 4000)); } return false; }

// Gets a certificate for this name and keeps it. For a name from DuckDNS the proof is a note beside the name. For another name it is a file that
// the board itself shows on port 80, so there the board has to be open to the Internet already.
export async function secure(dir, name, { say = () => {}, directory = process.env.LONGLINE_ACME || LETSENCRYPT, ask, look, get, patience, most = 120000 } = {}) {
  const f = files(dir), free = duck(name), t = token(dir); if (free && !t) throw new Fail('The token from DuckDNS is missing.'); if (!existsSync(f.account)) keep(f.account, newKey());
  const r = await certificate({ name, account: read(f.account), directory, say, get, patience, kinds: free ? ['dns-01'] : ['http-01'], prove: async (kind, p) => {
    if (kind === 'dns-01') { await tellDuck(name, t, { txt: p.record }, ask); await seen(name, p.record, look, most); return () => tellDuck(name, t, { txt: p.record, clear: 'true' }, ask); } const file = path.join(f.proof, p.token.replace(/[^\w-]/g, '')); keep(file, p.text); return () => rmSync(file, { force: true }); } });
  keep(f.key, r.key); keep(f.cert, r.cert); return lifeOf(r.cert);
}
export function state(dir, name) { const f = files(dir), c = read(f.cert); if (!c || !existsSync(f.key)) return null; try { const l = lifeOf(c); return l.names.includes(name) ? l : null; } catch { return null; } }
