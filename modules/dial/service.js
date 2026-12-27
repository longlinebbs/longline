// Visiting other boards: a Telnet call from this board to one that the sysop has put on the list.
// Members choose from the list and can type no address of their own. If they could, this server would be a way to reach, and to attack, any machine there is.
import net from 'node:net';
import { lookup } from 'node:dns/promises';
import { all, get, run } from '../../lib/db.js';
import { audit, Fail, int, isGuest, limit, need, now, str } from '../../lib/core.js';
import { fromCp437, Hangup, LOW, safe, toCp437 } from '../../lib/term/term.js';
import { setting } from '../../lib/modules.js';
const cfg = k => setting('dial', k);

/* ---------- where a call may go ---------- */
// Addresses inside the server or its own network. Whoever runs a board on the list can point its name anywhere they like, so this is checked at every call.
const inside = new net.BlockList(); for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) inside.addSubnet(a, n, 'ipv4');
for (const [a, n] of [['::', 96], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['100::', 64], ['2002::', 16], ['2001::', 32], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8]]) inside.addSubnet(a, n, 'ipv6');
export function isInside(ip) { const v = net.isIP(ip); if (!v) return true; if (v === 4) return inside.check(ip, 'ipv4'); const m = /^::ffff:(?:(\d+\.\d+\.\d+\.\d+)|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/i.exec(ip); if (m) { if (m[1]) return isInside(m[1]); const a = parseInt(m[2], 16), b = parseInt(m[3], 16); return isInside([a >> 8, a & 255, b >> 8, b & 255].join('.')); } return inside.check(ip, 'ipv6'); }
async function whereIs(host) {
  let l; try { l = net.isIP(host) ? [{ address: host }] : await lookup(host, { all: true }); } catch { throw new Fail('That board has no address any more. Tell the sysop.', 502); }
  const ok = [...new Set(l.map(a => a.address))].filter(a => cfg('near') || !isInside(a)); need(ok.length, 'The address of that board is inside a private network, so it cannot be visited.', 403); return ok.slice(0, 6);
}
// A name can have several addresses, and not all of them need answer. They are tried in turn, and share the time there is: the first that answers is the one.
export async function reach(list, port, ms = 15000, dead = () => false) {
  const until = Date.now() + ms; for (const [i, host] of list.entries()) {
    const left = until - Date.now(); if (left <= 0 || dead()) break;
    const s = await new Promise(ok => { const s = net.connect({ host, port }), done = v => { clearTimeout(tm); s.off('connect', yes); if (!v) s.destroy(); ok(v); }, yes = () => done(s), tm = setTimeout(done, left / (list.length - i), null); s.on('error', () => done(null)); s.on('connect', yes); }); if (s) return s;
  } return null;
}
const HOST = /^(?=.{1,200}$)[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.?$/i;
export function check(v, old) {
  if (v.host !== undefined || !old) { let h = String(v.host || '').trim().replace(/^telnet:\/\//i, '').replace(/\/+$/, ''); const m = /^([^:]+):(\d+)$/.exec(h); if (m) { h = m[1]; v.port = Number(m[2]); } need(HOST.test(h) || net.isIP(h), 'Give the address of the board, such as bbs.example.org.'); v.host = h.toLowerCase(); }
  if (v.port !== undefined || !old) { v.port ||= 23; need(v.port > 0 && v.port < 65536, 'A port is a number from 1 to 65535. Most boards use 23.'); }
  if (old && ((v.host ?? old.host) !== old.host || (v.port ?? old.port) !== old.port)) v.answered = v.failed = 0; // somewhere else, where nobody has been yet
}

/* ---------- the list ---------- */
const mayOpen = (l, b) => !!b?.enabled && l.can(b.lock);
const card = b => ({ id: b.id, name: b.name, descr: b.descr, host: b.host, port: b.port, visits: b.visits, down: !!b.failed && b.failed > b.answered });
export const list = l => { l.at('Other boards'); return all('SELECT * FROM boards ORDER BY sort, name COLLATE NOCASE').filter(b => mayOpen(l, b)).map(card); };
export const one = (l, { id }) => { const b = get('SELECT * FROM boards WHERE id=?', int(id)); need(mayOpen(l, b), 'That board is not on the list.', 404); return card(b); };

/* ---------- Telnet, from the side that calls ---------- */
const IAC = 255, DONT = 254, DO = 253, WONT = 252, WILL = 251, SB = 250, SE = 240, BINARY = 0, ECHO = 1, SGA = 3, TTYPE = 24, NAWS = 31;
export class Caller {
  constructor({ send, size }) { this.send = b => send(Buffer.from(b)); this.size = size; this.st = 0; this.cmd = 0; this.sb = []; this.us = new Map(); this.them = new Map(); }
  // What is said about an option is answered once, and again only when it changes, so that two boards cannot go on answering each other.
  offer(map, opt, on, can, yes, no) { const want = on && can; if (map.get(opt) === want || !on && !map.get(opt)) return false; map.set(opt, want); this.send([IAC, want ? yes : no, opt]); return want; }
  window() { if (!this.us.get(NAWS)) return; const [c, r] = this.size(), b = [c >> 8, c & 255, r >> 8, r & 255].flatMap(x => x === IAC ? [IAC, IAC] : [x]); this.send([IAC, SB, NAWS, ...b, IAC, SE]); }
  feed(buf) {
    const out = []; for (const b of buf) switch (this.st) {
      case 0: if (b === IAC) this.st = 1; else out.push(b); break;
      case 1: if (b === IAC) { out.push(b); this.st = 0; } else if (b >= WILL && b <= DONT) { this.cmd = b; this.st = 2; } else if (b === SB) { this.sb = []; this.st = 3; } else this.st = 0; break;
      case 2: this.st = 0; if (b === IAC) break;
        if (this.cmd === WILL || this.cmd === WONT) this.offer(this.them, b, this.cmd === WILL, [BINARY, ECHO, SGA].includes(b), DO, DONT);
        else if (this.offer(this.us, b, this.cmd === DO, [BINARY, SGA, TTYPE, NAWS].includes(b), WILL, WONT) && b === NAWS) this.window(); break;
      case 3: if (b === IAC) this.st = 4; else if (this.sb.length < 64) this.sb.push(b); break;
      case 4: if (b === SE) { this.st = 0; if (this.sb[0] === TTYPE && this.sb[1] === 1) this.send([IAC, SB, TTYPE, 0, ...Buffer.from('ANSI'), IAC, SE]); } else { this.st = 3; if (b === IAC) this.sb.push(b); } break;
    } return Buffer.from(out);
  }
  // Keys on their way out. Where the other side has not asked for plain bytes, Enter is a carriage return and a zero.
  keys(b) { this.send([...b].flatMap(x => x === IAC ? [IAC, IAC] : x === 13 && !this.us.get(BINARY) ? [13, 0] : [x])); }
}
// What the other board draws, made safe for the terminal here. Colors and moves go through. What talks to the terminal program itself, such as setting its title or its
// clipboard, does not, and the small pictures that DOS had below the letters are sent as pictures and not as commands.
export function cleaner(utf8) {
  const dec = new TextDecoder('utf-8'); let skip = 0, esc = false, n = 0; return b => {
    let out = ''; for (const c of utf8 ? dec.decode(b, { stream: true }) : fromCp437(b)) {
      if (skip) { if (c === '\x07' || skip === 2 && c === '\\' || ++n > 4000) { skip = 0; } else skip = c === '\x1b' ? 2 : 1; continue; }
      if (esc) { esc = false; if (']P_^X'.includes(c)) { skip = 1; n = 0; continue; } if (c === 'c') { out += '\x1b[0m\x1b[2J\x1b[H'; continue; } if (c === '\x1b') { esc = true; continue; } if (c >= ' ') { out += '\x1b' + c; continue; } }
      const k = c.charCodeAt(0); if (c === '\x1b') esc = true; else if (c === '\f') out += '\x1b[2J\x1b[H'; else if (k >= 32 ? k !== 127 && !(k > 127 && k < 160) : [7, 8, 9, 10, 13].includes(k)) out += c; else if (k && k < 32 && !utf8) out += LOW[k];
    } return out;
  };
}

/* ---------- a visit ---------- */
let running = 0; const DONE = '\x1b[?1049l\x1b[?1000l\x1b[?1002l\x1b[?1003l\x1b[?1006l\x1b[?2004l\x1b[?7h\x1b[r\x1b(B\x1b[0m\x1b[?25h';
export async function visit(l, t, id) {
  need(!isGuest(l.user), 'Guests can look around and play. Create an account to visit other boards.', 403); const b = get('SELECT * FROM boards WHERE id=?', int(id)); need(mayOpen(l, b), 'That board is not on the list.', 404);
  t.say(); t.rule(safe(b.name)); if (b.descr) t.say(`|07${safe(b.descr)}`); t.say(`|08${safe(b.host)}, port ${b.port}`); t.say();
  t.say('|07This is a different board, with its own members and its own rules. Telnet has no'); t.say('|07encryption, so use a password there that you use nowhere else.'); t.say('|07To come back at any time, type |14+++|07 and wait a second, or press |14Ctrl+]|07.');
  if (await t.pick('|14Enter|03 goes there, |14X|03 goes back: |15', ['\r', 'X']) === 'X') return;
  need(!cfg('at_once') || running < cfg('at_once'), 'All the lines out are in use. Try again in a few minutes.', 503); limit('dial:' + l.user.id, 12, 600000, 'That is a lot of visits. Wait a few minutes.'); running++;
  let s; try {
    t.say(`|08Connecting to ${safe(b.name)}...`); s = await reach(await whereIs(b.host), b.port, 15000, () => t.dead);
    if (t.dead) throw new Hangup(); if (!s) { run('UPDATE boards SET failed=? WHERE id=?', now(), b.id); throw new Fail(`${b.name} does not answer. It may be turned off for a while.`, 502); }
    run('UPDATE boards SET answered=?, visits=visits+1 WHERE id=?', now(), b.id); if (cfg('log')) audit(l.user.name, `Visited ${b.name} at ${b.host}`); l.at(`Visiting ${b.name}`);
    const why = await talk(l, t, s, b); if (t.dead) throw new Hangup(); t.text(DONE + '\r\n'); t.say('|08NO CARRIER'); t.say(`|07${why} You are back on this board.`);
  } finally { running--; s?.destroy(); t.raw = null; l.onSize = null; t.flush(); }
  await t.pause();
}
function talk(l, t, s, b) {
  return new Promise(ok => {
    const utf8 = b.charset === 'utf8', show = cleaner(utf8), c = new Caller({ send: x => s.writable && s.writableLength < 1e6 && s.write(x), size: () => [t.cols, t.rows] }), mins = cfg('minutes'); let over = false, last = 0, plus = 0, wait, got = 0, since = now();
    const end = why => { if (over) return; over = true; clearTimeout(wait); clearTimeout(up); clearInterval(look); s.destroy(); ok(why); }, up = mins ? setTimeout(() => end(`${mins} minutes are the longest visit.`), mins * 60000) : 0;
    const raw = t.raw = x => {
      if (x === null || over) return end(''); const at = now(); l.last = at; if (x.includes('\x1d')) return end('You ended the visit.');
      // +++ with a second of quiet before and after it hangs up, as it did on a modem.
      clearTimeout(wait); if (/^\++$/.test(x) && (plus || at - last > 1000)) { plus += x.length; if (plus === 3) wait = setTimeout(() => end('You ended the visit.'), 1000); } else plus = 0; last = at;
      const y = x.replace(/\x7f/g, '\b'); c.keys(utf8 ? Buffer.from(y) : Buffer.concat(y.split(/([\x00-\x1f]+)/).map((p, i) => i % 2 ? Buffer.from(p, 'latin1') : toCp437(p))));
    };
    const look = setInterval(() => { if (t.dead || t.raw !== raw) end(''); }, 1000); l.onSize = () => c.window(); s.setNoDelay(true); s.setKeepAlive(true, 60000);
    s.on('data', d => { if (over) return; const at = now(); if (at - since > 1000) { since = at; got = 0; } got += d.length; if (got > 2e6) { s.pause(); setTimeout(() => s.resume(), 1000); } const text = show(c.feed(d)); if (text) t.text(text); });
    s.on('close', () => end(`${b.name} ended the visit.`));
  });
}
// Whether there is a board that this member may visit. While there is none, the menu leaves the whole part out.
export const any = l => all('SELECT lock FROM boards WHERE enabled=1').some(b => l.can(b.lock));
export const total = () => get('SELECT COUNT(*) n FROM boards WHERE enabled=1').n;
export const rpc = { list, get: one };
