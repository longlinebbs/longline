// FidoNet, and the networks that work the way it does, such as fsxNet: shared forums and letters between boards, by way of a hub that this board connects to.
import { addr } from '../../lib/binkp.js';
import { setWire } from '../forums/service.js';
import { setPost } from '../mail/service.js';
import * as net from './service.js';

const ADDR = v => !v || addr(v) ? '' : 'An address looks like 1:229/426.', WORD = v => /^[\x21-\x7e]*$/.test(v) ? '' : 'Only plain letters, numbers and signs, without blanks.';
export default {
  name: 'FidoNet', version: '1.0', kind: 'service', sort: 9, off: true, descr: 'Shares forums with FidoNet, or with another network that works the same way, such as fsxNet. Members can also write letters to people on its other boards.', rpc: net.rpc,
  config: {
    name: ['FidoNet', 'Name of the network', { hint: 'Members see it on the forums that are shared.', check: v => v.trim() ? '' : 'Give it a name.' }],
    me: ['', 'Address of this board', { hint: 'What the network gave you, such as 1:229/426. If the hub asks for the network’s name with it, add that: 21:1/199@fsxnet.', check: ADDR }], hub: ['', 'Address of the hub', { hint: 'Such as 1:229/426.', check: ADDR }],
    host: ['', 'Where the hub is on the Internet', { hint: 'Such as hub.example.net.', check: v => !v || /^[a-z0-9.:-]+$/i.test(v) ? '' : 'Only the address, such as hub.example.net.' }], port: [24554, 'Port', { min: 1, max: 65535 }],
    pass: ['', 'Password for connecting', { type: 'secret', hint: 'The hub’s sysop calls it the session or BinkP password.', check: WORD }], packet: ['', 'Password in packets', { type: 'secret', hint: 'Up to 8 letters. Leave it blank unless the hub’s sysop gave you one.', check: v => v.length > 8 ? 'It can have 8 letters.' : WORD(v) }],
    fix: ['AreaFix', 'Name of the hub’s area manager', { hint: 'The program on the hub that you ask for forums. Most answer to AreaFix.', check: v => v.trim() ? '' : 'Give it a name.' }], fixpass: ['', 'Password for the area manager', { type: 'secret', check: WORD }],
    every: [2, 'Hours between exchanges', { min: 1, max: 168 }], older: ['%RESCAN {forum}', 'Command for older posts', { hint: 'What the area manager wants to hear for one forum. Its answer to %HELP says so. {forum} is where the name goes.', check: v => /\{forum\}/.test(v) && v.length <= 100 ? '' : 'It needs {forum} where the name of the forum goes.' }], tagline: ['', 'Line under every post that goes out', { hint: 'Up to 60 letters. Blank gives the name and address of the board.', check: v => v.length > 60 ? 'Keep it under 60 letters.' : '' }],
    names: ['', 'Names that members write under', { type: 'lines', hint: 'Some networks and forums want real names. One a line: username = the name to use. Everybody else writes under their username. Ask a member before you add them.', check: net.badNames }], listed: [false, 'Only members in that list can write there', {}],
    skip: ['', 'Leave out posts by', { type: 'lines', hint: 'One a line: a name, a name with its board such as Somebody@1:229/426, or a whole board such as @1:229/426.' }],
  },
  actions: [{ label: 'Exchange now', call: 'now' }, { label: 'Ask for the list of forums', call: 'list', hint: 'The hub answers with a letter to you, a few minutes later.' }, { label: 'Add forums', call: 'add', ask: 'Type the names they have on the network, with spaces between them.' }, { label: 'Get older posts', call: 'older', ask: 'Type the names of the forums, with spaces between them, or ALL.' }, { label: 'Write to the area manager', call: 'tell', ask: 'Type one command on each line, such as %HELP.', lines: true }],
  init(api) { net.setStore(api.store); net.begin(); setWire(net.wire); setPost(net.post); api.every(60000, net.due); }, changed: net.saved, state: net.about, todo: net.todo,
};
