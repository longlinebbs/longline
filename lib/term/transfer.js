// Sending files to a member's terminal program, and getting files from it, by ZMODEM. For Telnet and SSH; a browser has better ways.
import { statSync } from 'node:fs';
import { PassThrough } from 'node:stream';
import * as uploads from '../uploads.js';
import { Fail, now } from '../core.js';
import { Hangup, fromCp437, safe, toCp437 } from './term.js';
import { Stopped, Zmodem } from './zmodem.js';

export const can = t => !!t.wire && !t.dead;
const GIVE_UP = '|07To give up, press |14ESC|07 before it begins, or |14Ctrl-X|07 five times.';
const FULL = 524288, sleep = ms => new Promise(ok => setTimeout(ok, ms));
const WHY = { stopped: 'It was stopped.', silent: 'Your terminal program did not answer. SyncTERM and other programs made for bulletin boards know ZMODEM. An ordinary Telnet or SSH window does not.', broken: 'There were too many errors on the line.' };

// Has the connection to itself while fn runs. Notices wait until it is over, and nobody is disconnected for being idle while bytes move.
async function carry(l, t, fn) {
  const w = t.wire; let heard = Date.now(); const beat = () => { heard = Date.now(); l.last = now(); };
  const z = new Zmodem({ write: b => t.bytes(b), pause: w.pause, resume: w.resume, escape: !w.clean, typed: true, async room(most = FULL) { while (w.queued() > most && !z.over) { const n = w.queued(); await sleep(5); if (w.queued() < n) beat(); } } });
  t.flush(); t.raw = () => {}; t.moving = z; w.exact(true); w.take = b => { beat(); z.feed(b); };
  try { return await fn(z); } finally {
    // What was still on its way belongs to the transfer, and must not be taken for typing.
    if (z.over !== 'gone' && !t.dead) { w.resume(); heard = Date.now(); for (const until = Date.now() + 4000; Date.now() < until && !t.dead && Date.now() - heard < 350;) await sleep(50); }
    w.take = null; w.exact(false); t.raw = null; t.moving = null; t.flush();
  }
}
const ended = (t, e, begun) => { if (t.dead || t.evicted || e.why === 'gone') throw new Hangup(); t.say(); if (e instanceof Stopped) { t.say(`|12${WHY[e.why]}`); return e.why; } if (e instanceof Fail) { t.say(`|12${e.message}`); return 'refused'; } console.error('A file could not be sent:', e.message); t.say(`|12The board could not read a file, so it stopped. ${begun ? 'Getting it again costs nothing.' : 'It cost nothing.'} The sysop can find out why in the log.`); return 'unread'; };

// The names that files get at the other end, where the letters may be fewer. Two that come out alike would be one file there, so the later one gets a number.
const LONG = 200, forFiles = s => s.replace(/[\\/:*?"<>|\x00-\x1f\x7f]/g, '_');
export function namesFor(t, names) {
  const had = new Set(), said = s => t.charset === 'utf8' ? forFiles(s.normalize('NFC')) : forFiles(fromCp437(toCp437(s.normalize('NFC')).map(c => c < 32 ? 95 : c))), size = s => t.charset === 'utf8' ? Buffer.byteLength(s) : s.length;
  return names.map(name => {
    const whole = said(name) || 'file', ext = whole.match(/.((?:\.tar)?\.[^.\s]{1,12})$/)?.[1] || '', stem = whole.slice(0, whole.length - ext.length), make = end => { const c = [...stem]; while (c.length > 1 && size(c.join('') + end + ext) > LONG) c.pop(); return c.join('') + end + ext; };
    let s = make(''); for (let n = 2; had.has(s.toLowerCase()); n++) s = make('-' + n); had.add(s.toLowerCase()); return s;
  });
}
// files: [{ name, path, size, at, begin }]. Gives { done, why }: the files that arrived, and why it ended early if it did.
export async function sendFiles(l, t, files) {
  const names = namesFor(t, files.map(f => f.name)), had = f => { try { return statSync(f.path).size; } catch { return f.size; } }; let begun = false; const list = files.map((f, i) => ({ ...f, name: t.charset === 'utf8' ? Buffer.from(names[i]) : toCp437(names[i]), size: had(f), from: f, begin() { begun = false; f.begin?.(); begun = true; } }));
  t.say('|07SyncTERM begins by itself.'); t.say(GIVE_UP);
  try { const done = await carry(l, t, z => z.send(list)); t.say(); return { done: done.map(f => f.from), why: '' }; } catch (e) { const why = ended(t, e, begun); return { done: (e.done || []).map(f => f.from), why }; }
}
// Takes files from the member. Each is kept as an upload of theirs, for whoever asked to claim. The names are read in the letters of their terminal. `other` is there when a name
// could be read as UTF-8 too, which some programs send whatever the screen uses, so that whoever asked can find out. Gives { files: [{ id, name, size, other }], refused: [{ name, why }], why }.
export async function takeFiles(l, t, { mb, most = 10 }) {
  const files = [], refused = []; t.say('|07Choose what to send in your terminal program now. SyncTERM asks by itself.'); t.say(GIVE_UP);
  try {
    await carry(l, t, z => z.receive(async f => {
      const utf = f.name.toString('utf8'), bad8 = utf.includes('\ufffd'), dos = fromCp437(f.name), name = uploads.cleanName(t.charset === 'utf8' && !bad8 ? utf : dos), other = t.charset !== 'utf8' && !bad8 && utf !== dos ? uploads.cleanName(utf) : '', no = why => { refused.push({ name, why }); return null; }; if (files.length >= most) return no(`Send up to ${most} at once.`); if (f.size === 0) return no('That file is empty.'); // passed over before it begins: SyncTERM cannot send an empty file, and would end the whole transfer
      const pipe = new PassThrough({ highWaterMark: 262144 }); let bad = null; pipe.on('error', () => {}); const kept = uploads.receive(l.user, name, pipe, f.size || 0, mb); kept.catch(e => { bad = e; pipe.destroy(); });
      await new Promise(ok => setImmediate(ok)); if (bad) { if (bad instanceof Fail) return no(bad.message); throw bad; } // too big, or no room: this one is passed over and the next one may do
      return {
        async write(b) { if (bad) throw bad; if (!pipe.write(b)) await new Promise(ok => { const go = () => { pipe.off('drain', go); pipe.off('close', go); ok(); }; pipe.on('drain', go); pipe.on('close', go); }); if (bad) throw bad; },
        async end() { pipe.end(); try { files.push({ ...await kept, other }); } catch (e) { if (!(e instanceof Fail)) throw e; no(e.message); } },
        async drop() { pipe.destroy(new Error('stopped')); await kept.catch(() => {}); },
      };
    })); t.say(); return { files, refused, why: '' };
  } catch (e) { return { files, refused, why: ended(t, e) }; }
}
export const refusals = (t, rows) => { for (const r of rows) t.say(`|12${safe(r.name)}: ${r.why}`); };
