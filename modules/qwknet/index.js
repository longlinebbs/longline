// Message network: forums shared with other boards, by QWK packets. DOVE-Net works this way.
import { setWire } from '../forums/service.js';
import * as net from './service.js';

const ID = v => !v || /^[a-z][a-z0-9]{1,7}$/i.test(v) && !/^(sysop|netmail|sbbs)$/i.test(v) ? '' : 'Use 2 to 8 letters and numbers, starting with a letter.';
export default {
  name: 'Message network', version: '1.0', kind: 'service', sort: 8, off: true, descr: 'Shares forums with other boards, such as those on DOVE-Net. New posts go to a hub a few times a day, and what other boards wrote comes back.', rpc: net.rpc,
  config: {
    name: ['DOVE-Net', 'Name of the network', { hint: 'Members see it on the forums that are shared.', check: v => v.trim() ? '' : 'Give it a name.' }],
    host: ['dove.synchro.net', 'Address of the hub', { check: v => !v || /^[a-z0-9.:-]+$/i.test(v) ? '' : 'Only the address, such as dove.synchro.net.' }], port: [21, 'Port', { min: 1, max: 65535 }],
    hub: ['VERT', 'Short name of the hub', { check: ID }], id: ['', 'Short name of this board', { hint: 'The username of your board’s own account on the hub. Blank uses the one from Offline mail.', check: ID }],
    pass: ['', 'Password of that account', { type: 'secret', hint: 'Use one that you use nowhere else. Not every hub can encrypt it.' }],
    secure: ['try', 'Encryption', { options: [['try', 'When the hub offers it'], ['must', 'Always, or do not connect'], ['no', 'Never']] }],
    every: [6, 'Hours between exchanges', { min: 1, max: 168, hint: 'DOVE-Net suggests four times a day.' }], older: [200, 'Older messages to begin with, for each new forum', { min: 0, max: 5000, hint: 'They do not count as new posts for anybody.' }],
    tagline: ['', 'Line under every post that goes out', { hint: 'Up to 70 letters. Blank gives the name and address of the board.', check: v => v.length > 70 ? 'Keep it under 70 letters.' : '' }], skip: ['', 'Leave out posts by', { type: 'lines', hint: 'One a line: a name, a name with its board such as Somebody@BOARD, or a whole board such as @BOARD.' }],
    synchronet: [true, 'The hub runs Synchronet', { hint: 'As the hub of DOVE-Net does. Turn this off for another program, and choose your forums on the hub yourself.' }],
  },
  actions: [{ label: 'Exchange now', call: 'now', hint: 'Add your forums first: one to begin with is best.' }, { label: 'Add DOVE-Net forums', call: 'dove', ask: 'Which? Numbers such as 2001 2002, or ALL. 2001 is General' }],
  init(api) { net.setStore(api.store); setWire(net.wire); api.every(60000, net.due); }, changed: net.saved, state: net.about, todo: net.todo,
};
