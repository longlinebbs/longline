import crypto from 'node:crypto';
import net from 'node:net';

// A hub that answers. `out` holds the files that wait for the board, and `got` what the board sent.
export async function hub(adr) {
  const h = { out: [], got: [], log: [], pass: 'Net-Pass', adr, cram: true, drop: '', refuse: '', skip: false }; const srv = net.createServer(s => {
    let buf = Buffer.alloc(0), cur = null, eob = false, said = false; const wait = [...h.out], ch = crypto.randomBytes(8).toString('hex'); h.tries = (h.tries || 0) + 1; s.on('error', () => {});
    const frame = (b, top) => { const x = Buffer.alloc(2); x.writeUInt16BE((top ? 0x8000 : 0) | b.length); s.write(Buffer.concat([x, b])); }, say = (c, t) => frame(Buffer.concat([Buffer.from([c]), Buffer.from(t || '')]), true);
    const next = () => { const f = wait[0]; if (!f) { if (!said) { said = true; say(5); } return; } say(3, `${f[0].replace(/ /g, '\\x20')} ${f[1].length} 1 0`); if (h.drop === 'half') { h.drop = ''; frame(f[1].subarray(0, f[1].length >> 1)); return setTimeout(() => s.destroy(), 50); } for (let i = 0; i < f[1].length; i += 9999) frame(f[1].subarray(i, i + 9999)); };
    if (h.refuse) { say(8, h.refuse); return; } say(0, h.cram ? `OPT CRAM-MD5-${ch}` : 'SYS Old'); say(1, h.adr);
    s.on('data', d => {
      buf = Buffer.concat([buf, d]); while (buf.length >= 2) {
        const n = buf.readUInt16BE(0) & 0x7fff, top = buf[0] & 0x80; if (buf.length < n + 2) break; const b = buf.subarray(2, n + 2); buf = buf.subarray(n + 2); if (!top) { cur.data.push(Buffer.from(b)); cur.n += b.length; if (cur.n < cur.size) continue; if (h.drop === 'got') { h.drop = ''; h.lost = Buffer.concat(cur.data); return s.destroy(); } if (h.skip) { say(10, cur.id); cur = null; continue; } h.got.push([cur.name, Buffer.concat(cur.data)]); say(6, cur.id); cur = null; continue; }
        const t = b.subarray(1).toString(); h.log.push(`${b[0]} ${t}`); if (b[0] === 2) { const good = h.cram ? 'CRAM-MD5-' + crypto.createHmac('md5', h.pass).update(Buffer.from(ch, 'hex')).digest('hex') : h.pass; if (t !== good) { say(7, 'Bad password'); return s.end(); } say(4, 'secure'); next(); }
        else if (b[0] === 3) { const [name, size, time] = t.split(' '); cur = { name, size: +size, n: 0, data: [], id: `${name} ${size} ${time}` }; } else if (b[0] === 6) { const f = wait.shift(); h.out.splice(h.out.indexOf(f), 1); next(); } else if (b[0] === 5) eob = true;
        if (eob && said) s.end();
      }
    });
  }); await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); h.port = srv.address().port; h.close = () => srv.close(); return h;
}
