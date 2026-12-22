// Hands one e-mail to the mail service the sysop chose. The board never delivers to strangers' mail servers itself.
import crypto from 'node:crypto';
import net from 'node:net';
import tls from 'node:tls';
import { Fail, need, str } from './core.js';

// One plain address, in letters every mail server accepts. Nothing in it can end a line or start a second address.
export const ADDRESS = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@(?=.{4,190}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z0-9-]{2,63}$/;
export const isAddress = a => ADDRESS.test(String(a)) && !/^\.|\.\.|\.@/.test(a);
const loop = h => /^(localhost|127\.\d+\.\d+\.\d+|::1)$/i.test(h);

// Names and subjects may hold any letters, so those go in pieces of at most 45 bytes, as mail wants them.
export function word(s) {
  s = String(s).replace(/[\r\n\0]+/g, ' '); if (/^[\x20-\x7e]*$/.test(s) && !s.includes('=?')) return s;
  const out = []; let cur = ''; for (const c of s) { if (Buffer.byteLength(cur + c) > 45) { out.push(cur); cur = ''; } cur += c; } out.push(cur); return out.map(x => `=?utf-8?B?${Buffer.from(x).toString('base64')}?=`).join('\r\n ');
}
const person = s => /^[\x20-\x7e]*$/.test(s) ? `"${s.replace(/["\\]/g, '\\$&')}"` : word(s);
export function letter({ from, name, to, subject, body, headers = {} }) {
  const dom = from.split('@')[1];
  return [`From: ${person(name)} <${from}>`, `To: <${to}>`, `Subject: ${word(subject)}`, `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`, `Message-ID: <${crypto.randomBytes(16).toString('hex')}@${dom}>`, 'Auto-Submitted: auto-generated', ...Object.entries(headers).map(([k, v]) => `${k}: ${v}`),
    'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', Buffer.from(body.replace(/\r?\n/g, '\r\n')).toString('base64').replace(/.{76}/g, '$&\r\n'), ''].join('\r\n');
}

// to: { host, port, user, pass, plain }. `plain` allows a server without encryption, and then no password is sent to it.
export async function sendMail({ host, port, user = '', pass = '', plain = false, hello = '', ca }, mail) {
  need(isAddress(mail.from), 'The address the board sends from is not a mail address.'); need(isAddress(mail.to), `${str(mail.to, 80)} is not a mail address.`);
  let sock, buf = '', lines = [], wake = null, dead = null; const bad = (m, perm) => Object.assign(new Fail(m, 502), { perm: !!perm });
  const end = e => { dead ||= e; wake?.(); }, listen = s => { sock = s; s.setTimeout(25000, () => end(bad('The mail service did not answer in time.'))); s.on('error', e => end(bad(/CERT|certificate|SELF_SIGNED|ALTNAME|issuer/i.test(`${e.code} ${e.message}`) ? `The certificate of ${host} could not be checked, so nothing was sent.` : e.code === 'ENOTFOUND' || e.code === 'EAI_AGAIN' ? `There is no mail service called ${host}.` : /wrong version|packet length|SSL|EPROTO/i.test(`${e.code} ${e.message}`) ? `${host} does not use encryption on port ${port}. Try port 465 or 587.` : `${host} could not be reached on port ${port}.`))); s.on('close', () => end(bad('The mail service closed the connection.')));
    s.on('data', d => { buf += d.toString('latin1'); if (buf.length > 65536) return end(bad('The mail service sent something unexpected.')); let i; while ((i = buf.indexOf('\n')) >= 0) { lines.push(buf.slice(0, i).replace(/\r$/, '')); buf = buf.slice(i + 1); } wake?.(); }); };
  const reply = async () => { const got = []; for (;;) { while (!lines.length) { if (dead) throw dead; await new Promise(ok => { wake = ok; }); wake = null; } const m = lines.shift().match(/^(\d{3})([ -]?)(.*)$/); if (!m) throw bad('That is not a mail server.', true); got.push(m[3]); if (m[2] !== '-') return { code: +m[1], text: got }; } };
  const ask = async (cmd, want, what) => { if (dead) throw dead; if (cmd !== null) sock.write(cmd + '\r\n'); const r = await reply(); if (!want.includes(r.code)) throw bad(what?.(r) || `The mail service said: ${str(`${r.code} ${r.text.join(' ')}`, 200)}`, r.code >= 500); return r; };
  const raw = net.connect({ host, port }), whole = setTimeout(() => { end(bad('The mail service took too long.')); sock.destroy(); }, 90000);
  try {
    const secure = s => new Promise((ok, no) => { const t = tls.connect({ socket: s, host, servername: net.isIP(host) ? undefined : host, ca, minVersion: 'TLSv1.2' }); listen(t); t.once('secureConnect', ok); const w = () => no(dead || bad('The mail service closed the connection.')); t.once('error', w); t.once('close', w); });
    let safe = false; if (port === 465) { await secure(raw); safe = true; } else listen(raw);
    await ask(null, [220]); const name = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(hello) ? hello : mail.from.split('@')[1], hi = async () => (await ask(`EHLO ${name}`, [250])).text.slice(1).map(x => x.toUpperCase()); let can = await hi();
    if (!safe && can.includes('STARTTLS')) { await ask('STARTTLS', [220]); lines = []; buf = ''; for (const ev of ['data', 'error', 'close', 'timeout']) raw.removeAllListeners(ev); await secure(raw); safe = true; can = await hi(); } // anything said before the encryption is thrown away
    need(safe || plain, `${host} does not offer encryption on port ${port}, so nothing was sent. Try port 465 or 587.`, 502);
    if (user) {
      need(safe || loop(host), 'The password was not sent, because this connection is not encrypted.', 502); const ways = (can.find(x => /^AUTH[ =]/.test(x)) || '').split(/[ =]/), no = r => `${host} did not accept that username and password.${/gmail|google/i.test(host) ? ' Gmail wants an app password here, not your usual one.' : ''} It said: ${str(r.text.join(' '), 160)}`;
      if (ways.includes('PLAIN') || !ways.includes('LOGIN')) await ask('AUTH PLAIN ' + Buffer.from(`\0${user}\0${pass}`).toString('base64'), [235], no); else { await ask('AUTH LOGIN', [334], no); await ask(Buffer.from(user).toString('base64'), [334], no); await ask(Buffer.from(pass).toString('base64'), [235], no); }
    }
    await ask(`MAIL FROM:<${mail.from}>`, [250]); await ask(`RCPT TO:<${mail.to}>`, [250, 251]); await ask('DATA', [354]); const took = await ask(letter(mail) + '.', [250]); sock.write('QUIT\r\n'); sock.end(); return str(took.text.join(' '), 120); // often holds the number the mail service knows it by
  } finally { clearTimeout(whole); setTimeout(() => sock?.destroy(), 500).unref(); raw.on('error', () => {}); }
}
