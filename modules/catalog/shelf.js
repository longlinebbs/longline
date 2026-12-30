// The part that touches files: fetching a package, looking at it, putting it on the board, keeping what was there before, and going back to it.
// Longline's own `longline module add` and `remove` do the work on the board. This starts them the way the sysop would from a shell.
// Nothing out of a package runs before the sysop has said yes. Until then it is only read.
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { need, No } from './cat.js';
import { BIGGEST, clean, compare, isId, suits } from './release.js';
const KEEP = 3, sha = b => createHash('sha256').update(b).digest('hex');

// From an address to its bytes, and never more than `most` of them.
export async function fetched(url, most, ms = 60000) {
  let r; const host = new URL(url).host; try { r = await fetch(url, { redirect: 'manual', headers: { 'user-agent': 'Longline BBS Module Catalog' }, signal: AbortSignal.timeout(ms) }); } catch (e) { throw new No(e.name === 'TimeoutError' ? `${host} took too long to answer.` : `${host} could not be reached (${e.cause?.code || e.message}).`); }
  if (r.status >= 300 && r.status < 400) throw new No(`${host} sends that address on to another one. Use the address it leads to.`); if (!r.ok) throw new No(r.status === 404 ? `There is nothing at that address on ${host}.` : `${host} answered with error ${r.status}.`); const out = []; let n = 0;
  try { for await (const c of r.body) { n += c.length; if (n > most) throw new No(`What ${host} sent is bigger than it should be.`); out.push(c); } } catch (e) { throw e instanceof No ? e : new No(`${host} stopped in the middle.`); } return Buffer.concat(out);
}

// Packs files the way `longline module add` reads them.
export function pack(id, files) {
  const o = [], head = (name, size, kind) => { const h = Buffer.alloc(512); h.write(name, 0, 100); h.write('0000644\0', 100); h.write('0000000\0', 108); h.write('0000000\0', 116); h.write(size.toString(8).padStart(11, '0') + '\0', 124); h.write('00000000000\0', 136); h.write('        ', 148); h.write(kind, 156); h.write('ustar\0' + '00', 257); let s = 0; for (const b of h) s += b; h.write(s.toString(8).padStart(6, '0') + '\0 ', 148); return h; }, body = b => { o.push(b, Buffer.alloc((512 - b.length % 512) % 512)); };
  for (const [p, b] of [...files].sort(([x], [y]) => x < y ? -1 : 1)) { const name = `${id}/${p}`; if (Buffer.byteLength(name) > 99) { const t = ` path=${name}\n`; let n = Buffer.byteLength(t); n += String(n + String(n).length).length; const x = Buffer.from(n + t); o.push(head('long', x.length, 'x')); body(x); } o.push(head(Buffer.byteLength(name) > 99 ? 'long' : name, b.length, '0')); body(b); }
  o.push(Buffer.alloc(1024)); return zlib.gzipSync(Buffer.concat(o));
}

