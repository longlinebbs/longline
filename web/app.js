// The browser client's shell: connection, sign-in, line board, menu, routes.
import { $, h, toast, ago, confirmBox, dialog, field, clock, links, plural, prose, working, MISMATCH } from './ui.js';
import { still } from './terminal.js';
// The drawing at the top of a page, where the sysop has one there.
const artFor = (r, own) => r[0] === 'menu' ? state.menu.flatMap(m => [m, ...(m.items || [])]).find(m => String(m.id) === r[1])?.screen && 'menu:' + r[1] : r[0] === 'module' ? !r[2] && state.mods.find(m => m.id === r[1])?.screen && r[1] : own?.screen && r.length === 1 && own.views[0] === r[0] && own.id;
import { views } from './views.js';
import { isLetter, letter } from './letters.js';

// The browser says once, early, that this page can be installed as an app. Its own button works as before, and pages here can ask too.
// Leaves the board for good, in the Windows client: it disconnects and brings up its phone book. Browsers do not let a page close its own window,
// not even that of an installed app, so nothing should offer it there.
export const exit = / LonglineClient\//.test(navigator.userAgent) ? () => { location.href = 'longline:exit'; } : null;
export const install = { ask: null, app: () => matchMedia('(display-mode: standalone), (display-mode: window-controls-overlay), (display-mode: minimal-ui)').matches || navigator.standalone === true };
addEventListener('beforeinstallprompt', e => { install.ask = async () => { install.ask = null; await e.prompt(); const r = await e.userChoice; return r.outcome === 'accepted'; }; dispatchEvent(new Event('can-install')); });
export const state = { me: null, line: 0, who: [], menu: [], mods: [], badges: {}, terminal: null, on: new Map() };
const app = $('#app'); let ws, seq = 0, tries = 0, stopView = null, refused = ''; const waits = new Map(), modSubs = new Set();

