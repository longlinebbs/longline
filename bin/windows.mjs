// Longline on a Windows PC. Without a word after it, it runs the board in this window: it shows what happens, keeps a log, opens the
// board in the browser, starts it again if it stops by accident, and closes it properly when the window is closed.
// With a word after it, it is the `longline` command. The settings are in longline.conf, beside the folder this program is in.
import { spawn } from 'node:child_process';
import { appendFileSync, copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), PROGRAM = path.join(HERE, '..'), ROOT = path.join(PROGRAM, '..'), CLI = path.join(PROGRAM, 'lib', 'cli.js'), [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) { console.error('Longline needs Node.js 22.13 or newer. Start it with "Start Longline", which brings its own.'); process.exit(1); }
// Unpacked from a zip, everything is in one folder. Installed, the program is under Program Files, and home.txt there says where the board and its settings are.
const installed = existsSync(path.join(ROOT, 'home.txt')) && existsSync(path.join(ROOT, 'Longline.exe')), HOME = installed ? readFileSync(path.join(ROOT, 'home.txt'), 'utf8').replace(/^\ufeff/, '').trim() : ROOT; if (installed) process.env.LONGLINE_SERVICE = path.join(ROOT, 'Longline.exe');
// NAME=value, one on each line, as on Linux. What is set in Windows itself comes first.
const conf = path.join(HOME, 'longline.conf'); let odd = [];
if (existsSync(conf)) for (const raw of readFileSync(conf, 'utf8').replace(/^\ufeff/, '').split(/\r?\n/)) { const ln = raw.trim(); if (!ln || ln.startsWith('#')) continue; const m = ln.match(/^(LONGLINE_[A-Z_]+)\s*=\s*(.*)$/); if (!m) { odd.push(ln); continue; } process.env[m[1]] ??= m[2].trim().replace(/^"(.*)"$/, '$1'); }
process.env.LONGLINE_HOME = HOME; process.env.LONGLINE_DATA = path.resolve(HOME, process.env.LONGLINE_DATA || 'data');
const daily = !/^(0|no|off)$/i.test(process.env.LONGLINE_DAILY_BACKUP || ''); process.env.LONGLINE_BACKUPS = path.resolve(HOME, process.env.LONGLINE_BACKUPS || 'backups');
for (const ln of odd) console.error(`longline.conf: this line was left out, because it is not NAME=value: ${ln}`);

if (process.argv[2] === 'service') await window_(true); else if (process.argv[2] === 'adopt') await adopt(process.argv[3]); else if (process.argv[2] === 'panel') await asked(process.argv[3], process.argv.slice(4)); else if (process.argv.length > 2) { process.argv[1] = CLI; await import(pathToFileURL(CLI).href); } else await window_();

