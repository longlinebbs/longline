// {{Title}}. This file joins the game to the board. The rules are in game.js.
import { randomInt } from 'node:crypto';
import { FACES, No, ROUNDS, game, upgrade } from './game.js';
import { hub } from './hub.js';
import { terminal } from './terminal.js';

let api, g;

const today = () => new Date().toDateString();
const player = line => line.user.id;
const robot = () => api.assistant?.() ?? null; // the AI assistant of the sysop, if there is one, is in no ranking and wins no prizes

// Members can ask not to be listed. Their name is in no table and in no news then.
function listed(user) {
  let s = user?.settings;
  if (typeof s === 'string') try { s = JSON.parse(s); } catch { s = {}; }
  return !!user && !s?.unlisted;
}
const nameOf = id => names.get(id) || '';
const names = new Map();

// Turns a move that is not allowed into words for the player. Any other error is a mistake in the code, and goes into the board's log.
const move = fn => line => {
  try { return fn(line); } catch (e) { if (e instanceof No) api.need(false, e.message); throw e; }
};

function table() {
  return g.all()
    .map(p => ({ ...p, name: nameOf(p.id) }))
    .filter(p => p.name && p.id !== robot() && listed(api.userByName(p.name)))
    .sort((a, b) => b.total - a.total || b.best - a.best)
    .slice(0, 10)
    .map(({ name, best, total }) => ({ name, best, total }));
}

// The names of players are kept beside their scores, because the board gives a module names only for people who are here.
function remember(user) {
  if (names.get(user.id) === user.name) return;
  names.set(user.id, user.name);
  api.store.set('name:' + user.id, user.name);
}

const look = line => ({ me: line.can('GUEST') && !line.can('SYSOP') ? null : g.me(player(line)), rounds: ROUNDS, table: table() });

function bank(line) {
  const user = line.user, day = today(), { me, won, first, record } = g.bank(user.id);
  remember(user);
  if (user.id === robot()) return { ...look(line), won };

  // A reward in credits, for the first round that somebody banks each day.
  const prize = api.cfg('prize');
  if (prize && api.store.get('paid:' + user.id) !== day) { api.store.set('paid:' + user.id, day); api.award(user.id, prize); }

  // What other add-ons may want to know. Nothing happens if there are none, and it does no harm to tell something twice.
  // An event with a text in it can be in The Longline Daily. One with a badge in it gives that badge in Achievements 1.1.
  const tell = e => hub().emit('event', { source: api.id, user: user.id, name: user.name, at: Date.now(), href: '#/module/' + api.id, audience: listed(user) ? 'public' : 'private', ...e });
  tell({ id: `${api.id}:first:${user.id}`, kind: 'milestone', badge: { id: 'first', name: 'First Round', how: 'Bank a round in {{Title}}', tier: 1, icon: 'dice' } });
  if (won >= 30) tell({ id: `${api.id}:thirty:${user.id}`, kind: 'milestone', badge: { id: 'thirty', name: 'Nerves of Steel', how: 'Bank 30 or more in one round of {{Title}}', tier: 3, icon: 'dice' } });
  if (record && !first) tell({ id: `${api.id}:record:${won}`, kind: 'record', text: `${user.name} banked ${won} in one round of {{Title}}, the most so far.` });

  api.broadcast({ table: table() }); // everybody who has the game open sees the table change
  return { ...look(line), won, me };
}

export default {
  api: 1, // the module api this was written for. Leave it as low as you can, and it fits more boards
  name: '{{Title}}',
  version: '1.0',
  descr: 'Roll as often as you dare. A one loses it all.',
  web: 'client.js',
  style: 'client.css',
  guest: ['look'], // guests see the table, and cannot play

  // Each of these is a box in the Console, under Modules.
  config: {
    prize: [5, 'Credits for the first round banked each day', { min: 0, max: 1000, hint: '0 gives none.' }],
  },

  init(a) {
    api = a;
    upgrade(api.store);
    api.personal('u:', 'name:', 'paid:'); // these keys end in a member's number, and go when the account does
    api.onRemoved(id => names.delete(Number(id)));
    names.clear();
    for (const [k, name] of api.store.list('name:')) names.set(Number(k.slice(5)), name);
    g = game({ store: api.store, today, die: () => randomInt(1, FACES + 1) });
    api.menuItem({ keys: '{{KEYS}}', label: '{{Title}}', descr: 'Roll as often as you dare' });
  },

  // What the page may ask for. Anybody can send anything here, so check everything, and never let the page say what the score is.
  rpc: {
    look: line => look(line),
    roll: move(line => { remember(line.user); g.roll(player(line)); return look(line); }),
    bank: move(bank),
  },

  terminal: (line, term, ui) => terminal(line, term, ui, { look, bank, roll: l => g.roll(player(l)) }),

  // The board's own Bounties, and the Tournaments add-on, can use the scores for contests.
  scores: () => ({ unit: 'points', rows: g.all().filter(p => p.id !== robot()).map(p => [p.id, p.total]) }),

  // Under Continue playing, on the main menu page.
  playing(line) {
    const p = g.me(player(line));
    if (!p.rounds && !p.now) return null;
    return p.left ? { text: `${p.left} ${p.left === 1 ? 'round' : 'rounds'} left today`, now: p.now > 0 } : { text: 'New rounds tomorrow' };
  },
};
