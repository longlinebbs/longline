#!/usr/bin/env node
// The developer kit for Longline BBS add-ons. `node kit.mjs` alone says what it does.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import { FORMAT, MOST, MOST_BYTES, clean, compare, isId, plainly } from './release.js';

const HERE = import.meta.dirname, HELP = `The developer kit for Longline BBS add-ons

  node kit.mjs new NAME               Make a small game that works, in a folder called NAME
  node kit.mjs try FOLDER             Run it on a practice board, and again each time you save
       --with FILE                    with other add-ons beside it, such as Achievements
  node kit.mjs test FOLDER            Run its tests, in both a browser's place and a terminal's
       --longline PATH                against this Longline. Repeat it to test against several
  node kit.mjs check FOLDER           Look it over for mistakes
  node kit.mjs pack FOLDER            Check it, test it, and make the files that you share
       --out FOLDER                   there, and not in "dist"
       --reinstate                    also if you have withdrawn that version. It is offered again
  node kit.mjs catalog FOLDER         Make a catalog of all the packages in that folder
       --name NAME --about TEXT       with this name, and a line about it

It needs a Longline BBS to work with. It looks beside itself, in the folder you are in
and in /opt/longline. Otherwise say where: --longline PATH, or LONGLINE=PATH.`;

const die = m => { console.error(m); process.exit(1); }, args = [], flags = {}; for (let l = process.argv.slice(2), i = 0; i < l.length; i++) { const m = l[i].match(/^--([\w-]+)(?:=(.*))?$/s); if (!m) { args.push(l[i]); continue; } const v = m[2] ?? (['with', 'longline', 'out', 'name', 'about', 'http', 'ssh', 'telnet'].includes(m[1]) ? l[++i] : true); if (v === undefined) die(`Say what comes after --${m[1]}.`); (flags[m[1]] ??= []).push(v); }
const one = k => flags[k]?.at(-1), sha = b => createHash('sha256').update(b).digest('hex'), CLI = l => path.join(l, 'bin', 'longline'), isLongline = p => existsSync(CLI(p)) && existsSync(path.join(p, 'lib', 'kit.js')), versionOf = p => JSON.parse(readFileSync(path.join(p, 'package.json'), 'utf8')).version;
function longlines() {
  const said = (flags.longline || [process.env.LONGLINE]).filter(Boolean).map(p => path.resolve(p)); if (said.length) { for (const p of said) if (!isLongline(p)) die(`There is no Longline BBS in ${p}. Give the folder that has bin and lib in it.`); return said; }
  const near = [process.cwd(), path.dirname(HERE), HERE].flatMap(d => [d, ...readdirSync(d, { withFileTypes: true }).filter(x => x.isDirectory() && /^longline/i.test(x.name) && x.name !== 'longline-devkit').map(x => path.join(d, x.name))]), all = [...new Set([...near, '/opt/longline'])].filter(isLongline).sort((a, b) => compare(versionOf(b), versionOf(a)));
  return all.length ? [all[0]] : die('No Longline BBS was found. Unpack a download of it beside the kit, or say where it is with --longline PATH.\nIt is at https://www.longlinebbs.tech');
}
// What runs here is the module's own code, so it should not run as root.
const plain = () => { if (process.getuid?.() === 0 && !flags['as-root']) die('Do this as an ordinary user. It runs the code of your module, and as root that could reach the whole machine.\nIf the whole machine is only for this, add --as-root.'); };
const run = (l, a, o = {}) => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(l, 'lib', 'cli.js'), ...a], { encoding: 'utf8', ...o, env: { ...bare(), ...o.env } }), bare = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('LONGLINE_') && k !== 'NODE_TEST_CONTEXT'));
const folder = a => { if (!a) die('Say which folder your module is in.'); const p = path.resolve(a); if (!existsSync(path.join(p, 'index.js'))) die(`${p} has no index.js, so it is not a module.`); return p; };
const walk = (d, at = '') => readdirSync(path.join(d, at)).sort().flatMap(n => { if (n.startsWith('.') || at === '' && ['test', 'dist', 'node_modules'].includes(n)) return []; const p = at ? `${at}/${n}` : n, f = path.join(d, p), s = statSync(f); return s.isDirectory() ? walk(d, p) : [p]; });

