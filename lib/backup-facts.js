// Reads what backups say about themselves, in a program of its own, so that whoever asks can wait for it. Their names come in as a list, and it answers for each:
// whose board it is, and what it covers. The database is the first thing in a backup, so the rest of a large one is not read.
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { marked, whoIs } from './backup.js';
import { clear } from './platform.js';
import { unpack } from './tarfile.js';

let b = ''; for await (const c of process.stdin) b += c; const out = {}, dir = mkdtempSync(path.join(os.tmpdir(), 'longline-look-'));
try { for (const [i, f] of JSON.parse(b).entries()) { const d = path.join(dir, String(i)); try { await unpack(f, d, 'board.db'); const at = path.join(d, 'board.db'); out[f] = { who: whoIs(at), what: marked(at)?.what || 'unknown' }; } catch { out[f] = null; } finally { clear(d); } } } finally { clear(dir); }
process.stdout.write(JSON.stringify(out));
