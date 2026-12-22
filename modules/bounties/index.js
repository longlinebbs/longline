// Bounties: a prize for whoever earns the most in a game before the last day is over.
import { all, get, run, tx } from '../../lib/db.js';
import { audit, isGuest, userById } from '../../lib/core.js';
import { allowed, modules } from '../../lib/modules.js';
let api;
// Any game takes part by saying what each player has earned, in scores(): { unit, rows: [[uid, n], ...] }. Bounties name it as the game does.
// A module with several, such as Doors, lists them in scoreboards(): [{ name, enabled, scores }].
const games = () => [...modules.values()].flatMap(m => m.id === 'bounties' || !m.x ? [] : [...(typeof m.x.scores === 'function' ? [{ id: m.id, name: m.name, enabled: m.enabled, scores: () => m.x.scores() }] : []),
  ...(typeof m.x.scoreboards === 'function' ? (() => { try { return m.x.scoreboards().map(g => ({ id: m.id, name: g.name, enabled: m.enabled && g.enabled, scores: g.scores })); } catch { return []; } })() : [])]).sort((a, b) => a.name.localeCompare(b.name));
const game = b => games().find(m => m.name === b.game) || games().find(m => m.id === b.game), scores = b => { const m = game(b); return m?.enabled ? m.scores() : null; };
const running = () => all('SELECT * FROM bounties WHERE done=0 ORDER BY ends, id'), leaders = (b, n) => all(`SELECT u.id, u.name, m.best FROM bounty_marks m JOIN users u ON u.id=m.uid WHERE m.bounty=? AND m.best>0 AND u.status='active' ORDER BY m.best DESC, m.at, u.id LIMIT ?`, b.id, n);

// Everyone starts from nothing, so a newcomer has the same chance as somebody who has played for years.
function update(b) {
  const s = scores(b); if (!s) return; const had = new Map(all('SELECT * FROM bounty_marks WHERE bounty=?', b.id).map(m => [m.uid, m])), first = !b.started;
  tx(() => { for (const [uid, n] of s.rows) { const m = had.get(uid); if (!m) { run('INSERT INTO bounty_marks(bounty,uid,base,best,at) VALUES(?,?,?,?,?)', b.id, uid, first ? n : 0, first ? 0 : n, api.now()); } else if (n - m.base > m.best) run('UPDATE bounty_marks SET best=?, at=? WHERE bounty=? AND uid=?', n - m.base, api.now(), b.id, uid); } if (first) run('UPDATE bounties SET started=1 WHERE id=?', b.id); });
}
function finish(b) {
  update(b); const [w] = leaders(b, 1); run('UPDATE bounties SET done=1, winner=?, score=? WHERE id=?', w?.name || '', w?.best || 0, b.id); if (!w) return audit('-', `Bounty “${b.title}” ended with nobody playing`);
  if (b.prize) api.award(w.id, b.prize); audit(w.name, `Won the bounty “${b.title}”${b.prize ? ` and ${b.prize} credits` : ''}`); api.notify(w.id, `You won the bounty “${b.title}”${b.prize ? ` and ${b.prize.toLocaleString('en')} credits` : ''}. Well played.`); api.broadcast({ done: b.id });
}
let last = 0; function tick() { const bs = running(), due = api.now() - last > 60000; if (due) last = api.now(); for (const b of bs) if (b.ends < api.now()) finish(b); else if (due || !b.started) update(b); }

const unit = b => { try { return game(b)?.scores().unit || 'points'; } catch { return 'points'; } };
const show = (l, b, n) => ({ id: b.id, title: b.title, note: b.note, game: b.game, open: !!game(b) && allowed(l, game(b).id), module: game(b)?.id || '', prize: b.prize, ends: b.ends, done: !!b.done, winner: b.winner, score: b.score, unit: unit(b), top: b.done ? [] : leaders(b, n).map(x => ({ name: x.name, n: x.best, me: x.id === l.user.id })), mine: get('SELECT best FROM bounty_marks WHERE bounty=? AND uid=?', b.id, l.user.id)?.best || 0, guest: isGuest(l.user) });
const list = l => { l.at('Bounties'); for (const b of running()) update(b); return [...running(), ...all('SELECT * FROM bounties WHERE done=1 ORDER BY ends DESC LIMIT 10')].map(b => show(l, b, 10)); };
const recent = () => all('SELECT * FROM bounties WHERE done=1 AND winner<>\'\' AND ends>? ORDER BY ends DESC LIMIT 2', api.now() - 3 * 864e5);
const left = t => { const h = Math.max(0, Math.ceil((t - Date.now()) / 36e5)); return h > 48 ? `${Math.floor(h / 24)} days left` : h > 1 ? `${h} hours left` : 'under an hour left'; };