async function window_(service) {
  process.title = 'Longline BBS'; const data = process.env.LONGLINE_DATA, { VERSION } = await import(pathToFileURL(path.join(PROGRAM, 'lib', 'core.js')).href), { askBoard } = await import(pathToFileURL(path.join(PROGRAM, 'lib', 'live.js')).href), { atHome, isOpen, onLines, portsOf } = await import(pathToFileURL(path.join(PROGRAM, 'lib', 'panel.js')).href);
  const logs = path.join(HOME, 'logs'), log = path.join(logs, 'longline.log');
  const note = s => { try { mkdirSync(logs, { recursive: true }); if (existsSync(log) && statSync(log).size > 5e6) { rmSync(log + '.old', { force: true }); renameSync(log, log + '.old'); } appendFileSync(log, String(s).replace(/\r?\n$/, '').split(/\r?\n/).map(x => `${new Date().toLocaleString('sv-SE')}  ${x}\r\n`).join('')); } catch { /* the board matters more than its log */ } };
  // For the tray icon, which shows what the service does: an .ini file, which Windows programs read by themselves.
  const facts = { state: 'starting', name: '', since: 0, url: '', ssh: '', telnet: '', reach: '', lan: '', wan: '', setup: '', why: '', version: VERSION, home: HOME, data, log, backups: daily ? process.env.LONGLINE_BACKUPS : '' }, post = o => { Object.assign(facts, o); try { writeFileSync(path.join(HOME, 'status.ini'), Buffer.from('\ufeff[board]\r\n' + Object.entries(facts).map(([k, v]) => `${k}=${String(v).replace(/[\r\n]+/g, ' ')}\r\n`).join(''), 'utf16le')); } catch { /* only for show */ } };
  const online = rows => { if (service) try { writeFileSync(path.join(HOME, 'online.txt'), Buffer.from('\ufeff' + onLines(rows), 'utf16le')); } catch { /* only for show */ } }, open = a => a ? `${a[1]}:${a[0]}` : '';
  const tell = s => { console.log(s); note(s); }, browse = u => { try { spawn(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'rundll32.exe'), ['url.dll,FileProtocolHandler', u], { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } catch { /* they open it by hand */ } };
  const page = h => `http://${['0.0.0.0', '::', '127.0.0.1'].includes(h[1]) ? 'localhost' : h[1].includes(':') ? `[${h[1]}]` : h[1]}:${h[0]}`;
  const wait = async why => { post({ state: 'stopped', why }); if (service) process.exit(78); console.log(`\n${why}\nPress Enter to close this window.`); process.stdin.resume(); await new Promise(ok => { process.stdin.once('data', ok); process.stdin.once('end', ok); }); };

  console.log(`\n  Longline BBS ${VERSION} for Windows, test version\n`);
  if (!service && installed) { spawn(process.env.LONGLINE_SERVICE, [], { stdio: 'ignore', detached: true }).unref(); return; }
  if (!service && await askBoard(data, { do: 'ping' }).catch(() => true) !== null) { const m = String(process.env.LONGLINE_HTTP || '127.0.0.1:8023').match(/^(?:(.*):)?(\d+)$/); console.log('  The board is running already, in another window. It opens in your browser now.\n'); if (m) browse(page([Number(m[2]), (m[1] || '127.0.0.1').replace(/^\[|\]$/g, '')])); await new Promise(ok => setTimeout(ok, 6000)); return; }
  if (service) { process.stdin.resume(); process.stdin.on('end', () => end()); process.stdin.on('error', () => end()); } post({}); tell('Starting the board. This can take a moment the first time.');
  let ending = false, kid = null, opened = false, falls = [], saving = null, saved = 0;
  // Once a day while the board runs: accounts, posts, mail and settings. Uploaded files can be large, so those are in the one that people make themselves.
  // Open to the Internet: the router is asked to let people in, again every 20 minutes, because it forgets after an hour. What it opened is taken back at the end.
  const { closeUp, openUp } = await import(pathToFileURL(path.join(PROGRAM, 'lib', 'router.js')).href), nums = Object.values(portsOf()); let way = null, told = '';
  const doorway = async () => { if (!service || !isOpen() || ending) return; const r = await openUp(nums, atHome()[0] || '').catch(() => null); if (!r) return; if (ending) return void closeUp(r.handle, nums); way = r.handle; const s = !r.way ? 'The router does not open ports by itself.' : Object.values(r.ports).every(x => !x) ? `The router lets the Internet in${r.wan ? ` at ${r.wan}` : ''}.` : 'The router did not open every port.'; if (s !== told) note(told = s); if (r.wan !== facts.wan) post({ wan: r.wan }); }; if (service && isOpen()) setInterval(doorway, 1200000).unref();
  const last = () => { try { return Number(readFileSync(path.join(data, 'last-backup'), 'utf8')) || 0; } catch { return 0; } };
  const save = () => { if (!daily || ending || saving || !kid || !existsSync(path.join(data, 'board.db')) || Date.now() - last() < 23.5 * 3600000 || Date.now() - saved < 3600000) return; saved = Date.now(); try { mkdirSync(process.env.LONGLINE_BACKUPS, { recursive: true }); } catch (e) { return note(`No backup: ${e.message}`); }
    saving = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', CLI, 'backup', process.env.LONGLINE_BACKUPS, '--database', '--keep', '14', '--here'], { cwd: HOME, env: process.env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }); let said = ''; for (const s of [saving.stdout, saving.stderr]) s.on('data', d => { said += d; }); saving.on('error', e => { said += e.message; }); saving.on('close', c => { saving = null; note(`Daily backup: ${said.trim() || `it ended with code ${c}`}`); }); };
  const first = Number(process.env.LONGLINE_FIRST_BACKUP) || 60000; setTimeout(save, first).unref(); setInterval(save, 600000).unref(); setInterval(() => { if (!['home', 'net'].includes(facts.reach) || !kid) return; const lan = atHome().join(' '); if (lan !== facts.lan) post({ lan }); }, 60000).unref(); // the router may hand out another address
  const end = () => { if (ending) return; ending = true; console.log('\nClosing the board.'); saving?.kill(); const shut = way ? Promise.race([closeUp(way, nums), new Promise(ok => setTimeout(ok, 3000))]) : null; if (!kid) { if (shut) return void shut.then(() => process.exit(0)); process.exit(0); } try { kid.send({ do: 'stop' }); } catch { /* it is closing already */ } setTimeout(() => { kid?.kill(); process.exit(0); }, service ? 12000 : 4000).unref(); };
  for (const s of ['SIGINT', 'SIGBREAK', 'SIGHUP', 'SIGTERM']) process.on(s, end); // Ctrl+C, Ctrl+Break, the X of the window

  for (;;) {
    const code = await new Promise(ok => {
      kid = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', CLI, 'start'], { cwd: HOME, env: { ...process.env, LONGLINE_WATCHED: '1' }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
      // The board never waits for this window: Windows holds up whatever writes to a window in which somebody is selecting text.
      for (const s of [kid.stdout, kid.stderr]) { s.setEncoding('utf8'); let part = ''; s.on('data', d => { part += d; const l = part.split('\n'); part = l.pop(); for (const x of l) if (x.trim()) { if (!/enter this setup code/.test(x)) note(x); if (s === kid.stderr) console.log(`  ${x.trimEnd()}`); } }); s.on('end', () => { if (part.trim()) { note(part); if (s === kid.stderr) console.log(`  ${part}`); } }); }
      kid.on('message', m => { if (m?.on) { online(m.on); if (m.name && m.name !== facts.name) post({ name: m.name }); } if (!m?.up) return; const u = page(m.http); post({ state: 'running', name: m.name || '', since: Math.floor(Date.now() / 1000), url: u, ssh: open(m.ssh), telnet: open(m.telnet), reach: isOpen() ? 'net' : ['0.0.0.0', '::'].includes(m.http[1]) ? 'home' : ['127.0.0.1', 'localhost', '::1'].includes(m.http[1]) ? 'pc' : 'own', lan: ['0.0.0.0', '::'].includes(m.http[1]) ? atHome().join(' ') : '', setup: m.setup || '', why: '' }); void doorway(); if (m.setup) { const t = setInterval(async () => { const f = await fetch(`http://${['0.0.0.0', '::'].includes(m.http[1]) ? '127.0.0.1' : m.http[1].includes(':') ? `[${m.http[1]}]` : m.http[1]}:${m.http[0]}/api/front`).then(r => r.json(), () => null); if (f && !f.setup) { clearInterval(t); post({ setup: '' }); } }, 4000); t.unref(); kid.on('close', () => clearInterval(t)); } const out = [`\n  The board is running.\n`, `  Open it on this PC:   ${u}`, `  Files of the board:   ${data}`, `  Backups, once a day:  ${daily ? process.env.LONGLINE_BACKUPS : 'off'}`, `  Log:                  ${log}`]; if (m.setup) out.push('\n  This board has no sysop yet. Your browser has this setup code filled in, or asks for it:', `\n      ${m.setup}`); out.push('\n  Leave this window open for as long as the board should run.', '  To stop the board, close this window.\n'); console.log(out.join('\n')); note(`The board is running at ${u}`); if (!opened) { opened = true; if (!service && !/^(0|no|off)$/i.test(process.env.LONGLINE_BROWSER || '')) browse(u + (m.setup ? `/#setup=${m.setup}` : '')); } });
      kid.on('error', e => { tell(`The board could not be started: ${e.message}`); ok(1); }); kid.on('close', c => ok(c));
    });
    kid = null; online([]); if (ending) { note('The board was closed.'); post({ state: 'stopped', why: '' }); if (way) await Promise.race([closeUp(way, nums), new Promise(ok => setTimeout(ok, 3000))]); process.exit(0); } if (code === 0 && !existsSync(path.join(data, 'running'))) { tell('The board has stopped.'); return wait('The board has stopped.'); }
    if (code === 78 || code === 1 && !opened) return wait('The board could not start. What it said is above, and in logs\\longline.log.');
    falls = [...falls.filter(t => Date.now() - t < 600000), Date.now()]; if (falls.length > 5) return wait('The board keeps stopping by itself. What it said is above, and in logs\\longline.log.');
    post({ state: 'starting' }); tell(`The board stopped by accident (code ${code}). It starts again in 3 seconds.`); await new Promise(ok => setTimeout(ok, 3000)); if (ending) process.exit(0);
  }
}

// For the control panel, which Longline.exe shows.
async function asked(what, args) {
  const { panel } = await import(pathToFileURL(path.join(PROGRAM, 'lib', 'panel.js')).href); let out, code = 0; try { out = await panel(what, args, { conf, dir: process.env.LONGLINE_DATA, into: process.env.LONGLINE_BACKUPS }); } catch (e) { out = e.message; code = 1; } process.stdout.write(`${out}\n`, () => process.exit(code));
}

// For the setup program: brings in the board from the folder of a test version, or from any folder with a board in it. That board stays where it is.
async function adopt(from) {
  const lib = f => import(pathToFileURL(path.join(PROGRAM, 'lib', f)).href), fail = s => { console.log(s); process.exit(1); }, to = process.env.LONGLINE_DATA, has = d => existsSync(path.join(d, 'board.db')); from = path.resolve(String(from || ''));
  const root = [from, path.join(from, 'Longline')].find(d => has(path.join(d, 'data'))), src = root ? path.join(root, 'data') : has(from) ? from : ''; if (!src) fail(`There is no board in ${from}. Choose the folder with "Start Longline" in it.`); if (has(to)) fail(`There is a board in ${to} already.`);
  const { hold } = await lib('lock.js'), { schemaVersion } = await lib('db.js'), { DatabaseSync } = await import('node:sqlite'); const free = await hold(src, 1000).catch(e => fail(`That folder cannot be used: ${e.message}`)); if (!free) fail('That board is running. Close its Longline window first, and try again.');
  try { const d = new DatabaseSync(path.join(src, 'board.db')); const v = d.prepare('PRAGMA user_version').get().user_version; d.prepare('SELECT COUNT(*) n FROM users').get(); d.exec('PRAGMA wal_checkpoint(TRUNCATE)'); d.close(); if (v > schemaVersion()) fail('That board was used with a newer version of Longline than this one.'); } catch (e) { fail(`The database of that board cannot be read: ${e.message}`); }
  const skip = new Set(['tmp', 'live', 'running', 'board.lock', 'board.lock-journal', 'board.key', 'backups.json'].map(f => path.join(src, f))); try { mkdirSync(to, { recursive: true }); cpSync(src, to, { recursive: true, filter: f => !skip.has(f) && !/^(before-restore-|restoring-)/.test(path.relative(src, f)) }); } catch (e) { rmSync(to, { recursive: true, force: true }); fail(`It could not be copied: ${e.message}`); } finally { free(); }
  const saves = root && path.join(root, 'backups'), into = process.env.LONGLINE_BACKUPS; if (saves && existsSync(saves)) try { mkdirSync(into, { recursive: true }); cpSync(saves, into, { recursive: true, force: false }); const l = JSON.parse(readFileSync(path.join(src, 'backups.json'), 'utf8')); writeFileSync(path.join(to, 'backups.json'), JSON.stringify(Object.fromEntries(Object.entries(l).map(([f, v]) => [path.dirname(f).toLowerCase() === saves.toLowerCase() ? path.join(into, path.basename(f)) : f, v])))); } catch { /* the board matters more */ }
  const old = root && path.join(root, 'longline.conf'); if (old && existsSync(old)) try { const c = readFileSync(old, 'utf8'); if (!/^LONGLINE_(DATA|BACKUPS)\s*=\s*(?!data\s*$|backups\s*$)/m.test(c)) copyFileSync(old, conf); } catch { /* the settings of the program stay as they are */ }
  console.log(`The board from ${src} is here. The old one is still there, as it was.`); process.exit(0);
}
