// Where other boards knock: POST /longnet/1, at the board's own web address, so no other port has to be opened. Longline has no place for an add-on to answer there,
// so this one stands in front of its web server while it is on, takes what is for LongNet, and hands everything else on untouched.
import dc from 'node:diagnostics_channel';
const PATH = '/longnet/1', MOST = 1300000;
export function door({ answer, open, blocked, ipOf }) {
  const doors = new Map(), tries = new Map(); let on = true;
  function take(req, res) {
    const no = (c, t) => { res.writeHead(c, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', connection: 'close' }); res.end(t); }, ip = ipOf(req), t = Date.now(), r = tries.get(ip) || { t, n: 0 }; if (t - r.t > 60000) { r.t = t; r.n = 0; } r.n++; tries.set(ip, r); if (tries.size > 5000) tries.clear();
    if (blocked(ip)) return no(403, 'Blocked.\n'); if (r.n > 400) return no(429, 'Too many requests.\n'); if (req.method !== 'POST') return no(405, 'Boards talk to each other here.\n'); if (Number(req.headers['content-length']) > MOST) return no(413, 'Too much.\n');
    let n = 0; const l = [], slow = setTimeout(() => req.destroy(), 60000); req.on('close', () => clearTimeout(slow)); req.on('error', () => {}); req.on('data', d => { n += d.length; if (n > MOST) { no(413, 'Too much.\n'); req.destroy(); } else l.push(d); });
    req.on('end', async () => { clearTimeout(slow); try { const a = await answer(Buffer.concat(l).toString('utf8'), String(req.headers['x-longnet'] || '')); if (res.destroyed) return; res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-longnet': a.sig }); res.end(a.text); } catch (e) { console.error('longnet, answering a board:', e); if (!res.headersSent) no(500, 'Something went wrong.\n'); } });
  }
  // Node says when a request comes in, and to which server, just before the server hears of it.
  const seen = ({ server, request }) => { if (!on || doors.has(server) || String(request.url).split('?')[0] !== PATH) return; const was = server.listeners('request'); if (!was.length) return; const me = (req, res) => { if (on && open() && String(req.url).split('?')[0] === PATH) return take(req, res); for (const f of was) f.call(server, req, res); }; server.removeAllListeners('request'); server.on('request', me); doors.set(server, { me, was }); };
  dc.subscribe('http.server.request.start', seen);
  return () => { on = false; dc.unsubscribe('http.server.request.start', seen); for (const [s, { me, was }] of doors) if (s.listeners('request').includes(me)) { s.removeListener('request', me); for (const f of was) s.on('request', f); } doors.clear(); };
}
