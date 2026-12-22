// Longline Desktop: the board as an online service of the 1990s, in windows you can move about.
// This file keeps each member's friends and the sysop's keywords. Everything you see is in web/.
let api;
const MOST = 150; // friends one member may keep
const key = l => 'friends:' + l.user.id;
const listOf = l => api.store.get(key(l), []);
const names = l => listOf(l).map(f => f.name).sort((a, b) => a.localeCompare(b));
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

// The sysop writes one keyword a line: word=address, such as  rules=page/rules  or  club=https://example.org
const parse = v => v.split('\n').map(x => x.trim()).filter(Boolean).map(x => x.match(/^([^=]{1,40}?)\s*=\s*(\S{1,300})$/));
const keywords = () => parse(api.cfg('keywords')).filter(Boolean).map(([, word, to]) => [word.toLowerCase(), /^https?:\/\//i.test(to) ? to : '#/' + to.replace(/^#?\/?/, '')]);

function members(l) { api.need(!l.user.status || l.user.status !== 'guest', 'Open an account to keep a list of friends.', 403); }
function add(l, name) {
  members(l); const u = api.userByName(api.str(name, 40)); api.need(u && u.status === 'active', `There is no member called ${api.str(name, 40)}.`);
  api.need(u.id !== l.user.id, 'That is you.'); const all = listOf(l); if (all.some(f => f.id === u.id)) return names(l);
  api.need(all.length < MOST, `You can keep ${MOST} friends in the list. Take somebody off first.`); api.store.set(key(l), [...all, { id: u.id, name: u.name }]); return names(l);
}
function remove(l, name) { members(l); const n = api.str(name, 40); api.store.set(key(l), listOf(l).filter(f => !same(f.name, n))); return names(l); }

// Telnet and SSH members have no windows, but the list of friends is theirs too.
async function terminal(line, term, ui) {
  if (line.user.status === 'guest') { term.say('|07The desktop is for a web browser. Open the board in one to see it.'); return term.pause(); }
  for (;;) {
    term.say(); term.rule('Friends'); const all = names(line);
    if (!all.length) term.say('|07Nobody yet. Add the people you look for when you call.');
    await term.page(all.map(n => { const u = api.userByName(n), here = u && api.isOnline(u.id) && !u.settings?.hidden; return `${here ? '|10*' : '|08 '} ${here ? '|15' : '|07'}${ui.pad(ui.safe(n), 26)}${here ? '|10online' : '|08offline'}`; }));
    term.say('|08The windows themselves need a web browser.');
    const k = await term.pick('|03[|14A|03]dd  [|14R|03]emove  e[|14X|03]it: ', ['A', 'R', 'X']); if (k === 'X') return;
    const n = await term.line(k === 'A' ? '|03Add whom: ' : '|03Remove whom: ', { max: 40 }); if (!n.trim()) continue;
    try { k === 'A' ? add(line, n) : remove(line, n); } catch (e) { if (!e.code) throw e; term.say('|12' + ui.safe(e.message)); }
  }
}

export default {
  api: 3, name: 'Desktop', version: '1.3', kind: 'service', sort: 0.5, guest: ['open'],
  descr: 'The board in windows, like an online service of the 1990s, with friends, instant messages and keywords.',
  web: 'client.js', style: 'desktop.css', views: ['desktop'], background: true, terminal,
  config: {
    dial: [true, 'Show the dial-up screen when the desktop opens', { hint: 'Members can skip it, or turn it off for themselves.' }],
    front: [true, 'Offer the desktop on the main menu page'],
    keywords: ['', 'Keywords of your own', { type: 'lines', hint: 'One a line: word=address. An address is what follows #/ in the browser, such as rules=page/rules, or a whole https address. Every menu item is a keyword already.', check: v => parse(v).some(m => !m) ? 'Write each keyword as word=address, on a line of its own.' : '' }],
  },
  init(a) {
    api = a; api.menuItem({ keys: 'KDY', label: 'Desktop', descr: 'The board in windows', main: true });
    api.onRemoved(id => { for (const [k, v] of api.store.list('friends:')) if (v.some(f => f.id === id)) api.store.set(k, v.filter(f => f.id !== id)); });
    api.personal('friends:');
  },
  home: () => api.cfg('front') ? {} : null,
  rpc: {
    open: l => { l.at('Desktop'); return { friends: l.user.status === 'guest' ? [] : names(l), keywords: keywords(), dial: api.cfg('dial') }; },
    add: (l, { name }) => add(l, name), remove: (l, { name }) => remove(l, name),
  },
};