// What a program says it uses, as far as reading its text can show. It is there to help somebody decide, and proves nothing.
const USES = [['starts other programs on the server', /child_process|\bexecFile|\bspawn\(/], ['reads or writes files on the server', /['"](node:)?fs(\/promises)?['"]/], ['connects to other computers', /['"](node:)?(net|tls|https?|dgram|http2)['"]|\bfetch\(|new WebSocket/], ['reads the database directly', /node:sqlite|\bdb\.js/], ['uses parts of Longline that may change', /['"`/]lib['"`/]|\/lib\//], ['runs text as a program', /\beval\(|new Function\(|['"](node:)?vm['"]/]];
export const inside = files => { const o = []; for (const [what, re] of USES) { const l = [...files].filter(([p, b]) => /\.m?js$/.test(p) && !/^(web|test)\//.test(p) && re.test(b.toString('utf8'))).map(([p]) => p); if (l.length) o.push({ what, files: l.slice(0, 6) }); } return o; };

export function shelf({ dir, data, store, host, cat, lib, url, now = Date.now, changed = () => {}, log = () => {} }) {
  const ready = path.join(dir, 'ready'), old = path.join(dir, 'before'), allow = path.join(dir, 'install-from.txt'), mk = d => mkdirSync(d, { recursive: true, mode: 0o750 }); mk(ready); mk(old); let busy = '';
  const alone = async (what, fn) => { need(!busy, `Wait a moment. The board is still busy with ${busy}.`); busy = what; changed(); try { return await fn(); } finally { busy = ''; changed(); } }, put = (f, b) => { const t = `${f}.${randomBytes(4).toString('hex')}.part`; writeFileSync(t, b, { mode: 0o640 }); renameSync(t, f); };
  const allowed = src => { try { return readFileSync(allow, 'utf8').split('\n').map(l => l.trim()).includes(src); } catch { return false; } }, folder = id => path.join(data, 'modules', id), fileOf = r => path.join(ready, `${r.id}-${r.version}.tar.gz`), command = r => `longline module add ${fileOf(r)}`;
  // With its big files, as a package has them. More than a package can hold cannot be kept, and then there is no copy to go back to.
  const files = id => { try { const f = lib.readModule(folder(id)).files, b = lib.big ? lib.big(id, BIGGEST) : new Map(); if (!b) return null; for (const [p, x] of b) f.set('assets/' + p, x); return f; } catch { return null; } }, live = id => host().modules.get(id);

  // Longline's own command, as the board's own account. It asks the running board to take the module on, so the board has to go on answering meanwhile.
  const longline = args => new Promise(ok => { const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('LONGLINE_'))), p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', lib.cli, 'module', ...args, '--yes', '--data', data], { cwd: data, env, stdio: ['ignore', 'pipe', 'pipe'] }); let out = ''; const hear = d => { if (out.length < 20000) out += d; }; p.stdout.on('data', hear); p.stderr.on('data', hear); const t = setTimeout(() => p.kill('SIGKILL'), 150000); p.on('error', e => { out += e.message; }); p.on('close', code => { clearTimeout(t); ok({ code, out: out.trim() }); }); });

  /* ---- what was there before ---- */
  const rows = id => lib.db ? { data: lib.db.all('SELECT k,v FROM moddata WHERE module=? AND k<>?', id, '_menu').map(r => [r.k, r.v]), conf: lib.db.all('SELECT k,v FROM modconf WHERE module=?', id).map(r => [r.k, r.v]), who: lib.db.all("SELECT id FROM users WHERE status<>'guest'").map(r => r.id) } : null;
  const notes = id => { const d = path.join(old, id); return existsSync(d) ? readdirSync(d).filter(f => /^\d+\.json$/.test(f)).map(f => { try { return { ...JSON.parse(readFileSync(path.join(d, f), 'utf8')), stamp: f.slice(0, -5) }; } catch { return null; } }).filter(n => n && existsSync(path.join(d, n.stamp + '.tar.gz'))).sort((a, b) => b.stamp - a.stamp) : []; };
  function keep(id, why, spare) {
    const f = files(id), m = live(id); if (!f) return null; const d = path.join(old, id); mk(d); let stamp = String(now()); while (existsSync(path.join(d, stamp + '.json'))) stamp = String(Number(stamp) + 1); put(path.join(d, stamp + '.tar.gz'), pack(id, f)); put(path.join(d, stamp + '.json'), JSON.stringify({ id, name: m?.name || id, version: m?.version || '', at: now(), why, src: cat.fromOf(id), saved: rows(id) }));
    for (const n of notes(id).slice(KEEP).filter(x => x.stamp !== spare)) for (const e of ['.json', '.tar.gz']) rmSync(path.join(d, n.stamp + e), { force: true }); return stamp;
  }
  // Somebody whose account is deleted must not come back with an old copy. What was saved is thrown away, and the program stays.
  function sweep(gone) { for (const id of existsSync(old) ? readdirSync(old) : []) for (const n of notes(id)) { const here = lib.db ? new Set(lib.db.all('SELECT id FROM users').map(r => r.id)) : null; if (n.saved && (!here || n.saved.who.some(u => u === gone || !here.has(u)))) { const { stamp, ...x } = n; put(path.join(old, id, stamp + '.json'), JSON.stringify({ ...x, saved: null, lost: true })); } } }
  const restore = (id, s) => lib.db.tx(() => { lib.db.run('DELETE FROM moddata WHERE module=? AND k<>?', id, '_menu'); lib.db.run('DELETE FROM modconf WHERE module=?', id); for (const [k, v] of s.data) lib.db.run('INSERT INTO moddata(module,k,v) VALUES(?,?,?)', id, k, v); for (const [k, v] of s.conf) lib.db.run('INSERT INTO modconf(module,k,v) VALUES(?,?,?)', id, k, v); });

  // Puts a package on the board, and says how that went. The data can only be exchanged while the module is off the board.
  async function place(id, file, saved) {
    const was = live(id)?.stamp; if (saved) { const r = existsSync(folder(id)) ? await longline(['remove', id]) : { code: 0 }; if (r.code) return { ok: false, why: r.out }; if (live(id)) return { ok: false, why: 'The module did not leave the board, so nothing was put back.' }; restore(id, saved); }
    const r = await longline(['add', file]), m = live(id), fresh = !!m && !m.error && m.stamp !== was; if (r.code === 0 && fresh) return { ok: true }; if (r.code === 0 && /restart/i.test(r.out) && (!m || m.stamp === was) && !/could not do that/.test(r.out)) return { ok: true, restart: true };
    const l = r.out.split('\n').map(x => x.trim()).filter(x => x && !/^(This (puts|replaces)|A module can|Go on only|look )/.test(x)); return { ok: false, why: m?.error || l.filter(x => /^FIX|could not do that/.test(x)).map(x => x.replace(/^FIX\s+/, '')).join(' ') || l.at(-1) || 'Longline did not say why.', still: !!m && !m.error && m.stamp === was };
  }
  const back = async (id, stamp, saved) => place(id, path.join(old, id, stamp + '.tar.gz'), saved);

  // Reads a package without running any of it.
  function look(r) {
    const f = fileOf(r); need(existsSync(f), 'Get the package first.'); const b = readFileSync(f); need(sha(b) === r.sha256, 'The package is not the one the catalog lists any more. Get it again.'); let m; try { m = lib.readModule(f); } catch (e) { throw new No(String(e.message)); } need(m.id === r.id, `The package holds a module called ${m.id}, and the catalog says ${r.id}.`);
    const raw = m.files.get('module.json'); if (raw) { let j; try { j = clean(JSON.parse(raw.toString('utf8')), { packed: false }); } catch { j = 'it cannot be read.'; } need(typeof j !== 'string', `The module.json in the package is not right. ${j}`); need(j.id === r.id && compare(j.version, r.version) === 0, `The package says that it is ${j.id} ${j.version}, and the catalog says ${r.id} ${r.version}.`); const no = suits(j, host()); need(!no.length, no.join(' ')); }
    const was = files(r.id), l = [...m.files].filter(([p]) => !p.startsWith('test/')).map(([p, x]) => ({ p, n: x.length, is: !was ? '' : !was.has(p) ? 'new' : was.get(p).equals(x) ? 'same' : 'changed' })); return { files: l, gone: was ? [...was.keys()].filter(p => !m.files.has(p)) : [], uses: inside(m.files), says: !!raw, sha256: r.sha256, version: r.version, command: command(r), allowed: allowed(r.src), readme: (m.files.get('README.txt') || m.files.get('README.md'))?.toString('utf8').slice(0, 30000) || '' };
  }
  const isReady = r => { try { return statSync(fileOf(r)).size === r.size; } catch { return false; } };
  return {
    busy: () => busy, allowed, any: allowedAny, allowFile: allow, isReady, command, sweep, kept: () => (existsSync(old) ? readdirSync(old) : []).filter(isId).flatMap(id => notes(id).map(n => ({ id, name: n.name, version: n.version, at: n.at, why: n.why, stamp: n.stamp, saved: !!n.saved, lost: !!n.lost, size: statSync(path.join(old, id, n.stamp + '.tar.gz')).size }))).sort((a, b) => b.at - a.at),
    // Fetches the package and shows what is in it.
    get: (k, id, version) => alone(`getting ${id}`, async () => { const { x, r } = cat.offer(k, id, version); if (!isReady(r) || sha(readFileSync(fileOf(r))) !== r.sha256) { const b = await fetched(new URL(r.file, x.src).href, Math.min(r.size, BIGGEST)); need(b.length === r.size && sha(b) === r.sha256, 'What was sent does not match the SHA-256 in the catalog, so it was thrown away. Try again later, or tell whoever keeps the catalog.'); for (const f of readdirSync(ready)) if (f.startsWith(`${id}-`) && /^\d/.test(f.slice(id.length + 1)) && f !== path.basename(fileOf(r))) rmSync(path.join(ready, f), { force: true }); put(fileOf(r), b); } const o = look({ ...r, src: x.src }); if (!o.allowed && live(id)) o.kept = !!keep(id, `before ${version}`); store.set('got:' + id, { src: x.src, version }); return o; }),
    look(k, id, version) { const { x, r } = cat.offer(k, id, version); return look({ ...r, src: x.src }); },
    install: (k, id, version, hash) => alone(`putting ${id} on the board`, async () => {
      const { x, r } = cat.offer(k, id, version); need(allowed(x.src), 'This board does not put modules on from here. Use the command instead.'); need(hash === r.sha256, 'The catalog has changed since you looked. Look at the package again.'); look({ ...r, src: x.src }); const had = live(id), stamp = had ? keep(id, `before ${version}`) : null; need(!had || stamp, 'No copy could be kept of what is there now, so nothing was changed. If it has more than 64 MB of big files, use the command instead.');
      const o = await place(id, fileOf(r)); if (o.ok) { cat.came(id, x.src); store.del('got:' + id); rmSync(fileOf(r), { force: true }); log(`${r.name} ${version} ${had ? `took the place of ${had.version}` : 'was put on the board'}`); return { ok: true, restart: !!o.restart, version, had: had?.version || '' }; }
      if (!had || o.still) { if (!had && existsSync(folder(id))) await longline(['remove', id]); log(`${r.name} ${version} was refused`); return { ok: false, why: o.why, had: had?.version || '' }; }
      const n = notes(id).find(y => y.stamp === stamp), z = await back(id, stamp, n?.saved); log(`${r.name} ${version} did not start, and ${had.version} ${z.ok ? 'is back' : 'could not be put back'}`); return { ok: false, why: o.why, had: had.version, back: z.ok, kept: z.ok ? '' : path.join(old, id, stamp + '.tar.gz') };
    }),
    // Goes back to a copy from before. What is there now is kept first, so that this can be undone as well.
    goBack: (id, stamp, saved) => alone(`going back to an earlier ${id}`, async () => {
      sweep(); const n = isId(id) && notes(id).find(x => x.stamp === String(stamp)); need(n, 'That copy is not there any more.'); need(allowedAny(), 'This board does not change modules from here. Use the command instead.'); need(!saved || n.saved, 'That copy has the program only.'); const had = live(id), first = had ? keep(id, `before going back to ${n.version}`, n.stamp) : null, file = path.join(old, id, n.stamp + '.tar.gz'); need(!saved || id !== 'catalog', 'The catalog can only go back to an earlier program.');
      const o = await place(id, file, saved ? n.saved : null); if (o.ok) { cat.came(id, n.src); log(`${n.name} went back to ${n.version}${saved ? ', with what it had saved then' : ''}`); return { ok: true, restart: !!o.restart, version: n.version }; } if (first && !o.still) { const z = await back(id, first, notes(id).find(x => x.stamp === first)?.saved); return { ok: false, why: o.why, back: z.ok }; } return { ok: false, why: o.why };
    }),
    remove: (id, forget) => alone(`taking ${id} off the board`, async () => { need(isId(id) && id !== 'catalog' && live(id) && !host().builtIn(id), 'There is no added module of that name.'); need(allowedAny(), 'This board does not change modules from here. Use the command instead.'); const name = live(id).name; if (!forget) keep(id, 'before it was taken off'); const r = await longline(['remove', id, ...(forget ? ['--forget'] : [])]); need(!r.code && !live(id), r.out.split('\n').at(-1) || 'It could not be taken off.'); if (forget) rmSync(path.join(old, id), { recursive: true, force: true }); cat.came(id, ''); log(`${name} was taken off${forget ? ', with everything it had saved' : ''}`); return { ok: true }; }),
    commandBack: (id, stamp) => `longline module add ${path.join(old, id, `${stamp}.tar.gz`)}`,
    // Somebody may have used the command from a shell. Then this is where the module came from all the same.
    settle() { for (const [k, g] of store.list('got:')) { const id = k.slice(4), m = live(id); if (m && !m.error && compare(m.version, g.version) === 0 && existsSync(path.join(ready, `${id}-${g.version}.tar.gz`)) && same(id, path.join(ready, `${id}-${g.version}.tar.gz`))) { cat.came(id, g.src); store.del(k); rmSync(path.join(ready, `${id}-${g.version}.tar.gz`), { force: true }); log(`${m.name} ${g.version} was put on from a shell`); } } },
  };
  function same(id, f) { try { const a = lib.readModule(f).files, b = files(id); return !!b && a.size === b.size && [...a].every(([p, x]) => b.get(p)?.equals(x)); } catch { return false; } }
  function allowedAny() { return cat.sources().some(s => allowed(s.url)); }
}