/* ---------- connection ---------- */
export function call(m, a) { return new Promise((ok, no) => { if (ws?.readyState !== 1) return no(new Error('You are disconnected. Reconnecting now.')); const id = ++seq, w = working(), late = () => setTimeout(() => { waits.delete(id); w.end(); no(Object.assign(new Error('The board took too long to answer. Try again.'), { unsure: true })); }, 30000), x = { ok: r => { w.end(true); ok(r); emit('called', m); }, no: e => { w.end(); no(e); }, t: late(), step(d) { clearTimeout(x.t); x.t = late(); if (d.s) w.step(d.s, d.part); } }; waits.set(id, x); ws.send(JSON.stringify({ id, m, a })); }); }
export const api = async (p, d) => { const w = working(); let good = false; try { const r = await fetch('/api/' + p, d ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) } : {}); const x = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(x.error || 'The board did not answer.'), { code: r.status }); good = true; return x; } finally { w.end(good); } };
export const on = (ev, fn) => { if (!state.on.has(ev)) state.on.set(ev, new Set()); state.on.get(ev).add(fn); return () => state.on.get(ev).delete(fn); };
export const emit = (ev, d) => state.on.get(ev)?.forEach(f => f(d));
function connect() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); let opened = false;
  ws.onmessage = e => { const d = JSON.parse(e.data); if (d.p) waits.get(d.p)?.step(d); else if (d.id) { const w = waits.get(d.id); if (!w) return; waits.delete(d.id); clearTimeout(w.t); d.e ? w.no(Object.assign(new Error(d.e), { code: d.code })) : w.ok(d.r); } else { if (d.ev === 'hello') { opened = true; tries = 0; } incoming(d.ev, d.d); } };
  ws.onclose = async e => {
    for (const w of waits.values()) { clearTimeout(w.t); w.no(Object.assign(new Error('The connection was lost.'), { unsure: true })); } waits.clear(); if (refused || e.code === 4001 || e.code === 4002) return offline(refused || 'You were disconnected.'); $('.shell')?.classList.add('down');
    if (!opened) { try { const f = await api('front'); if (!f.user) return signedOut(f); if (tries >= 2 && !$('.shell')) noLive(); } catch { /* still down */ } } setTimeout(connect, Math.min(15000, 500 * 2 ** tries++));
  };
}
// The board answers, but the live connection that carries everything does not open. It keeps trying behind this.
function noLive() { if ($('.nolive')) return; app.replaceChildren(h('main', { class: 'gate nolive' }, h('h1', {}, 'Cannot connect'), h('p', {}, 'You are signed in, but your browser or network is blocking the live connection this board needs. Some work, school and VPN connections do that. Try another network or browser. The board keeps trying meanwhile.'), h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => location.reload() }, 'Try again'), h('button', { class: 'btn', onclick: signOut }, 'Sign out')))); }
function offline(text) { refused = ''; ws = null; app.replaceChildren(h('main', { class: 'gate' }, h('h1', {}, 'Disconnected'), h('p', {}, text), h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => location.reload() }, 'Connect again'), h('button', { class: 'btn', onclick: signOut }, 'Sign out')))); }
export const nudge = async () => { try { if (has('notices')) await (await client('notices')).nudge(); } catch { /* not important */ } }; // offers to tell them about the answer
// `after` makes a page to show in place of the sign-in page, once the board says that the member has gone.
export async function signOut(after) { if (state.me?.guest && !await confirmBox('Leave the board?', 'Leaving ends your guest session. Create an account first to keep what you have won or built. Games that run in your browser can’t transfer guest progress.', 'Leave')) return; try { if (has('notices') && ws) await (await client('notices')).leaving(); } catch { /* signing out anyway */ } let gone = true; try { await api('logout', {}); } catch { gone = false; /* signing out anyway */ }
  if (typeof after === 'function' && gone) { stopView?.(); stopView = null; if (ws) { ws.onclose = ws.onmessage = null; ws.close(); ws = null; } for (const w of waits.values()) clearTimeout(w.t); waits.clear(); state.me = null; dispatchEvent(new Event('ll-signed-out')); history.replaceState(null, '', location.pathname); document.body.dataset.view = 'bye'; document.title = state.name; app.replaceChildren(after()); app.querySelector('[autofocus]')?.focus(); return; } location.hash = ''; location.reload(); }

// Every tab of a browser shares one sign-in. When another tab signs in as somebody else, this one stops, so nothing is sent or fetched under the wrong name.
const tabs = window.BroadcastChannel && new BroadcastChannel('longline'); if (tabs) tabs.onmessage = e => { if (!state.me || !e.data?.id || e.data.id === state.me.id) return; refused = `This browser is now signed in as ${e.data.name}, in another tab.`; ws?.close(); };
function incoming(ev, d) {
  switch (ev) {
    case 'hello': if (state.boot && d.boot !== state.boot) return location.reload(); state.boot = d.boot; Object.assign(state, { me: d.me, mood: d.mood, line: d.line, name: d.name, version: d.version }); document.title = d.name; links.me = d.me.id; links.myName = d.me.name; tabs?.postMessage({ id: d.me.id, name: d.me.name }); theme(); refreshShell(true); break;
    case 'mood': state.mood = d; drawBoard(); break;
    case 'me': state.me = d; theme(); drawBoard(); break; case 'who': state.who = d; links.names = d.map(w => w.name); drawBoard(); break; case 'menu': refreshShell(); break;
    case 'bye': refused = d.text; break;
    case 'notice': knock(d.from ? `${d.from}: ${d.text}` : d.text, d.from ? 'loud' : '', d.href ? ['Open', () => { location.hash = d.href; }] : undefined); if (d.from) ping('notice', d.from, d.text); break;
    case 'module': modSubs.forEach(f => f(d)); return;
  } emit(ev, d); // the rest is for whichever module understands it
}

