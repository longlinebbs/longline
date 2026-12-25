// Polls.
import { hasKey } from '../../lib/core.js';
import { all } from '../../lib/db.js';
import * as polls from './service.js';
import { pollMenu } from './screen.js';

let clock; // closes polls whose time has come, also when nobody is looking
export default { guest: ['list', 'get'],
  name: 'Polls', version: '2.2', kind: 'service', sort: 4, descr: 'Questions for members to vote on, one vote each.', web: 'client.js', views: ['polls'], rpc: polls.rpc, terminal: pollMenu,
  init() { clearInterval(clock); clock = setInterval(polls.due, 20000).unref(); }, stop() { clearInterval(clock); },
  config: { home: [true, 'Show polls waiting for a vote on the main menu page'], counts: [true, 'Show how many people have voted', { hint: 'The sysop always sees it.' }] },
  lists: { polls: { title: 'Polls', one: 'poll', id: 'id', cols: ['title', 'open', 'closes', 'at'], order: 'id DESC', stamp: 'new', check: polls.check, fields: [['title', 'Title'], ['descr', 'Description', 'lines'], ['questions', 'Questions', 'poll', 'Start a question with ? for one answer, * for several, or = for a written reply. List choices on the lines below it.'], ['lock', 'Key to vote', 'lock', 'Key a member must hold. Blank means everyone.'], ['open', 'Open for voting', 'bool'], ['closes', 'Closes by itself', 'when', 'A day and a time by your own clock. Leave it empty to close the poll yourself.'], ['show_results', 'Show results after voting', 'bool']] } },
  news: (u, since) => ({ title: 'New polls', items: all('SELECT title,lock FROM polls WHERE open=1 AND (closes=0 OR closes>unixepoch()*1000) AND at>? ORDER BY at DESC LIMIT 20', since).filter(p => hasKey(u, p.lock)).slice(0, 5).map(p => [p.title, 'polls']) }),
  home: (l, n) => { const p = polls.toVote(l).slice(0, n); return p.length ? p : null; }, greet: l => { const n = polls.toVote(l).length; return n ? `|07${n} poll${n > 1 ? 's are' : ' is'} waiting for your vote.` : null; },
};
