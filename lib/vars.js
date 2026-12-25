// Words in curly brackets that are filled in when a page or a screen is shown: {username}, or {username:20} to take exactly 20 places.
import { all, get } from './db.js';
import { cfg, classOf, exempt, isGuest, isLocal, online } from './core.js';
import { allowed, modules, setting } from './modules.js';
import { listen } from './listen.js';
import { fitVar, VAR } from '../web/ansi.js';

const host = () => { try { const h = new URL(cfg('public_url')).hostname; return isLocal(h) || h === 'localhost' ? '' : h; } catch { return ''; } };
// Says how to connect from a terminal program, and says nothing about what is off or answers only the board's own machine.
const ways = () => { const open = t => t && !isLocal(t[1]) ? t[0] : 0, x = open(listen.ssh), t = open(listen.telnet), at = host(), ssh = x && (at ? `SSH works too: ssh ${x === 22 ? '' : `-p ${x} `}${at}` : `SSH works too, on port ${x}`), tel = t && (at ? `${x ? 'So does Telnet' : 'Telnet works too'}: ${at}, port ${t}` : `${x ? 'So does Telnet' : 'Telnet works too'}, on port ${t}`); return [ssh, tel].filter(Boolean).map(v => ` ${v}.`).join(''); };
const day = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }), clock = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), num = n => Number(n).toLocaleString('en'), ask = (l, id) => allowed(l, id) ? num(modules.get(id).x.badge(l)) : '0';
const people = l => new Set(online(l?.user || null).map(x => x.name)).size, midnight = () => new Date().setHours(0, 0, 0, 0), KIND = { web: 'browser', terminal: 'browser terminal', telnet: 'Telnet', ssh: 'SSH' };

// name: [what it is, places it usually needs, value]. Those under You are blank until somebody has signed in.
const BOARD = {
  board_name: ['The name of the board', 20, () => cfg('board_name')], tagline: ['The line under its name', 50, () => cfg('tagline')], address: ['Its web address', 24, host], contact: ['How to reach the sysop', 30, () => cfg('contact') || 'write to the sysop in Mail.'],
  online: ['How many people are online', 4, l => num(people(l))], in_chat: ['How many people are in chat', 4, l => { const m = modules.get('chat'); return m?.enabled ? num(m.x.present(l)) : '0'; }], members: ['How many members there are', 6, () => num(get(`SELECT COUNT(*) n FROM users WHERE status='active'`).n)], visits_today: ['Visits since midnight', 6, () => num(get('SELECT COALESCE(SUM(calls),0) n FROM stats WHERE hour>=?', Math.floor(midnight() / 36e5)).n)],
  newest_member: ['The newest member', 24, () => get(`SELECT name FROM users WHERE status='active' ORDER BY created DESC, id DESC LIMIT 1`)?.name || ''], last_visitor: ['Who came before you', 24, l => all(`SELECT id,name,settings FROM users WHERE status='active' AND last_call>0 ORDER BY last_call DESC LIMIT 30`).find(u => u.id !== l?.user?.id && !JSON.parse(u.settings || '{}').hidden)?.name || ''],
  date: ['Today\u2019s date, by the server\u2019s clock', 13, () => day(Date.now())], time: ['The time, by the server\u2019s clock', 9, () => clock(Date.now())],
};
const YOU = {
  username: ['Their username', 24, l => l.user.name], class: ['Their class', 12, l => isGuest(l.user) ? 'GUEST' : l.user.class], credits: ['Their credits', 9, l => exempt(l.user) ? 'unlimited' : num(l.user.credits)], minutes_left: ['Minutes they have left today', 9, l => { const m = classOf(l.user).daily_min; return exempt(l.user) || !m ? 'no limit' : num(Math.max(0, m - l.user.day_min)); }],
  new_mail: ['Letters they have not read', 4, l => ask(l, 'mail')], new_posts: ['Posts they have not read', 5, l => ask(l, 'forums')], visits: ['How often they have visited', 6, l => num(l.user.calls)], last_visit: ['When they were last here', 13, l => l.user.prev_call ? day(l.user.prev_call) : 'never'], member_since: ['When they joined', 13, l => day(l.user.created)], connection: ['How they are connected', 16, l => KIND[l.kind] || 'browser'],
};
const PAGES = { telnet: ['A sentence on how to connect by SSH and Telnet', 70, ways], screen_help: ['Whether the sysop can see a member\u2019s screen', 70, () => cfg('help_ask') ? 'On Telnet, SSH and the terminal in the browser, the sysop can ask to see your screen to help you. That happens only if you say yes, and never shows your mail.' : 'On Telnet, SSH and the terminal in the browser, the sysop can look at your screen to help you. You are always told, and your mail is never shown.'], log_days: ['How long the log is kept', 20, () => cfg('log_days') ? `${cfg('log_days')} days` : 'as long as the board runs'], chat_kept: ['How long chat is kept', 70, () => !modules.has('chat') ? '' : setting('chat', 'past') ? `Each channel keeps its last ${setting('chat', 'history')} messages.` : 'Chat shows only to those who are there, and is erased within about two hours of everyone leaving.'], chat_lines: ['How many messages a chat channel keeps', 5, () => modules.has('chat') ? String(setting('chat', 'history')) : 'few'] };
const ALL = { ...BOARD, ...YOU, ...PAGES };
// What somebody typed into a setting or a name must not be able to change the colours of a drawing, or anything else.
const value = (k, l) => { if (k in YOU && !l?.user) return ''; let v; try { v = ALL[k][2](l); } catch (e) { console.error(`{${k}}:`, e); v = ''; } return String(v).replace(/[\x00-\x1f\x7f-\x9f]/g, '').replace(/\|(?=\d)/g, '│').replace(/[{}]/g, ''); };
export const fill = (body, l = null) => String(body || '').replace(VAR, (m, k, w, a) => Object.hasOwn(ALL, k) ? w ? fitVar(value(k, l), +w, a) : value(k, l) : m);
// For the list people choose from, with what each says right now for them.
export const rpc = { vars: l => [['The board', BOARD], ['Whoever is looking', YOU], ['For text pages', PAGES]].flatMap(([group, g]) => Object.entries(g).map(([k, [label, w]]) => ({ k, group, label, w, now: value(k, l).trim(), you: g === YOU }))) };
