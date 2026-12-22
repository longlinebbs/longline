// Internet mail. Outgoing goes to your own mail server; incoming arrives on a small SMTP listener that
// only accepts mail for members on this board, so it can never relay. Put Postfix or similar in front of it.
import net from 'node:net';
import os from 'node:os';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { run } from '../../lib/db.js';
import { cfg as board, Fail, now, str, text, token, hasKey, userById } from '../../lib/core.js';
import { address, byAddress, deliver } from './service.js';
import { cleanName, full } from '../../lib/uploads.js';
import { mkdirSync } from 'node:fs';
import { modules, setting } from '../../lib/modules.js';
const cfg = k => setting('mail', k);

const enc = s => /^[\x20-\x7e]*$/.test(s) ? s : `=?utf-8?B?${Buffer.from(s).toString('base64')}?=`;
const b64 = b => b.toString('base64').replace(/.{76}/g, '$&\r\n');
export async function sendOut(u, to, subject, body, files = []) {
  const [host, port = 25] = cfg('relay').split(':'), from = address(u); const total = files.reduce((n, f) => n + f.size, 0); if (total > 20e6) throw new Fail('Internet mail can carry up to 20 MB of files.');
  const B = 'll' + token(12), hdr = [`From: ${enc(u.name)} <${from}>`, `To: ${to.join(', ')}`, `Subject: ${enc(subject)}`, `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`, `Message-ID: <${token(12)}@${cfg('domain')}>`, 'MIME-Version: 1.0'];
  const part = `Content-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64(Buffer.from(body.replace(/\n/g, '\r\n')))}`;
  const msg = files.length ? [...hdr, `Content-Type: multipart/mixed; boundary="${B}"`, '', `--${B}`, part, ...files.flatMap(f => [`--${B}`, `Content-Type: application/octet-stream`, `Content-Transfer-Encoding: base64`, `Content-Disposition: attachment; filename*=utf-8''${encodeURIComponent(f.name)}`, '', b64(readFileSync(f.path))]), `--${B}--`, ''].join('\r\n') : hdr.join('\r\n') + '\r\n' + part + '\r\n';
  await new Promise((ok, no) => {
    const s = net.connect(Number(port), host); let buf = '', step = 0, gone = false; const fail = (m, told) => { s.destroy(); no(new Fail(gone && !told ? 'The mail server took the whole letter and then did not say whether it kept it. It may have arrived, so check before you send it again.' : `Internet mail was not sent: ${m}`, 502)); }; // `told`: the server itself said no
    const cmds = [`EHLO ${os.hostname()}`, `MAIL FROM:<${from}>`, ...to.map(t => `RCPT TO:<${t}>`), 'DATA', msg + '.', 'QUIT']; s.setTimeout(20000, () => fail('the mail server did not answer.'));
    s.on('error', () => fail('the mail server could not be reached.')); s.on('close', () => fail('the mail server closed the connection.'));
    s.on('data', d => { buf += d; let m; while ((m = buf.match(/^(\d{3})([ -])(.*)\r?\n/))) { buf = buf.slice(m[0].length); if (m[2] === '-') continue; if (!/^[23]/.test(m[1])) return fail(str(m[3], 120), true); const c = cmds[step++]; if (c === 'QUIT') { s.write('QUIT\r\n'); s.removeAllListeners('close'); s.end(); return ok(); } s.write(c + '\r\n'); gone = step === cmds.length - 1; } });
  });
}

