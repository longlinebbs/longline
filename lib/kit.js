// longline module new | try | check | add | remove: everything for making a module and putting it on a board.
// On an installed board these start as root, because only root can read the sysop's own files. A module's code never runs
// that way. Root copies the files aside, and whatever loads them is started again as the board's own account.
import { spawn } from 'node:child_process';
import { accessSync, chownSync, constants, cpSync, existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statfsSync, writeFileSync, chmodSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import * as db from './db.js';
import * as core from './core.js';
import * as assets from './assets.js';
import { API, cleanSetting, extras, isBuiltIn, loadModules, modules, reserved, settingsOf } from './modules.js';
import { mb, openModule, readModule, save, stamp } from './pack.js';
import { askBoard } from './live.js';
import { hold } from './lock.js';
import { clear, say } from './platform.js';
import { starter } from './starter/module.js';
import { starterGame } from './starter/game.js';
import { described } from './games.js';

const { Fail, need } = core, CLI = path.join(import.meta.dirname, 'cli.js'), sleep = ms => new Promise(r => setTimeout(r, ms));
export const HELP = `Making a module, and putting one on this board:

  longline module new NAME       Make a small working module to start from, in a folder called NAME
                                 (--terminal or --browser makes only that side, and --game a game
                                 that runs in the browser only, such as one made with Godot)
  longline module try FOLDER     Run it on a practice board, and again each time you save a change
  longline module check FOLDER   Look it over for mistakes
  longline module add FILE       Put it on this board. FILE is a folder, or a .tar.gz, .zip or .js file.
                                 The same command replaces a module with a newer one
  longline module remove NAME    Take it off this board. --forget also deletes what it saved

The guide is docs/MODULES.md. This board has module api ${API}.`;

const asBoard = () => { const m = process.getuid?.() === 0 && String(process.env.LONGLINE_RUN_AS || '').match(/^(\d+):(\d+)$/); return m ? { uid: +m[1], gid: +m[2] } : {}; };
function nameOf(id) { need(/^[a-z][\w-]{0,39}$/i.test(id), `"${id}" will not do as a module's name. Use letters, numbers and dashes, starting with a letter. --name gives it another.`); need(!reserved(id) && !isBuiltIn(id), `${id} is the name of a part of the board. Choose another, or give it one with --name.`); return id; }
const title = id => id.split(/[-_]+/).filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');

/* ---------- a working folder: root owns the copies, the board's account owns `run` ---------- */
// Big files go where there is room: /tmp is often held in memory.
const roomy = () => { if (process.env.TMPDIR) return os.tmpdir(); try { accessSync('/var/tmp', constants.W_OK | constants.X_OK); return '/var/tmp'; } catch { return os.tmpdir(); } }, HEAVY = 16 * 1048576;
function workspace(temp = os.tmpdir()) {
  const dir = realpathSync(mkdtempSync(path.join(temp, 'longline-module-'))), run = path.join(dir, 'run'), who = asBoard(); chmodSync(dir, 0o755); mkdirSync(run, { mode: 0o700 }); if (who.uid !== undefined) chownSync(run, who.uid, who.gid); let n = 0, before = null;
  return { dir, run, async put(m) { const at = path.join(dir, String(++n), m.id); for (const [p, body] of m.files) { const f = path.join(at, p); mkdirSync(path.dirname(f), { recursive: true, mode: 0o755 }); writeFileSync(f, body, { mode: 0o644 }); }
    const marks = new Map(); for (const a of m.assets || []) { const f = path.join(at, a.p), same = a.mark && before?.marks.get(a.p) === a.mark; mkdirSync(path.dirname(f), { recursive: true, mode: 0o755 }); if (same) linkSync(path.join(before.at, a.p), f); else await save(a, f); marks.set(a.p, a.mark); } before = { at, marks }; return at; }, drop(at) { clear(path.dirname(at)); }, done() { clear(dir); } };
}
function child(args, { data, quiet, cwd }) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('LONGLINE_'))); return spawn(process.execPath, ['--disable-warning=ExperimentalWarning', CLI, ...args, '--data', data], { ...asBoard(), cwd, env, stdio: [quiet ? 'ignore' : 'inherit', quiet ? 'ignore' : 'inherit', quiet ? 'ignore' : 'inherit', 'ipc'] });
}
// Runs one of the hidden commands at the end of this file and returns what it has to say.
const inside = (args, { ms = 30000, ...o }) => new Promise((ok, no) => { const p = child(args, { quiet: true, ...o }); let got = null; const t = setTimeout(() => { p.kill('SIGKILL'); got ??= { fail: `It had not finished ${ms === 30000 ? 'loading after 30 seconds' : `after ${Math.round(ms / 60000)} minutes`}, so it was stopped.` }; }, ms); p.on('message', m => { got = m; }); p.on('error', no); p.on('close', () => { clearTimeout(t); got?.fail ? no(new Fail(got.fail)) : got ? ok(got) : no(new Fail('It stopped the program while it was loading, so it cannot be used.')); }); });

