// Chat: live channels, whispers, pages and actions.
import * as chat from './service.js';
import { hear, screen, slash } from './screen.js';

const LOCK = 'Key a member must hold. Blank means everyone. Use | for either of two keys.';
export default {
  name: 'Chat', version: '2.0', kind: 'service', sort: 1, descr: 'Talk with whoever is here, in public channels or ones members open.', web: 'client.js', views: ['chat'], background: true, rpc: chat.rpc, terminal: screen, hear, slash, waiting: { chat: () => true }, // a mention waits until they come back
  config: {
    first: ['Main', 'Channel members start in', { check: v => /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,23}$/u.test(v) ? '' : 'A channel name uses letters, numbers, spaces and dashes.' }],
    past: [false, 'Show people what was said before they came in', { hint: 'When this is off, chat starts empty for everyone who comes in, and what was said is erased soon after they have all gone.' }],
    history: [200, 'Messages kept in each channel', { min: 10, max: 5000 }], own: [true, 'Let members open their own channels', { hint: 'They also need the CHANNEL key.' }], whispers: [true, 'Let members whisper to each other'], pages: [6, 'Quick messages one member may send in a minute', { min: 1, max: 60 }],
    actions: ['wave=waves at|waves\nbow=bows to|takes a bow\ngrin=grins at|grins\nlaugh=laughs with|laughs out loud\nshrug=shrugs at|shrugs\nhighfive=high-fives|looks around for a high five\ncoffee=pours a coffee for|pours a fresh coffee\ndance=dances with|dances around the room\npoke=pokes|pokes the air\ncheer=cheers for|cheers', 'Actions', { type: 'lines', hint: 'One a line: verb=with a target|alone. Members type /wave or /wave Ann.' }],
  },
  lists: { channels: { title: 'Channels', one: 'channel', id: 'id', cols: ['name', 'topic', 'lock'], order: 'sort,name', changed: chat.loadChannels, fields: [['name', 'Name'], ['topic', 'Topic'], ['lock', 'Key to enter', 'lock', LOCK], ['mod_lock', 'Key to moderate', 'lock'], ['sort', 'Order', 'int']] } },
  init() { chat.loadChannels(); chat.trim(); }, changed: chat.trim, hourly: chat.trim, present: chat.present,
};