/* ---------- incoming ---------- */
const headers = raw => { const h = {}; for (const ln of raw.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) { const i = ln.indexOf(':'); if (i > 0) h[ln.slice(0, i).toLowerCase()] ??= ln.slice(i + 1).trim(); } return h; };
const charset = (b, c) => { try { return new TextDecoder((c || 'utf-8').toLowerCase()).decode(b); } catch { return b.toString('latin1'); } };
const qp = s => Buffer.from(s.replace(/=\r?\n/g, '').replace(/=([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1');
export const decodeWords = s => String(s || '').replace(/\?=\s+=\?/g, '?==?').replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=/gi, (_, c, e, t) => charset(e.toLowerCase() === 'b' ? Buffer.from(t, 'base64') : qp(t.replace(/_/g, ' ')), c));
const param = (v, k) => { const x = String(v || '').match(new RegExp(`${k}\\*=[^']*'[^']*'([^;\\s]+)`, 'i')); if (x) try { return decodeURIComponent(x[1]); } catch { /* fall through */ } return decodeWords(String(v || '').match(new RegExp(`${k}="([^"]*)"|${k}=([^;\\s]+)`, 'i'))?.slice(1).find(Boolean) || ''); };
export function parseMime(raw, depth = 0, out = { text: '', html: '', files: [] }) {
  const i = raw.search(/\r?\n\r?\n/), head = headers(i < 0 ? raw : raw.slice(0, i)), body = i < 0 ? '' : raw.slice(i).replace(/^\r?\n\r?\n/, ''), type = head['content-type'] || 'text/plain'; if (!depth) out.head = head;
  const b = /^multipart\//i.test(type) && param(type, 'boundary');
  if (b && depth < 8) { for (const p of ('\r\n' + body).split(new RegExp(`\\r?\\n--${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)).slice(1)) { if (p.startsWith('--')) break; parseMime(p.replace(/^[ \t]*\r?\n/, ''), depth + 1, out); } return out; }
  const te = (head['content-transfer-encoding'] || '').toLowerCase(), data = te === 'base64' ? Buffer.from(body, 'base64') : te === 'quoted-printable' ? qp(body) : Buffer.from(body, 'latin1'); const name = param(head['content-disposition'], 'filename') || param(type, 'name');
  if (name || /^attachment/i.test(head['content-disposition'] || '')) out.files.push({ name: name || 'attachment', data }); else if (/^text\/html/i.test(type)) out.html ||= charset(data, param(type, 'charset')); else if (/^text\//i.test(type)) out.text += charset(data, param(type, 'charset')); return out;
}
const unhtml = s => s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<(br|\/p|\/div|\/tr|\/li)[^>]*>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n');
function accept(raw, rcpts, envFrom) {
  const m = parseMime(raw), batch = token(9), from = decodeWords(m.head.from || envFrom), addr = from.match(/<([^>]+)>/)?.[1] || from;
  for (const f of m.files.slice(0, 10)) { const id = crypto.randomUUID(), rel = path.join(id.slice(0, 2), id); mkdirSync(path.dirname(full(rel)), { recursive: true }); writeFileSync(full(rel), f.data, { mode: 0o640 }); run('INSERT INTO uploads(uid,name,size,sha,path,at,kind,ref) VALUES(0,?,?,?,?,?,?,?)', cleanName(f.name), f.data.length, crypto.createHash('sha256').update(f.data).digest('hex'), rel, now(), 'mail', batch); }
  deliver({ from_name: str(addr, 120), to: rcpts.map(u => [u.id, u.name]), subject: str(decodeWords(m.head.subject), 120) || '(no subject)', body: text(m.text || unhtml(m.html), 60000) || '(empty message)', batch });
}
export function listenSmtp(port, host) {
  const srv = net.createServer(s => {
    let buf = '', data = null, from = null, rcpts = []; const say = t => s.write(t + '\r\n'); s.setEncoding('latin1'); s.setTimeout(120000, () => s.destroy()); s.on('error', () => {}); say(`220 ${cfg('domain') || 'localhost'} ${board('board_name')} ready`);
    const reset = () => { from = null; rcpts = []; data = null; };
    s.on('data', d => {
      buf += d; if (buf.length > 35e6) { say('552 Message too large'); return s.destroy(); }
      for (;;) {
        if (data !== null) { const i = buf.startsWith('.\r\n') ? 0 : buf.indexOf('\r\n.\r\n'); if (i < 0) return; const raw = buf.slice(0, i).replace(/(^|\r\n)\.\./g, '$1.'); buf = buf.slice(i + (buf.startsWith('.\r\n') ? 3 : 5)); try { accept(raw, rcpts, from); say('250 Delivered'); } catch (e) { console.error('mail in:', e); say('451 Try again later'); } reset(); continue; }
        const n = buf.indexOf('\r\n'); if (n < 0) { if (buf.length > 4000) s.destroy(); return; } const ln = buf.slice(0, n); buf = buf.slice(n + 2); const up = ln.toUpperCase();
        if (up.startsWith('EHLO')) say(`250-${cfg('domain')}\r\n250-8BITMIME\r\n250 SIZE 35000000`); else if (up.startsWith('HELO')) say('250 ok'); else if (up.startsWith('MAIL FROM:')) { reset(); from = ln.match(/<([^>]*)>/)?.[1] ?? ''; say('250 ok'); }
        else if (up.startsWith('RCPT TO:')) { const [box, dom] = (ln.match(/<([^>]*)>/)?.[1] || '').split('@'); const r = cfg('domain') && dom?.toLowerCase() === cfg('domain').toLowerCase() && byAddress(box), u = r && userById(r.id); if (from === null) say('503 MAIL first'); else if (!modules.get('mail').enabled) say('451 Mail is turned off here'); else if (!u || u.status !== 'active' || !hasKey(u, 'NETMAIL')) say('550 No such member here'); else if (rcpts.length >= 50) say('452 Too many'); else { rcpts.push(u); say('250 ok'); } }
        else if (up === 'DATA') { if (!rcpts.length) say('503 RCPT first'); else { data = ''; say('354 Go ahead'); } } else if (up === 'RSET') { reset(); say('250 ok'); } else if (up === 'NOOP') say('250 ok'); else if (up === 'QUIT') { say('221 Bye'); return s.end(); } else say('502 Not supported');
      }
    });
  }); srv.listen(port, host); return srv;
}
