// Telnet listener: option negotiation, window size, and character set detection.
import net from 'node:net';
import { blocked, Line, lines, Fail, limit, need, netOf } from '../core.js';
import { Term, Hangup, fromCp437 } from './term.js';
import { onEvent, session } from './screens.js';

const IAC = 255, DONT = 254, DO = 253, WONT = 252, WILL = 251, SB = 250, SE = 240;
// Splits telnet commands out of the byte stream, even when one arrives in pieces.
export class Filter {
  constructor(onSize) { this.st = 0; this.sb = []; this.onSize = onSize; this.cr = false; }
  feed(buf) {
    const out = [];
    for (const b of buf) switch (this.st) {
      case 0: if (b === IAC) this.st = 1; else { if (this.cr && (b === 0 || b === 10)) { this.cr = false; break; } this.cr = b === 13; out.push(b); } break;
      case 1: if (b === IAC) { out.push(b); this.st = 0; } else if (b >= WILL && b <= DONT) this.st = 2; else if (b === SB) { this.st = 3; this.sb = []; } else this.st = 0; break;
      case 2: this.st = 0; break;
      case 3: if (b === IAC) this.st = 4; else if (this.sb.length < 64) this.sb.push(b); break;
      case 4: if (b === SE) { this.st = 0; if (this.sb[0] === 31 && this.sb.length >= 5) this.onSize(this.sb[1] * 256 + this.sb[2], this.sb[3] * 256 + this.sb[4]); } else { this.st = 3; if (b === IAC) this.sb.push(b); } break;
    }
    return Buffer.from(out);
  }
}
export function listenTelnet(port, host) {
  const srv = net.createServer(async s => {
    const ip = (s.remoteAddress || '').replace(/^::ffff:/, ''); if (blocked(ip)) return s.destroy(); s.setNoDelay(true); s.setKeepAlive(true, 60000); s.on('error', () => {}); let line, dec = new TextDecoder('utf-8');
    const t = new Term({ write: b => { if (!s.writable) return; if (s.writableLength > 4e6) return s.destroy(); if (b.includes(255)) b = Buffer.from([...b].flatMap(x => x === 255 ? [255, 255] : [x])); s.write(b); }, charset: 'cp437' });
    const f = new Filter((c, r) => { if (c >= 20 && c <= 400) t.cols = c; if (r >= 8 && r <= 200) t.rows = r; line?.onSize?.(t.cols, t.rows); }); let probe = null;
    s.on('data', d => { const b = f.feed(d); if (probe) return probe(b); if (b.length) t.input(t.charset === 'utf8' ? dec.decode(b, { stream: true }) : fromCp437(b)); });
    const gone = () => { line?.close(); t.kill(); }; s.on('close', gone); s.on('end', gone);
    try {
      limit('telnet:' + netOf(ip), 20, 60000); need([...lines.values()].filter(l => !l.user).length < 40, 'Too many people are signing in at once. Try again in a minute.', 503); line = new Line({ kind: 'telnet', ip, hangup: () => setTimeout(() => s.end(), 50) }); line.onEvent = onEvent(line, t); setTimeout(() => { if (!line.user) line.hangup('Signing in took too long. Come back when you are ready.'); }, 300000).unref();
      s.write(Buffer.from([IAC, WILL, 1, IAC, WILL, 3, IAC, DO, 31, IAC, DO, 0, IAC, WILL, 0]));
      // Print one UTF-8 block character and ask where the cursor is: column 2 means the member reads UTF-8.
      const cs = await new Promise(ok => { let got = ''; const tm = setTimeout(() => ok(null), 1500); probe = b => { got += b.toString('latin1'); const m = got.match(/\x1b\[\d+;(\d+)R/); if (m) { clearTimeout(tm); ok(m[1] === '2' ? 'utf8' : 'cp437'); } }; s.write('\r\xe2\x96\x88\x1b[6n', 'latin1'); }); probe = null; s.write(cs ? '\r\x1b[K' : '\r   \r'); t.charset = cs || 'cp437';
      await session(line, t);
    } catch (e) { if (e instanceof Fail) t.say(e.message); else if (!(e instanceof Hangup)) console.error('telnet session:', e); }
    line?.close(); setTimeout(() => s.end(), 100);
  }); srv.listen(port, host); return srv;
}
