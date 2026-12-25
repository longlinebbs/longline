// Co-sysop: lets an AI assistant, such as Claude, help run the board. It comes in through one address, /mcp, using the Model
// Context Protocol. The sysop lets it in, and says for each kind of work whether it may do it by itself, has to ask, or may not.
// tools.js is what it can see and do, desk.js is what it has asked and done, door.js is the way in.
import * as desk from './desk.js';
import * as door from './door.js';
import { quiet } from './seat.js';

const HOW = [['ask', 'Ask me first'], ['yes', 'By itself'], ['no', 'Not at all']], how = (label, hint) => ['ask', label, { options: HOW, hint }];
export default {
  off: true, lock: 'SYSOP', // it starts turned off, and nobody but the sysop sees it
  name: 'Co-sysop', version: '1.3.0', kind: 'service', sort: 12, descr: 'Lets Claude, or another AI assistant, help you run the board. You decide what it may do by itself.', web: 'client.js', views: ['cosysop'], page: ['#/cosysop', 'Connect it, answer what it asks, and see what it has done'], rpc: desk.rpc,
  config: {
    approve: how('Approve what is waiting, and close reports', 'New members, files, videos and music that wait for an answer, and reports from members.'),
    moderate: how('Lock, pin and move threads, and tidy up file, video and song descriptions', 'For a song also the artist, the album and the lyrics.'),
    remove: how('Remove posts, files, videos and songs', 'Also what members said in comments, events and polls, if it may touch those at all. What it removes is gone for good.'),
    people: how('Suspend and disconnect members, and block addresses', 'It can never do this to you or to an operator.'),
    write: how('Write in the forums, and announce things to everyone online', 'Everything it writes is under its own username.'),
    paper: how('Write in The Longline Daily', 'Articles, news with its sources, and comics. They say that the board’s AI assistant made them. It can change or take out its own, and nobody else’s. Which subjects it may write about is under The Longline Daily.'),
    events: how('Put events on the calendar, and make polls', 'It can also change them, call them off and close them, whoever made them. It never sees what members keep for themselves.'),
    comments: how('Comment on songs and videos, and correct its own posts'),
    chat: how('Talk in chat', 'It has to come into a public channel to read it, and everybody there sees it, marked as an AI. Set to “Ask me first”, it reads freely and asks before each line.'),
    letters: how('Write mail to members'),
    pages: how('Change the bulletin and the other information pages'),
    settings: how('Change settings, and turn modules on and off', 'Some it can never touch: its own, e-mail, doors, and anything about keys, classes or passwords.'),
    notes: ['', 'Notes for the assistant', { type: 'lines', hint: 'Jobs to keep doing and how you like things, such as: Describe each new upload in two or three plain sentences. It reads these each time it starts. Members never see them.' }],
    play: [true, 'Let it play Drop Four and Far Ports', { hint: 'It plays by the same rules as everybody, and is in no ranking. Far Ports has to be 1.3.2 or newer.' }],
    locked: [false, 'Let it read forums and libraries that need a key', { hint: 'Such as Operators. It can always read what an ordinary member can.' }],
    an_hour: [60, 'Most things it may do in an hour', { min: 1, max: 1000, hint: 'Reading does not count.' }],
    hosts: ['claude.ai\nclaude.com\nlocalhost', 'Where an assistant may connect from', { type: 'lines', hint: 'One a line. localhost is a program on your own computer, such as Claude Code. Another assistant needs its own address here, such as chatgpt.com.', check: v => v.split('\n').every(x => !x.trim() || /^(localhost|([a-z0-9-]+\.)+[a-z]{2,})$/i.test(x.trim())) ? '' : 'Write each one as a plain name, such as claude.ai.' }],
  },
  init(a) { desk.init(a); door.init(a); a.every(30000, () => quiet()); }, changed: () => quiet(), uid: desk.uid, answers: door.answers, http: door.http, note: desk.note, checkup: desk.checkup,
  badge: l => l.can('SYSOP') ? desk.waiting().length : 0, waiting: { cosysop: (uid, id) => desk.stillWaiting(id) }, hourly: desk.tidy,
  todo: l => l.can('SYSOP') ? { title: 'The co-sysop asks', rows: desk.waiting().map(r => ({ text: r.text, sub: r.why, href: '#/cosysop', acts: [['Allow', 'cosysop.yes', { id: r.id }, 'primary'], ['No', 'cosysop.no', { id: r.id }]] })) } : null,
};
