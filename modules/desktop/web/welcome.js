// Welcome: what is new, who is here, what is on and what can be gone on with. Members choose which parts show, and in what order.
import { h, inline, plural, stamp } from '/ui.js';
import { call, client, fileOf, guest, has, state, style } from '/app.js';
import { icon } from './icons.js';

export const PARTS = { first: 'First steps', since: 'Since your last visit', today: 'Happening today', playing: 'Continue playing', friends: 'Friends', sysop: 'From the sysop', news: 'News' }, USUAL = Object.keys(PARTS);
export const layoutOf = f => { const o = (f?.order || []).filter(k => PARTS[k]); if (o.length && !o.includes('first')) o.unshift('first'); return { order: [...o, ...USUAL.filter(k => !o.includes(k))], hide: f?.hide || [], shut: f?.shut || [] }; };
const btn = (label, fn, cls = '') => h('button', { class: 'btn ' + cls, type: 'button', onclick: fn }, label), hours = () => new Date().getHours(), hi = () => hours() < 5 ? 'Good evening' : hours() < 12 ? 'Good morning' : hours() < 18 ? 'Good afternoon' : 'Good evening';

// ctx: desk(), me(), go(to), friends(), im(name), add friend, others(), isOn(name), whereIs, picOf(to), control(part), choose(), keep(part, value), front() what they chose, openAccount(), x()
export function welcomeWindow(ctx) {
  const wm = ctx.desk().wm; if (wm.get('welcome')) return wm.get('welcome').focus();
  wm.open('welcome', { kind: 'front', title: `Welcome, ${ctx.me()}`, icon: 'home', w: 740, h: 540, x: ctx.x(), y: 14, cls: 'ld-welcome', build: async w => {
    let d = null, panels = new Map(), bad = ''; const line = h('p', {}, ''), logo = h('img', { alt: '', hidden: true }), banner = h('p', { class: 'ld-banner', hidden: true }), above = h('div', { class: 'ld-above', hidden: true }), hello = h('div', { class: 'ld-hello' }, logo, h('h1', {}, `${hi()}, `, h('em', {}, ctx.me())), banner, line), grid = h('div', { class: 'ld-front' });
    const row = (pic, text, n, go, lit) => h('button', { class: 'ld-row ld-do' + (lit ? ' lit' : ''), type: 'button', onclick: go }, icon(pic, .67), h('span', {}, text), n === undefined || n === '' ? null : h('b', {}, n)), quiet = t => h('p', { class: 'quiet' }, t), first = () => !guest() && d && !d.prev_call;
    const count = id => state.badges[id] || 0, data = id => d?.panels.find(p => p.id === id)?.data;
    const BODY = {
      // Ticked off as they are done. The board says what is done; only Chat, which it does not keep, is noted here.
      first() {
        const f = ctx.steps(); if (!f) return null; const step = (k, pic, text, go) => h('button', { class: 'ld-row ld-do ld-step' + (f[k] ? ' done' : ''), type: 'button', onclick: go }, h('i', { class: 'ld-tick' }, f[k] ? '✓' : ''), icon(pic, .67), h('span', {}, text, f[k] ? h('span', { class: 'ld-unseen' }, ', done') : null)), hi_ = ctx.design()?.hello;
        const l = [has('chat') && step('chat', 'chat', 'Say hello in Chat', () => ctx.go('chat')), has('forums') && step('post', 'forums', 'Introduce yourself in the forums', () => ctx.go('forums')), step('about', 'account', 'Say something about yourself', () => ctx.go('account')), step('look', 'control', 'Choose how the desktop looks', () => ctx.control('look')), step('friend', 'friends', 'Put somebody on your list of friends', () => ctx.go('friends'))].filter(Boolean);
        return [hi_ ? h('p', { class: 'ld-greet' }, inline(hi_)) : null, ...l, h('div', { class: 'ld-foot' }, btn(l.every(x => x.classList.contains('done')) ? 'All done. Put this away' : 'Put this away', ctx.noSteps))];
      },
      since() {
        const l = [], mail = count('mail'), posts = count('forums'), files = (data('libs') || []).filter(f => d.prev_call && f.at > d.prev_call).length, polls = !guest() && data('polls')?.length || 0; if (guest()) l.push(row('account', 'Create an account', '', ctx.openAccount));
        if (mail) l.push(row('mail', mail > 1 ? 'New letters' : 'New letter', mail, () => ctx.go('mail/unread'), true)); if (ctx.desk().drafts) l.push(row('write', plural(ctx.desk().drafts, 'letter') + ' not sent', '', () => ctx.go('mail/drafts'))); if (posts) l.push(row('forums', posts > 1 ? 'New posts' : 'New post', posts, () => ctx.go(guest() ? 'forums' : 'forums/new'))); if (files) l.push(row('files', files > 1 ? 'New files' : 'New file', files, () => ctx.go('libs'))); if (polls) l.push(row('polls', polls > 1 ? 'Polls to vote in' : 'A poll to vote in', polls > 1 ? polls : '', () => ctx.go('polls')));
        // The co-sysop and other parts that count something of their own.
        for (const m of state.mods) if (!['mail', 'forums', 'chat', 'polls', 'libs', 'desktop'].includes(m.id) && count(m.id)) l.push(row(m.id, m.name, count(m.id), () => ctx.go(m.views[0] || 'module/' + m.id)));
        return l.length > (guest() ? 1 : 0) ? l : [...l, guest() && d ? null : quiet(d ? 'Nothing new. You could:' : 'Looking…'), ...(d ? [has('forums') && row('forums', 'Browse the forums', '', () => ctx.go('forums')), !guest() && has('mail') && row('write', 'Write to somebody', '', () => ctx.go('mail/new')), row('menu', 'See everything on the board', '', () => ctx.go('menu'))] : [])];
      },
      friends() {
        if (guest()) return null; const f = ctx.friends(), on = f.filter(ctx.isOn), rest = ctx.others().filter(x => !f.some(n => n.toLowerCase() === x.name.toLowerCase())).length;
        return [...on.slice(0, 6).map(n => { const at = ctx.whereIs(n); return row('im', n, at?.away ? 'away' : '', () => ctx.im(n)); }), on.length > 6 ? quiet(`and ${on.length - 6} more`) : null, on.length ? null : quiet(f.length ? 'None of them are on.' : 'Add the people you look for here.'), row('friends', f.length ? 'See the whole list' : 'Open Friends', '', () => ctx.go('friends')), rest ? row('who', `${plural(rest, 'other member')} online`, '', () => ctx.go(has('who') ? 'who' : 'friends')) : null];
      },
      today() { if (!has('calendar')) return null; const es = data('calendar') || [], now = es.filter(e => new Date(e.at).toDateString() === new Date().toDateString() || e.at < Date.now()), show = now.length ? now : es, cal = panels.get('calendar'); return [show.length && cal?.rows ? (h('div', {}, now.length ? null : quiet('Nothing today. Coming up:'), cal.rows(show.slice(0, 5), draw))) : quiet(d ? 'Nothing is planned.' : 'Looking…'), h('div', { class: 'ld-foot' }, btn('Open the calendar', () => ctx.go('calendar')))]; },
      playing() { const l = d?.playing || []; return l.length ? l.slice(0, 5).map(p => row(p.id, p.name, p.text, () => ctx.go(p.to), p.now)) : [quiet(d ? 'Games you have played show here.' : 'Looking…'), row('games', 'See the games', '', () => { const g = state.menu.find(m => m.target === 'menu' && /game/i.test(m.label)); ctx.go(g ? 'menu/' + g.id : 'menu'); })]; },
      sysop() { const b = panels.get('pages'), l = [d?.greeting ? h('p', { class: 'ld-greet' }, inline(d.greeting)) : null, b?.el || null].filter(Boolean); return l.length ? l : null; },
      news() { const l = [...panels].filter(([id, p]) => p.el && !['pages', 'calendar', 'polls'].includes(id)).map(([, p]) => p.el); return bad ? [quiet(bad)] : l.length ? l : d ? null : [quiet('Looking for news…')]; },
    };
    const put = async f => { if (await ctx.keep('front', f)) draw(); };
    function draw() {
      const f = layoutOf(ctx.front()), held = grid.contains(document.activeElement) && document.activeElement.dataset.fold; line.replaceChildren(...(d?.prev_call ? ['You were last here ', stamp(d.prev_call), '. '] : [`This is ${ctx.name()}. `]), (n => n ? `${plural(n, 'other member')} online.` : 'You have the board to yourself.')(ctx.others().length));
      const D = ctx.design() || {}, says = ctx.banner(), F = D.featured && ctx.there(D.featured.to) ? D.featured : null; logo.hidden = !ctx.logo(); if (ctx.logo() && logo.getAttribute('src') !== ctx.logo()) logo.src = ctx.logo(); banner.hidden = !says; banner.textContent = says;
      above.replaceChildren(...[F ? h('button', { class: 'ld-front-one', type: 'button', onclick: () => ctx.go(F.to) }, icon(ctx.picOf(F.to), 1), h('span', {}, F.text || ctx.nameOf(F.to))) : null, ctx.offer() ? h('div', { class: 'ld-offered' }, h('span', {}, 'This board has a look of its own now.'), btn('Use it', () => ctx.take(true), 'primary'), btn('Keep mine', () => ctx.take(false))) : null].filter(Boolean)); above.hidden = !above.children.length;
      grid.replaceChildren(...f.order.filter(k => !f.hide.includes(k)).map(k => { let b; try { b = BODY[k](); } catch (e) { console.error('welcome:', k, e); b = null; } if (!b) return null; const shut = f.shut.includes(k), name = k === 'today' && !(data('calendar') || []).some(e => new Date(e.at).toDateString() === new Date().toDateString()) ? 'Calendar' : k === 'since' && first() ? 'Look around' : k === 'since' && guest() ? 'Start here' : PARTS[k]; return h('section', { class: `ld-part ${k}${shut ? ' shut' : ''}` }, h('h2', {}, h('button', { type: 'button', 'data-fold': k, 'aria-expanded': String(!shut), onclick: () => put({ ...f, shut: shut ? f.shut.filter(x => x !== k) : [...f.shut, k] }) }, h('i', { class: shut ? 'tri' : 'tri down' }), name)), shut ? null : h('div', {}, b.filter(Boolean))); }).filter(Boolean)); if (held) grid.querySelector(`[data-fold=${held}]`)?.focus();
    }
    const small = h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: ctx.starts(), onchange: e => ctx.setStarts(e.target.checked) }), h('span', {}, 'Show this when the desktop opens'));
    w.body.append(hello, above, grid, h('div', { class: 'ld-foot' }, small, btn('Choose what shows here', ctx.choose))); w.draw = draw; draw(); let turn = 0;
    // When there is little room left between the greeting and the foot, everything scrolls together.
    const fits = () => { const foot = w.body.lastElementChild, left = w.body.clientHeight - hello.offsetHeight - above.offsetHeight - foot.offsetHeight; w.body.classList.toggle('tight', w.body.clientHeight > 0 && left < 190); }, watch = new ResizeObserver(fits); for (const e of [w.body, hello, above, w.body.lastElementChild]) watch.observe(e);
    // One part that does not work leaves the others as they are.
    w.load = async () => { const mine = ++turn; try { const x = await call('home.get'); if (mine !== turn) return; bad = ''; const got = new Map(); await Promise.all(x.panels.filter(p => p.id !== 'desktop').map(async p => { try { const m = await client(p.id), own = state.mods.find(y => y.id === p.id); if (own?.style) await style(fileOf(own, own.style)); if (m) got.set(p.id, { rows: m.rows, el: m.panel && p.id !== 'calendar' ? m.panel(p.data, { redraw: () => { got.get(p.id).el = null; draw(); } }) : null }); } catch (e) { console.error('desktop news:', e); } })); if (mine !== turn) return; d = x; panels = new Map(x.panels.filter(p => got.has(p.id)).map(p => [p.id, got.get(p.id)])); } catch (e) { bad = e.message; } draw(); };
    w.onclose = () => { turn++; watch.disconnect(); }; await w.load();
  } });
}

