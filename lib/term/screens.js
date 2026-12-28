// Terminal mode: signing in, the menus, and the operator console. Every other screen belongs to a module.
import { screen, showFront, showScreen } from '../screens.js';
import { run } from '../db.js';
import { askName, authenticate, cfg, checkNewPass, createGuest, Fail, guestsOpen, isGuest, keepGuest, need, now, signup, signupQuestion, str } from '../core.js';
import { Hangup, num, oops, pad, safe, size, spaced, when, wrap, bare } from './ui.js';
import * as admin from '../admin.js';
import { menu as items_ } from '../menu.js';
import { allowed, ask, moduleFor, modules, playing } from '../modules.js';

// Events from the rest of the board, turned into lines of text by the module that understands them.
export function onEvent(l, t) {
  return (ev, d) => {
    if (ev === 'notice') return t.notify(`|10*** ${d.from ? safe(d.from) + ': ' : ''}${safe(d.text)}`);
    if (ev === 'module') return l.onModule?.(d);
    if (ev === 'bye') { t.raw = null; t.say(); return t.say(`|12${safe(d.text)}`); }
    if (l.user) for (const m of modules.values()) if (m.x.hear?.[ev] && allowed(l, m.id)) { const s = m.x.hear[ev](d, l); if (s) t.notify(s, ev === 'mail' || d?.kind === 'whisper'); }
  };
}

// Asks for all a new account needs. Each answer is checked as it is given, and asked for again if it will not do. An empty username or password goes back (null); false is somebody who turned down the rules.
async function askAccount(l, t) {
  const p = modules.get('pages'), until = async (q, opts, check) => { for (;;) { const v = await t.line(q, opts); if (!v.trim()) return ''; try { await check(v); return v; } catch (e) { if (!(e instanceof Fail) || [403, 429, 503].includes(e.code)) throw e; oops(t, e); } } };
  const name = await until('|03Pick a username: ', { max: 24 }, v => askName(v, l.ip)); if (!name) return null;
  const pass = await until('|03Pick a password (8 or more characters): ', { mask: true }, async v => { checkNewPass(v); if (await t.line('|03Type it again: ', { mask: true }) !== v) throw new Fail('Those do not match.'); }); if (!pass) return null;
  const location = await t.line('|03Where are you from? (optional) ', { max: 60 }), x = modules.get('notices'), post = x?.enabled && x.x.mailReady() ? x.x : null;
  if (post) t.say('|08An e-mail address is for choosing a new password if you forget it, and for news of replies. Other members never see it.'); const addr = post ? (await until('|03Your e-mail address (optional): ', { max: 200 }, v => post.checkJoin(v.trim(), l.ip))).trim() : '', q = signupQuestion(), answer = q ? await t.line(`|03${safe(q)} `, { max: 200 }) : '';
  const ps = p?.enabled ? p.x.open() : []; if (ps.length) { for (;;) { const a = (await t.line(`|03Type ${ps.map((x, i) => `|14${i + 1}|03 to read ${safe(x.title)}`).join(', ')}, |14A|03 to accept and join, |14X|03 to leave: `)).trim().toUpperCase(); if (ps[a - 1]) { t.say(); await p.x.showPage(t, ps[a - 1].k); t.say(); } else if (a === 'X') return false; else if (a === 'A') break; } }
  return { name, pass, location, answer, addr, post };
}
async function confirmAddress(l, t, post) { t.say(); try { await modules.get('account').x.email(l, t, post); } catch (e) { oops(t, e); } if (!post.mine(l).addr) t.say('|07You can confirm your address later, under Your account.'); await t.pause(); }
// A guest who stays: the same account, now with a name and a password.
export async function keep(l, t) {
  const a = await askAccount(l, t); if (!a) return; const u = await keepGuest(l.user, a, l.ip); l.user = u; l.visitor = false; if (a.addr) a.post.joined(u, a.addr);
  t.say(`|10The account is yours, ${safe(u.name)}. Anything you won as a guest is still here.`); if (a.addr) await confirmAddress(l, t, a.post);
}
const JOIN = 'Guests can look around and play. Create an account to do that.';
// The screens guests may open in the terminal, besides the games. Each was checked for what it lets them do.
const LOOK = new Set(['account', 'art', 'forums', 'libs', 'music', 'pages', 'polls', 'search', 'videos', 'who']);

