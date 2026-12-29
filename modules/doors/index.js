// Doors: outside programs on a real terminal.
import { all, dataDir, get, run } from '../../lib/db.js';
import { folderOf, keepIn } from '../../lib/dosbox.js';
import { WIN } from '../../lib/platform.js';
import { mkdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { need, str } from '../../lib/core.js';
import { safe } from '../../lib/term/ui.js';
import { runDoor, scoresOf } from './service.js';

// Every door that is on has a place on the menu, in Doors, without the sysop adding one. One the sysop moved stays where it is.
// A door that is deleted takes its menu items with it. The Doors menu itself is made once; if you delete it, new doors go under Games, or the main menu.
function syncMenu() {
  const sub = label => get(`SELECT id FROM menu WHERE target='menu' AND label LIKE ? ORDER BY parent, id`, label)?.id;
  if (!get(`SELECT 1 FROM moddata WHERE module='doors' AND k='_doors_menu'`)) { run(`INSERT INTO moddata(module,k,v) VALUES('doors','_doors_menu','true')`);
    if (!sub('%door%')) { const used = new Set(all('SELECT hotkey FROM menu WHERE parent=0').map(r => r.hotkey.toUpperCase())), key = [...'OQDKZ123456789'].find(k => !used.has(k)), games = get(`SELECT sort FROM menu WHERE parent=0 AND target='menu' AND label LIKE '%game%'`);
      if (key) run(`INSERT INTO menu(parent,hotkey,label,descr,target,lock,sort) VALUES(0,?,'Doors','Classic door games','menu','',?)`, key, games?.sort ?? 99); }
    const d = sub('%door%'), g = get(`SELECT id FROM menu WHERE target='menu' AND label LIKE '%game%' AND label NOT LIKE '%door%' ORDER BY id`)?.id; if (d && g) run(`UPDATE menu SET parent=? WHERE parent=? AND target LIKE 'door:%'`, d, g); }
  run(`DELETE FROM menu WHERE target LIKE 'door:%' AND substr(target,6) NOT IN (SELECT id FROM doors)`);
  const parent = sub('Doors') || sub('%door%') || sub('%game%') || 0;
  for (const d of all(`SELECT id,name FROM doors WHERE enabled=1 AND 'door:'||id NOT IN (SELECT target FROM menu) ORDER BY name`)) {
    const used = new Set(all('SELECT hotkey FROM menu WHERE parent=?', parent).map(r => r.hotkey.toUpperCase()).concat('X')), key = [...d.name.toUpperCase().replace(/[^A-Z0-9]/g, ''), ...'ABCDEFGHIJKLMNOPQRSTUVWYZ0123456789'].find(k => !used.has(k)); if (!key) break;
    run('INSERT INTO menu(parent,hotkey,label,descr,target,lock,sort) VALUES(?,?,?,?,?,?,?)', parent, key, d.name, '', 'door:' + d.id, '', get('SELECT COALESCE(MAX(sort),0)+1 n FROM menu WHERE parent=?', parent).n);
  }
}
const unitOf = d => d.score_unit || 'points';
const list = l => l.can('DOORS') ? all('SELECT id,name,lock FROM doors WHERE enabled=1 ORDER BY name').filter(d => l.can(d.lock)) : [];
export default {
  name: 'Doors', version: '2.0', kind: 'service', sort: 12, descr: 'Outside programs, such as classic BBS door games, run on a real terminal.', web: 'client.js', views: ['door', 'doors'],
  rpc: { list, info(l, { id }) { const d = get('SELECT id,name,lock,enabled FROM doors WHERE id=?', String(id)); need(d?.enabled && l.can(d.lock), 'That door is closed.', 404); return { id: d.id, name: d.name }; } },
  config: { at_once: [0, 'Doors that may run at the same time', { max: 1000, hint: '0 means no limit.' }], minutes: [0, 'Longest visit to any door, in minutes', { max: 1440, hint: '0 leaves it to each door.' }], log: [true, 'Write each visit to the Console log'], cycles: [6000, 'Speed of DOS doors, in DOSBox cycles', { min: 500, max: 200000, hint: 'Higher is faster and uses more of the server. 6,000 is about a 386, which suits most doors.' }] },
  // For bounties: each door with a score file is a game of its own.
  scoreboards: () => all(`SELECT * FROM doors WHERE scores<>''`).map(d => ({ name: d.name, enabled: !!d.enabled, scores: () => ({ unit: unitOf(d), rows: scoresOf(d) }) })),
  init() { if (WIN) try { mkdirSync(keepIn(dataDir), { recursive: true }); } catch { /* said when a door is added */ } syncMenu(); },
  lists: { doors: { title: 'Doors', one: 'door', id: 'id', cols: ['id', 'name', 'runs', 'enabled'], menu: true, changed: () => syncMenu(),
    check(v, old) { const d = { runs: 'Linux', ...old, ...v }; need(String(d.command ?? '').trim(), 'Give the door a command: what starts it.'); need(!WIN || d.runs === 'DOS' || !d.enabled, 'On Windows, a door is a DOS program. Choose DOS, or leave this one off.'); if (d.runs === 'DOS') { need(String(d.cwd ?? '').trim(), 'A DOS door needs the folder its game is in.'); let ok = false; try { ok = statSync(folderOf(dataDir, d.cwd)).isDirectory(); } catch { /* not there */ } need(ok, WIN ? `There is no folder ${str(d.cwd, 200)}, or the board may not look into it. Put the game in a folder of its own in ${keepIn(dataDir)}.` : `There is no folder ${str(d.cwd, 200)} on the server. Copy the game there first.`); } },
    fields: [['id', 'Short name', 'text', 'Used in menus as door:name. A door that is on appears under Doors by itself.'], ['name', 'Title'], ['runs', 'Kind of program', WIN ? 'select:DOS,Linux' : 'select:Linux,DOS', WIN ? 'DOS runs in DOSBox-X. The control panel of Longline has a button that gets it, under Doors. Linux programs do not run on Windows.' : 'DOS runs in DOSBox-X, which has to be installed: sudo apt install dosbox-x'], ['command', 'Command', 'lines', 'Linux: runs in a shell as the board\'s user. DOS: DOS commands, one a line, run on drive C:, which is the folder below. {node} is the connection number. {dir} is where DOOR.SYS, DOOR32.SYS and DORINFO1.DEF are: drive D: in DOS, where they name COM1.'], ['cwd', 'Folder', 'text', 'Linux: where it runs. DOS: the game\'s folder, which becomes drive C:. ' + (WIN ? 'A game in the folder for doors, which the control panel opens, is dos\\ and its name, such as dos\\tw2002.' : 'Keep games in /var/lib/longline, where the board may write.')], ['charset', 'Character set', 'select:cp437,utf8', 'DOS doors are always cp437.'], ['lock', 'Key to open', 'lock', 'Key a member must hold. Blank means everyone with the DOORS key.'], ['minutes', 'Longest visit, in minutes', 'int'], ['scores', 'Score file', 'text', 'Optional. A file the door writes its scores in, such as SCORES.TXT in its folder. A line that names a member and has a number counts: the last number on the line. Then the door can have a bounty.'], ['score_unit', 'What a score is', 'text', 'Such as points, or net worth. Blank says points.'], ['enabled', 'On', 'bool']] } },
  async terminal(l, t, ui, id) { if (id) return runDoor(l, t, id); for (;;) { const ds = list(l); t.say(); t.rule('Doors'); if (!ds.length) { t.say('|07There are no doors open to you.'); return t.pause(); } ds.forEach((d, i) => t.say(`|14${ui.pad(i + 1, 3, true)} |15${safe(d.name)}`)); const d = ds[(await t.line('|03Door number, |14X|03 to leave: ')).trim() - 1]; if (!d) return; await runDoor(l, t, d.id); } },
};
