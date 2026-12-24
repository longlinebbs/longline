// E-mail and notices: lost passwords, and a word to members who are away when somebody writes to them.
import * as n from './service.js';
import { isAddress } from '../../lib/smtp.js';

export default {
  name: 'E-mail and notices', version: '1.0', kind: 'service', sort: 11, descr: 'Lets members choose a new password by e-mail, and tells them about replies and mail while they are away.', web: 'client.js', background: true, rpc: n.rpc,
  init: api => { n.init(api); api.every(60000, n.tick); },
  config: {
    server: ['', 'Mail service, as name:port', { hint: 'Such as smtp.gmail.com:587. Blank means the board sends no e-mail.', check: v => !v || n.splitServer(v) ? '' : 'Write the mail service as name:port, such as smtp.gmail.com:587.' }],
    user: ['', 'Username at the mail service', { hint: 'Most often the whole address. Blank if it needs none.' }],
    pass: ['', 'Password at the mail service', { type: 'secret', hint: 'Gmail wants an app password, which you make in your Google account. It is kept on the server and never shown again.' }],
    from: ['', 'Address the letters come from', { hint: 'Blank uses the username above. Members see it, so choose one you do not mind showing.', check: v => !v || isAddress(v) ? '' : 'Type a whole address, such as bbs@example.com.' }],
    tls: ['yes', 'Encryption', { options: [['yes', 'Always'], ['no', 'Not needed, the mail server is on my own network']] }],
    shared: [false, 'Let several accounts use the same e-mail address', { hint: 'While this is off, an address that one account has confirmed cannot be used for another. Accounts that share one already keep it.' }],
    per_day: [200, 'Most e-mails in a day', { min: 1, max: 100000, hint: 'Keep it under what your mail service allows. The last quarter is kept for passwords.' }],
    digest: [true, 'E-mail members who are away when somebody replies or writes to them', { hint: 'One letter, then none until they have visited again. Each member can turn it off.' }],
    wait: [10, 'Minutes to wait before that letter', { min: 1, max: 10080 }],
    weekly: [true, 'Offer members a weekly letter of what is new', { hint: 'New threads, files, videos, music, polls and bounties, on Monday mornings. Each member turns it on for themselves, under Your account.' }],
    push: [true, 'Let members turn on notices on their phones and computers', { hint: 'Works without a mail service. It needs HTTPS.' }],
  },
  actions: [{ label: 'Send a test e-mail', call: 'notices.test', ask: 'Send it to this address', hint: 'Save your settings first.' }],
  mailReady: n.mailReady, resetReady: n.resetReady, forgot: n.forgot, reset: n.reset, noMore: n.stop, joined: n.joined, checkJoin: n.checkJoin, checkup: n.checkup, alert: n.alert, mine: n.mine, address: n.address, confirm: n.confirm, code: n.code, hourly: n.hourly,
  hear: { letter: d => d.state === 'sent' ? '|08*** The code was sent. It can take a few minutes to arrive. Look in the spam folder too.' : d.state === 'again' ? '|14*** The code could not be sent just now. The board tries again by itself in a few minutes.' : '|12*** The code could not be sent. Check the address, or tell the sysop.' },
  stats: () => { const c = n.counts(); return [['E-mails today', c.sent]]; },
};