export async function signIn(l, t) {
  t.cls(); await showFront(t); t.say();
  for (let tries = 0; tries < 5; tries++) {
    const name = str(await t.line(guestsOpen() ? '|03Your username, |11NEW|03 to join, or |11GUEST|03 to look around: ' : '|03Your username, or |11NEW|03 to create an account: ', { max: 40 }), 40); if (!name) continue; if (/^(off|quit|exit|bye)$/i.test(name)) return false;
    try {
      let u;
      if (/^guest$/i.test(name)) { u = createGuest(l.ip); l.visitor = true; }
      else if (/^new$/i.test(name)) {
        const a = await askAccount(l, t); if (a === null) continue; if (!a) return false;
        u = await signup(a, l.ip); if (a.addr) a.post.joined(u, a.addr); if (u.status === 'pending') { t.say('|14Thanks. The sysop will look at your account. Come back soon.'); return false; }
        if (a.addr) { l.login(u); await confirmAddress(l, t, a.post); return true; }
      } else { const pass = await t.line('|03Password: ', { mask: true }); try { u = await authenticate(name, pass, null, l.ip); } catch (e) { if (e.code !== 428) throw e; u = await authenticate(name, pass, await t.line('|036-digit code: ', { max: 8 }), l.ip); } }
      l.login(u); return true;
    } catch (e) { l.visitor = false; oops(t, e); if (e.code === 503) return false; const n = modules.get('notices'); if (e.code === 401 && n?.enabled && n.x.resetReady()) t.say(`|08Forgot it? Open ${safe(cfg('public_url'))} in a browser and press “Forgot your password?”.`); }
  }
  return false;
}

export async function session(l, t, go) {
  l.term = t; t.onKey = () => { l.last = now(); };
  if (!l.user && !await signIn(l, t)) { t.say('|07Goodbye.'); return; }
  t.colour = t.colour && l.user.settings.colour !== false; t.bell = !!l.user.settings.bell; writing(l, t);
  if (go) { l.quick = true; try { await open(l, t, go); } catch (e) { oops(t, e); } return; }
  const u = l.user, prev = u.prev_call || 0, news = ask(l, 'greet'); t.cls(); for (const m of modules.values()) if (m.x.arrive && allowed(l, m.id)) try { await m.x.arrive(l, t); } catch (e) { oops(t, e); }
  t.say(`|11Welcome${u.calls > 1 ? ' back' : ''}, ${safe(u.name)}. |07${prev ? `Your last visit was ${when(prev)}.` : 'Nice to meet you.'}`); for (const [, s] of news) t.say(s); if (t.kept) t.say('|14You have an unfinished message. Return to the same section to resume it.');
  if (isGuest(u)) t.say('|07You are a guest: read and play all you like. To post, chat and vote, or to keep what you win, create an account under |14Your account|07. A guest is forgotten on leaving.');
  await menu(l, t, 0, cfg('board_name'));
}

