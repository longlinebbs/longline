// DOSBox-X, the program that DOS doors run in. On Linux it is a package of the system. On Windows it is a folder: the one that the control panel
// of Longline fetched, or where its own setup program puts it. It is not part of Longline, and has a license of its own (GPL).
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { Fail } from './core.js';
import { clear, move, WIN } from './platform.js';
import { unzip } from './zip.js';

// The one that is fetched is always this one. Its checksum is part of Longline, so a file that is not exactly this is never unpacked.
export const RELEASE = { version: '2026.10.01', size: '44 MB', url: 'https://github.com/joncampbell123/dosbox-x/releases/download/dosbox-x-v2026.10.01/dosbox-x-mingw64-2026.10.01-portable.zip', sha256: 'def2d84d4415fc26c77252839b4dafb6b476e3a4204b896292e6b05505ca8c59' };
export const ownFolder = (env = process.env) => env.LONGLINE_HOME ? path.join(env.LONGLINE_HOME, 'dosbox-x') : '';

export function dosbox(env = process.env) {
  if (env.LONGLINE_DOSBOX) return existsSync(env.LONGLINE_DOSBOX) ? env.LONGLINE_DOSBOX : '';
  if (!WIN) { const r = spawnSync('sh', ['-c', 'command -v dosbox-x'], { encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : ''; }
  return [ownFolder(env), env.ProgramFiles && path.join(env.ProgramFiles, 'DOSBox-X'), path.join(env.SystemDrive || 'C:', '\\', 'DOSBox-X')].filter(Boolean).map(d => path.join(d, 'dosbox-x.exe')).find(f => existsSync(f)) || '';
}
// The files of one build out of the zip, which holds two: without folders above it, and without its languages and fonts for other alphabets.
export function pick(files) {
  const exe = files.map(([n]) => n).filter(n => /(^|\/)dosbox-x\.exe$/i.test(n)).sort((a, b) => /sdl2/i.test(b) - /sdl2/i.test(a))[0]; if (!exe) return []; const top = exe.slice(0, exe.lastIndexOf('/') + 1), left = [];
  for (const [n, b] of files) { if (!n.startsWith(top)) { if (/^([^/]+\/)?COPYING(\.txt)?$/i.test(n)) left.push(['COPYING.txt', b]); continue; } const f = n.slice(top.length); if (!f || /(^|\/)\.\.?(\/|$)|[:\0]/.test(f) || /^(languages|glshaders|shaders|scripts)\/|^wqy_|^SarasaGothic/i.test(f)) continue; left.push([f, b]); } return left;
}
export async function fetchDosbox(into, { release = RELEASE, get = fetch } = {}) {
  if (!into) throw new Fail('This works in the installed version of Longline Server for Windows only.'); let b;
  try { const r = await get(release.url, { signal: AbortSignal.timeout(600000) }); if (!r.ok) throw new Error(`the server answered ${r.status}`); b = Buffer.from(await r.arrayBuffer()); } catch (e) { throw new Fail(`DOSBox-X could not be fetched: ${e.cause?.code || e.message}. Look at the Internet connection of this PC, and try again.`); }
  if (crypto.createHash('sha256').update(b).digest('hex') !== release.sha256) throw new Fail('What arrived is not the DOSBox-X that was expected, so it was not used. Try again later.');
  const files = pick(unzip(b, { most: 600e6, many: 3000, paths: true })); if (!files.length) throw new Fail('There is no DOSBox-X in what arrived.');
  const tmp = `${into}.new`, old = `${into}.old`; rmSync(tmp, { recursive: true, force: true }); try { for (const [n, body] of files) { const f = path.join(tmp, ...n.split('/')); mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, body); } clear(old); if (existsSync(into)) move(into, old); move(tmp, into); } catch (e) { clear(tmp); if (!existsSync(into) && existsSync(old)) move(old, into); throw new Fail(`DOSBox-X could not be put in ${into}: ${e.message}`); } clear(old); return path.join(into, 'dosbox-x.exe');
}

// Where a door's folder is on this computer. One that came along from another system keeps the end of its path: /var/lib/longline/dos/tw2002 is dos\tw2002 here.
export function folderOf(dataDir, cwd) {
  const s = String(cwd ?? '').trim(); if (!s) return ''; const at = path.resolve(dataDir, s); if (existsSync(at)) return at;
  const m = s.replace(/[\\/]+$/, '').match(/^(?:[A-Za-z]:)?[\\/].*?[\\/](dos|doors)[\\/](.+)$/i), here = m && path.join(dataDir, m[1].toLowerCase(), ...m[2].split(/[\\/]/).filter(x => x && x !== '..')); return here && existsSync(here) ? here : at;
}
export const keepIn = dataDir => path.join(dataDir, 'dos');
