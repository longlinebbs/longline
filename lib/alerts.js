// Tells the sysop when something is wrong: by e-mail, on their phone if they turned notices on, and on the board.
// Each thing is told once a day at most, so a problem that lasts does not fill a mailbox.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { all, dataDir } from './db.js';
import { audit, cfg, hasKey, splitKeys, tell as event, VERSION } from './core.js';
import { modules } from './modules.js';
import { check } from './check.js';
import { say } from './platform.js';

const DAY = 864e5, file = () => path.join(dataDir, 'alerts.json'), marker = () => path.join(dataDir, 'running');
let state = null;
const load = () => { if (state) return state; try { state = JSON.parse(readFileSync(file(), 'utf8')); } catch { state = {}; } state.told ??= {}; return state; };
const save = () => { try { writeFileSync(file(), JSON.stringify(state)); } catch (e) { console.error('alerts:', e.message); } };
const gb = n => `${(n / 1e9).toFixed(n < 1e10 ? 1 : 0)} GB`;

/* ---------- data in and out this month ---------- */
// Hosts count everything that crosses the server's network card, the website and updates included, so this does too.
// The counters start again when the server does, so each look adds what came since the last one.
export function counted() {
  try { return readFileSync('/proc/net/dev', 'utf8').split('\n').slice(2).map(l => l.trim().split(/[:\s]+/)).filter(x => x.length > 9 && x[0] !== 'lo').reduce((n, x) => n + Number(x[1]) + Number(x[9]), 0); } catch { return null; }
}
export function transfer() {
  const s = load(), month = new Date().toISOString().slice(0, 7), c = counted(); if (c === null) return null;
  if (s.month !== month) { s.month = month; s.used = 0; s.warned = 0; }
  if (s.counter !== undefined) s.used += c >= s.counter ? c - s.counter : c; // smaller means the server started again
  s.counter = c; save(); return s.used;
}

/* ---------- telling the sysop ---------- */
const sysops = () => all(`SELECT id,name,keys,class FROM users WHERE status='active'`).filter(u => hasKey({ ...u, keyset: new Set(splitKeys(u.keys)) }, 'SYSOP'));
export function tell(things) {
  const s = load(), fresh = things.filter(([k]) => !(s.told[k] > Date.now() - DAY)); if (!fresh.length || !cfg('alerts')) return 0;
  for (const [k] of fresh) s.told[k] = Date.now(); for (const k of Object.keys(s.told)) if (s.told[k] < Date.now() - 7 * DAY) delete s.told[k]; save();
  const lines = fresh.map(([, what, fix]) => `- ${what}${fix ? `\n  ${fix}` : ''}`).join('\n\n'), subject = fresh.length === 1 ? fresh[0][1] : `${fresh.length} things need you on ${cfg('board_name')}`;
  const n = modules.get('notices'); let mailed = 0;
  for (const u of sysops()) {
    event(u.id, 'notice', { text: fresh.length === 1 ? fresh[0][1] : subject });
    if (n?.enabled) try { if (n.x.alert(u.id, subject.slice(0, 150), `Hello ${u.name},\n\n${lines}\n\nThe Console's Checkup has more: ${cfg('public_url')}/#/admin\nTo stop these letters, set “E-mail the sysop when something is wrong” to No, in the Console under Settings.`)) mailed++; } catch (e) { console.error('alerts:', e.message); }
  }
  audit('', `Told the sysop: ${fresh.map(([, w]) => w).join(' / ').slice(0, 400)}${mailed ? '' : ' (no e-mail: the board has no mail service or the sysop has no confirmed address)'}`); return fresh.length;
}

// Once an hour, and when the board starts.
export function look() {
  const things = [];
  for (const x of check()) if (x.level === 'bad' || (x.level === 'warn' && /disk is free|last backup|never been backed up/i.test(x.what))) things.push(['check:' + x.what.replace(/\d[\d.,]*/g, '#'), x.what, x.fix]);
  const used = transfer(), cap = cfg('transfer_gb') * 1e9, s = load();
  if (used !== null && cap) for (const p of [95, 80]) if (used >= cap * p / 100) { if ((s.warned || 0) < p) { s.warned = p; save(); things.push([`transfer:${s.month}:${p}`, `This server has used ${p}% of its monthly data allowance: ${gb(used)} of ${gb(cap)}.`, 'Video uses the most. To slow it down, lower the limits under Modules, Videos, or ask your host about a larger allowance.']); } break; }
  return tell(things);
}

// A file that says the board is running. If it is still there when the board starts, the last run did not end cleanly.
export function started() {
  const was = existsSync(marker()) ? (() => { try { return JSON.parse(readFileSync(marker(), 'utf8')); } catch { return {}; } })() : null;
  writeFileSync(marker(), JSON.stringify({ at: Date.now(), pid: process.pid }));
  audit('', was ? `The board started again, with Longline ${VERSION}. It had stopped unexpectedly.` : `The board started, with Longline ${VERSION}.`);
  if (was) tell([[`crash:${was.at}`, 'The board stopped unexpectedly, and has started again.', say(`It had been running since ${new Date(was.at || Date.now()).toLocaleString('en-US')}. The server's journal may say why: journalctl -u longline --since "1 day ago"`)]]);
}
export const stopped = () => { try { audit('', 'The board stopped.'); } catch { /* the database is closing */ } rmSync(marker(), { force: true }); };
