// The badges. `need` is how much of `of` it takes, and `of` is one of the facts that facts.js finds. `tier` 1 to 3 is bronze, silver and gold.
// `quiet` ones say when or how somebody comes here, so they stay private until their owner shows them. `title` is what a member may be called for it.
const B = (id, group, name, how, of, need, tier, icon, more = {}) => ({ id, group, name, how, of, need, tier, icon, ...more });
export const BADGES = [
  B('first-post', 'Talking', 'First Contact', 'Write a first post in the forums', 'posts', 1, 1, 'talk', { title: 'Newfound Voice' }),
  B('posts-25', 'Talking', 'Regular Voice', 'Write 25 posts', 'posts', 25, 2, 'talk', { title: 'Regular Voice' }),
  B('starter', 'Talking', 'Conversation Starter', 'Start a thread that three other members answer', 'threads', 1, 2, 'talk', { title: 'Conversationalist' }),
  B('voter', 'Talking', 'Good Citizen', 'Vote in five polls', 'votes', 5, 1, 'vote', { title: 'Citizen' }),
  B('file', 'Making', 'Contributor', 'Add a file that is approved', 'files', 1, 1, 'disk', { title: 'Contributor' }),
  B('librarian', 'Making', 'Librarian', 'Add 25 files that are approved', 'files', 25, 3, 'disk', { title: 'Librarian' }),
  B('artist', 'Making', 'Artist', 'Share a first ANSI drawing', 'art', 1, 1, 'brush', { title: 'Artist' }),
  B('gallery', 'Making', 'Gallery Wall', 'Share ten ANSI drawings', 'art', 10, 3, 'brush', { title: 'Master of ANSI' }),
  B('director', 'Making', 'Director', 'Add a video', 'videos', 1, 1, 'film', { title: 'Director' }),
  B('songwriter', 'Making', 'On the Record', 'Add a song to Music', 'songs', 1, 1, 'star', { title: 'Musician' }),
  B('second-day', 'Visiting', 'Back Again', 'Visit on two different days', 'days', 2, 1, 'sun', { quiet: true }),
  B('regular', 'Visiting', 'Regular Visitor', 'Visit on 30 different days', 'days', 30, 2, 'sun', { quiet: true, title: 'Regular' }),
  B('fixture', 'Visiting', 'Part of the Furniture', 'Visit on 150 different days', 'days', 150, 3, 'sun', { quiet: true, title: 'Institution' }),
  B('night-owl', 'Visiting', 'Night Owl', 'Be here between midnight and 5 in the morning', 'nights', 1, 1, 'moon', { quiet: true, title: 'Night Owl' }),
  B('old-school', 'Visiting', 'Old School', 'Call over Telnet or SSH', 'calls', 1, 1, 'term', { quiet: true, title: 'Old Schooler' }),
  B('veteran', 'Visiting', 'Veteran', 'Reach a year on this board', 'years', 1, 2, 'glass', { title: 'Veteran' }),
  B('elder', 'Visiting', 'Elder', 'Reach five years on this board', 'years', 5, 3, 'glass', { title: 'Elder' }),
  B('explorer', 'Visiting', 'Explorer', 'Try everything in the Explorer challenge', 'explored', 1, 2, 'map', { title: 'Explorer' }),
  B('trivia', 'Playing', 'Quick Thinker', 'Win a round of Trivia against others', 'trivia', 1, 1, 'star', { title: 'Quick Thinker' }),
  B('trivia-25', 'Playing', 'Quiz Champion', 'Win 25 rounds of Trivia', 'trivia', 25, 3, 'star', { title: 'Quiz Champion' }),
  B('four', 'Playing', 'Four in a Row', 'Win a rated game of Drop Four', 'four', 1, 1, 'four', { title: 'Strategist' }),
  B('four-25', 'Playing', 'Unblockable', 'Win 25 rated games of Drop Four', 'four', 25, 3, 'four', { title: 'Grandmaster' }),
  B('bounty', 'Playing', 'Bounty Hunter', 'Win a bounty', 'bounties', 1, 2, 'cup', { title: 'Bounty Hunter' }),
  B('hero', 'Playing', 'Community Hero', 'Win ten bounties', 'bounties', 10, 3, 'cup', { title: 'Hero' }),
  B('high-roller', 'Playing', 'High Roller', 'Win a bounty for the Casino', 'casino', 1, 3, 'dice', { title: 'High Roller' }),
  B('puzzle', 'Puzzles', 'Puzzler', 'Solve a daily puzzle', 'puzzles', 1, 1, 'puzzle', { title: 'Puzzler', add: 'puzzles' }),
  B('puzzle-50', 'Puzzles', 'Sharp Pencil', 'Solve 50 daily puzzles', 'puzzles', 50, 2, 'puzzle', { title: 'Sharp Pencil', add: 'puzzles' }),
  B('puzzle-500', 'Puzzles', 'Enigma', 'Solve 500 daily puzzles', 'puzzles', 500, 3, 'puzzle', { title: 'Enigma', add: 'puzzles' }),
  B('streak-7', 'Puzzles', 'Seven in a Row', 'Solve a puzzle on seven days in a row', 'streak', 7, 2, 'flame', { title: 'Steady Hand', add: 'puzzles' }),
  B('streak-30', 'Puzzles', 'Unbroken', 'Solve a puzzle on 30 days in a row', 'streak', 30, 3, 'flame', { title: 'Unbroken', add: 'puzzles' }),
  B('sweep', 'Puzzles', 'Clean Sweep', 'Solve twelve daily puzzles in one day', 'sweep', 12, 3, 'crown', { title: 'Clean Sweeper', add: 'puzzles' }),
  B('cards-8', 'Collecting', 'Collector', 'Have eight different cards', 'cards', 8, 1, 'card', { title: 'Collector', add: 'puzzles' }),
  B('set', 'Collecting', 'Full Set', 'Have every card of one set', 'sets', 1, 2, 'card', { title: 'Curator', add: 'puzzles' }),
  B('album', 'Collecting', 'Full Album', 'Have all 24 cards', 'cards', 24, 3, 'crown', { title: 'Keeper of the Album', add: 'puzzles' }),
];
// Awards that can be won once in every season, and keep its name.
export const SEASONAL = [
  { id: 'caller', name: 'Visitor', how: 'Visit on 20 days in one season', of: 'seasonDays', need: 20, icon: 'sun', quiet: true },
  { id: 'voice', name: 'Voice', how: 'Write ten posts in one season', of: 'seasonPosts', need: 10, icon: 'talk' },
  { id: 'solver', name: 'Solver', how: 'Solve 40 daily puzzles in one season', of: 'seasonPuzzles', need: 40, icon: 'puzzle', add: 'puzzles' },
];
const NAMES = ['Winter', 'Spring', 'Summer', 'Fall'];
// The season a moment is in: a name for people, and an id that sorts. December begins the winter of the next year.
export function season(t, south = false) { const d = new Date(t), m = d.getMonth(), q = Math.floor(((m + 1) % 12) / 3), y = d.getFullYear() + (m === 11 ? 1 : 0), name = NAMES[south ? (q + 2) % 4 : q]; return { id: `${y}-${q + 1}`, name: `${name} ${q ? y : `${y - 1}-${String(y).slice(2)}`}`, from: (q ? new Date(y, q * 3 - 1, 1) : new Date(y - 1, 11, 1)).getTime(), to: new Date(y, q * 3 + 2, 1).getTime() }; }
export const seasonOf = (id, south) => { const m = /^(\d{4})-([1-4])$/.exec(id); return m && season(new Date(m[1], (m[2] - 1) * 3, 15).getTime(), south); };
export const seasonBadge = (s, x) => ({ id: `s:${s.id}:${x.id}`, group: 'Seasons', name: `${s.name} ${x.name}`, how: x.how, of: x.of, need: x.need, tier: 2, icon: x.icon, quiet: x.quiet, add: x.add, title: `${s.name} ${x.name}` });
export const ICONS = ['talk', 'vote', 'disk', 'brush', 'film', 'sun', 'moon', 'term', 'glass', 'map', 'star', 'four', 'cup', 'dice', 'puzzle', 'flame', 'crown', 'card', 'heart', 'bolt'];
