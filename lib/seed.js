// What a new board starts with.
import { PRIVACY, RULES } from './texts.js';
import { get, run, tx } from './db.js';
import { loadClasses, now } from './core.js';

export const WELCOME = `|14Welcome to |15{board_name}|07
|02▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄
|08        .                    .                  .       |15▄▀
|08   .          .       .              .                 |15▀▄
|06  ▄▄▄█▄▄▄               ▄▄▄█▄▄▄               ▄▄▄█▄▄▄
|06  |08▀|06  █  |08▀▄▄▄         ▄▄▄▀|06  █  |08▀▄▄▄         ▄▄▄▀|06  █  |08▀|06
   ▄▄█▄▄ |08 ▄▄▀▀▀▀▀▀▀▀▀▄▄  |06▄▄█▄▄ |08 ▄▄▀▀▀▀▀▀▀▀▀▄▄  |06▄▄█▄▄
   |08▀|06 █ |08▀▀▀             ▀▀▀|06 █ |08▀▀▀             ▀▀▀|06 █ |08▀|06
     █                     █                     █
     █       |14▄|06             █                     █
|02▄▄▄▄▄█▄▄|08▄█|14█|08█▄|02▄▄▄▄▄▄▄▄▄▄▄▄▄█▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄█▄▄▄▄▄
|07
 Come on in. Somebody is usually here.`;
const BULLETIN = `Welcome to the board.

Everything here works two ways: in these pages, and in the terminal, for people who like their boards 80 columns wide.{telnet} It is the same board either way. If you chat from one, people on the other hear you.

Start by saying hello in chat, or post an introduction in the General forum. Press the letter beside any menu item to open it.

The sysop can change this page in the Console: open Modules, then Information.`;
export function seed() {
  if (get('SELECT 1 FROM classes')) return false;
  tx(() => {
    const c = (...a) => run('INSERT INTO classes(name,descr,keys,rate,daily_min,fallback) VALUES(?,?,?,?,?,?)', ...a);
    c('SYSOP', 'Runs the board', 'SYSOP', 0, 0, ''); c('OPERATOR', 'Helps run the board', 'OPERATOR PRIORITY UNLIMITED CHAT CHANNEL MAIL NETMAIL POST UPLOAD DOWNLOAD DOORS HIDE', 0, 0, 'MEMBER');
    c('SUPPORTER', 'Helps pay for the board', 'SUPPORTER PRIORITY CHAT CHANNEL MAIL NETMAIL POST UPLOAD DOWNLOAD DOORS', 0, 0, 'MEMBER'); c('MEMBER', 'Everyone else', 'CHAT CHANNEL MAIL POST UPLOAD DOWNLOAD DOORS', 0, 0, 'LIMITED'); c('LIMITED', 'Out of credits, or on a short leash', 'CHAT MAIL', 0, 30, '');
    const ch = (...a) => run('INSERT INTO channels(name,topic,lock,mod_lock,sort) VALUES(?,?,?,?,?)', ...a); ch('Main', 'Say hello', '', '', 1); ch('Tech', 'Hardware, software and the spaces between', '', '', 2); ch('Back Room', 'Supporters and operators', 'SUPPORTER|OPERATOR', '', 3);
    const f = (...a) => run('INSERT INTO forums(grp,name,descr,read_lock,write_lock,mod_lock,sort) VALUES(?,?,?,?,?,?,?)', ...a); f('The board', 'News', 'Word from the sysop', '', 'OPERATOR', '', 1); f('The board', 'General', 'Introductions and everything else', '', '', '', 2); f('The board', 'Help', 'Ask how something works', '', '', '', 3); f('Interests', 'Computers', 'Old ones, new ones, broken ones', '', '', '', 4); f('Interests', 'Games', 'Undertow, Drop Four and beyond', '', '', '', 5); f('Staff', 'Operators', 'For the people with the keys', 'OPERATOR', 'OPERATOR', '', 9);
    const b = (...a) => run('INSERT INTO libs(name,descr,read_lock,write_lock,approve,reward,sort) VALUES(?,?,?,?,?,?,?)', ...a); b('Board files', 'Rules, guides and back issues', '', 'OPERATOR', 0, 0, 1); b('Uploads', 'Shared by members', '', '', 1, 25, 2); b('Art', 'ANSI, ASCII and pictures', '', '', 1, 25, 3);
    const g = (...a) => run('INSERT INTO pages(slug,title,kind,body,at) VALUES(?,?,?,?,?)', ...a, now()); g('welcome', 'Welcome', 'ansi', WELCOME); g('bulletin', 'Bulletin', 'text', BULLETIN); g('about', 'About this board', 'text', 'Write something about your board here. Say who runs it, what it is for, and how to reach you.'); g('rules', 'House rules', 'text', RULES); g('privacy', 'Privacy', 'text', PRIVACY);
    const m = (parent, k, label, descr, target, lock, sort) => Number(run('INSERT INTO menu(parent,hotkey,label,descr,target,lock,sort) VALUES(?,?,?,?,?,?,?)', parent, k, label, descr, target, lock, sort).lastInsertRowid);
    m(0, 'H', 'Chat', 'Talk with whoever is here', 'module:chat', '', 1); m(0, 'M', 'Mail', 'Private messages', 'module:mail', '', 2); m(0, 'F', 'Forums', 'Public discussion', 'module:forums', '', 3); m(0, 'L', 'File libraries', 'Files to take and leave', 'module:libs', '', 4); m(0, 'V', 'Videos', 'Watch and share', 'module:videos', '', 4); m(0, 'Y', 'Music', 'Listen and share', 'module:music', '', 4); m(0, 'D', 'ANSI art', 'Draw, and see what others drew', 'module:art', '', 5); m(0, 'P', 'Polls', 'Vote on things', 'module:polls', '', 5); const ga = m(0, 'G', 'Games', 'Play something', 'menu', '', 6); m(0, 'O', 'Doors', 'Classic door games', 'menu', '', 6); m(0, 'R', 'Registry', 'Look up other members', 'module:registry', '', 7); m(0, 'W', 'Who is online', 'Everyone who is here right now', 'module:who', '', 8); m(0, 'S', 'Search', 'Posts, files and members', 'module:search', '', 9); m(0, 'A', 'Your account', 'Class, credits, password, settings', 'module:account', '', 10); const inf = m(0, 'I', 'Information', 'Bulletin, rules, about', 'menu', '', 11); m(0, 'C', 'Console', 'Run the board', 'admin', 'OPERATOR', 12);
    m(ga, 'U', 'Undertow', 'A shared adventure in a drowned town', 'module:undertow', '', 1); m(ga, 'D', 'Drop Four', 'Four in a row against another member', 'module:dropfour', '', 2); m(ga, 'W', 'The Wall', 'Leave a note for the next visitor', 'module:wall', '', 3);
    m(inf, 'B', 'Bulletin', 'The latest from the sysop', 'page:bulletin', '', 1); m(inf, 'H', 'House rules', 'Short ones', 'page:rules', '', 2); m(inf, 'P', 'Privacy', 'What the board keeps about you', 'page:privacy', '', 4); m(inf, 'A', 'About this board', 'Who runs it and why', 'page:about', '', 3);
  }); loadClasses(); return true;
}