/* ---------- modules ---------- */
const clients = new Map(), started = new Set();
export const has = id => state.mods.some(m => m.id === id);
// Where a module's file is. One that was replaced while the board ran has a new address, so that the browser does not go on using the old file.
export const assetOf = (m, f) => `/assets/${m.id}${m.a ? '@' + m.a : ''}/${String(f).split('/').map(encodeURIComponent).join('/')}`; // one of the big files of a module
export const fileOf = (m, f) => `/modules/${m.id}${m.v ? '@' + m.v : ''}/${f}`;
// A module's stylesheet. It is on before the page that needs it is shown, and stays until another page has taken its place, so nothing is ever seen without it.
const sheets = new Map();
export function style(href) {
  let s = sheets.get(href); if (!s) { const link = h('link', { rel: 'stylesheet', href }); s = { link, ready: new Promise(ok => { link.onload = () => { if (!s.used) link.sheet.disabled = true; ok(); }; link.onerror = () => { sheets.delete(href); link.remove(); ok(); }; setTimeout(ok, 4000); }) }; sheets.set(href, s); document.head.append(link); }
  s.used = true; if (s.link.sheet) s.link.sheet.disabled = false; return s.ready;
}
const undress = () => { for (const s of sheets.values()) if (!s.used && s.link.sheet) s.link.sheet.disabled = true; };
// Loads a module's browser code the first time it is wanted.
export async function client(id) { const m = state.mods.find(x => x.id === id); if (!m?.web) return null; const k = fileOf(m, m.web); if (!clients.has(k)) clients.set(k, import(k).catch(e => { clients.delete(k); throw e; })); return clients.get(k); }
async function startModules() { for (const m of state.mods) if (m.background && !started.has(m.id)) { started.add(m.id); try { (await client(m.id)).start?.({ ping }); } catch (e) { started.delete(m.id); console.error(m.id, e); } } }
export function setBadge(id, n) { state.badges[id] = n; drawNav(); }
export const onModule = (id, fn) => { const f = m => m.id === id && fn(m.d); modSubs.add(f); return () => modSubs.delete(f); };
// Something other people did, told in the corner of the page. It goes through here so that nobody who asked not to be disturbed is, and so that a page
// such as the desktop can tell it in its own way: `porter.knock` returns true when it has, and `porter.ping` false for no sound or notice, or what the notice may say.
export const moodText = w => !w.away ? '' : `${{ busy: 'Busy', dnd: 'Do not disturb' }[w.mood] || 'Away'}${/^(away|busy|do not disturb)$/.test(w.away) ? '' : ': ' + w.away}`; // “Away: walking the dog”
export const porter = { knock: null, ping: null }, quiet = () => state.mood?.state === 'dnd';
export function knock(text, kind = '', action, from = '', what = '') { if (!porter.knock?.({ text, kind, action, from, what }) && !quiet()) toast(text, kind, action); }
let ac; function ping(tag, title, body, from = '') {
  if (quiet()) return; const p = porter.ping?.({ tag, title, body, from }); if (p === false) return; if (p) body = p.body;
  if (state.me?.settings.sounds) try { ac ||= new AudioContext(); const t = ac.currentTime; for (const [i, f] of [[0, 440], [0, 480]]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.06, t + i); g.gain.setValueAtTime(0, t + 0.35); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.36); } } catch { /* no sound */ }
  if (document.hidden && window.Notification?.permission === 'granted') try { new Notification(title, { body, tag, icon: '/icon.svg' }); } catch { /* not allowed */ }
}
export const theme = () => { const t = state.me?.settings.theme || state.theme || 'auto'; document.documentElement.dataset.theme = t; };
// What the page on show depends on. Only a change in this draws it again, so nobody loses what they are typing because something else on the board changed.
const under = () => { const [n = '', id] = route(), v = n || 'home', m = state.mods.find(x => v === 'module' ? x.id === id : x.views.includes(v)); return JSON.stringify([m, ['home', 'menu', 'search'].includes(v) && state.mods.map(x => x.id), v === 'module' || v === 'door' || v === 'terminal' ? state.terminal : 0]); };
export async function refreshShell(first) {
  try { const d = await call('shell'), was = first || under(); Object.assign(state, { me: d.me, menu: d.menu, mods: d.mods, badges: { ...(first ? state.badges : {}), ...d.badges }, theme: d.theme, terminal: d.terminal, who: d.who }); links.person = has('registry'); theme(); if (!$('.shell')) shell(); $('.shell').classList.remove('down'); await startModules(); drawBoard(); drawNav(); if (first || (was !== under() && route()[0] !== 'admin')) render(); } catch (e) { toast(e.message, 'bad'); }
}

