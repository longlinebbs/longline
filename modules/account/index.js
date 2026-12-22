// Your account. Members need this one, so it cannot be turned off.
import { complaints, mydata, rpc } from './service.js';
import { account, email } from './screen.js';
import { userByName } from '../../lib/core.js';

export default { guest: ['get'],
  name: 'Your account', version: '2.0', kind: 'service', required: true, sort: 10, descr: 'Class, credits, password and settings for each member.', web: 'client.js', views: ['account'], rpc, terminal: account, mydata, email,
  slash: async (l, s, t) => { const m = s.match(/^\/report\s+(.+)$/i); if (!m) return false; const ws = m[1].split(' '); for (let n = Math.min(4, ws.length - 1); n > 0; n--) if (userByName(ws.slice(0, n).join(' '))) { rpc.report(l, { name: ws.slice(0, n).join(' '), reason: ws.slice(n).join(' ') }); t.say('|10Thank you. The operators have been told.'); return true; } t.say('|07Type /report, the username, and what is wrong.'); return true; },
  todo: l => l.can('OPERATOR') ? { title: 'Reported members', rows: complaints().map(r => ({ text: `${r.about_name}: ${r.reason}`, sub: `from ${r.who}${r.quote ? `. In ${r.place}: ${r.quote}` : ''}`, href: '#/registry/' + encodeURIComponent(r.about_name), acts: [['Dismiss', 'account.dismiss', { id: r.id }], ['Suspend', 'account.suspend', { name: r.about_name }, 'danger', `Suspend ${r.about_name}?`, 'They are disconnected at once and cannot sign in until the sysop lets them back.']] })) } : null,
  config: { theme: ['auto', 'Colours for members who have not chosen', { options: [['auto', 'Match their device'], ['light', 'Light'], ['dark', 'Dark']] }], signature: [400, 'Longest signature, in letters', { max: 2000 }], totp: [true, 'Offer two-step sign-in', { hint: 'Members who already use it keep it.' }] },
};
