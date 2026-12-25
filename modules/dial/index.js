// Other boards: a list the sysop keeps, and a line out to each of them.
import * as dial from './service.js';
import { cell, num, oops, pad, roomy } from '../../lib/term/ui.js';

let api; const LOCK = 'Key a member must hold. Blank means everyone.';
// It goes on the menu when there is a board to visit, and not before.
const onMenu = () => { if (dial.total()) api.menuItem({ keys: 'BTZ', label: 'Other boards', descr: 'Visit other bulletin boards from here', main: true }); };
export default {
  name: 'Other boards', version: '1.1', kind: 'service', sort: 14, descr: 'Visit other bulletin boards by Telnet, from a list that the sysop keeps.', web: 'client.js', views: ['dial'], rpc: dial.rpc,
  config: { minutes: [60, 'Longest visit, in minutes', { max: 1440, hint: '0 means no limit.' }], at_once: [10, 'Visits at the same time', { max: 500, hint: '0 means no limit.' }], log: [true, 'Write each visit to the Console log', { hint: 'Who went where. What they do there is never kept.' }], near: [false, 'Allow boards on this server and on your own network', { hint: 'Leave this off on a public server. It keeps members away from what else runs there.' }] },
  lists: { boards: { title: 'Other boards', one: 'board', id: 'id', cols: ['name', 'host', 'port', 'visits', 'enabled'], order: 'sort, name COLLATE NOCASE', menu: true, check: dial.check, changed: onMenu, fields: [['name', 'Name'], ['host', 'Address', 'text', 'Such as bbs.example.org'], ['port', 'Port', 'int', 'Most boards use 23.'], ['descr', 'Description'], ['charset', 'Character set', 'select:cp437,utf8', 'Nearly every board uses cp437, the letters of DOS.'], ['lock', 'Key to visit', 'lock', LOCK], ['sort', 'Order', 'int'], ['enabled', 'On the list', 'bool']] } },
  init(a) { api = a; onMenu(); }, vacant: l => !dial.any(l), stats: () => [['Other boards', dial.total()]],
  async terminal(l, t, ui, arg) {
    if (arg?.open) return dial.visit(l, t, arg.open);
    for (;;) {
      const d = dial.list(l); t.say(); t.rule('Other boards'); if (!d.length) { t.say('|07There are no other boards on the list yet.'); return t.pause(); }
      await t.page(d.flatMap((b, i) => [`|14${pad(i + 1, 3, true)} |15${cell(b.name, 30)} |08${cell(`${b.host}${b.port === 23 ? '' : ':' + b.port}`, roomy(t, 40))}`, ...(b.descr ? [`    |07${cell(b.descr, roomy(t, 72))}`] : []), ...(b.down ? ['    |12It did not answer the last time.'] : [])])); t.say();
      const s = (await t.line('|03Number to visit, |14X|03 to leave: ')).trim(); if (!s || /^x$/i.test(s)) return; const b = d[num(s) - 1]; if (!b) continue; try { await dial.visit(l, t, b.id); } catch (e) { oops(t, e); }
    }
  },
};