export default {
  guest: true, name: 'Bounties', version: '1.0', kind: 'service', sort: 3, descr: 'Prizes for whoever earns the most in a game before time runs out.', web: 'client.js', views: ['bounties'], rpc: { list },
  config: { home: [true, 'Show bounties on the main menu page'] },
  lists: { bounties: { title: 'Bounties', one: 'bounty', id: 'id', cols: ['title', 'game', 'prize', 'ends'], order: 'done, ends DESC', stamp: 'new', get fields() { return [['title', 'Title', 'text', 'Such as: Ashreach adventurer of the week.'], ['note', 'Say more about it', 'lines'], ['game', 'Game', `select:${games().map(m => m.name).join(',')}`, 'Trivia counts points; Ashreach, Candlemark and Undertow count experience; Casino counts chips; Drop Four counts wins; Far Ports counts what a captain is worth; a door counts what its score file says. Only what is earned after the bounty opens counts.'], ['prize', 'Prize, in credits', 'int'], ['ends', 'Last day', 'date', 'The winner is named at the end of this day.']]; },
    check(v, old) { const b = { ...old, ...v }; api.need(String(b.title || '').trim(), 'Give the bounty a title.'); api.need(!old?.done, 'That bounty is over. Add a new one.'); api.need(!old || !v.game || v.game === old.game, 'The game cannot change once a bounty is open. Delete this one and add another.'); api.need(b.ends > api.now(), 'Choose a last day that has not passed yet.'); api.need(b.ends < api.now() + 366 * 864e5, 'Choose a last day within a year.'); api.need(game(b), `There is no game called ${b.game} on this board.`); api.need(game(b).enabled, `${b.game} is turned off, under Modules.`); api.need(b.prize <= 1e6, 'A prize can be a million credits at most.'); }, changed: () => { tick(); api.broadcast({ changed: true }); } } },
  init(a) { api = a; api.onRemoved(uid => run('DELETE FROM bounty_marks WHERE uid=?', uid)); api.menuItem({ keys: 'BO', label: 'Bounties', descr: 'Win prizes by playing' }); api.every(5000, tick); },
  news: () => ({ title: 'Bounties', items: running().slice(0, 5).map(b => [`${b.title}${b.prize ? `, ${b.prize.toLocaleString('en')} credits` : ''}, ${left(b.ends)}`, 'bounties']) }),
  home: l => { if (!api.cfg('home')) return null; const r = [...running(), ...recent()].slice(0, 4).map(b => show(l, b, 3)); return r.length ? r : null; },
  greet: l => running().slice(0, 3).map(b => `|14Bounty:|07 ${b.title.replace(/\|/g, '/')}${b.prize ? `, ${b.prize} credits` : ''}, ${left(b.ends)}.`).join('\r\n') || null,
  async terminal(l, t, ui) {
    const bs = list(l); t.say(); t.rule('Bounties'); if (!bs.length) t.say('|07There are no bounties right now.');
    for (const b of bs) { t.say(`|15${ui.safe(b.title)}  |08${b.game}${b.prize ? `, ${b.prize} credits` : ''}`); if (b.done) t.say(b.winner ? `  |07Won by |11${ui.safe(b.winner)}|07 with ${b.score} ${b.unit}.` : '  |07Over. Nobody played.'); else { t.say(`  |10${left(b.ends)}`); b.top.forEach((x, i) => t.say(`  |14${ui.pad(i + 1, 3)}|15${ui.pad(ui.safe(x.name), 25)}|07${x.n} ${b.unit}`)); if (!b.top.length) t.say('  |07Nobody is on the board yet.'); } t.say(); } await t.pause();
  },
};