// Which parts show, and in what order.
export function choosePart(ctx) {
  const wm = ctx.desk().wm; if (wm.get('frontparts')) return wm.get('frontparts').focus(); wm.open('frontparts', { title: 'What Welcome shows', icon: 'home', w: 330, h: 330, cls: 'ld-parts', build: w => {
    const list = h('ul', { class: 'ld-list' }), save = async f => { if (await ctx.keep('front', f)) { w.draw(); wm.get('welcome')?.draw(); } }; w.draw = () => { const f = layoutOf(ctx.front()), held = list.contains(document.activeElement) && document.activeElement.dataset.k, move = (k, by) => { const o = [...f.order], i = o.indexOf(k); o.splice(i, 1); o.splice(i + by, 0, k); save({ ...f, order: o }); };
      list.replaceChildren(...f.order.map((k, i) => h('li', {}, h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !f.hide.includes(k), 'data-k': 'c' + k, onchange: e => save({ ...f, hide: e.target.checked ? f.hide.filter(x => x !== k) : [...f.hide, k] }) }), h('span', {}, PARTS[k])), h('button', { class: 'btn', type: 'button', 'data-k': 'u' + k, 'aria-label': `Move ${PARTS[k]} up`, disabled: !i, onclick: () => move(k, -1) }, '▴'), h('button', { class: 'btn', type: 'button', 'data-k': 'd' + k, 'aria-label': `Move ${PARTS[k]} down`, disabled: i === f.order.length - 1, onclick: () => move(k, 1) }, '▾')))); if (held) list.querySelector(`[data-k=${held}]`)?.focus(); };
    w.body.append(h('p', {}, 'Tick what you want, and move it up or down.'), list, h('div', { class: 'ld-foot' }, btn('Usual order', () => save(null)), btn('Close', () => w.close(), 'primary'))); w.draw(); } });
}
