// First posts for a board with empty forums. The sysop reads them, changes what they like, and posts them under their own name.
import { act, field, h, toast } from './ui.js';
import { call, has, state } from './app.js';

const games = () => [has('trivia') && 'Trivia', has('ashreach') && 'Ashreach', has('mud') && 'Candlemark', has('casino') && 'the casino', has('undertow') && 'Undertow', has('dropfour') && 'Drop Four'].filter(Boolean);
const and = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`;
export const threads = () => [
  ['News', 'The board is open', `Welcome to ${state.name}.\n\nIt is a new board, so you are early. Look around, try something, and say what you think in the Help forum. Anything that is broken or confusing is worth a post.\n\nNews about the board will go here.`],
  ['General', 'Introduce yourself', `Say hello. Any of these will do:\n\n- What should people call you?\n- Where in the world are you, roughly?\n- What brought you here?\n\nOne line is plenty.`],
  ['General', 'What was your first BBS?', `If you ever dialed into a board, tell us about it. What was it called, what did you run to reach it, and what kept you up too late?\n\nAnd if this is your first one: what did you expect, and what is different?`],
  ['Help', 'Finding your way around', `Every item in the menu has a letter beside it. Press the letter to go there.\n\n- **Forums** hold public talk. New posts are counted beside the menu.\n- **Chat** is for whoever is here right now.\n${has('videos') ? '- **Videos** can be watched here, and members can add their own.\n' : ''}${has('terminal') ? '- **Open the terminal** shows the same board as text, 80 columns wide.\n' : ''}- **Your account** has your password, colours and settings.\n\nStuck on something? Reply here.`],
  games().length ? ['Games', 'Who is playing what?', `There is plenty to play under Games: ${and(games())}.\n\nWhich one have you tried? Post your best score, a tip for beginners, or a time when somebody should turn up for a game.`] : null,
  ['Computers', 'Show us what you are running', `What are you reading this on? Old machine, new machine, something held together with tape. Pictures welcome.`],
].filter(Boolean);
export const poll = () => ({ title: 'What brings you here?', descr: 'So we know what to add next.', questions: `? What would you like most of?\nTalk in the forums\nLive chat\n${games().length ? 'Games\n' : ''}${has('videos') ? 'Videos\n' : ''}Files to download\nOld computers and nostalgia\n\n= Anything missing?` });

export async function starterTab(c, box) {
  const [fs, have, polls] = await Promise.all([has('forums') ? call('forums.list') : [], call('admin.list', { e: 'polls' }).catch(() => null), has('polls')]); if (c.gone) return;
  const rows = threads().filter(([f]) => fs.some(x => x.name === f)).map(([f, s, b]) => { const on = h('input', { type: 'checkbox', checked: true }), subject = h('input', { value: s, maxlength: 120 }), body = h('textarea', { rows: 7 }); body.value = b; return { forum: fs.find(x => x.name === f), on, subject, body, el: h('fieldset', { class: 'starter' }, h('legend', {}, h('label', { class: 'check' }, on, h('span', {}, `Post in ${f}`))), field('Subject', subject), field('Text', body)) }; });
  const p = poll(), pon = h('input', { type: 'checkbox', checked: !have?.rows.some(x => x.title === p.title) }), title = h('input', { value: p.title, maxlength: 120 }), qs = h('textarea', { rows: 10 }); qs.value = p.questions;
  const go = h('button', { class: 'btn primary', onclick: async () => {
    go.disabled = true; let n = 0; const ok = await act(async () => { for (const r of rows) if (r.on.checked) { await call('forums.start', { forum: r.forum.id, subject: r.subject.value, body: r.body.value }); r.on.checked = false; n++; } if (polls && pon.checked) { await call('admin.save', { e: 'polls', id: null, row: { title: title.value, descr: p.descr, questions: qs.value, lock: '', open: 1, show_results: 1 } }); pon.checked = false; n++; } });
    go.disabled = false; if (ok && n) { toast('Posted.'); location.hash = '#/forums'; } else if (ok) toast('Nothing is ticked.');
  } }, `Post these as ${state.me.name}`);
  box.replaceChildren(h('p', {}, 'Nobody likes walking into an empty room. Here are some first posts and a poll. Change anything you like and untick what you do not want. They go up under your own name.'), h('div', { class: 'form' }, rows.map(r => r.el), polls && have ? h('fieldset', { class: 'starter' }, h('legend', {}, h('label', { class: 'check' }, pon, h('span', {}, 'Open a poll. It shows on the main menu page.'))), field('Title', title), field('Questions', qs, 'Start a question with ? for one answer, * for several, or = for a written reply. List choices on the lines below it.')) : null, h('div', { class: 'row' }, go, has('bounties') ? h('a', { class: 'btn', href: '#/admin/modules/bounties' }, 'Set up a bounty') : null)));
}
