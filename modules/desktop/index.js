// Longline Desktop: the board as an online service of the 1990s, in windows you can move about.
// This file keeps each member's friends and choices, and the sysop's keywords. Everything you see is in web/.
import { MOODS, linesOf } from '../../lib/core.js';
import * as notes from './notes.js';
import * as design from './design.js';
let api;
const moodOf = u => MOODS[linesOf(u.id).find(l => l.mood)?.mood] || '';
const MOST = 150; // friends one member may keep
const key = l => 'friends:' + l.user.id;
const listOf = l => api.store.get(key(l), []);
// What the member decided about each friend: the group they are in, and whether to be told when they come.
const about = l => listOf(l).map(f => ({ name: f.name, group: f.group || '', watch: !!f.watch })).sort((a, b) => a.name.localeCompare(b.name));
const names = l => listOf(l).map(f => f.name).sort((a, b) => a.localeCompare(b));
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

// The sysop writes one keyword a line: word=address, such as  rules=page/rules  or  club=https://example.org
const parse = v => v.split('\n').map(x => x.trim()).filter(Boolean).map(x => x.match(/^([^=]{1,40}?)\s*=\s*(\S{1,300})$/));
const keywords = () => parse(api.cfg('keywords')).filter(Boolean).map(([, word, to]) => [word.toLowerCase(), /^https?:\/\//i.test(to) ? to : '#/' + to.replace(/^#?\/?/, '')]);

function members(l) { api.need(!l.user.status || l.user.status !== 'guest', 'Create an account to keep a list of friends.', 403); }
function add(l, name) {
  members(l); const u = api.userByName(api.str(name, 40)); api.need(u && u.status === 'active', `There is no member called ${api.str(name, 40)}.`);
  api.need(u.id !== l.user.id, 'That is you.'); const all = listOf(l); if (all.some(f => f.id === u.id)) return names(l);
  api.need(all.length < MOST, `You can keep ${MOST} friends in the list. Take somebody off first.`); api.store.set(key(l), [...all, { id: u.id, name: u.name }]); return names(l);
}
function remove(l, name) { members(l); const n = api.str(name, 40); api.store.set(key(l), listOf(l).filter(f => !same(f.name, n))); return names(l); }

// What a member chose: how the desktop looks and sounds, the pictures on it, and keywords of their own. Each part is saved by itself,
// so a slip in one cannot spoil another. A part that was never chosen is null, and the browser shows what a new member sees.
const THEMES = ['auto', 'classic', 'classic95', 'online96', 'midnight', 'amber', 'green', 'platinum', 'neon', 'modern', 'contrast'], WALLS = ['theme', 'lines', 'dawn', 'snow', 'plain'], TEXT = [1, 1.15, 1.3], SIZES = ['small', 'medium', 'large'], SOUNDS = ['dial', 'welcome', 'mail', 'friends', 'message'];
const MANY = 120, WORDS = 60, one = (list, v, d) => list.includes(v) ? v : d;
const flag = (v, d) => typeof v === 'boolean' ? v : d;
function address(v) { const to = api.str(v, 300); api.need(to && !/\s/.test(to), 'A shortcut needs somewhere to go.'); return /^https?:\/\//i.test(to) ? to : '#/' + to.replace(/^#?\/?/, ''); }
const label = v => { const n = api.str(v, 40); api.need(n, 'Give it a name.'); return n; };
const PARTS = {
  look: v => ({ theme: one(['board', ...THEMES], v.theme, 'classic'), wall: one(['board', ...WALLS], v.wall, 'lines'), text: one(TEXT, v.text, 1), icons: one(SIZES, v.icons, 'medium'), still: flag(v.still, false), volume: Math.min(1, Math.max(0, Number.isFinite(v.volume) ? v.volume : .8)), quiet: SOUNDS.filter(s => Array.isArray(v.quiet) && v.quiet.includes(s)), welcome: flag(v.welcome, true), friends: flag(v.friends, true), popup: flag(v.popup, true), times: flag(v.times, true), hide: flag(v.hide, false), tones: one(['theme', 'usual'], v.tones, 'theme') }),
  front: v => { const ids = x => [...new Set((Array.isArray(x) ? x : []).map(y => api.str(y, 20)).filter(y => /^[a-z]+$/.test(y)))].slice(0, 20); return { order: ids(Object(v).order), hide: ids(Object(v).hide), shut: ids(Object(v).shut) }; },
  // A layout is places on the board and parts of a screen. Nothing that was written in a window comes along.
  layouts: v => {
    api.need(Array.isArray(v), 'Not a list of layouts.'); api.need(v.length <= 20, 'You can keep 20 layouts. Remove one first.'); const seen = new Set(), part = x => Math.min(1, Math.max(0, Number.isFinite(x) ? Math.round(x * 1e4) / 1e4 : 0));
    return v.map(l => { api.need(l && typeof l === 'object' && Array.isArray(l.wins), 'Not a layout.'); const name = label(l.name); api.need(!seen.has(name.toLowerCase()), `There is a layout called ${name} already.`); seen.add(name.toLowerCase()); api.need(l.wins.length <= 40, 'A layout holds 40 windows.');
      const wins = l.wins.map(x => ({ ...Object(x), to: address(x?.to) })).filter(x => x.to.startsWith('#/') && !/^#\/door\//.test(x.to)).map(x => ({ to: x.to, x: part(x.x), y: part(x.y), w: part(x.w), h: part(x.h), ...(x.max === true ? { max: true } : {}), ...(x.min === true ? { min: true } : {}), ...(x.top === true ? { top: true } : {}), ...(['left', 'right'].includes(x.snap) ? { snap: x.snap } : {}), ...(['left', 'right'].includes(x.dock) ? { dock: x.dock } : {}) })); api.need(wins.length, 'There is nothing in that layout.'); return { name, wins }; });
  },
  board: v => v === true, // whether they want the look that the sysop gave the board
  steps: v => ({ done: Array.isArray(Object(v).done) && v.done.includes('chat') ? ['chat'] : [], hide: Object(v).hide === true }),
  muted: v => { api.need(Array.isArray(v), 'Not a list of names.'); api.need(v.length <= 200, 'You can mute 200 people.'); return [...new Map(v.map(n => [label(n).toLowerCase(), label(n)])).values()]; },
  icons: v => { api.need(Array.isArray(v), 'Not a list of shortcuts.'); let n = 0; const item = (x, deep) => { api.need(x && typeof x === 'object', 'Not a shortcut.'); api.need(++n <= MANY, `The desktop holds ${MANY} shortcuts. Remove one first.`); if (!deep && Array.isArray(x.in)) return { name: label(x.name), in: x.in.map(y => item(y, true)) }; return { name: label(x.name), to: address(x.to), ...(x.bar === true ? { bar: true } : {}) }; }; return v.map(x => item(x, false)); },
  words: v => { api.need(Array.isArray(v), 'Not a list of keywords.'); api.need(v.length <= WORDS, `You can keep ${WORDS} keywords. Remove one first.`); const seen = new Set(); return v.map(x => { api.need(Array.isArray(x), 'Not a keyword.'); const w = label(x[0]).toLowerCase(); api.need(!seen.has(w), `You have the keyword ${w} already.`); seen.add(w); return [w, address(x[1])]; }); },
};
const mineOf = l => l.user.status === 'guest' ? null : api.store.get('mine:' + l.user.id, null);
function save(l, { part, value }) {
  api.need(l.user.status !== 'guest', 'Create an account to keep this.', 403); api.need(Object.hasOwn(PARTS, part), 'There is nothing of that name to keep.');
  const v = value === null ? null : PARTS[part](part === 'look' ? Object(value) : value); api.store.set('mine:' + l.user.id, { ...mineOf(l), v: 1, [part]: v }); return v;
}

function friend(l, a) {
  members(l); const n = api.str(a.name, 40), all = listOf(l), f = all.find(x => same(x.name, n)); api.need(f, `${n} is not in your list.`);
  if ('group' in a) { const g = api.str(a.group, 24), had = all.find(x => x.group && same(x.group, g)); api.need(!g || had || new Set(all.map(x => x.group).filter(Boolean)).size < 20, 'You can have 20 groups.'); if (g) f.group = had?.group || g; else delete f.group; }
  if ('watch' in a) { if (a.watch === true) f.watch = true; else delete f.watch; } api.store.set(key(l), all); return about(l);
}
// Gives a group another name. With no name, the people in it go back to the main list.
function regroup(l, { from, to }) { members(l); const was = api.str(from, 24), g = api.str(to, 24), all = listOf(l); api.need(was, 'Which group?'); for (const f of all) if (f.group && same(f.group, was)) { if (g) f.group = g; else delete f.group; } api.store.set(key(l), all); return about(l); }

// Telnet and SSH members have no windows, but the list of friends is theirs too.
async function terminal(line, term, ui) {
  if (line.user.status === 'guest') { term.say('|07The desktop is for a web browser. Open the board in one to see it.'); return term.pause(); }
  for (;;) {
    term.say(); term.rule('Friends'); const all = names(line);
    if (!all.length) term.say('|07Nobody yet. Add the people you look for when you call.');
    await term.page(all.map(n => { const u = api.userByName(n), here = u && api.isOnline(u.id) && !u.settings?.hidden; return `${here ? '|10*' : '|08 '} ${here ? '|15' : '|07'}${ui.pad(ui.safe(n), 26)}${here ? moodOf(u) ? '|14' + moodOf(u) : '|10online' : '|08offline'}`; }));
    term.say('|08The windows themselves need a web browser.');
    const k = await term.pick('|03[|14A|03]dd  [|14R|03]emove  e[|14X|03]it: ', ['A', 'R', 'X']); if (k === 'X') return;
    const n = await term.line(k === 'A' ? '|03Add whom: ' : '|03Remove whom: ', { max: 40 }); if (!n.trim()) continue;
    try { k === 'A' ? add(line, n) : remove(line, n); } catch (e) { if (!e.code) throw e; term.say('|12' + ui.safe(e.message)); }
  }
}

const first = l => l.user.status === 'guest' ? null : design.steps(l, mineOf(l), listOf(l).length);

export default {
  api: 3, name: 'Desktop', version: '2.9.1', kind: 'service', sort: 0.5, guest: ['open', 'look'],
  descr: 'The board in windows, like an online service of the 1990s, with friends, instant messages and keywords.',
  web: 'client.js', style: 'desktop.css', views: ['desktop'], background: true, terminal,
  config: {
    dial: [true, 'Show the dial-up screen when the desktop opens', { hint: 'Members can skip it, or turn it off for themselves.' }],
    front: [true, 'Offer the desktop on the main menu page'],
    keywords: ['', 'Keywords of your own', { type: 'lines', hint: 'One a line: word=address. An address is what follows #/ in the browser, such as rules=page/rules, or a whole https address. Every menu item is a keyword already.', check: v => parse(v).some(m => !m) ? 'Write each keyword as word=address, on a line of its own.' : '' }],
  },
  page: ['#/desktop/design', 'Design the desktop: its name, look, first shortcuts and the call'], serve: { dpic: design.serve },
  init(a) {
    api = a; design.init(a, { parts: { address, label, icons: PARTS.icons }, THEMES: THEMES.filter(t => t !== 'auto'), WALLS }); api.menuItem({ keys: 'KDY', label: 'Desktop', descr: 'The board in windows', main: true });
    api.onRemoved(id => { for (const [k, v] of api.store.list('friends:')) if (v.some(f => f.id === id)) api.store.set(k, v.filter(f => f.id !== id)); });
    api.personal('friends:', 'mine:');
  },
  home: () => api.cfg('front') ? {} : null,
  rpc: {
    open: l => { l.at('Desktop'); return { friends: l.user.status === 'guest' ? [] : names(l), about: l.user.status === 'guest' ? [] : about(l), keywords: keywords(), dial: api.cfg('dial'), mine: mineOf(l), ...design.forMember(l, mineOf(l)), first: first(l) }; },
    look: l => ({ ...design.forMember(l, mineOf(l)), first: first(l) }), 'design.save': design.save, 'design.reset': design.reset, 'design.pic': design.picture, 'design.preview': design.preview,
    add: (l, { name }) => add(l, name), remove: (l, { name }) => remove(l, name), friend, regroup, save, notes: notes.list, 'note.save': notes.save, 'note.drop': notes.drop,
  },
};
