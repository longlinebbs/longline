// Polls.
import { hasKey } from '../../lib/core.js';
import { all } from '../../lib/db.js';
import * as polls from './service.js';
import { pollMenu } from './screen.js';

export default { guest: ['list', 'get'],
  name: 'Polls', version: '2.1', kind: 'service', sort: 4, descr: 'Questions for members to vote on, one vote each.', web: 'client.js', views: ['polls'], rpc: polls.rpc, terminal: pollMenu,
  config: { home: [true, 'Show polls waiting for a vote on the main menu page'], counts: [true, 'Show how many people have voted', { hint: 'The sysop always sees it.' }] },
  lists: { polls: { title: 'Polls', one: 'poll', id: 'id', cols: ['title', 'open', 'at'], order: 'id DESC', stamp: 'new', check: polls.check, fields: [['title', 'Title'], ['descr', 'Description', 'lines'], ['questions', 'Questions', 'poll', 'Start a question with ? for one answer, * for several, or = for a written reply. List choices on the lines below it.'], ['lock', 'Key to vote', 'lock', 'Key a member must hold. Blank means everyone.'], ['open', 'Open for voting', 'bool'], ['show_results', 'Show results after voting', 'bool']] } },
  news: (u, since) => ({ title: 'New polls', items: all('SELECT title,lock FROM polls WHERE open=1 AND at>? ORDER BY at DESC LIMIT 20', since).filter(p => hasKey(u, p.lock)).slice(0, 5).map(p => [p.title, 'polls']) }),
  home: (l, n) => { const p = polls.toVote(l).slice(0, n); return p.length ? p : null; }, greet: l => { const n = polls.toVote(l).length; return n ? `|07${n} poll${n > 1 ? 's are' : ' is'} waiting for your vote.` : null; },
};
