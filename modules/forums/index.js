// Forums: public discussion in threads.
import { hasKey } from '../../lib/core.js';
import { all } from '../../lib/db.js';
import * as forums from './service.js';
import { forumMenu, hear } from './screen.js';

const LOCK = 'Key a member must hold. Blank means everyone. Use | for either of two keys.';
export default { guest: ['list', 'threads', 'thread', 'scan', 'catchup'],
  name: 'Forums', version: '2.1', kind: 'service', sort: 3, descr: 'Public discussion, in threads, with new posts marked for each member.', web: 'client.js', views: ['forums', 'thread'], background: true, rpc: forums.rpc, terminal: forumMenu, hear,
  config: {
    per_page: [50, 'Posts on a page', { min: 10, max: 200 }], edit_minutes: [0, 'Minutes a member may change their own post', { max: 525600, hint: '0 means for as long as the thread is open.' }], rate: [12, 'Posts one member may make in five minutes', { min: 1, max: 1000 }], per_day: [300, 'Posts one member may make in a day', { min: 1, max: 100000 }], max_mb: [25, 'Largest attachment, in megabytes', { min: 1, max: 100000 }], also: ['', 'The sysop’s names on other boards', { type: 'lines', hint: 'One a line, such as Longline@VERT. When you write in a thread of another board without quoting anybody, your post is then addressed to the last other person in it, and not to yourself.' }],
  },
  lists: { forums: { title: 'Forums', one: 'forum', id: 'id', cols: ['grp', 'name', 'descr', 'read_lock', 'write_lock'], order: 'sort,grp,name', full: true, removing: forums.emptyForum, check: forums.checkForum, get fields() { return [['grp', 'Group'], ['name', 'Name'], ['descr', 'Description'], ['read_lock', 'Key to read', 'lock', LOCK], ['write_lock', 'Key to post', 'lock'], ['mod_lock', 'Key to moderate', 'lock'], ['sort', 'Order', 'int'], ['conf', 'Number on the message network', 'int', '0 keeps the forum on this board. With a number, new posts here go to every board on the network. See Message network under Modules.'], ['echo', 'Name on FidoNet', 'text', 'Such as FSX_GEN. Blank keeps the forum on this board. With a name, new posts here go to every board on that network. See FidoNet under Modules.'], ...forums.networks()]; } } },
  badge: forums.fresh, greet: l => { const n = forums.scan(l, true).length; return n ? `|10There are new posts in ${n} thread${n > 1 ? 's' : ''}.` : null; }, home: (l, n) => forums.scan(l, true).slice(0, n), search: (l, q) => forums.search(l, { q }), hits: rows => ({ title: 'Posts', rows: rows.map(p => ({ t: p.subject, by: `in ${p.name}, ${p.who}`, s: p.snip, open: p.thread })) }), tally: (l, u) => [forums.countBy(u.id), 'post'],
  waiting: { thread: forums.waiting, mention: forums.mentionWaiting },
  // For the weekly letter: the busiest threads since then.
  news: (u, since) => ({ title: 'In the forums', items: all(`SELECT t.id,t.subject,t.at,f.name,f.read_lock lock,(SELECT COUNT(*) FROM posts p WHERE p.thread=t.id AND p.at>? AND p.deleted=0) n FROM threads t JOIN forums f ON f.id=t.forum WHERE t.last_at>? ORDER BY n DESC, t.last_at DESC LIMIT 40`, since, since).filter(r => r.n && hasKey(u, r.lock)).slice(0, 8).map(r => [`\u201c${r.subject}\u201d in ${r.name}: ${r.at > since ? 'new' : `${r.n} new post${r.n > 1 ? 's' : ''}`}`, `thread/${r.id}`]) }),
  maxUpload: l => l.can('POST') ? forums.limitMb() : 0, attach: { post: forums.mayFetch, postdraft: (l, ref) => forums.ownDraft(l.user, ref) }, stats: () => [['Posts', forums.total()]],
  todo: l => l.can('OPERATOR') ? { title: 'Reported posts', rows: forums.reports().map(r => ({ text: `${r.author}: ${r.body.slice(0, 90)}`, sub: `${r.who} says: ${r.reason || 'no reason given'}`, href: `#/thread/${r.thread}`, acts: [['Dismiss', 'forums.dismiss', { id: r.id }]] })) } : null,
};
