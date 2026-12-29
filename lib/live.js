// A way for the `longline` command to ask the running board for something, so that a module can be added, replaced or taken off while people are on.
// It is a socket file in the data folder, which only the board's own account and root can open. On Windows it is a named pipe. The board may run there
// as a service, under another account than whoever types the command, so the pipe is open to all and asks for a key, which is in a file in the data folder.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { chmodSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { Fail } from './core.js';
import { doorOf as at, WIN } from './platform.js';

let queue = Promise.resolve(); // one request at a time
const keyFile = dir => path.join(dir, 'board.key'), keyOf = dir => { try { return readFileSync(keyFile(dir), 'utf8').trim(); } catch { return ''; } }, same = (a, b) => typeof a === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function listenLocal(dir, doing) {
  const file = at(dir); if (Buffer.byteLength(file) > 100) return null; // longer than the system allows: the command then says to restart instead
  let key = ''; if (WIN) { key = randomBytes(24).toString('hex'); writeFileSync(keyFile(dir), key); } else rmSync(file, { force: true }); const srv = net.createServer(s => {
    let b = ''; s.setTimeout(60000, () => s.destroy()); s.on('error', () => {}); s.on('data', d => { b += d; if (b.length > 4096) return s.destroy(); if (!b.includes('\n')) return; s.removeAllListeners('data'); s.pause();
      queue = queue.then(async () => { let r; try { const a = JSON.parse(b); r = key && !same(a.key, key) ? { fail: 'Your Windows account may not do that on this board.' } : Object.hasOwn(doing, a.do) ? { ok: await doing[a.do](a) ?? true } : { fail: 'The board does not know how to do that.' }; } catch (e) { if (!(e instanceof Fail)) console.error('local request:', e); r = { fail: String(e.message || e) }; } s.end(JSON.stringify(r) + '\n'); }); });
  }); srv.on('error', e => console.error('local requests:', e.message)); const up = () => { if (!WIN) try { chmodSync(file, 0o600); } catch { /* its folder keeps others out */ } };
  if (WIN) try { return srv.listen({ path: file, readableAll: true, writableAll: true }, up); } catch { /* then for the same account alone */ } return srv.listen(file, up);
}
// null means that no board is running there.
export const askBoard = (dir, a) => new Promise((ok, no) => {
  const s = net.connect(at(dir)); let b = '', up = false; s.setTimeout(60000, () => s.destroy(new Error('slow'))); s.on('connect', () => { up = true; s.write(JSON.stringify(WIN ? { ...a, key: keyOf(dir) } : a) + '\n'); }); s.on('data', d => { b += d; });
  s.on('error', e => up || ['EPERM', 'EACCES'].includes(e.code) ? no(new Fail('The board did not answer.')) : ok(null)); s.on('close', () => { if (!up) return ok(null); let r; try { r = JSON.parse(b); } catch { return no(new Fail('The board did not answer.')); } r.fail ? no(new Fail(r.fail)) : ok(r.ok); });
});