async function look(ws, at) { const run = path.join(ws.run, 'check'); try { return await inside(['module', 'in:check', at], { data: run, cwd: ws.dir }); } catch (e) { if (!(e instanceof Fail)) throw e; return { list: [{ level: 'bad', what: e.message, fix: '' }] }; } }
const tell = (list, all) => { const color = process.stdout.isTTY && !process.env.NO_COLOR, paint = (text, code) => color ? `\x1b[${code}m${text}\x1b[0m` : text, mark = { bad: paint('FIX ', 31), warn: paint('WARN', 33), ok: paint('OK  ', 32) }; for (const x of list) if (all || x.level !== 'ok') console.log(`${mark[x.level]}  ${x.what}${x.fix ? `\n      ${x.fix.replace(/\n/g, '\n      ')}` : ''}`); };
const gameNet = m => { const g = described(m.files.get('game.json')); return g.net.length ? `It may fetch files from ${g.net.join(' and ')}\n` : ''; };
const bad = list => list.filter(x => x.level === 'bad').length;

/* ---------- the commands ---------- */
export async function command(args, flags, { dir, ask, start }) {
  process.umask(0o022); // the board's account has to be able to read what root copies, whatever root's own habit is
  const [what, arg] = args, yes = async q => { if (flags.yes) return true; if (!process.stdin.isTTY) throw new Fail('Add --yes to do this without being asked.'); return /^y/i.test((await ask(`${q} (y/n) `)).trim()); };
  // Opens a module, and lets go of it and of the copies afterwards. `most` is what its big files may be together.
  const tmp = async (most, fn) => { const m = await openModule(arg, flags.name, { most, temp: roomy() }), ws = workspace(m.size > HEAVY ? roomy() : undefined), end = () => { m.close(); ws.done(); process.exit(130); }; process.once('SIGINT', end); try { return await fn(ws, m); } finally { process.off('SIGINT', end); m.close(); ws.done(); } };
  if (!what || what === 'help') return console.log(HELP);
  if (what.startsWith('in:')) return hidden[what.slice(3)]?.(args.slice(1), flags, dir, start);
  if (!['new', 'try', 'check', 'add', 'remove'].includes(what)) throw new Fail(`There is no command "module ${what}".\n\n${HELP}`); need(arg, `Say which: longline module ${what} ${{ new: 'NAME', add: 'FILE', remove: 'NAME' }[what] || 'FOLDER'}`);

  if (what === 'new') {
    const id = nameOf(arg), to = path.resolve(id); need(!existsSync(to), `There is already something called ${id} here, so nothing was made.`); const one = flags.terminal || flags.browser, files = flags.game ? starterGame(id, title(id)) : starter(id, title(id), { terminal: !!(flags.terminal || !one), browser: !!(flags.browser || !one) });
    for (const [p, body] of files) { mkdirSync(path.dirname(path.join(to, p)), { recursive: true }); writeFileSync(path.join(to, p), body); }
    return console.log(`Made ${to}\n\n${[...files.keys()].map(f => `  ${f.padEnd(19)}${{ 'index.js': 'the module itself', 'web/client.js': 'what it shows in a browser', 'screen.txt': 'the drawing people see when they open it', 'game.json': 'its name, its page and what it keeps score of', 'assets/index.html': 'the game itself, and all its other files go beside it' }[f]}`).join('\n')}\n\nIt works as it is: ${flags.game ? 'a small game with a table of scores' : 'a bell that everyone shares'}. To see it, and then change it:\n\n  longline module try ${id}`);
  }
  if (what === 'check') return tmp(Infinity, async (ws, m) => { nameOf(m.id); const { list } = await look(ws, await ws.put(m)); tell(list, true); const n = bad(list); console.log(`\n${n ? `${n} thing${n > 1 ? 's' : ''} to fix.` : 'Ready to use.'}`); process.exitCode = n ? 1 : 0; });
  if (what === 'try') return practice(arg, flags);
  if (what === 'add') { need(existsSync(path.join(dir, 'board.db')), `No board found in ${dir}.`); const { most, room } = await inside(['module', 'in:limits'], { data: dir, cwd: '/' }); return tmp(most, async (ws, m) => {
    const id = nameOf(m.id), had = existsSync(path.join(dir, 'modules', id));
    console.log(`${had ? `This replaces the module ${id} on your board. What it has saved is kept.` : `This puts the module ${id} on your board.`}\n${m.files.has('game.json') ? `It is a game that runs in the player's browser, shut off from the board.\nIt has no code for this server, and cannot reach what members have written.\n${gameNet(m)}` : 'A module can reach everything on the board, including what members have written.\nGo on only if you wrote it, have read it, or trust whoever did.\n'}${m.size ? `\nIts big files take ${mb(m.size)}.\n` : ''}`); need(m.size * 1.3 < room, `There is not enough room for it on the board's disk. Its big files need about ${mb(m.size * 1.3)}, and the board may use ${mb(Math.max(0, room))} more.`); if (!await yes('Go on?')) return console.log('Nothing was changed.');
    const at = await ws.put(m), { list, name, version } = await look(ws, at); tell(list); need(!bad(list), '\nIt was not added. Nothing was changed.'); if (m.size > HEAVY) console.log('Putting its files on the board. This can take a while.'); await inside(['module', 'in:install', at], { data: dir, cwd: ws.dir, ms: 30000 + Math.ceil(m.size / 1048576) * 1000 });
    console.log(`${name}${version ? ` ${version}` : ''} ${had ? 'has taken the place of the old one' : 'is added'}.`); await live({ do: 'load', id }, r => r.enabled === false ? 'It is turned off. Turn it on in the Console, under Modules.' : `It is on the board now. Nobody was disconnected${had ? ', and anybody who had it open is asked to open it again' : ''}.`, had ? 'use the new one' : 'start it', yes, flags, dir);
  }); }
  const id = nameOf(arg), folder = path.join(dir, 'modules'), here = existsSync(folder) ? readdirSync(folder, { withFileTypes: true }).filter(d => d.isDirectory() && /^[\w-]+$/.test(d.name)).map(d => d.name) : [];
  need(here.includes(id), `There is no added module called ${id}.${here.length ? ` There is: ${here.join(', ')}.` : ' This board has none but its own.'}`);
  console.log(flags.forget ? `This takes the module ${id} off your board and deletes everything it saved,\nsuch as its scores and settings. This cannot be undone.\n` : `This takes the module ${id} off your board.\nWhat it saved is kept, in case you add it again.\n`); if (!await yes('Go on?')) return console.log('Nothing was changed.');
  await inside(['module', 'in:remove', id, ...(flags.forget ? ['--forget'] : [])], { data: dir, cwd: '/' }); console.log(`${id} is removed.`); await live({ do: 'unload', id, forget: !!flags.forget }, () => `It is gone from the board${flags.forget ? ', with everything it saved' : ''}. Nobody was disconnected.`, 'finish', yes, flags, dir);
}
// The running board takes a module on, or lets it go, by itself. If it cannot, a restart does the same.
async function live(a, done, why, yes, flags, dir) {
  if (flags.restart) return restart(why, yes, flags, dir); let r; try { r = await askBoard(dir, a); } catch (e) { if (!(e instanceof Fail)) throw e; console.log(`The running board could not do that: ${e.message}`); return restart(why, yes, flags, dir); }
  if (r === null) return restart(why, yes, flags, dir); console.log(done(r));
}
async function restart(why, yes, flags, dir) {
  const ctl = (...a) => new Promise(ok => spawn('systemctl', a, { stdio: 'ignore' }).on('error', () => ok(1)).on('close', ok)); const ours = asBoard().uid !== undefined && await ctl('is-active', '--quiet', 'longline.service') === 0;
  if (!ours) { // it did not answer, which is not to say that it does not run: the lock on the folder tells
    let free; if (dir) try { free = await hold(dir); } catch { /* cannot tell */ } free?.(); return console.log(free ? 'No board is running here. It takes effect when one starts.' : `A board ${free === null ? 'is' : 'may be'} running here, and it could not be asked to do this by itself. Restart the board to ${why === 'start it' ? 'start the module' : why}. Until then it goes on as it was.`);
  } const go = flags.restart || (!flags.yes && process.stdin.isTTY && (console.log(`The board has to restart to ${why}. Everyone is disconnected for a moment.\n`), await yes('Restart it now?')));
  if (!go) return console.log(say(`Restart the board to ${why}:  systemctl restart longline`)); console.log(await ctl('restart', 'longline.service') === 0 ? 'The board has restarted.' : 'The board did not restart. See: journalctl -u longline -n 50');
}

/* ---------- the practice board ---------- */
const free = (port, host) => new Promise(ok => { const s = net.createServer().once('error', () => ok(false)).listen(port, host, () => s.close(() => ok(true))); });
async function practice(from, flags) {
  const root = path.resolve(from), get = () => openModule(root, flags.name, { temp: roomy() }), first = await get(), id = nameOf(first.id), ws = workspace(first.size > HEAVY ? roomy() : undefined), spot = {}; const used = new Set();
  for (const [k, start] of [['http', 8123], ['ssh', 2322], ['telnet', 2423]]) { if (flags[k] !== undefined) { spot[k] = String(flags[k]); continue; } let p = start; while (p < start + 50 && (used.has(p) || !await free(p, '127.0.0.1'))) p++; used.add(p); spot[k] = `127.0.0.1:${p}`; }
  let board = null, now = null, ending = false, wake; const stop = async () => { const p = board; if (!p || p.exitCode !== null || p.signalCode) return; const gone = new Promise(r => p.once('close', r)); p.kill('SIGTERM'); const t = setTimeout(() => p.kill('SIGKILL'), 5000); await gone; clearTimeout(t); };
  const end = () => { ending = true; wake?.(); }; process.on('SIGINT', end); process.on('SIGTERM', end); process.on('SIGHUP', end);
  const run = at => new Promise(ok => { const p = board = child(['module', 'in:board', at, '--dev', ...Object.entries(spot).map(([k, v]) => `--${k}=${v}`)], { data: path.join(ws.run, 'board'), cwd: ws.dir }); p.once('message', () => ok(true)); p.once('close', () => { ok(false); if (p === board && !ending && !p.moving) console.log('\nThe practice board stopped. Save a change to start it again.'); }); });
  const port = a => String(a).split(':').at(-1), seen = () => { try { return stamp(root); } catch { return null; } }; let mark = seen();
  try {
    for (let m = first, shown = false; !ending;) {
      const at = await ws.put(m), { list } = await look(ws, at); m.close(); if (ending) break; tell(list);
      if (bad(list)) { ws.drop(at); console.log(shown ? '\nThe last version that worked is still running. Save a fix and it is tried again.' : '\nSave a fix and it is tried again. Ctrl+C stops.'); }
      else {
        if (board) { board.moving = true; await stop(); } if (now) ws.drop(now); now = at; const up = await run(at); if (ending) break;
        if (up && !shown) { shown = true; console.log(banner(id, spot, port)); } else if (up) console.log(`${new Date().toTimeString().slice(0, 8)}  Running your change.`);
      }
      for (m = null; !m && !ending;) { await Promise.race([sleep(600), new Promise(r => { wake = r; })]); const s = seen(); if (!s || s === mark) continue; await sleep(150); if (seen() !== s) continue; mark = s; try { m = await get(); } catch (e) { if (!(e instanceof Fail)) throw e; console.log(e.message); } }
    }
  } finally { ending = true; await stop(); ws.done(); console.log('\nThe practice board is gone.'); process.exit(0); }
}
function banner(id, spot, port) {
  const web = `http://localhost:${port(spot.http)}/#/module/${id}`, far = process.env.SSH_CONNECTION?.split(' '), tunnel = far?.length === 4 && /^127\./.test(spot.http) ? `\nThis is a distant machine, so first run this on your own computer and leave it open:\n\n  ssh${far[3] === '22' ? '' : ` -p ${far[3]}`} ${[spot.http, spot.ssh].filter(a => a !== 'off').map(a => `-L ${port(a)}:localhost:${port(a)}`).join(' ')} ${os.userInfo().username}@${far[2]}\n` : '';
  return `\nYour module is running on a practice board. It is not your real board, and it is thrown away at the end.\n${tunnel}\n  In a browser:   ${web}${spot.ssh === 'off' ? '' : `\n  In a terminal:  ssh -p ${port(spot.ssh)} localhost`}\n  Sign in as:     Sysop, Vera Lund or Kit Arroyo, with the password demo-pass\n\nSave a change and the board starts again with it. Open pages reload by themselves.\nAnything your module prints with console.log shows here. Ctrl+C stops.\n`;
}

/* ---------- looking a module over ---------- */
const KNOWN = ['api', 'name', 'version', 'descr', 'kind', 'required', 'sort', 'guest', 'init', 'config', 'changed', 'lists', 'actions', 'terminal', 'clears', 'slash', 'hear', 'greet', 'hits', 'web', 'style', 'rpc', 'views', 'background', 'home', 'playing', 'vacant', 'search', 'badge', 'shell', 'tally', 'todo', 'stats', 'scores', 'scoreboards', 'news', 'waiting', 'hourly', 'stop', 'attach', 'intake', 'serve', 'maxUpload'], KINDS = ['int', 'bool', 'text', 'lines', 'lock', 'class', 'secret', 'select'];
const apart = (a, b) => { let r = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(r[j] + 1, n[j - 1] + 1, r[j - 1] + (a[i - 1] !== b[j - 1])); r = n; } return r[b.length]; };
const parse = f => new Promise(ok => { // Node says where the mistake is. It only reads the file here, and runs nothing.
  const p = spawn(process.execPath, ['--check', f], { stdio: ['ignore', 'ignore', 'pipe'] }); let e = ''; p.stderr.on('data', d => { e += d; }); p.on('close', c => { if (!c) return ok(null); const l = e.split(/\r?\n/), line = l[0].match(/:(\d+)$/)?.[1], why = l.find(x => /^\w*Error/.test(x))?.replace(/^\w+: /, '') || 'it cannot be read'; ok({ line, why, code: line ? l.slice(1, 3).map(x => x.slice(0, 100)).join('\n').trimEnd() : '' }); }); });

// A game that runs in the browser only. There is nothing of it to run here, so it is only read.
async function inspectGame(at, data, files, big, out, add) {
  let g; try { g = described(files.get('game.json'), w => add('warn', w)); } catch (e) { add('bad', String(e.message)); return { list: out }; } add('ok', 'Its game.json is in order.'); const names = new Set(big.map(f => f[0])), page = big.find(f => f[0] === g.page);
  if (!page) add('bad', `Its page is ${g.page}, and there is no such file in the assets folder.`, `Put it at assets/${g.page}, or write another name as "page" in game.json.`); if (!g.version) add('warn', 'It has no version.', 'Add  "version": "1.0"  to game.json, and raise it when you change the game.'); if (!g.descr) add('warn', 'It has no description.', 'Add  "descr": "One line about it."  to game.json.');
  if (g.css && !names.has(g.css)) add('bad', `Its stylesheet is ${g.css}, and there is no such file in the assets folder.`, `Put it at assets/${g.css}, or remove "css" from game.json.`); if (g.poster && !names.has(g.poster)) add('bad', `Its poster is ${g.poster}, and there is no such file in the assets folder.`, `Put it at assets/${g.poster}, or remove "poster" from game.json.`); if (g.gameIcon && !names.has(g.gameIcon)) add('bad', `Its icon is ${g.gameIcon}, and there is no such file in the assets folder.`, `Put it at assets/${g.gameIcon}, or remove "icon" from game.json.`);
  if (page) { const html = readFileSync(page[1], 'utf8'), uses = /longline\.js/.test(html) || big.some(f => /\.(m?js|html?)$/.test(f[0]) && f[2] < 5e6 && /longline\.js/.test(readFileSync(f[1], 'utf8'))); if (g.stats.length && !uses) add('warn', 'It says what it keeps score of, and no page of it loads longline.js, so it cannot send any.', 'Add  <script src="longline.js"></script>  to the page.'); if (/["'`](?:https?:)?\/\/[\w.-]+/.test(html.replace(/<!--[^]*?-->/g, '')) && !g.net.length) add('warn', `${g.page} has the address of another website in it. A game can only fetch from those that "net" in game.json lists.`); if (/(?:src|href)\s*=\s*["']\/[^/]/.test(html)) add('warn', `${g.page} looks for a file at the top of the board.`, 'Write names without a slash in front, as they are in the assets folder.'); if (/GODOT_THREADS_ENABLED\s*=\s*true/.test(html)) add('bad', 'It was exported from Godot with threads, which cannot run here.', 'Turn off Thread Support in the Web export, and export it again.'); }
  if (names.has('longline.js')) add('warn', 'It brings a longline.js of its own. The board gives its own in its place.', 'Take it out.'); const odd = [...files.keys()].filter(f => !/^(game\.json|module\.json|readme[\w.]*|licen[cs]e[\w.]*|changelog[\w.]*)$/i.test(f)); if (odd.length) add('warn', `The board does not use ${odd.slice(0, 3).join(', ')}${odd.length > 3 ? ` and ${odd.length - 3} more` : ''}.`, 'Everything the game needs goes into the assets folder.');
  const n = big.reduce((k, f) => k + f[2], 0); add('ok', `It brings ${big.length === 1 ? 'one file' : `${big.length} files`}, ${mb(n)} together.`); if (n > core.CONFIG.assets_mb[0] * 1048576) add('warn', `Its files are ${mb(n)} together.`, `A board takes ${core.CONFIG.assets_mb[0]} MB from one module, unless its sysop allows more.`); add('ok', g.net.length ? `It may fetch files from ${g.net.join(' and ')}.` : 'It fetches nothing from elsewhere.');
  if (!out.some(x => x.level === 'bad')) { db.open(data); core.loadConfig(); core.loadClasses(); (await import('./seed.js')).seed(); extras.push(at); await loadModules(); const m = modules.get(path.basename(at)); if (m.error) add('bad', `It does not start: ${m.error}`); else add('ok', 'It starts, and puts itself on the menu.'); }
  const rank = { bad: 0, warn: 1, ok: 2 }; return { list: out.sort((a, b) => rank[a.level] - rank[b.level]), name: g.name, version: g.version };
}
async function inspect(at, data) {
  const id = path.basename(at), out = [], add = (level, what, fix = '') => out.push({ level, what, fix }), files = readModule(at, undefined, { assets: false }).files, big = assets.listed(path.join(at, 'assets')), scripts = [...files.keys()].filter(f => /\.m?js$/.test(f) && !/(^|\/)node_modules\//.test(f)), tmp = path.join(data, 'read');
  if (files.has('game.json')) return inspectGame(at, data, files, big, out, add);
  mkdirSync(tmp, { recursive: true }); await Promise.all([0, 1, 2, 3].map(async k => { for (let i = k; i < scripts.length; i += 4) { const f = path.join(tmp, i + '.mjs'); writeFileSync(f, files.get(scripts[i])); const x = await parse(f); if (x) add('bad', `${scripts[i]}${x.line ? `, line ${x.line}` : ''}: ${x.why}`, x.code); } })); if (out.length) return { list: out };
  add('ok', `${scripts.length === 1 ? 'Its one script reads' : `Its ${scripts.length} scripts read`} without a mistake.`);
  db.open(data); core.loadConfig(); core.loadClasses(); (await import('./seed.js')).seed(); extras.push(at); await loadModules(); const m = modules.get(id), x = m.x; if (m.error) { add('bad', `It does not start: ${m.error}`); return { list: out }; } add('ok', 'It starts.');
  const str = v => typeof v === 'string' && v.trim(), fn = v => typeof v === 'function', has = k => x[k] !== undefined;
  if (!str(x.name)) add('bad', 'It has no name.', "Add  name: 'My Game',  to index.js."); if (!str(x.descr)) add('warn', 'It has no description.', "Add  descr: 'One line about it.',  so people know what it is."); if (!str(x.version)) add('warn', 'It has no version.', "Add  version: '1.0',  and raise it when you change the module.");
  if (!has('api')) add('warn', 'It does not say which module api it was written for.', `Add  api: ${API},  and a board it does not suit will warn its sysop.`); else if (m.note) add('warn', m.note); else add('ok', `It was written for module api ${x.api}, which this board has.`);
  if (has('kind') && !['service', 'game'].includes(x.kind)) add('bad', `kind is ${JSON.stringify(x.kind)}.`, "Use  kind: 'service'  for a part of the board. Leave it out for a game."); if (x.required) add('warn', 'It says it is required, so a sysop could not turn it off.', 'Take  required  out.');
  for (const k of Object.keys(x)) if (!KNOWN.includes(k)) { const near = KNOWN.filter(w => w.length > 3 && apart(w.toLowerCase(), k.toLowerCase()) <= 2)[0]; add('warn', `The board does not look at anything called ${k}.`, near ? `Did you mean ${near}?` : 'That is fine if it is for your own use.'); }
  for (const k of ['init', 'terminal', 'changed', 'slash', 'greet', 'home', 'playing', 'vacant', 'search', 'badge', 'tally', 'todo', 'stats', 'scores', 'scoreboards', 'news', 'hourly', 'stop']) if (has(k) && !fn(x[k])) add('bad', `${k} should be a function.`); for (const k of ['rpc', 'hear', 'waiting']) for (const [n, v] of Object.entries(x[k] || {})) if (!fn(v)) add('bad', `${k}.${n} should be a function.`);
  // Settings
  let good = 0; for (const [k, d] of Object.entries(m.config)) { const o = d?.[2] || {}; if (!Array.isArray(d) || typeof d[1] !== 'string') { add('bad', `The setting ${k} is not written properly.`, `Each is  ${k}: [default, 'Label', { options }]`); continue; } if (o.type && !KINDS.includes(o.type)) { add('bad', `The setting ${k} has the type ${o.type}, which the board does not know.`, `Use one of ${KINDS.join(', ')}.`); continue; } if (o.type === 'select' && !o.options) { add('bad', `The setting ${k} has no options to choose from.`); continue; } try { cleanSetting(m, k, d[0]); good++; } catch (e) { add('bad', `The setting ${k} does not accept its own default, ${JSON.stringify(d[0])}.`, String(e.message)); } }
  if (good && good === Object.keys(m.config).length) { settingsOf(id); add('ok', `Its ${good === 1 ? 'one setting takes its' : `${good} settings take their`} own default.`); }
  for (const [k, l] of Object.entries(m.lists)) { let there = true; try { db.get(`SELECT 1 FROM "${k.replace(/"/g, '')}" LIMIT 1`); } catch { there = false; } if (!there) add('bad', `The list ${k} needs a table in the database called ${k}, and there is none.`, 'Only modules that come with the board can have tables. Keep yours with api.store.'); else if (!Array.isArray(l?.fields) || !l.title || !l.one) add('bad', `The list ${k} needs a title, a one and fields.`); }
  if (has('guest') && x.guest !== true && !Array.isArray(x.guest)) add('bad', 'guest should be true, or a list of calls.'); else if (Array.isArray(x.guest)) for (const g of x.guest) if (!Object.hasOwn(m.rpc, g)) add('bad', `guest names the call ${g}, and rpc has none by that name.`);
  if (has('actions')) { const list = Array.isArray(x.actions) ? x.actions : null; if (!list) add('bad', 'actions should be a list.'); for (const a of list || []) { const c = String(a?.call || ''), fnName = c.startsWith(id + '.') ? c.slice(id.length + 1) : c; if (!a?.label || !a?.ask) add('bad', `The button ${a?.label || c || 'without a name'} needs a label, a call and an ask.`); if (!Object.hasOwn(m.rpc, fnName)) add('bad', `The button ${a?.label || ''} calls ${c || 'nothing'}, and rpc has none by that name.`, `Write  call: '${id}.NAME',  with the name of a call in rpc.`); else if (fnName === c) add('warn', `The button ${a.label} calls ${c}, which boards before 2.11.6 do not understand.`, `Write  call: '${id}.${c}'.`); } }
  // The two sides
  const client = x.web && files.get('web/' + x.web)?.toString(); if (x.web && client === undefined) add('bad', `web is ${x.web}, and there is no such file in the web folder.`, `Put it at web/${x.web}.`);
  if (client !== undefined && x.web) { const says = n => new RegExp(`export\\s+(async\\s+)?(function\\*?|const|let|var)\\s+${n}\\b|export\\s*\\{[^}]*\\b${n}\\b`).test(client); if (m.views.length ? !says('views') : !says('mount') && !m.background) add('bad', `web/${x.web} does not export ${m.views.length ? 'views' : 'mount'}, so its page would stay empty.`, m.views.length ? 'See "Browser side" in docs/MODULES.md.' : 'Add  export function mount(root, host) { ... }'); else add('ok', 'It has a browser side.'); if (m.background && !says('start')) add('bad', `background is on, and web/${x.web} does not export start.`); }
  if (x.style && !files.has('web/' + x.style)) add('bad', `style is ${x.style}, and there is no such file in the web folder.`, `Put it at web/${x.style}.`); const own = scripts.filter(f => f.startsWith('web/') && /rel['"]?\s*[:=]\s*['"]stylesheet/.test(files.get(f).toString())); if (own.length) add('warn', `${own.join(', ')} adds a stylesheet by itself, so the page can flash without it.`, "Take that out, and add  style: 'client.css',  with the name of your file, to index.js.");
  if (m.views.length && !x.web) add('bad', 'It has views, and no web file to draw them.'); if (!x.web && [...files.keys()].some(f => f.startsWith('web/'))) add('warn', 'It has a web folder, and index.js does not mention it.', "Add  web: 'client.js',  with the name of your file."); if (x.terminal) add('ok', `It has a terminal side${x.web ? '' : ', which people in a browser see in the browser terminal'}.`);
  if (!x.terminal && !x.web) add('warn', 'It has neither a terminal side nor a browser side, so nobody can open it.'); else if (!db.get('SELECT 1 FROM menu WHERE target=?', 'module:' + id)) add('warn', 'It does not put itself on the menu.', `Call api.menuItem in init, or the sysop adds a menu item that opens module:${id}.`); else add('ok', 'It puts itself on the menu.');
  if (big.length) { const n = big.reduce((k, f) => k + f[2], 0); add('ok', `It brings ${big.length === 1 ? 'one big file' : `${big.length} big files`}, ${mb(n)} together.`); if (n > core.CONFIG.assets_mb[0] * 1048576) add('warn', `Its big files are ${mb(n)} together.`, `A board takes ${core.CONFIG.assets_mb[0]} MB from one module, unless its sysop allows more.`); if (!x.web) add('warn', 'It has an assets folder, and no browser side to use it.'); }
  const lib = scripts.filter(f => !f.startsWith('web/') && /(from|import)\s*\(?\s*['"][^'"]*\/lib\/(core|db|modules|menu|http|uploads|term)\b/.test(files.get(f).toString())); if (lib.length) add('warn', `${lib.join(', ')} reaches into the board's own files.`, 'Those may change with any version. Only what docs/MODULES.md lists is kept.');
  const rank = { bad: 0, warn: 1, ok: 2 }; return { list: out.sort((a, b) => rank[a.level] - rank[b.level]), name: String(x.name), version: String(x.version || '') };
}

/* ---------- what runs as the board's own account ---------- */
const answer = async fn => { let r; try { r = await fn(); } catch (e) { r = { fail: e instanceof Fail ? e.message : `${e.message || e}` }; } process.send(r, () => process.exit(0)); };
const versionIn = at => { try { const f = readModule(at, undefined, { assets: false }).files; return String(JSON.parse(f.get('game.json') ?? f.get('module.json') ?? '{}').version || ''); } catch { return ''; } };
const hidden = {
  check: ([at], f, data) => answer(async () => { rmSync(data, { recursive: true, force: true }); mkdirSync(data, { recursive: true }); return inspect(at, data); }),
  limits: (_, f, data) => answer(async () => { db.openAsIs(data); core.loadConfig(); let room = Infinity; try { const s = statfsSync(data); room = s.bavail * s.bsize - core.cfg('reserve_mb') * 1048576; } catch { /* it does not say */ } db.close(); return { most: Math.max(0, core.cfg('assets_mb')) * 1048576, room: Number.isFinite(room) ? room : 1e15 }; }),
  // The big files are written first, beside those in use. The folder and they are then exchanged one right after the other.
  install: ([at], f, data) => answer(async () => { const id = nameOf(path.basename(at)), big = path.join(at, 'assets'), key = assets.listed(big).length ? (db.openAsIs(data), await assets.write(id, versionIn(at), big)) : null; if (!key) db.openAsIs(data); const root = path.join(data, 'modules'), to = path.join(root, id), fresh = path.join(root, '.new-' + id), old = path.join(root, '.old-' + id); mkdirSync(root, { recursive: true }); for (const x of [fresh, old]) rmSync(x, { recursive: true, force: true }); cpSync(at, fresh, { recursive: true, filter: x => x !== big }); if (existsSync(to)) renameSync(to, old); renameSync(fresh, to); try { assets.use(id, key); } catch (e) { rmSync(to, { recursive: true, force: true }); if (existsSync(old)) renameSync(old, to); throw e; } rmSync(old, { recursive: true, force: true }); assets.close(); db.close(); return {}; }),
  remove: ([id], f, data) => answer(async () => { nameOf(id); const root = path.join(data, 'modules'); rmSync(path.join(root, id), { recursive: true, force: true }); db.openAsIs(data); assets.use(id, null); assets.close(); db.close(); if (f.forget) writeFileSync(path.join(root, '.forget-' + id), ''); return {}; }),
  async board([at], f, data, start) { mkdirSync(data, { recursive: true }); extras.push(at); const fresh = !existsSync(path.join(data, 'board.db')); process.on('disconnect', () => process.kill(process.pid, 'SIGTERM')); await start(fresh ? (await import('./demo.js')).demo : null, true); process.send({ up: true }); },
};
