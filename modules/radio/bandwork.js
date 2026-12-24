// Writes down one tune of the house band, in a thread of its own, so that the board goes on with its work meanwhile.
import { closeSync, openSync, renameSync, writeSync } from 'node:fs';
import os from 'node:os';
import { workerData } from 'node:worker_threads';
import { play } from './band.js';
try { os.setPriority(0, 15); } catch { /* it goes without */ }
const { no, file } = workerData, f = openSync(file + '.part', 'w', 0o640); for (let k = 0; ; k++) { const p = play(no, k); if (!p) break; writeSync(f, p.data); } closeSync(f); renameSync(file + '.part', file);
