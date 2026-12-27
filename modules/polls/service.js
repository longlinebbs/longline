// Polls: one vote each, with results as bars.
import { all, get, run } from '../../lib/db.js';
import { int, isGuest, need, now, text } from '../../lib/core.js';
import { setting } from '../../lib/modules.js';
const cfg = k => setting('polls', k);

// A poll with a closing time closes by itself. This runs before anything looks at the polls, so nobody can vote in the moment after.
export const due = () => { run('UPDATE polls SET open=0 WHERE open=1 AND closes>0 AND closes<=?', now()); };
const poll = (l, id) => { due(); const p = get('SELECT * FROM polls WHERE id=?', int(id)); need(p && l.can(p.lock), 'That poll is not open to you.', 404); return { ...p, questions: JSON.parse(p.questions) }; };
export const polls = l => { due(); return all('SELECT p.id,p.title,p.descr,p.open,p.closes,p.at,p.lock,(SELECT COUNT(*) FROM ballots WHERE poll=p.id) votes,(SELECT 1 FROM ballots WHERE poll=p.id AND uid=?) done FROM polls p ORDER BY p.open DESC, p.id DESC', l.user.id).filter(p => l.can(p.lock)).map(p => cfg('counts') || l.can('SYSOP') ? p : { ...p, votes: null }); };
export function pollGet(l, { id }) {
  const p = poll(l, id); l.at('Polls'); const mine = get('SELECT answers FROM ballots WHERE poll=? AND uid=?', p.id, l.user.id), sysop = l.can('SYSOP'); let results = null;
  if (((mine || !p.open) && p.show_results) || sysop) {
    const bs = all('SELECT answers FROM ballots WHERE poll=?', p.id).map(b => JSON.parse(b.answers));
    results = { votes: bs.length, q: p.questions.map((q, i) => q.kind === 'text' ? { n: bs.filter(b => b[i]).length, text: sysop ? bs.map(b => b[i]).filter(Boolean) : [] } : { counts: q.options.map((_, o) => bs.filter(b => [].concat(b[i] ?? []).includes(o)).length) }) };
  }
  return { id: p.id, title: p.title, descr: p.descr, open: p.open, closes: p.closes, questions: p.questions, mine: mine ? JSON.parse(mine.answers) : null, results };
}
// Votes are kept as places in the list of choices, so once somebody has voted the list has to stay as it is.
export function check(v, old) {
  const open = v.open ?? old?.open ?? 1, closes = v.closes ?? old?.closes ?? 0; need(!open || !closes || closes > now(), 'That closing time has gone by. Choose a later one, or leave it empty.');
  if (!old || v.questions === undefined || !get('SELECT 1 FROM ballots WHERE poll=?', old.id)) return; const plain = s => JSON.stringify(JSON.parse(s).map(q => [q.kind, q.text, q.options || []]));
  need(plain(v.questions) === plain(old.questions), 'People have voted in this poll, so its questions and choices have to stay as they are, or their votes would come to mean something else. To ask something else, close this one and add another.', 409);
}
export function vote(l, { id, answers, asked }) {
  need(!isGuest(l.user), 'Create an account to vote.', 403);
  const p = poll(l, id); need(p.open, 'This poll has closed.'); need(!get('SELECT 1 FROM ballots WHERE poll=? AND uid=?', p.id, l.user.id), 'You have already voted in this poll.'); need(asked === undefined || JSON.stringify(p.questions) === JSON.stringify(asked), 'The questions were changed while you were reading them. Open the poll again.', 409);
  const out = p.questions.map((q, i) => {
    const a = answers?.[i]; if (q.kind === 'text') return text(a, 2000);
    const pick = [...new Set([].concat(a ?? []).map(Number))].filter(n => Number.isInteger(n) && n >= 0 && n < q.options.length); need(pick.length, `Answer “${q.text}”.`); return q.kind === 'multi' ? pick : pick[0];
  });
  run('INSERT INTO ballots(poll,uid,answers,at) VALUES(?,?,?,?)', p.id, l.user.id, JSON.stringify(out), now()); return pollGet(l, { id });
}
export const toVote = l => cfg('home') && !isGuest(l.user) ? polls(l).filter(p => p.open && !p.done) : [];
export const rpc = { list: l => { l.at('Polls'); return polls(l); }, get: pollGet, vote };