/* ---------- sign-in ---------- */
// Pages people may read before they have an account.
const pageLink = p => h('button', { class: 'link', type: 'button', onclick: async () => { try { const x = await api('page/' + p.k); dialog(x.title, x.kind === 'ansi' ? still(x.body, x.title) : prose(x.body), [['Close', '', '']]); } catch (e) { toast(e.message, 'bad'); } } }, p.title);
const contactLink = c => /^https?:\/\//i.test(c) ? h('a', { href: c, rel: 'noopener noreferrer' }, 'Contact') : /^[^\s@]+@[^\s@]+$/.test(c) ? h('button', { class: 'link', type: 'button', onclick: () => mailBox(c) }, 'Contact') : h('span', {}, c);
// Not everybody has a mail program, and some open without the address, so the address itself is shown.
async function mailBox(to) {
  const at = h('p', { class: 'address' }, to), v = await dialog('Contact the sysop', h('div', {}, h('p', {}, 'Write to this address:'), at, h('p', {}, h('a', { href: 'mailto:' + encodeURIComponent(to).replace('%40', '@'), target: '_blank', rel: 'noopener' }, 'Open my mail program'))), [['Copy the address', 'copy'], ['Close', '']]);
  if (v === 'copy') try { await navigator.clipboard.writeText(to); toast('Address copied.'); } catch { toast(`Your browser did not allow copying. The address is ${to}`); }
}
async function front() { let f; try { f = await api('front'); } catch { app.replaceChildren(h('main', { class: 'gate' }, h('h1', {}, 'No answer'), h('p', {}, 'The board is not answering. It may be restarting.'), h('button', { class: 'btn primary', onclick: () => location.reload() }, 'Try again'))); return; } document.title = f.name; if (isLetter(route())) return letter(route(), async name => { signedOut(await api('front'), 'in', name); toast('Your new password is saved. Sign in with it.'); }); if (f.user) return connect(); signedOut(f); }
const SETUP = location.hash.match(/^#setup=(\w+)$/)?.[1] || ''; if (SETUP) history.replaceState(null, '', location.pathname + location.search);
function signedOut(f, mode = f.setup ? 'setup' : 'in', known = '') {
  document.title = f.name; const err = h('p', { class: 'err', role: 'alert' }), inp = (name, type, auto, extra = {}) => h('input', { name, type, autocomplete: auto, required: true, ...extra }); let codeBox = null;
  const fields = mode === 'in' ? [field('Username', inp('name', 'text', 'username', { autofocus: true, maxlength: 24 })), field('Password', inp('pass', 'password', 'current-password'))]
    : mode === 'setup' ? [field('Setup code', inp('code', 'text', 'off', { autofocus: !SETUP, value: SETUP }), f.windows ? SETUP ? 'Filled in already. It shows that you are at the PC that runs the board.' : 'It is in the Longline window on the PC that runs the board. If Longline is installed there, open the board from the Longline icon beside the clock instead: that fills it in.' : 'Find the setup code in the server console. If the board runs as a service, type: sudo journalctl -u longline'), field('Your username', inp('name', 'text', 'username', { maxlength: 24 })), field('Password', inp('pass', 'password', 'new-password'), 'At least 8 characters.'), field('Confirm password', inp('again', 'password', 'new-password', { onchange: e => { const a = form.elements.pass.value; if (a && e.target.value && e.target.value !== a) err.textContent = MISMATCH; } }))]
      : [field('Username', inp('name', 'text', 'username', { autofocus: true, maxlength: 24 }), 'The name other members will see.'), field('Password', inp('pass', 'password', 'new-password'), 'At least 8 characters.'), field('Confirm password', inp('again', 'password', 'new-password', { onchange: e => { const a = form.elements.pass.value; if (a && e.target.value && e.target.value !== a) err.textContent = MISMATCH; } })), field('Where you are', h('input', { name: 'location', maxlength: 60, placeholder: 'Optional' })), f.email ? field('E-mail address', h('input', { name: 'email', type: 'email', autocomplete: 'email', maxlength: 200, placeholder: 'Optional' }), 'For choosing a new password if you forget it, and for news of replies. Other members never see it.') : null, f.question ? field(f.question, inp('answer', 'text', 'off', { maxlength: 200 })) : null, h('input', { name: 'website', class: 'decoy', tabindex: -1, autocomplete: 'off', 'aria-hidden': 'true' }),
        f.pages?.length ? h('label', { class: 'check' }, h('input', { type: 'checkbox', required: true }), h('span', {}, 'I have read ', f.pages.map((p, i) => [i ? ' and ' : '', pageLink(p)]), '.')) : null];
  const btn = h('button', { class: 'btn primary', type: 'submit' }, { in: 'Sign in', setup: 'Create the sysop account', up: 'Create an account' }[mode]);
  const form = h('form', { class: 'signin', novalidate: true, oninput: () => { err.textContent = ''; }, onsubmit: async e => { e.preventDefault(); err.textContent = ''; const bad = [...form.elements].find(i => i.willValidate && !i.checkValidity()); if (bad) { err.textContent = bad.type === 'email' ? 'That does not look like an e-mail address. Mend it, or leave it blank.' : bad.type === 'checkbox' ? 'Tick the box to say you have read them.' : `Fill in: ${bad.closest('label')?.querySelector('span')?.textContent || bad.name}.`; bad.focus(); return; } const { again, ...d } = Object.fromEntries(new FormData(form)); if (mode !== 'in' && again !== d.pass) { err.textContent = MISMATCH; form.elements.again.focus(); form.elements.again.select(); return; } btn.disabled = true; try { const r = await api({ in: 'login', setup: 'setup', up: 'signup' }[mode], d); if (r.pending) { form.replaceChildren(h('h2', {}, 'Thanks for asking'), h('p', {}, 'The sysop will look at your account. Try signing in later.')); return; } if (mode === 'up' && d.email) location.hash = '#/account/email'; connect(); } catch (x) { if (x.code === 428 && !codeBox) { codeBox = field('6-digit code', inp('code', 'text', 'one-time-code', { inputmode: 'numeric' }), 'From your authenticator app.'); btn.before(codeBox); codeBox.querySelector('input').focus(); } else err.textContent = x.message; } finally { btn.disabled = false; } } },
    h('h2', {}, { in: 'Sign in', setup: 'Set up this board', up: 'New member' }[mode]), fields, err, btn, mode !== 'setup' && f.signup !== 'closed' && h('button', { class: 'link', type: 'button', onclick: () => signedOut(f, mode === 'in' ? 'up' : 'in') }, mode === 'in' ? 'New here? Create an account' : 'Already have an account? Sign in'),
    mode === 'in' && f.forgot ? h('button', { class: 'link', type: 'button', onclick: () => forgot(f, form) }, 'Forgot your password?') : null,
    f.client && mode === 'in' && !exit ? h('p', { class: 'clientway' }, h('a', { href: `https://www.longlinebbs.tech/windows.html#board=${encodeURIComponent(location.protocol === 'https:' ? location.host : location.origin)}`, target: '_blank', rel: 'noopener' }, 'Get the Longline Windows Client'), h('span', { class: 'quiet' }, ' to open this board in a window of its own.')) : null,
    f.guests && mode === 'in' ? h('div', { class: 'guestway' }, h('button', { class: 'btn', type: 'button', onclick: async e => { const b = e.currentTarget; b.disabled = true; try { await api('guest', {}); connect(); } catch (x) { err.textContent = x.message; b.disabled = false; } } }, 'Continue as guest'), h('p', { class: 'quiet' }, 'No name, no password. Read, watch and play before you decide.')) : null);
  const foot = [...(f.pages || []).map(pageLink), f.contact ? contactLink(f.contact) : null, f.software ? h('a', { href: 'https://www.longlinebbs.tech/', target: '_blank', rel: 'noopener' }, 'Runs on Longline BBS') : null].filter(Boolean);
  app.replaceChildren(h('main', { class: 'front' }, h('div', { class: 'frontart' }, h('h1', {}, f.name), h('p', { class: 'tag' }, f.tagline), f.page && (f.page.kind === 'ansi' ? still(f.page.body, 'Welcome screen') : h('p', {}, f.page.body)), h('p', { class: 'count' }, f.online ? `${plural(f.online, 'person', 'people')} online` : 'Nobody is online right now')), h('div', { class: 'signside' }, form, foot.length ? h('p', { class: 'frontfoot' }, foot.map((x, i) => [i ? ' ' : '', x])) : null))); if (known) { form.elements.name.value = known; form.elements.pass.focus(); } else form.querySelector('input')?.focus();
}
// Swaps the sign-in form for one question. The answer never says whether there is such a member.
function forgot(f, old) {
  const name = h('input', { name: 'name', autocomplete: 'username', maxlength: 200, required: true, value: old.elements.name?.value || '' }), err = h('p', { class: 'err', role: 'alert' }), btn = h('button', { class: 'btn primary' }, 'E-mail me a link'), back = h('button', { class: 'link', type: 'button', onclick: () => signedOut(f) }, 'Back to signing in');
  const form = h('form', { class: 'signin', novalidate: true, onsubmit: async e => { e.preventDefault(); err.textContent = ''; if (!name.value.trim()) { err.textContent = 'Type your username, or the e-mail address on your account.'; return name.focus(); } btn.disabled = true; try { await api('forgot', { name: name.value }); form.replaceChildren(h('h2', {}, 'Look in your e-mail'), h('p', {}, 'If that account has a confirmed e-mail address, a link is on its way. It works once, for one hour.'), h('p', {}, 'Nothing after a few minutes? Look in the spam folder. If you never gave the board your address, ', f.contact ? ['write to the sysop: ', contactLink(f.contact)] : 'ask the sysop', '.'), back); } catch (x) { err.textContent = x.message; btn.disabled = false; } } },
    h('h2', {}, 'Forgot your password?'), h('p', {}, 'The board can e-mail you a link for choosing a new one.'), field('Username or e-mail address', name), err, btn, back); old.replaceWith(form); name.focus();
}

/* ---------- shell ---------- */
function shell() {
  app.replaceChildren(h('div', { class: 'shell' }, h('a', { class: 'skip', href: '#main', onclick: e => { e.preventDefault(); $('#main').focus(); } }, 'Skip to content'),
    h('header', { class: 'set' }, h('a', { class: 'brand', href: '#/' }, state.name), h('p', { class: 'online' }), h('button', { class: 'hold', onclick: signOut, title: 'Sign out' }, 'Sign out')),
    h('nav', { class: 'dir', 'aria-label': 'Main menu' }), state.me?.guest ? h('div', { class: 'pane' }, h('p', { class: 'guestbar' }, h('span', {}, `You are logged in as ${state.me.name}. `), h('a', { href: '#/account' }, 'Create an account'), ' to post, chat and vote.'), h('main', { id: 'main', tabindex: -1 })) : h('main', { id: 'main', tabindex: -1 }), h('p', { class: 'dropped', role: 'status' }, 'The connection was lost. Reconnecting…')));
}
// One person in two windows counts once.
function drawBoard() { const k = $('.online'); if (k) k.textContent = `${plural(new Set(state.who.map(w => w.name)).size || 1, 'person', 'people')} online`; const s = state.mood?.state; if (k && s) k.append(h('button', { class: 'link', title: 'Press to be available again', onclick: () => call('chat.mood', {}).catch(e => toast(e.message, 'bad')) }, { away: 'You are away', busy: 'You are busy', dnd: 'Do not disturb' }[s])); }
export async function reportCaller(name, mail) {
  const i = h('textarea', { rows: 4, maxlength: 500, required: true, autofocus: true }), v = await dialog(`Report ${name}`, h('div', {}, h('p', {}, mail ? 'The operators will see this message and what you write here.' : 'The operators will see what you write here, and what this member said in chat in the last hour.'), h('label', { class: 'field' }, h('span', {}, 'What is wrong?'), i)), [['Send report', 'yes'], ['Cancel', '']]);
  if (v === 'yes') try { await call('account.report', { name, reason: i.value, mail }); toast('Thank you. The operators have been told.'); } catch (e) { toast(e.message, 'bad'); }
}
export const guest = () => !!state.me?.guest;
// What a guest sees where a member would see a button.
export const joinHint = what => guest() ? h('p', { class: 'joinhint' }, h('a', { href: '#/account' }, 'Create an account'), ` ${what}. It takes a moment, and needs no e-mail address.`) : null;
// Turns a guest into a member, keeping the games they have played.
export async function keep(d, to = '#/') { await api('keep', d); location.hash = to; location.reload(); }
export function callerMenu(w) {
  if (guest() && w.name !== state.me.name) { location.hash = '#/account'; return; }
  if (w.name === state.me.name) { location.hash = '#/account'; return; }
  const b = h('div', {}, h('p', {}, `${w.where}. Online since ${clock(w.since)}${w.away ? `. ${moodText(w)}` : ''}.`), h('label', { class: 'field' }, h('span', {}, 'Send them a quick message'), h('input', { name: 'msg', maxlength: 300, placeholder: 'Come and chat.' })));
  const can = [has('chat') && ['Send message', 'page'], has('mail') && ['Write mail', 'mail'], has('registry') && ['See registry entry', 'reg'], ['Report', 'report', '']].filter(Boolean); if (!has('chat')) b.querySelector('label').remove(); dialog(w.name, b, can).then(async v => { if (v === 'report') reportCaller(w.name); if (v === 'reg') location.hash = '#/registry/' + encodeURIComponent(w.name); if (v === 'mail') location.hash = '#/mail/new/' + encodeURIComponent(w.name); if (v === 'page') try { await call('chat.page', { to: w.name, text: b.querySelector('input').value }); toast(`Message sent to ${w.name}.`); } catch (e) { toast(e.message, 'bad'); } });
}
const mainView = id => state.mods.find(m => m.id === id)?.views[0];
export const linkFor = m => { const [k, v] = m.target.split(/:(.*)/s); return k === 'admin' ? '#/admin' : k === 'menu' ? '#/menu/' + m.id : k === 'page' ? '#/page/' + v : k === 'door' ? '#/door/' + v : k === 'module' ? (mainView(v) ? '#/' + mainView(v).replace(/^home$/, '') : '#/module/' + v) : /^https?:/.test(v) ? v : '#/'; };
const badge = m => state.badges[m.target === 'admin' ? 'cosysop' : m.target.slice(7)] || 0; // the Console shows what the co-sysop asks
const within = (m, cur) => { const href = linkFor(m), v = m.target.startsWith('module:') && state.mods.find(x => x.id === m.target.slice(7))?.views; return cur === href || (href !== '#/' && cur.startsWith(href + '/')) || (!!v && v.includes(cur.replace(/^#\/?/, '').split('/')[0] || 'home')); };
function drawNav() {
  const nav = $('.dir'); if (!nav) return; const cur = location.hash || '#/'; const item = m => { const href = linkFor(m), n = badge(m), act = within(m, cur); const ext = href.startsWith('http'); return h('li', {}, h('a', { href, 'aria-current': act ? 'page' : undefined, target: ext ? '_blank' : undefined, rel: ext ? 'noopener noreferrer' : undefined }, h('kbd', {}, m.hotkey.toUpperCase()), h('span', { class: 'lbl' }, m.label), h('span', { class: 'dots' }), n ? h('span', { class: 'cnt' }, n, h('span', { class: 'sr' }, ' new')) : null), m.items && (act || m.items.some(i => within(i, cur))) ? h('ul', {}, m.items.map(item)) : null); };
  nav.replaceChildren(h('ul', {}, state.menu.map(item)), ...(has('terminal') && state.terminal?.link && !guest() ? [h('a', { class: 'termlink', href: '#/terminal' }, 'Open the terminal')] : [])); const n = (state.badges.mail || 0) + (state.badges.chat || 0); document.title = (n ? `(${n}) ` : '') + state.name;
}
export const route = () => location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
async function render() {
  const main = $('#main'); if (!main) return; stopView?.(); stopView = null; for (const s of sheets.values()) s.used = false; const r = route(), name = r[0] || 'home', own = !views[name] && state.mods.find(m => m.views.includes(name)); document.body.dataset.view = r[0] || 'home'; drawNav(); let gone = false; const subs = []; stopView = () => { gone = true; subs.forEach(f => f()); };
  const ctx = { el: main, args: r.slice(1), listen: (ev, fn) => subs.push(on(ev, d => !gone && fn(d))), cleanup: f => subs.push(f), get gone() { return gone; }, moved: a => { if (!gone) history.replaceState(null, '', '#/' + [r[0], ...a].map(encodeURIComponent).join('/')); }, show: (...k) => { if (!gone) { main.replaceChildren(...(top ? [top] : []), ...k.flat(Infinity).filter(x => x)); undress(); main.scrollTop = 0; } } };
  let top = null; const art = artFor(r, own);
  if (art) { // a drawing that says who is online, or anything else that changes, is drawn again when people come and go
    const picture = d => d.kind === 'text' ? prose(d.body) : still(d.body, 'Drawing'); let shown = null, missed = false, wait = null; ctx.cleanup(() => clearTimeout(wait));
    const again = async () => { const d = await call('screen', { id: art }).catch(() => null); if (!gone && top && d?.body && d.body !== shown.body) { shown = d; top.replaceChildren(picture(d)); } }, later = () => { if (!shown) missed = true; else if (shown.live) { clearTimeout(wait); wait = setTimeout(again, 300); } }; ctx.listen('who', later);
    const d = await call('screen', { id: art }).catch(() => null); if (gone) return; shown = d || {}; if (d?.body) top = h('div', { class: d.kind === 'text' ? 'screentext' : 'screenart' }, picture(d)); if (missed) later();
  }
  try { const v = views[name] || (own && (await Promise.all([client(own.id), own.style && style(fileOf(own, own.style))]))[0]?.views[name]) || views.missing; if (gone) return; await v(ctx); } catch (e) { if (!gone) ctx.show(h('h1', {}, e.code === 404 ? 'Nothing here' : 'That did not work'), h('p', {}, e.message), h('a', { class: 'btn', href: '#/' }, 'Main menu')); } if (!gone && !main.contains(document.activeElement)) main.focus({ preventScroll: true });
}
addEventListener('hashchange', () => { if (isLetter(route())) location.reload(); else render(); });
addEventListener('keydown', e => {
  if (!state.me || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open], .studio')) return; const t = e.target; if (/^(INPUT|TEXTAREA|SELECT|VIDEO)$/.test(t.tagName) || t.isContentEditable) return; if (e.key === 'Escape') { location.hash = '#/'; return; } if (e.key === '/' && has('search')) { location.hash = '#/search'; e.preventDefault(); return; } if (e.key.length !== 1) return;
  const r = route(); let items = state.menu; if (r[0] === 'menu') items = state.menu.flatMap(m => [m, ...(m.items || [])]).find(m => String(m.id) === r[1])?.items || items; const k = e.key.toUpperCase(), m = items.find(i => i.hotkey.toUpperCase() === k); if (m) { const l = linkFor(m); l.startsWith('http') ? open(l, '_blank', 'noopener') : location.hash = l; e.preventDefault(); } else if (k === 'X' && r[0] === 'menu') location.hash = '#/';
});
export { ago };
front();
