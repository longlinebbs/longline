// A small FTP client: one file up, one file down. For message networks, whose hubs take their packets that way.
import net from 'node:net';
import tls from 'node:tls';
import { Fail, str } from './core.js';

const MB = 1048576, no = (m, code = 0) => Object.assign(new Fail(m, 502), { ftp: code });
const why = (e, host, port) => e instanceof Fail ? e : /CERT|certificate|SELF_SIGNED|ALTNAME|issuer/i.test(`${e.code} ${e.message}`) ? no(`The certificate of ${host} could not be checked, so the password was not sent.`) : /ENOTFOUND|EAI_AGAIN/.test(e.code) ? no(`There is nothing called ${host}.`) : no(`${host} could not be reached on port ${port}.`);
// One conversation. `lines` waits for replies, which can run over several lines.
function talk(sock) {
  let buf = '', got = [], open = null, dead = null, wake = null; const end = e => { dead ||= e; wake?.(); }, me = { sock: null, on };
  function on(s) { me.sock = s; s.on('data', d => { buf += d.toString('latin1'); if (buf.length > MB) return end(no('The hub sent something unexpected.')); let i; while ((i = buf.indexOf('\n')) >= 0) { const x = buf.slice(0, i).replace(/\r$/, ''); buf = buf.slice(i + 1); const m = x.match(/^(\d{3})([ -])(.*)$/); if (open) { open.text.push(m && m[1] === open.code ? m[3] : x); if (m && m[1] === open.code && m[2] === ' ') { got.push(open); open = null; } } else if (m) { const r = { code: m[1], text: [m[3]] }; if (m[2] === '-') open = r; else got.push(r); } else return end(no('That is not an FTP server.')); } wake?.(); }); s.on('error', e => end(e)); s.on('close', () => end(no('The hub closed the connection.'))); }
  me.off = () => { for (const ev of ['data', 'error', 'close']) me.sock.removeAllListeners(ev); buf = ''; got = []; };
  me.reply = async ms => { const until = Date.now() + ms; while (!got.length) { if (dead) throw dead; const left = until - Date.now(); if (left <= 0) throw no('The hub did not answer in time.'); await new Promise(ok => { const t = setTimeout(ok, left); wake = () => { clearTimeout(t); ok(); }; }); wake = null; } const r = got.shift(); return { code: +r.code, text: r.text.join(' ').trim() }; };
  me.end = end; on(sock); return me;
}
// secure: 'try' uses encryption when the server offers it, 'must' also checks who it is and stops without it, 'no' never does.
export async function ftp({ host, port = 21, user, pass, secure = 'try', ca, slow = 600000, quick = 45000 }) {
  let t, safe = false, all; const said = r => `The hub said: ${str(`${r.code} ${r.text}`, 200)}`;
  const ask = async (cmd, ok, ms = quick) => { if (cmd !== null) t.sock.write(cmd + '\r\n', 'latin1'); const r = await t.reply(ms); if (!ok.includes(Math.floor(r.code / 100))) throw no(said(r), r.code); return r; };
  const dial = async () => { const s = net.connect({ host, port }); s.setKeepAlive(true, 30000); t = talk(s); all = setTimeout(() => { t.end(no('It took too long.')); t.sock.destroy(); }, 1800000); all.unref(); await ask(null, [2]); }, bye = () => { clearTimeout(all); t.sock.on('error', () => {}); t.sock.destroy(); };
  const wrap = s => new Promise((ok, bad) => { const x = tls.connect({ socket: s, servername: net.isIP(host) ? undefined : host, ca, rejectUnauthorized: secure === 'must', minVersion: 'TLSv1.2' }), w = e => bad(e || no('The hub closed the connection.')); x.once('error', w); x.once('close', () => w()); x.once('secureConnect', () => { x.removeListener('error', w); ok(x); }); });
  try {
    for (const c of `${user}${pass}`) if (c < ' ' || c > '~') throw no('The username and password for the hub can only have plain letters, numbers and signs.');
    await dial(); if (secure !== 'no') {
      t.sock.write('AUTH TLS\r\n'); const r = await t.reply(quick);
      if (r.code === 234) { const raw = t.sock; t.off(); try { const x = await wrap(raw); t.on(x); safe = true; } catch (e) { if (secure === 'must') throw e; bye(); await dial(); } } // no encryption that works, and none was asked for
      else if (secure === 'must') throw no(`${host} does not offer encryption, so the password was not sent.`);
      if (safe) { await ask('PBSZ 0', [2]); await ask('PROT P', [2]); }
    }
    t.sock.write(`USER ${user}\r\n`); let r = await t.reply(quick); if (r.code === 331) { t.sock.write(`PASS ${pass}\r\n`); r = await t.reply(quick); } if (r.code !== 230) throw Object.assign(no(`The hub did not accept that name and password. ${said(r)}`, r.code), { login: r.code === 530 }); await ask('TYPE I', [2]);
  } catch (e) { if (t) bye(); throw why(e, host, port); }
  // The address in the answer to PASV is not used, only the port. A server behind a router often gives a wrong one, and a bad one could point somewhere else.
  const data = async () => {
    let p = 0; const at = t.sock.remoteAddress, six = net.isIPv6(at) && !/^::ffff:/i.test(at); if (!six) { const r = await ask('PASV', [2]), m = r.text.match(/(\d+),(\d+),(\d+),(\d+),(\d+),(\d+)/); if (m) p = +m[5] * 256 + +m[6]; } else { const m = (await ask('EPSV', [2])).text.match(/\|\|\|(\d+)\|/); if (m) p = +m[1]; } if (!(p > 0 && p < 65536)) throw no('The hub sent something unexpected.');
    const s = net.connect({ host: at, port: p }); s.on('error', () => {}); await new Promise((ok, bad) => { const w = setTimeout(() => bad(no('The hub’s second connection, for files, could not be opened.')), quick); s.once('connect', () => { clearTimeout(w); ok(); }); s.once('error', () => { clearTimeout(w); bad(no('The hub’s second connection, for files, could not be opened.')); }); }); return s;
  };
  const cover = s => safe ? new Promise((ok, bad) => { const x = tls.connect({ socket: s, servername: net.isIP(host) ? undefined : host, ca, session: t.sock.getSession?.(), rejectUnauthorized: secure === 'must', minVersion: 'TLSv1.2' }); x.once('error', bad); x.once('secureConnect', () => { x.removeListener('error', bad); x.on('error', () => {}); ok(x); }); }) : s;
  const safely = async fn => { try { return await fn(); } catch (e) { throw why(e, host, port); } };
  return {
    get safe() { return safe; },
    put: (name, bytes) => safely(async () => { const raw = await data(); try { await ask(`STOR ${name}`, [1], slow); const s = await cover(raw); await new Promise((ok, bad) => { s.once('error', bad); s.end(bytes, ok); }); s.resume?.(); await ask(null, [2], slow); } finally { raw.destroy(); } }),
    // `done` says whether the server confirmed it. Without that the file may still be whole, and whoever asked can tell.
    get: (name, most, seen = () => {}) => safely(async () => {
      const raw = await data(); try {
        const parts = []; let n = 0, idle; raw.pause(); await ask(`RETR ${name}`, [1], slow); const s = await cover(raw);
        await new Promise((ok, bad) => { const tick = () => { clearTimeout(idle); idle = setTimeout(() => bad(no('The packet stopped halfway.')), 120000); }; tick(); s.on('data', d => { n += d.length; if (n > most) return bad(no(`The packet is larger than ${Math.round(most / MB)} MB.`)); parts.push(d); seen(n); tick(); }); s.once('end', ok); s.once('close', ok); s.once('error', bad); s.resume(); }).finally(() => clearTimeout(idle));
        let done = true; try { await ask(null, [2], 60000); } catch { done = false; } return { data: Buffer.concat(parts), done };
      } finally { raw.destroy(); }
    }),
    quit: () => { try { t.sock.write('QUIT\r\n'); } catch { /* gone */ } const s = t.sock; setTimeout(bye, 500).unref(); s.on('error', () => {}); },
  };
}