// How this member likes to write, and what they were writing when their connection ended. That is kept in memory, for a day.
const unsent = new Map();
function writing(l, t) {
  t.place = () => l.inModule || ''; const u = l.user, mine = unsent.get(u.id); if (isGuest(u)) return; t.oneline = u.settings.editor === 'line'; t.prefers = line => { l.user.settings.editor = line ? 'line' : 'full'; run('UPDATE users SET settings=? WHERE id=?', JSON.stringify(l.user.settings), l.user.id); };
  if (mine) t.saves = mine; // the same list, for every connection of theirs
  t.unsent = () => { const have = unsent.get(u.id); if (!have) unsent.set(u.id, t.saves); else if (have !== t.saves) { have.push(...t.saves.filter(k => !have.includes(k))); have.sort((a, b) => a.at - b.at); if (have.length > 5) have.splice(0, have.length - 5); t.saves = have; } if (unsent.size > 500) for (const [id, l] of unsent) if (!l.length || unsent.size > 1000) unsent.delete(id); };
}
async function menu(l, t, parent, title) {
  for (;;) {
    l.at('Main menu'); const items = items_(l, parent), going = parent ? [] : playing(l), id = parent ? 'menu:' + parent : 'main', art = await showScreen(l, t, id); if (!art) { t.say(); t.rule(safe(title)); } else t.say();
    if (going.length) items.push({ hotkey: '+', label: `Continue playing${going.some(g => g.now) ? ', your turn' : ''}`, target: 'continue' }); const w = t.cols >= 78 ? 2 : 1, half = Math.ceil(items.length / w); const cell = i => i ? pad(`  |08[|14${i.hotkey.toUpperCase()}|08] |15${safe(i.label)}`, 38) : '';
    if (!art || screen(id).list) { for (let r = 0; r < half; r++) t.say(w === 2 ? cell(items[r]) + cell(items[r + half]) : cell(items[r])); t.say(cell({ hotkey: 'X', label: parent ? 'Back' : 'Log off' })); t.say(); } // or the drawing shows the choices itself
    const s = (await t.line(`|03${parent ? safe(title) : 'Main menu'}|08> `)).trim(); if (!s) continue;
    if (/^x$/i.test(s)) { if (parent) return; if (await t.yes('Log off now?')) return goodbye(l, t); continue; }
    if (/^=x$/i.test(s)) { goodbye(l, t); throw new Hangup(); }
    try {
      if (s[0] === '/') { await slash(l, t, s); continue; }
      const it = items.find(i => i.hotkey.toUpperCase() === s.toUpperCase()) || items.find(i => i.label.toLowerCase().startsWith(s.toLowerCase())); if (!it) { t.say('|12Type one of the keys shown, or a command such as /who or /page name message, which sends somebody a quick message.'); continue; }
      await open(l, t, it.target, it);
    } catch (e) { oops(t, e); }
  }
}
function goodbye(l, t) { const m = Math.max(1, Math.round((now() - l.since) / 60000)); t.say(`|11Thanks for visiting, ${safe(l.user.name)}. |07You were on for ${m} minute${m > 1 ? 's' : ''}.`); }
export function soundSwitch(l, t) { if (t.fx) return '|07Use the Sound effects box under this screen.'; t.bell = !t.bell; l.user.settings.bell = t.bell; run('UPDATE users SET settings=? WHERE id=?', JSON.stringify(l.user.settings), l.user.id); if (t.bell) t.text('\x07'); return t.bell ? '|10The bell is on. Games ring it when something happens to you.' : '|07The bell is off.'; }
async function slash(l, t, s) {
  const [, c] = s.match(/^\/(\S*)\s*(.*)$/); if (/^sound$/i.test(c)) return t.say(soundSwitch(l, t)); if (/^(help|\?)$/i.test(c)) return t.say('|07/sound turns the games\' bell on or off. /who lists members. /page name message sends a quick message. /w name message whispers. /report name reason tells the operators. =x logs off at once.');
  for (const m of modules.values()) if (m.x.slash && allowed(l, m.id) && await m.x.slash(l, s, t)) return; t.say(`|12There is no command /${safe(c)}. Type /help.`);
}

export async function open(l, t, target, item) {
  const [k, v] = target.split(/:(.*)/s);
  switch (k) {
    case 'admin': return console_(l, t); case 'continue': return goOn(l, t); case 'menu': return menu(l, t, item.id, item.label); case 'url': t.say(`|07Open this in a browser: |15${safe(v)}`); return t.pause();
    case 'page': return run_(l, t, 'pages', v); case 'door': return run_(l, t, 'doors', v); case 'dial': return run_(l, t, 'dial', { open: v }); case 'module': return run_(l, t, v);
  }
}
// The games somebody has going. One that waits for them comes first.
async function goOn(l, t) {
  for (;;) {
    const g = playing(l); if (!g.length) return t.say('|07You have no game going at the moment.'); t.say(); t.rule('Continue playing'); const wide = Math.min(t.cols, 100) - 32;
    await t.page(g.map((x, i) => `|14${pad(i + 1, 3, true)} |15${pad(safe(x.name).slice(0, 24), 25)} ${x.now ? '|10' : '|07'}${safe(x.text).slice(0, wide - (x.terminal ? 0 : 14))}${x.terminal ? '' : '|08  in a browser'}`));
    const s = (await t.line('|03Number to go on with, |14X|03 to leave: ')).trim(); if (!s || /^x$/i.test(s)) return; const x = g[num(s) - 1]; if (!x) continue;
    if (!x.terminal) { t.say(`|07Go on in a browser: |15${cfg('public_url')}/${x.to}`); await t.pause(); continue; } try { await run_(l, t, x.id); } catch (e) { oops(t, e); }
  }
}
async function run_(l, t, id, arg) {
  const m = moduleFor(l, id); need(!isGuest(l.user) || m.x.guest === true || LOOK.has(id), JOIN, 403); l.at(m.name); if (!m.terminal) { t.say(`|07${safe(m.name)} needs a browser: |15${cfg('public_url')}`); return t.pause(); }
  const was = [l.inModule || '', l.onModule || null]; if (!arg && !l.quick && await showScreen(l, t, id) && m.x.clears) await t.pause(); // some games wipe the screen as they start
  l.inModule = id; try { return await m.terminal(l, t, { safe, pad, wrap, bare, spaced, when, size, num, oops: e => oops(t, e), soundSwitch: () => soundSwitch(l, t), keep: () => keep(l, t), open: (other, what) => run_(l, t, other, what === undefined ? undefined : { open: what }) }, arg); } catch (e) { if (!(e instanceof Hangup) || !t.evicted || t.dead) throw e; } finally { [l.inModule, l.onModule] = was; /* one part can open another, such as Search */ l.at(was[0] ? modules.get(was[0])?.name || 'Main menu' : 'Main menu'); const why = t.evicted; t.evicted = ''; if (why && !t.dead) { t.say(); t.say(`|14${why}`); } }
}

