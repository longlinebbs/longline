// A way for the `longline` command to ask the running board for something, so that a module can be added, replaced or taken off while people are on.
// It is a socket file in the data folder, which only the board's own account and root can open.
import { chmodSync, rmSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { Fail } from './core.js';

const at = dir => path.join(dir, 'board.sock');
let queue = Promise.resolve(); // one request at a time

export function listenLocal(dir, doing) {
  const file = at(dir); if (Buffer.byteLength(file) > 100) return null; // longer than the system allows: the command then says to restart instead
  rmSync(file, { force: true }); const srv = net.createServer(s => {
    let b = ''; s.setTimeout(60000, () => s.destroy()); s.on('error', () => {}); s.on('data', d => { b += d; if (b.length > 4096) return s.destroy(); if (!b.includes('\n')) return; s.removeAllListeners('data'); s.pause();
      queue = queue.then(async () => { let r; try { const a = JSON.parse(b); r = Object.hasOwn(doing, a.do) ? { ok: await doing[a.do](a) ?? true } : { fail: 'The board does not know how to do that.' }; } catch (e) { if (!(e instanceof Fail)) console.error('local request:', e); r = { fail: String(e.message || e) }; } s.end(JSON.stringify(r) + '\n'); }); });
  }); srv.on('error', e => console.error('local requests:', e.message)); srv.listen(file, () => { try { chmodSync(file, 0o600); } catch { /* its folder keeps others out */ } }); return srv;
}
// null means that no board is running there.
export const askBoard = (dir, a) => new Promise((ok, no) => {
  const s = net.connect(at(dir)); let b = '', up = false; s.setTimeout(60000, () => s.destroy(new Error('slow'))); s.on('connect', () => { up = true; s.write(JSON.stringify(a) + '\n'); }); s.on('data', d => { b += d; });
  s.on('error', () => up ? no(new Fail('The board did not answer.')) : ok(null)); s.on('close', () => { if (!up) return ok(null); let r; try { r = JSON.parse(b); } catch { return no(new Fail('The board did not answer.')); } r.fail ? no(new Fail(r.fail)) : ok(r.ok); });
});
