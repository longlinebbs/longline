// A practice board for your tests. `node kit.mjs test` says where Longline is, and gives your tests this file as LONGLINE_KIT.
//
//   const { practice } = await import(process.env.LONGLINE_KIT);
//   const b = await practice(import.meta.dirname + '/..');       your module on a board of its own. Give others in a list: practice(folder, { with: [folder] })
//   const ann = await b.join('Ann');                             a new member, in a browser's place
//   await b.call(ann, 'roll', {});                               what host.call('roll', {}) does in a page
//   const t = await b.terminal('Ann');                           the same member in a terminal, at the main menu
//   await t.open('My Game');  await t.type('r', 'You rolled');   type something, and wait for words on the screen
//   await b.stop();                                              always, in a finally
import { cpSync, mkdirSync, mkdtempSync, realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const LL = process.env.LONGLINE; if (!LL) throw new Error('Start the tests with: node kit.mjs test FOLDER');
export const helpers = await import(path.join(LL, 'test', 'helpers.js')).catch(() => { throw new Error(`The Longline BBS in ${LL} came without its test folder. Use one that you unpacked from the download.`); });
export async function practice(folder, { with: others = [], config = {} } = {}) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'lldev-')), id = path.basename(realpathSync(folder)); mkdirSync(path.join(dir, 'modules')); for (const f of [folder, ...others]) { const from = realpathSync(f), top = path.join(from, 'test'); cpSync(from, path.join(dir, 'modules', path.basename(from)), { recursive: true, filter: x => x !== top }); }
  const b = await helpers.board(config, { dir }); b.id = id; b.sysop = () => b.login('Boss', 'sysop-pass'); b.call = (who, fn, args = {}, of = id) => who.call('module.call', { id: of, fn, args });
  b.settings = async values => { const s = await b.sysop(); await s.call('admin.module.save', { id, values }); s.close(); };
  b.terminal = async (name, pass = 'caller-pass') => { const t = await b.telnet(name, pass), type = t.type; t.open = async title => { const m = t.text.match(new RegExp(`([A-Z0-9])\\W+${title.replace(/[^\w ]/g, '.')}`)); if (m) return t.type(m[1]); const g = t.text.match(/([A-Z0-9])\W+Games/); if (!g) throw new Error(`${title} is not on the menu:\n${t.text.slice(-1500)}`); await type(g[1], title); const k = t.text.match(new RegExp(`([A-Z0-9])\\W+${title.replace(/[^\w ]/g, '.')}`)); await helpers.sleep(150); return t.type(k[1]); }; t.key = async (x, want) => { t.clear(); t.send(x); if (want) await t.expect(want); }; t.close = () => t.s.destroy(); return t; };
  return b;
}
