// Offline mail, in the QWK format that offline readers know.
import { isGuest } from '../../lib/core.js';
import * as qwk from './service.js';
import { menu } from './screen.js';

export default {
  name: 'Offline mail', version: '1.0', kind: 'service', sort: 7, descr: 'Take what is new with you, read it without a connection, and send your replies later. For QWK readers such as MultiMail.', web: 'client.js', style: 'qwk.css', views: ['qwk'], rpc: qwk.rpc, terminal: menu, intake: { qwk: qwk.intake }, serve: { qwk: qwk.serve }, hourly: qwk.tidy,
  config: {
    id: ['', 'Short name of the board in packets', { hint: 'Up to 8 letters and numbers, such as LONGLINE. Blank makes one from the name of the board. Readers keep their packets under it, so choose once.', check: v => !v || /^[a-z0-9]{1,8}$/i.test(v) ? '' : 'Use up to 8 letters and numbers, without spaces.' }],
    city: ['', 'Where the board is', { hint: 'Shown by some readers. It can stay blank.' }], most: [2000, 'Most posts in one packet', { min: 50, max: 20000 }], replies: [200, 'Most replies in one packet', { min: 1, max: 2000 }],
  },
  init(api) { qwk.setStore(api.store); api.onRemoved(id => qwk.forget(id)); api.menuItem({ keys: 'OQ', label: 'Offline mail', descr: 'Take messages with you, and reply later', main: true }); }, vacant: l => isGuest(l.user),
};
