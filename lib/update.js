// `longline update`: the newest version from the Longline website, checked, backed up first, and installed.
// The website lists it in latest.json, with the SHA-256 of the download. Both come over HTTPS from the same place,
// so this is as safe as downloading it yourself, and no safer.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fine } from './backup.js';
import { Fail, VERSION } from './core.js';

export const SOURCE = 'https://www.longlinebbs.tech/downloads/latest.json';
const ROOT = path.resolve(import.meta.dirname, '..');
const parts = v => String(v).split(/[.-]/).slice(0, 3).map(n => parseInt(n, 10) || 0);
export const newer = (a, b) => { const x = parts(a), y = parts(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };

async function get(url, what) {
  let r; try { r = await fetch(url, { headers: { 'user-agent': `Longline BBS ${VERSION}` }, signal: AbortSignal.timeout(120000) }); } catch (e) { throw new Fail(`Could not reach ${new URL(url).host}: ${e.cause?.code || e.message}.`); }
  if (!r.ok) throw new Fail(`${new URL(url).host} answered ${r.status} for ${what}.`); return r;
}
export async function latest(source = SOURCE) {
  const j = await (await get(source, 'the list of versions')).json().catch(() => { throw new Fail('The list of versions is not readable.'); });
  if (!/^\d+\.\d+\.\d+$/.test(j?.version || '') || !/^longline-[\w.-]+\.tar\.gz$/.test(j.file || '') || !/^[0-9a-f]{64}$/.test(j.sha256 || '')) throw new Fail('The list of versions is not readable.');
  return { ...j, url: new URL(j.file, source).href };
}

// Installed by install.sh: its `longline` command points at this copy.
const installed = () => ['/usr/local/bin/longline', process.env.BIN].filter(Boolean).some(f => { try { return readFileSync(f, 'utf8').includes(`${ROOT}/bin/longline`); } catch { return false; } });

export async function update({ dir, check, source = SOURCE, say = console.log, yes }) {
  const l = await latest(source);
  if (!newer(l.version, VERSION)) return say(`Longline BBS ${VERSION} is the newest version.`);
  say(`Longline BBS ${l.version} is out. This board runs ${VERSION}.`); if (check) return say('To install it: sudo longline update');
  if (process.getuid?.() !== 0) throw new Fail('Run this with sudo.');
  if (!installed() && !process.env.LONGLINE_UPDATE_ANYWAY) throw new Fail(`This copy in ${ROOT} was not installed with install.sh. Download ${l.file} from www.longlinebbs.tech and run its install.sh.`);
  if (!(await yes(`Install ${l.version} now? The board restarts, which disconnects anyone who is on. (yes/no) `))) return say('Nothing was changed.');
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'longline-update-'));
  try {
    say(`Downloading ${l.file}.`); const body = Buffer.from(await (await get(l.url, l.file)).arrayBuffer()), sum = createHash('sha256').update(body).digest('hex');
    if (sum !== l.sha256) throw new Fail(`The download does not match its SHA-256, so it was not installed. Try again later.\n  expected ${l.sha256}\n  got      ${sum}`);
    say('The download matches its SHA-256.'); const tgz = path.join(tmp, l.file); writeFileSync(tgz, body);
    const x = spawnSync('tar', ['-xzf', tgz, '-C', tmp, '--no-same-owner'], { encoding: 'utf8' }); if (!fine(x) || !existsSync(path.join(tmp, 'longline', 'install.sh'))) throw new Fail('The download is not a Longline package.');
    const backups = existsSync('/var/backups/longline') && statSync('/var/backups/longline').isDirectory() ? '/var/backups/longline' : dir, before = path.join(backups, `longline-before-${l.version}.tar.gz`);
    const st = statSync(dir), as = st.uid ? ['setpriv', `--reuid=${st.uid}`, `--regid=${st.gid}`, '--clear-groups'] : []; // as the board's own account, which owns its files
    const b = spawnSync(as[0] || process.execPath, [...as.slice(1), ...(as.length ? [process.execPath] : []), '--disable-warning=ExperimentalWarning', path.join(ROOT, 'lib', 'cli.js'), 'backup', before, '--database', '--here', '--data', dir], { stdio: 'inherit', cwd: '/' });
    if (!fine(b)) throw new Fail('The backup before updating failed, so nothing was installed.');
    say(`Installing ${l.version}.\n`); const i = spawnSync('sh', [path.join(tmp, 'longline', 'install.sh')], { stdio: 'inherit', cwd: path.join(tmp, 'longline'), env: { ...process.env, PREFIX: ROOT, DATA: dir } });
    if (!fine(i)) throw new Fail(`The installer stopped. The board's database from just before is in ${before}.`);
    say(`\nLongline BBS ${l.version} is installed. What changed: ${ROOT}/CHANGELOG.md`);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
