// What comes with the Windows version besides the board itself: two games as modules, and a game for DOS that becomes a door. The setup program asks
// which of them to put on. What the sysop takes off again stays off: extras.ini remembers what was put on once, and setup reads it.
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { dosbox, keepIn } from './dosbox.js';
import { askBoard } from './live.js';

const older = (a, b) => { const [x, y] = [a, b].map(v => String(v).split('.').map(Number)); for (let i = 0; i < 4; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); return false; };
export const bundle = (from, id) => { try { const f = readdirSync(from).find(n => n.startsWith(`${id}-`) && /^\d[\d.]*\.tar\.gz$/.test(n.slice(id.length + 1))); return f ? { file: path.join(from, f), version: f.slice(id.length + 1, -7) } : null; } catch { return null; } };
const has = (dir, id) => { const at = path.join(dir, 'modules', id); if (!existsSync(at)) return ''; for (const [f, r] of [['game.json', /"version"\s*:\s*"([\d.]+)"/], ['index.js', /\bversion:\s*['"]([\d.]+)['"]/]]) try { const m = readFileSync(path.join(at, f), 'utf8').match(r); if (m) return m[1]; } catch { /* the next one */ } return '0'; };
const noted = home => { try { return Object.fromEntries(readFileSync(path.join(home, 'extras.ini'), 'utf8').split(/\r?\n/).map(x => x.match(/^([\w-]+)=(.*)$/)).filter(Boolean).map(m => [m[1], m[2]])); } catch { return {}; } };
const note = (home, k, v) => writeFileSync(path.join(home, 'extras.ini'), `[extras]\r\n${Object.entries({ ...noted(home), [k]: v }).map(x => `${x.join('=')}\r\n`).join('')}`);
const open = dir => { const d = new DatabaseSync(path.join(dir, 'board.db')); d.exec('PRAGMA busy_timeout=10000'); return d; };
const poke = (dir, ask) => ask(dir, { do: 'doors' }).catch(() => null); // the running board puts a new door on its menu

// The Lantern Deep: its folder, and a door that is on as soon as there is something to run it in.
export async function lantern(dir, from, { ask = askBoard, dos = dosbox } = {}) {
  const to = path.join(keepIn(dir), 'lantern'), there = existsSync(path.join(to, 'LANTERN.EXE')); if (!there) { mkdirSync(keepIn(dir), { recursive: true }); cpSync(path.join(from, 'lantern'), to, { recursive: true, force: false }); }
  const d = open(dir), on = dos() ? 1 : 0; let put; try { put = !d.prepare(`SELECT 1 FROM doors WHERE id='lantern' OR lower(replace(cwd,'\\','/')) LIKE '%dos/lantern'`).get(); if (put) d.prepare(`INSERT INTO doors(id,name,runs,command,cwd,charset,lock,minutes,scores,score_unit,enabled) VALUES('lantern','The Lantern Deep','DOS',?,'dos/lantern','cp437','',60,'SCORES.TXT','renown',?)`).run('LANTERN D:\\DOOR.SYS', on); } finally { d.close(); }
  if (put) await poke(dir, ask); return put ? on ? 'on' : 'waits' : 'there';
}
// Once DOSBox-X has come, a door that was waiting for it opens. One that the sysop turned off stays off.
export async function wake(dir, home, { ask = askBoard, dos = dosbox } = {}) {
  if (!home || noted(home).lantern !== 'waits' || !dos()) return false; const d = open(dir); try { d.prepare(`UPDATE doors SET enabled=1 WHERE id='lantern'`).run(); } finally { d.close(); } note(home, 'lantern', '1.0'); await poke(dir, ask); return true;
}
const cli = (args, env) => new Promise(ok => { let out = ''; const k = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(import.meta.dirname, 'cli.js'), ...args], { env: { ...process.env, ...env }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); for (const s of [k.stdout, k.stderr]) s.on('data', b => { out += b; }); k.on('error', e => ok([1, e.message])); k.on('close', c => ok([c, out.trim()])); });
const NAMES = { farports: 'Far Ports', 'cobalt-lance': 'Cobalt Lance', lantern: 'The Lantern Deep' };
export async function extras(list, { dir, from, home, say = console.log, ask = askBoard, dos = dosbox, wait = 90000 }) {
  // A new board makes its database while it starts, and that has to be over.
  const until = Date.now() + wait; while (await ask(dir, { do: 'ping' }).catch(() => null) === null && Date.now() < until) await new Promise(ok => setTimeout(ok, 500)); let bad = 0;
  if (!existsSync(path.join(dir, 'board.db'))) { say('The board has not started, so nothing was put on it.'); return list.length; }
  for (const id of list) try {
    if (!NAMES[id]) throw new Error('that does not come with Longline');
    if (id === 'lantern') { let r = await lantern(dir, from, { ask, dos }); if (r === 'there' && await wake(dir, home, { ask, dos })) r = 'on'; if (r !== 'there' || !noted(home).lantern) note(home, id, r === 'waits' ? 'waits' : '1.0'); say(`The Lantern Deep: ${{ on: 'it is under Doors.', waits: 'it opens as soon as DOSBox-X is here. The control panel gets it, under Doors.', there: 'it is there already.' }[r]}`); continue; }
    const b = bundle(from, id); if (!b) throw new Error('its file is missing'); const mine = has(dir, id); if (mine && !older(mine, b.version)) { note(home, id, b.version); say(`${NAMES[id]}: ${mine} is there already.`); continue; }
    const [code, out] = await cli(['module', 'add', b.file, '--yes', '--data', dir]); if (code || !has(dir, id)) throw new Error(out.split(/\r?\n/).filter(Boolean).at(-1) || `code ${code}`); note(home, id, b.version); say(`${NAMES[id]} ${b.version} is on the board.`);
  } catch (e) { bad++; say(`${NAMES[id] || id} was not put on: ${e.message}`); }
  return bad;
}
