// File libraries: upload, approve, describe and download.
import { hasKey } from '../../lib/core.js';
import { all } from '../../lib/db.js';
import * as libs from './service.js';
import { libMenu } from './screen.js';

const LOCK = 'Key a member must hold. Blank means everyone. Use | for either of two keys.';
export default { guest: ['list', 'files', 'versions'],
  name: 'File libraries', version: '2.3', kind: 'service', sort: 6, descr: 'Files to take and leave, with approval, rewards and costs.', web: 'client.js', views: ['libs', 'lib'], rpc: libs.rpc, terminal: libMenu,
  config: { max_mb: [250, 'Largest file, in megabytes', { min: 1, max: 100000 }], new_days: [14, 'Days a file counts as new on the main menu page', { min: 1, max: 365 }], link_minutes: [10, 'Minutes a download link for terminal members keeps working', { min: 1, max: 1440 }], zmodem: [true, 'Members on Telnet and SSH can send and get files with ZMODEM'] },
  lists: { libs: { title: 'File libraries', one: 'library', id: 'id', cols: ['name', 'descr', 'read_lock', 'write_lock'], order: 'sort,name', full: true, removing: libs.emptyLib, fields: [['name', 'Name'], ['descr', 'Description'], ['read_lock', 'Key to browse', 'lock', LOCK], ['write_lock', 'Key to upload', 'lock'], ['mod_lock', 'Key to moderate', 'lock'], ['approve', 'Hold uploads for approval', 'bool'], ['reward', 'Credits for an upload', 'int'], ['sort', 'Order', 'int']] } },
  home: libs.recent, news: (u, since) => ({ title: 'New files', items: all('SELECT f.name,f.lib,b.name lname,b.read_lock lock FROM files f JOIN libs b ON b.id=f.lib WHERE f.approved=1 AND NOT EXISTS (SELECT 1 FROM files n WHERE n.replaces=f.id AND n.approved=1) AND f.at>? ORDER BY f.at DESC LIMIT 40', since).filter(r => hasKey(u, r.lock)).slice(0, 8).map(r => [`${r.name}, in ${r.lname}`, `lib/${r.lib}`]) }), search: (l, q) => libs.search(l, { q }), hits: rows => ({ title: 'Files', rows: rows.map(f => ({ t: f.name, by: `in ${f.where}`, open: { lib: f.lib, id: f.id } })) }), tally: (l, u) => [libs.countBy(u.id), 'file'], maxUpload: l => l.can('UPLOAD') ? libs.limitMb() : 0, serve: { file: libs.openFile }, dl: libs.followLink, stats: () => [['Files', libs.total()]],
  todo: l => ({ title: 'Files to approve', rows: libs.waiting(l).map(f => ({ text: f.name, sub: `${f.b.name}, from ${f.who}`, size: f.size, href: `/file/${f.id}`, acts: [['Approve', 'libs.approve', { id: f.id }, 'primary'], ['Remove', 'libs.remove', { id: f.id }, 'danger', `Remove ${f.name}?`, 'The file is deleted for good.']] })) }),
};