async function console_(l, t) {
  for (;;) {
    const ls = admin.liveLines(l), sys = l.can('SYSOP'); t.say(); t.rule('Operator console'); await t.page(ls.map(x => `|14${pad(x.num, 4)}|15${pad(safe(x.name || '(signing in)'), 22)}|07${pad(x.kind, 9)}${pad(safe(x.where), 26)}|08${x.ip}`)); t.say(); if (sys) t.say('|14C|03 number credits and a reason, such as |07C 3 50 for the drawing|03, |14I|03 number shows a member'); const s = (await t.line(`|14L|03ive, |14H|03 number hangs up, |14A|03 text announces, ${sys ? '|14M|03odules, ' : ''}|14Enter|03 refreshes, |14X|03 leaves: `)).trim(); if (/^x$/i.test(s)) return;
    try { let m; if ((m = s.match(/^h\s+(\d+)$/i))) admin.hangup(l, { num: m[1] }); else if ((m = s.match(/^a\s+(.+)$/i))) admin.announce(l, { text: m[1] }); else if (/^m$/i.test(s) && sys) await modulesScreen(l, t); else if (/^l$/i.test(s)) await live(l, t); else if (sys && (m = s.match(/^c\s+(\d+)\s+([+-]?\d+)\s*(.*)$/i))) { const x = ls.find(y => y.num === +m[1] && y.id); need(x, 'There is nobody with that number.'); const r = admin.rpc['admin.credits'](l, { id: x.id, n: Number(m[2]), why: m[3] }); t.say(`|10${safe(x.name)} has ${r.credits} credits now.`); } else if (sys && (m = s.match(/^i\s+(\d+)$/i))) { const x = ls.find(y => y.num === +m[1] && y.id); need(x, 'There is nobody with that number.'); await memberScreen(l, t, x.id); } } catch (e) { oops(t, e); }
  }
}
// Who is on and what happens, as it happens, until a key is pressed.
async function live(l, t) {
  if (!t.colour) return t.say('|07This needs a terminal that can move its cursor.'); const p = t.key(), sys = l.can('SYSOP'), mins = ms => `${Math.floor(ms / 60000)}`; let had = ''; t.cls();
  for (;;) {
    l.last = now(); const w = Math.min(t.cols, 120) - 1, fit = s => bare(s).length > w ? pad(bare(s), w) : s, ls = admin.liveLines(l), log = sys ? admin.log(l, {}) : [], room = t.rows - 6, up = sys ? Math.max(3, room - Math.min(log.length, Math.floor(room / 2))) : room;
    const rows = [`|11${pad(`${ls.length} on ${safe(cfg('board_name'))}`, Math.max(10, w - 22))}|08any key goes back`, `|03${pad('No.', 4)}${pad('Member', 21)}${pad('By', 9)}${pad('Doing', w - 48)}${pad('On', 5, true)}${pad('Idle', 6, true)}`, ...ls.slice(0, up).map(x => fit(`|14${pad(x.num, 4)}|15${pad(safe(x.name || '(signing in)').slice(0, 20), 21)}|07${pad(x.kind, 9)}${pad(safe(x.where).slice(0, w - 49), w - 48)}${pad(mins(x.on), 5, true)}${pad(mins(x.idle), 6, true)}`)), ...(ls.length > up ? [`|08and ${ls.length - up} more`] : [])];
    if (sys) { const left = Math.max(0, t.rows - rows.length - 3); rows.push('', '|11What happened', ...log.slice(0, left).map(r => fit(`|08${when(r.at).slice(11)} |07${pad(safe(r.who).slice(0, 18), 19)}|15${safe(r.what).slice(0, w - 26)}`))); }
    const s = rows.slice(0, t.rows - 1).join('\n'); if (s !== had) { had = s; t.text('\x1b[H'); for (const r of s.split('\n')) { t.out(r); t.text('\x1b[K\r\n'); } t.text('\x1b[J'); }
    let tm; const hit = await Promise.race([p.then(() => true), new Promise(ok => { tm = setTimeout(ok, 1000, false); })]).finally(() => clearTimeout(tm)); if (hit) return t.cls();
  }
}
async function memberScreen(l, t, id) {
  const m = admin.rpc['admin.member'](l, { id }); t.say(); t.rule(safe(m.name)); t.say(`|07${safe(m.class)}, ${m.status}, ${m.calls} visits, ${Math.round(m.minutes / 60)} hours, |15${m.unlimited ? 'unlimited' : m.credits} credits`); t.say(`|08Joined ${when(m.created)}, last here ${when(m.last_call)}`);
  await t.page([...(m.ledger.length ? ['', '|11Credits', ...m.ledger.slice(0, 10).map(r => `|08${when(r.at)} ${r.n > 0 ? '|10' : '|12'}${pad((r.n > 0 ? '+' : '') + r.n, 7, true)} |07${safe(r.why)}${r.by ? `|08, ${safe(r.by)}` : ''}`)] : []), '', '|11What they did', ...m.log.map(r => `|08${when(r.at)} |07${safe(r.what)}`)]); await t.pause();
}
// The same switches and settings the browser's Console has, one line at a time.
async function modulesScreen(l, t) {
  for (;;) {
    const ms = admin.mods(l); t.say(); t.rule('Modules'); await t.page(ms.map((m, i) => `|14${pad(i + 1, 3, true)} ${m.enabled ? '|10on ' : '|08off'} |15${pad(safe(m.name), 24)}|07${m.settings ? `${m.settings} settings` : ''}${m.lock ? `  |14${safe(m.lock)}` : ''}`)); t.say();
    const m = ms[num(await t.line('|03Module number, |14Enter|03 to leave: ')) - 1]; if (!m) return; for (;;) { try { if (!await moduleScreen(l, t, m.id)) break; } catch (e) { oops(t, e); } }
  }
}
async function moduleScreen(l, t, id) {
  const m = admin.modGet(l, { id }), show = f => f.t === 'bool' ? (f.v ? 'yes' : 'no') : f.t === 'select' ? f.options.find(o => o[0] === f.v)?.[1] ?? f.v : f.t === 'lines' ? `${String(f.v).split('\n').length} lines` : String(f.v) || 'blank';
  t.say(); t.rule(safe(m.name)); t.say(`|07${safe(m.descr)}`); t.say(`|03It is |15${m.enabled ? 'on' : 'off'}|03. Key to open it: |15${safe(m.lock) || 'everyone'}`); t.say(); await t.page(m.config.map((f, i) => `|14${pad(i + 1, 3, true)} |07${pad(safe(f.label), 52)} |15${safe(show(f)).slice(0, 22)}`)); t.say();
  const s = (await t.line(`|03Setting number, ${m.required ? '' : `|14T|03urn it ${m.enabled ? 'off' : 'on'}, |14K|03ey, `}|14D|03efaults, |14Enter|03 to go back: `)).trim().toUpperCase(); if (!s || s === 'X') return false; const done = () => { t.say('|10Saved.'); return true; };
  if (s === 'T' && !m.required) { admin.modSave(l, { id, enabled: !m.enabled }); return done(); } if (s === 'K' && !m.required) { admin.modSave(l, { id, lock: await t.line('|03Key to open it, or blank for everyone: ', { max: 60, init: m.lock }) }); return done(); } if (s === 'D') { if (await t.yes(`Put every ${safe(m.name)} setting back to normal?`)) { admin.modSave(l, { id, reset: true }); done(); } return true; }
  const f = m.config[num(s) - 1]; if (!f) return true; if (f.hint) for (const x of wrap(safe(f.hint), Math.min(78, t.cols - 1))) t.say('|08' + x); if (f.t === 'lines') { for (const x of String(f.v).split('\n')) t.say('|07' + safe(x)); t.say('|07Change this one in a browser.'); return true; }
  let v; if (f.t === 'bool') v = !f.v; else if (f.t === 'select') { f.options.forEach((o, i) => t.say(`  |14${i + 1} |07${safe(o[1])}`)); const o = f.options[num(await t.line('|03Your choice: ')) - 1]; if (!o) return true; v = o[0]; } else v = await t.line(`|03${safe(f.label)}: `, { max: 200, init: String(f.v) }); admin.modSave(l, { id, values: { [f.k]: v } }); return done();
}
