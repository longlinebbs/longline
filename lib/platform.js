// What is different on Windows. Everything else in Longline is the same on both.
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { renameSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';

export const WIN = process.platform === 'win32';
// Advice is written for a Linux server. On a Windows PC there is no sudo and no service yet, and the settings file is beside the board.
export const say = s => !WIN || typeof s !== 'string' ? s : s.replace(/sudo systemctl restart longline|systemctl restart longline/g, process.env.LONGLINE_SERVICE ? 'right-click the Longline icon beside the clock, and choose Restart the board' : 'close the Longline window and start it again').replaceAll('sudo longline backup', process.env.LONGLINE_SERVICE ? 'choose Back Up Now in the menu of the Longline icon beside the clock' : 'double-click “Back Up Now”').replaceAll('sudo longline', 'longline').replaceAll('/etc/longline.conf', 'longline.conf').replaceAll("The server's journal may say why: journalctl -u longline --since \"1 day ago\"", 'The file longline.log, in the logs folder, may say why.');
// Where the `longline` command finds the running board: a socket file in the data folder, or on Windows a pipe named after that folder.
export const doorOf = dir => WIN ? `\\\\.\\pipe\\longline-${crypto.createHash('sha256').update(path.resolve(dir).toLowerCase()).digest('hex').slice(0, 32)}` : path.join(dir, 'board.sock');
// Runs a program that may take long, behind everything else.
export function gently(bin, args, o) { if (!WIN) return spawn('nice', ['-n', '10', bin, ...args], o); const p = spawn(bin, args, { ...o, windowsHide: true }); try { os.setPriority(p.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* it has ended already */ } return p; }
// Like pipeline, and returns only when the files at both ends are closed, also when it failed. Windows does not remove a folder while a file in it is open.
export async function through(...l) { try { return await pipeline(...l); } finally { await Promise.all(l.filter(x => x?.destroy && x.closed === false).map(x => new Promise(ok => { x.once('close', ok); x.destroy(); setTimeout(ok, 3000).unref(); }))); } }
// Removes a folder of passing files. On Windows a virus scanner may still be reading one, so it is tried again for a moment, and what is left is no reason to stop.
export function clear(dir) { try { rmSync(dir, { recursive: true, force: true, maxRetries: WIN ? 10 : 0, retryDelay: 100 }); } catch (e) { if (!WIN) throw e; console.error(`Could not remove ${dir}: ${e.message}`); } }
// Moves a file or folder. Windows may hold on to one for a moment, while a virus scanner or a window of the Explorer looks at it.
export function move(from, to) { for (let n = 0; ; n++) try { return renameSync(from, to); } catch (e) { if (!WIN || n > 24 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200); } }