/* ---- the module says some things in index.js and some in module.json, and they have to agree ---- */
async function describe(dir) {
  const wrong = [], id = path.basename(realpathSync(dir)); let j = {}, x = {}; if (!isId(id)) wrong.push(`${id} will not do as a name. Use letters, numbers and dashes, and begin with a letter.`); const f = path.join(dir, 'module.json'); if (!existsSync(f)) wrong.push('There is no module.json. It says who wrote the module and what it needs. The one that "new" makes is an example.'); else try { j = JSON.parse(readFileSync(f, 'utf8')); } catch (e) { wrong.push(`module.json cannot be read: ${e.message}`); }
  try { x = (await import(`${pathToFileURL(path.join(realpathSync(dir), 'index.js'))}?${Date.now()}`)).default || {}; } catch (e) { wrong.push(`index.js does not load: ${e.message}`); }
  const about = { ...j, id, name: x.name, version: String(x.version ?? ''), descr: x.descr, api: x.api, sides: [x.web && 'browser', x.terminal && 'terminal'].filter(Boolean) }; for (const k of ['date', 'file', 'size', 'sha256', 'withdrawn']) delete about[k]; if (!wrong.length) { const r = clean(about, { packed: false, strict: true }); if (typeof r === 'string') wrong.push(r); if (j.id && j.id !== id) wrong.push(`module.json says that its id is ${j.id}, and the folder is called ${id}.`); if (j.version !== undefined && j.version !== about.version) wrong.push(`module.json says version ${j.version}, and index.js says ${about.version}. Make them the same.`); for (const [k, what] of [['author', 'who wrote it'], ['license', 'what others may do with it'], ['saves', 'what it keeps in the database']]) if (!j[k]) wrong.push(`module.json should say ${what}, as "${k}".`); }
  return { id, about, wrong };
}
async function check(dir, l, quiet) { const { id, about, wrong } = await describe(dir), r = run(l, ['module', 'check', dir]); if (!quiet || r.status) process.stdout.write(r.stdout.replace(/\n(Ready to use\.|\d+ things? to fix\.)\s*$/, '')); if (r.stderr.trim()) process.stderr.write(r.stderr); for (const w of wrong) console.log(`FIX   ${w}`); if (!wrong.length && !quiet) console.log('ok    module.json and index.js agree.'); const ok = !r.status && !wrong.length; if (!quiet || !ok) console.log(`\n${ok ? `Ready for Longline BBS ${versionOf(l)}.` : 'Not ready yet.'}`); return ok ? { id, about } : null; }
function test(dir, l) { const d = path.join(dir, 'test'), t = existsSync(d) ? readdirSync(d).filter(f => /\.test\.m?js$/.test(f)).map(f => path.join(d, f)) : []; if (!t.length) { console.log('There are no tests, in files like test/game.test.mjs.'); return null; } console.log(`Testing with Longline BBS ${versionOf(l)}`); return spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', '--test', '--test-timeout=120000', '--test-reporter=spec', ...t], { stdio: 'inherit', env: { ...bare(), LONGLINE: l, LONGLINE_KIT: path.join(HERE, 'board.mjs') } }).status === 0; }

/* ---- a package: the same files always give the same package, whoever makes it ---- */
// The module.json in a package says everything, so that a board can see for itself what the package needs.
function tarball(id, dir, about) {
  const o = [], add = (name, b, kind) => { const h = Buffer.alloc(512); h.write(name, 0, 100); h.write('0000644\0', 100); h.write('0000000\0', 108); h.write('0000000\0', 116); h.write(b.length.toString(8).padStart(11, '0') + '\0', 124); h.write('00000000000\0', 136); h.write('        ', 148); h.write(kind, 156); h.write('ustar\0' + '00', 257); let s = 0; for (const x of h) s += x; h.write(s.toString(8).padStart(6, '0') + '\0 ', 148); o.push(h, b, Buffer.alloc((512 - b.length % 512) % 512)); };
  for (const p of walk(dir)) { const n = `${id}/${p}`, b = p === 'module.json' ? Buffer.from(JSON.stringify(about, null, 2) + '\n') : readFileSync(path.join(dir, p)); if (Buffer.byteLength(n) > 99) die(`${n} is too long a name for a package.`); add(n, b, '0'); } o.push(Buffer.alloc(1024)); const z = zlib.gzipSync(Buffer.concat(o), { level: 9 }); z[9] = 255; return z;
}
const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, write = (f, b) => { writeFileSync(f + '.part', b); renameSync(f + '.part', f); };

const commands = {
  async new() {
    const id = args[1]; if (!isId(id)) die('Say what it is called: letters, numbers and dashes, beginning with a letter.'); const to = path.resolve(id); if (existsSync(to)) die(`There is already something called ${id} here, so nothing was made.`); const title = one('name') || id.split(/[-_]+/).map(w => w[0].toUpperCase() + w.slice(1)).join(' '); if (/['"`\\$|]/.test(title)) die('Leave quotes and signs out of the name.');
    const keys = [...new Set(title.toUpperCase().replace(/[^A-WYZ]/g, ''))].join('').slice(0, 4) || 'G', from = path.join(HERE, 'templates', 'scores'); for (const p of ['module.json', ...walk(from).filter(x => x !== 'module.json'), ...readdirSync(path.join(from, 'test')).map(f => `test/${f}`)]) { const f = path.join(to, p); mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, readFileSync(path.join(from, p), 'utf8').replaceAll('{{id}}', id).replaceAll('{{Title}}', title).replaceAll('{{KEYS}}', keys)); }
    console.log(`Made ${to}\n\n  game.js          the rules, which know nothing of screens\n  index.js         joins the game to the board\n  terminal.js      what it is like in a terminal\n  web/             what it is like in a browser\n  module.json      who wrote it, what it needs and what it saves\n  test/            tests, for the rules and for a whole board\n\nIt is a dice game that works as it is. To see it, and then change it:\n\n  node ${path.relative(process.cwd(), path.join(HERE, 'kit.mjs')) || 'kit.mjs'} try ${id}`);
  },
  async check() { plain(); const d = folder(args[1]); if (!await check(d, longlines()[0])) process.exitCode = 1; },
  async test() { plain(); const d = folder(args[1]), r = longlines().map(l => [versionOf(l), test(d, l)]); console.log(''); for (const [v, ok] of r) console.log(`Longline BBS ${v}: ${ok === null ? 'no tests' : ok ? 'all is well' : 'something is wrong'}`); if (r.some(([, ok]) => !ok)) process.exitCode = 1; },
  async pack() {
    plain(); const d = folder(args[1]), L = longlines(), c = await check(d, L[0], true); if (!c) die('Nothing was packed.'); if (!flags['no-test']) for (const l of L) if (test(d, l) === false) die('\nNothing was packed, because a test failed.'); const out = path.resolve(one('out') || 'dist'), name = `${c.id}-${c.about.version}`, fresh = tarball(c.id, d, c.about), f = path.join(out, name + '.tar.gz'); mkdirSync(out, { recursive: true });
    // The same program gives the same package. Another Node.js may squeeze it differently, so what is inside counts, and the file that others already have stays.
    const had = existsSync(f) ? readFileSync(f) : null, same = !!had && (() => { try { return had.equals(fresh) || zlib.gunzipSync(had).equals(zlib.gunzipSync(fresh)); } catch { return false; } })(), b = same ? had : fresh, meta = path.join(out, name + '.json'); let was = null;
    if (existsSync(meta)) { try { was = clean(JSON.parse(readFileSync(meta, 'utf8'))); } catch { was = 'it cannot be read.'; } if (typeof was === 'string') die(`\n${name}.json is there already, and is not right: ${was}\nIt may say that this version is withdrawn, so nothing was packed. Put it right, or delete it if you do not need it.`); }
    if (was?.withdrawn && !flags.reinstate && was.sha256 !== sha(b)) die(`\n${c.about.name} ${c.about.version} has been withdrawn: ${was.withdrawn}\nWhat you want to pack is different. Raise the version in index.js, so that boards which have the bad one hear of it.`);
    if (had && !same && !flags.again) die(`\n${name}.tar.gz is there already, and what is in it is different. Raise the version in index.js,\nso that a board can tell them apart. If nobody has the first one yet, add --again.`);
    const r = clean({ ...c.about, date: was && was.sha256 === sha(b) ? was.date || day() : day(), withdrawn: was && !flags.reinstate ? was.withdrawn : '', file: name + '.tar.gz', size: b.length, sha256: sha(b) }); if (typeof r === 'string') die(r); if (!same) write(f, b); write(f + '.sha256', `${r.sha256}  ${name}.tar.gz\n`); write(path.join(out, name + '.json'), JSON.stringify(r, null, 2) + '\n'); console.log(`\nMade in ${out}:\n\n  ${name}.tar.gz          the package. This is all that a sysop needs\n  ${name}.tar.gz.sha256   its checksum\n  ${name}.json            what a catalog says about it\n\n  longline module add ${name}.tar.gz`); if (r.withdrawn) console.log(`\nThis version stays withdrawn: ${r.withdrawn}\nTo offer it again, add --reinstate.`); else if (was?.withdrawn) console.log('\nThis version is offered again. Make the catalog again with --reinstate as well.');
  },
  async catalog() {
    if (!args[1] || !existsSync(args[1])) die('Say which folder the packages are in.'); const d = path.resolve(args[1]), old = (() => { try { return JSON.parse(readFileSync(path.join(d, 'catalog.json'), 'utf8')); } catch { return {}; } })(), l = [], bad = [];
    for (const f of readdirSync(d).filter(x => x.endsWith('.json') && x !== 'catalog.json').sort()) { let r; try { r = clean(JSON.parse(readFileSync(path.join(d, f), 'utf8'))); } catch { r = 'it cannot be read.'; } if (typeof r === 'string') { bad.push(`${f}: ${r}`); continue; } const p = path.join(d, r.file); if (!existsSync(p)) { if (r.withdrawn) { l.push(r); continue; } bad.push(`${f}: ${r.file} is not there.`); continue; } const b = readFileSync(p); if (b.length !== r.size || sha(b) !== r.sha256) { bad.push(`${f}: ${r.file} has changed since it was packed.`); continue; } l.push(r); }
    const once = new Set(); for (const r of l) { const k = `${r.id} ${plainly(r.version)}`; if (once.has(k)) bad.push(`${r.id} ${r.version} is there twice.`); once.add(k); }
    // A withdrawal warns the boards that have that version, so it does not get lost by accident.
    const lost = (Array.isArray(old.releases) ? old.releases : []).filter(o => o?.withdrawn && !l.some(r => r.withdrawn && r.id === o.id && r.version === o.version)); if (lost.length && !flags.reinstate) bad.push(...lost.map(o => `${o.id} ${o.version} was withdrawn in the catalog before: ${o.withdrawn} ${l.some(r => r.id === o.id && r.version === o.version) ? `Its .json file does not say so any more. Write it there again, as "withdrawn". If you want to offer it again, add --reinstate.` : 'Its .json file is gone. Put it back, so that boards which have that version are still told. If nobody has it, add --reinstate.'}`));
    if (l.length > MOST) bad.push(`There are ${l.length} releases. A catalog can have ${MOST}. Take out old ones.`);
    if (bad.length) die(`No catalog was made.\n\n${bad.map(b => `  ${b}`).join('\n')}`); if (!l.length) die('There are no packages in that folder. Make one with: node kit.mjs pack FOLDER --out THERE'); l.sort((a, b) => a.id.localeCompare(b.id) || compare(b.version, a.version)); const c = { format: FORMAT, name: one('name') || old.name || 'Add-ons for Longline BBS', about: one('about') ?? old.about ?? '', date: day(), releases: l };
    const text = JSON.stringify(c, null, 1) + '\n'; if (Buffer.byteLength(text) > MOST_BYTES) die(`No catalog was made. It would be ${(Buffer.byteLength(text) / 1048576).toFixed(1)} MB, and boards read ${MOST_BYTES / 1048576} MB at most. Take out old releases.`);
    write(path.join(d, 'catalog.json'), text); const { page } = await import('./page.js'); write(path.join(d, 'index.html'), page(c)); console.log(`Made catalog.json and index.html in ${d}, with ${l.length} release${l.length === 1 ? '' : 's'} of ${new Set(l.map(r => r.id)).size} module${new Set(l.map(r => r.id)).size === 1 ? '' : 's'}.\n\nPut the whole folder on a website that begins with https. The address of catalog.json there is what sysops\nadd in their Console, under Modules, Module Catalog.`);
  },
  async try() {
    plain(); const d = folder(args[1]), [l] = longlines(), id = path.basename(d), top = mkdtempSync(path.join(os.tmpdir(), 'lldev-')), free = async p => { for (;; p++) if (await new Promise(ok => { const s = net.createServer().once('error', () => ok(false)).listen(p, '127.0.0.1', () => s.close(() => ok(true))); })) return p; };
    const [http, ssh, telnet] = [one('http') || await free(8123), one('ssh') || await free(2322), one('telnet') || await free(2423)], data = path.join(top, `longline-demo-${process.getuid?.() ?? 0}`), env = { TMPDIR: top, CATALOG_LOCAL: '1' }, p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(l, 'lib', 'cli.js'), 'demo', `--http=127.0.0.1:${http}`, `--ssh=127.0.0.1:${ssh}`, `--telnet=127.0.0.1:${telnet}`], { env: { ...bare(), ...env }, stdio: ['ignore', 'ignore', 'inherit'] });
    let over = false; const end = () => { if (over) return; over = true; p.kill('SIGTERM'); }; for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, end); p.on('close', () => { rmSync(top, { recursive: true, force: true }); console.log('\nThe practice board is gone.'); process.exit(over ? 0 : 1); });
    for (let i = 0; i < 200 && !over; i++) { if (await fetch(`http://127.0.0.1:${http}/api/health`).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 150)); }
    // Without the tests, so that saving one does not send everybody back to the menu.
    const add = f => { let from = f; if (f === d) { from = path.join(top, 'new', id); rmSync(from, { recursive: true, force: true }); for (const x of walk(d)) { mkdirSync(path.dirname(path.join(from, x)), { recursive: true }); cpSync(path.join(d, x), path.join(from, x)); } } const r = run(l, ['module', 'add', from, '--yes', '--data', data], { env }); if (r.status) { console.log((r.stdout + r.stderr).split('\n').filter(x => x && !/^(This (puts|replaces)|A module can|Go on only)/.test(x)).join('\n')); return false; } return true; };
    for (const f of flags.with || []) console.log(add(path.resolve(f)) ? `With ${path.basename(f)}` : `Without ${path.basename(f)}, because of that.`); const ok = add(d); console.log(`${ok ? '\nYour module is running on a practice board.' : '\nSave a fix, and it is tried again.'} The board is thrown away at the end.\n\n  In a browser:   http://localhost:${http}/#/module/${id}\n  In a terminal:  ssh -p ${ssh} localhost   or   telnet localhost ${telnet}\n  Sign in as:     Sysop, Vera Lund or Kit Arroyo, with the password demo-pass\n\nSave a change, and the board takes it on. Ctrl+C stops.\n`);
    const mark = () => { try { return walk(d).map(x => { const s = statSync(path.join(d, x)); return `${x}|${s.mtimeMs}|${s.size}`; }).join('\n'); } catch { return ''; } }; let was = mark(); while (!over) { await new Promise(r => setTimeout(r, 500)); const m = mark(); if (!m || m === was) continue; await new Promise(r => setTimeout(r, 150)); if (mark() !== m) continue; was = m; if (add(d)) console.log(`${new Date().toTimeString().slice(0, 8)}  Running your change.`); }
  },
};
const [major, minor] = process.versions.node.split('.').map(Number); if (major < 22 || major === 22 && minor < 13) die('The kit needs Node.js 22.13 or newer, as Longline BBS does.');
const c = args[0]; if (!c || c === 'help') console.log(HELP); else if (Object.hasOwn(commands, c)) await commands[c](); else die(`There is no command ${c}.\n\n${HELP}`);
