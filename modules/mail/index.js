// Private mail, with attachments and an Internet gateway.
import * as mail from './service.js';
import { listenSmtp } from './gate.js';
import { hear, mailMenu } from './screen.js';

export default {
  name: 'Mail', version: '2.1', kind: 'service', sort: 2, descr: 'Private messages between members, with files, and Internet mail if you set a domain.', web: 'client.js', views: ['mail'], background: true, rpc: mail.rpc, terminal: mailMenu, hear,
  config: {
    max_mb: [25, 'Largest attachment, in megabytes', { min: 1, max: 100000 }], most: [25, 'Most people one message may go to', { min: 1, max: 1000, hint: 'The sysop can always write to everyone.' }], per_day: [200, 'Letters one member may send in a day', { min: 1, max: 100000, hint: 'A letter to three people counts as three.' }], trash_days: [30, 'Empty the trash of letters this many days old', { max: 3650, hint: 'Counted from the day they were deleted. 0 means there is no trash, and a deleted letter is gone at once.' }], keep_days: [0, 'Delete mail this many days after it is read', { max: 3650, hint: '0 keeps it until people delete it themselves.' }],
    domain: ['', 'Internet mail domain', { hint: 'Such as bbs.example.org. Blank means no Internet mail. See docs/INSTALL.md.', check: v => !v || /^[a-z0-9.-]+$/i.test(v) ? '' : 'That does not look like a domain.' }], relay: ['127.0.0.1:25', 'Mail server that sends outgoing Internet mail', { check: v => /^[^\s:]+(:\d+)?$/.test(v) ? '' : 'Write the mail server as host:port.' }],
  },
  badge: l => mail.unread(l.user.id), greet: l => { const n = mail.unread(l.user.id); return n ? `|14You have ${n} new message${n > 1 ? 's' : ''}.` : null; },
  maxUpload: l => l.can('MAIL') ? mail.limitMb() : 0, attach: { mail: (l, ref) => mail.mayFetch(l.user, ref), draft: (l, ref) => mail.ownDraft(l.user, ref) }, hourly: mail.tidy, waiting: { mail: mail.waiting }, listenSmtp, stats: () => [['Mail', mail.total()]],
};
