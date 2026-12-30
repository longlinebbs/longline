// Mail: folders, a list, a pane to read in, and letters being written. The board keeps the letters, the drafts and the trash; this only shows them.
import { h, act, attachments, clock, composer, confirmBox, dialog, person, plural, prose, toast } from '/ui.js';
import { call, client, has, reportCaller, setBadge, state } from '/app.js';
import { beginReply, quoteAll } from '/replying.js';
import { strip } from './strip.js';
import { icon } from './icons.js';
import { play } from './sounds.js';

const FOLDERS = { inbox: ['Inbox', 'inbox'], unread: ['Unread', 'mail'], starred: ['Starred', 'starred'], drafts: ['Drafts', 'write'], sent: ['Sent', 'sent'], trash: ['Trash', 'trash'] }, EMPTY = { inbox: 'No mail yet.', unread: 'No new mail.', starred: 'No starred letters. Press the star beside one.', drafts: 'No drafts. A letter you do not finish is kept here.', sent: 'You have not sent any mail.', trash: 'The trash is empty.' };
const btn = (label, fn, cls = '') => h('button', { class: 'btn ' + cls, type: 'button', onclick: fn }, label), key = m => (m.box || 'draft') + m.id, ref = m => ({ id: m.id, box: m.box });
const day = at => { const d = new Date(at), n = new Date(); return d.toDateString() === n.toDateString() ? clock(at) : d.toLocaleDateString([], { month: 'short', day: 'numeric', ...(d.getFullYear() === n.getFullYear() ? {} : { year: 'numeric' }) }); };

// ctx: desk(), pref, me(), redraw(), near() names to offer, spare: { all(), put(id, data) } copies in this browser for when the board cannot keep one
export function mailRoom(ctx) {
  const wm = () => ctx.desk().wm, again = () => { const w = wm().get('mail'); w?.load(); }, counted = c => { if (!c || !ctx.desk()) return; ctx.desk().drafts = c.drafts; setBadge('mail', c.unread); ctx.redraw(); wm().get('mail')?.tally(c); };
  const unstar = '☆', starred = '★';

  /* ---------- what can be done to letters ---------- */
  const back = l => act(() => call('mail.back', { items: l }), r => { counted(r.counts); again(); });
  async function bin(l, then) { const n = plural(l.length, 'letter'), r = await act(() => call('mail.remove', { items: l })); if (!r) return; for (const x of l) wm().get(`letter:${x.box}:${x.id}`)?.close(true); toast(r.counts.trash ? `${n} moved to Trash.` : `${n} deleted.`, '', r.counts.trash ? ['Undo', () => back(l)] : undefined); counted(r.counts); then?.(); again(); }
  async function gone(l, then) { if (!await confirmBox(l.length > 1 ? `Delete ${l.length} letters for good?` : 'Delete this letter for good?', 'This cannot be undone.', 'Delete')) return; act(() => call('mail.remove', { items: l, forever: true }), r => { counted(r.counts); then?.(); again(); }); }
  const star = (l, on) => act(() => call('mail.star', { items: l, on }), r => counted(r.counts)), mark = (l, on) => act(() => call('mail.seen', { items: l, on }), r => { counted(r.counts); again(); });
  const reply = async m => { const body = await beginReply(m, state.me.settings.signature); if (body !== null) write({ to: m.from, subject: /^re:/i.test(m.subject) ? m.subject : 'Re: ' + m.subject, reply_to: m.id, body, about: m }); };
  const forward = async m => write({ ...(await client('mail')).forwarding(m), bring: m.files.length ? { id: m.id, box: m.mine ? 'out' : 'in' } : null });

  // One letter, in the pane or in a window of its own. `then` runs when it has gone somewhere else.
  function sheet(m, then, own) {
    const real = !m.from.includes('@'), it = [{ id: m.id, box: m.mine ? 'out' : 'in' }], st = h('button', { class: 'ld-star', type: 'button', 'aria-pressed': String(m.star), title: m.star ? 'Take the star off' : 'Star', 'aria-label': 'Star', onclick: async () => { if (await star(it, !m.star)) { m.star = !m.star; st.textContent = m.star ? starred : unstar; st.setAttribute('aria-pressed', String(m.star)); again(); } } }, m.star ? starred : unstar);
    return [h('div', { class: 'ld-subject' }, m.gone ? null : st, h('h1', {}, m.subject)), h('dl', { class: 'ld-meta' }, h('dt', {}, 'From'), h('dd', {}, real ? person(m.from) : m.from), h('dt', {}, 'To'), h('dd', {}, m.to.map(t => t.to_name + (m.mine && t.read_at ? ' (read)' : '')).join(', ')), h('dt', {}, 'Date'), h('dd', {}, new Date(m.at).toLocaleString([], { dateStyle: 'long', timeStyle: 'short' }))), h('div', { class: 'ld-paper', tabindex: 0 }, prose(m.body), attachments(m.files)),
      h('div', { class: 'ld-foot' }, ...(m.gone ? [btn('Put back', () => { back(it); then(); }, 'primary'), btn('Delete for good', () => gone(it, then))] : [!m.mine && btn('Reply', () => reply(m), 'primary'), btn('Forward', () => forward(m)), !m.mine && btn('Mark as unread', () => { mark(it, false); then(); }), !m.mine && real && m.from !== ctx.me() && btn('Report', () => reportCaller(m.from, m.id)), btn('Delete', () => bin(it, then))]).filter(Boolean), !own && btn('Open in a window', () => { letter(m.id, it[0].box); }))];
  }
  async function letter(id, box) {
    if (!id) return; const m = await act(() => call('mail.read', { id, box })); if (!m?.id) return; box = m.mine ? 'out' : 'in'; again();
    wm().open(`letter:${box}:${id}`, { kind: 'letter', title: m.subject, icon: 'mail', w: 540, h: 420, cls: 'ld-letterbox', build: w => { w.body.append(...sheet(m, () => w.close(), true)); } });
  }

  /* ---------- the mailbox ---------- */
  function mailbox(folder) {
    if (folder && !Object.hasOwn(FOLDERS, folder)) folder = ''; const was = wm().get('mail'); if (was) { was.focus(); if (folder) was.turn(folder); else was.load(); return; }
    wm().open('mail', { kind: 'mailbox', title: 'Mail', icon: 'mail', w: 800, h: 560, cls: 'ld-mail', build: w => {
      let now = folder || (state.badges.mail ? 'unread' : 'inbox'), rows = [], more = false, turn = 0, busy = false, loading = true, q = '', cur = null, open = null, reading = 0, n = {}; const picked = new Set(); let pane = ctx.pref.get('mailpane') !== '0';
      const side = strip(h('div', { class: 'ld-folders', role: 'tablist', 'aria-label': 'Folders' })), list = h('div', { class: 'ld-list ld-letters', role: 'group', 'aria-label': 'Letters' }), view = h('div', { class: 'ld-view' }), top = h('div', { class: 'ld-foot ld-mailbar' }), find = h('input', { type: 'search', placeholder: 'Search all mail', 'aria-label': 'Search mail', maxlength: 60 }), said = h('p', { class: 'ld-tally', role: 'status' });
      const chosen = () => picked.size ? rows.filter(m => picked.has(key(m))) : rows.filter(m => key(m) === cur), title = () => w.retitle(`Mail: ${q ? 'search' : FOLDERS[now][0]}`);
      const whose = m => now === 'drafts' ? m.to_name || 'Nobody yet' : m.box === 'out' ? (now === 'sent' && !q ? m.to_name : `To ${m.to_name}`) : m.from_name;
      const blank = () => { open = null; view.replaceChildren(h('p', { class: 'quiet' }, rows.length ? now === 'drafts' ? 'Press a draft to go on writing it.' : 'Pick a letter to read it here.' : '')); };
      // The pane shows the letter last asked for, however late the answers come.
      async function show(m) { if (now === 'drafts') return; const mine = ++reading, d = await act(() => call('mail.read', ref(m))); if (mine !== reading) return; if (!d?.id) return w.load(); if (!m.read_at && m.box === 'in') { m.read_at = Date.now(); n.unread = Math.max(0, (n.unread || 0) - 1); } open = key(m); view.replaceChildren(...sheet(d, () => { cur = null; blank(); })); view.querySelector('.ld-paper').scrollTop = 0; draw(); }
      function choose(m) { cur = key(m); if (now === 'drafts') return unfinished(m.id); draw(); if (ctx.compact()) return letter(m.id, m.box); if (pane) show(m); }
      const enter = m => now === 'drafts' ? unfinished(m.id) : letter(m.id, m.box);
      const row = m => h('div', { class: 'ld-letter' + (key(m) === cur ? ' on' : '') + (m.box === 'in' && !m.read_at ? ' new' : ''), 'data-k': key(m) }, h('input', { type: 'checkbox', checked: picked.has(key(m)), 'aria-label': `Pick ${m.subject || 'this one'}`, onchange: e => { e.target.checked ? picked.add(key(m)) : picked.delete(key(m)); tools(); } }),
        now === 'drafts' || now === 'trash' ? null : h('button', { class: 'ld-star', type: 'button', 'aria-pressed': String(m.star), 'aria-label': `Star ${m.subject}`, onclick: async () => { if (await star([ref(m)], !m.star)) { m.star = !m.star; if (open === key(m)) show(m); else draw(); } } }, m.star ? starred : unstar),
        h('button', { class: 'ld-line', type: 'button', onclick: () => choose(m), ondblclick: () => enter(m) }, h('span', { class: 'from' }, m.box === 'in' && !m.read_at ? h('i', { class: 'ld-dot', title: 'New' }) : null, whose(m)), h('span', { class: 'subj' }, m.subject || '(no subject)', m.att ? h('small', {}, ` (${plural(m.att, 'file')})`) : '', m.start ? h('small', {}, ` ${m.start}`) : ''), m.box === 'out' && m.read_at ? h('small', {}, 'read') : null, h('span', { class: 'when' }, day(m.at))));
      function tools() {
        const l = chosen(), any = l.length > 0, one = l.length === 1, items = l.map(ref), clear = () => { picked.clear(); cur = null; blank(); }, on = (label, fn, ok = any, cls) => { const b = btn(label, fn, cls); b.disabled = !ok; return b; };
        top.replaceChildren(...[btn('Write', () => write({}), 'primary'), ...(now === 'trash' ? [on('Put back', () => { back(items); clear(); }), on('Delete for good', () => gone(items, clear)), on('Empty Trash', async () => { if (await confirmBox('Empty the trash?', 'This cannot be undone.', 'Empty it')) act(() => call('mail.empty'), r => { clear(); counted(r.counts); w.load(); }); }, rows.length > 0)]
          : now === 'drafts' ? [on('Delete', async () => { if (!await confirmBox(one ? 'Delete this draft?' : `Delete ${l.length} drafts?`, 'This cannot be undone.', 'Delete')) return; for (const x of wm().all()) if (x.kind === 'write' && l.some(d => d.id === x.draftId())) { x.drop(true); x.close(true); } act(() => call('mail.draft.drop', { ids: l.map(d => d.id) }), r => { clear(); counted(r.counts); w.load(); }); })]
          : [on('Delete', () => bin(items, clear)), on(l.some(m => m.box === 'in' && !m.read_at) || !any ? 'Mark as read' : 'Mark as unread', () => { mark(items, l.some(m => m.box === 'in' && !m.read_at)); picked.clear(); }, l.some(m => m.box === 'in'))]),
        h('span', { class: 'ld-gap' }), h('button', { class: 'btn ld-paneb', type: 'button', 'aria-pressed': String(pane), title: 'Read letters below the list', onclick: () => { pane = !pane; ctx.pref.set('mailpane', pane ? '1' : '0'); w.body.classList.toggle('nopane', !pane); const m = rows.find(x => key(x) === cur); if (pane && m) show(m); tools(); } }, pane ? 'Hide reading pane' : 'Show reading pane')]);
        said.textContent = picked.size ? `${picked.size} picked` : q ? `${rows.length}${more ? ' or more' : ''} found` : now === 'trash' && n.days ? `Letters are deleted for good after ${plural(n.days, 'day')} here.` : `${plural(n.inbox || 0, 'letter')}, ${n.unread || 0} unread`;
      }
      function draw() {
        const held = list.contains(document.activeElement) && document.activeElement.closest('[data-k]')?.dataset.k, was = list.scrollTop, cls = held && document.activeElement.className; side.replaceChildren(...Object.entries(FOLDERS).map(([k, [t, pic]]) => { const c = { unread: n.unread, drafts: n.drafts, starred: n.starred, trash: n.trash, inbox: n.inbox }[k], on = k === now && !q; return h('button', { type: 'button', role: 'tab', 'aria-selected': String(on), class: 'ld-row' + (on ? ' on' : ''), onclick: () => w.turn(k) }, icon(pic, .67), h('span', {}, t), c ? k === 'unread' ? h('i', { class: 'ld-n' }, c > 99 ? '99+' : c) : h('small', {}, c) : null); })); side.show();
        list.replaceChildren(...rows.map(row), ...(rows.length ? [] : [h('p', { class: 'quiet' }, loading ? 'Looking…' : q ? 'No mail matches that.' : EMPTY[now])]), ...(more ? [btn('Older letters', () => w.load(true))] : [])); list.scrollTop = was; if (held) list.querySelector(`[data-k="${held}"] ${cls ? '.' + cls.split(' ')[0] : 'input'}`)?.focus({ preventScroll: true }); tools(); title();
      }
      // Only the answer to the last question counts. One that comes late, for a folder that is not on show any more, is let go.
      w.load = async older => {
        if (older && busy) return; const mine = ++turn; busy = true; const d = await act(() => call('mail.folder', { folder: now, q, before: older ? rows.at(-1)?.k : 0 })); if (mine !== turn) return; busy = loading = false; if (!d?.rows) return draw();
        // A letter that was just read stays in Unread until the folder is opened again, so it does not go from under the eyes.
        const stay = !older && now === 'unread' && !q ? rows.filter(m => m.read_at && !d.rows.some(x => key(x) === key(m)) && (key(m) === cur || key(m) === open)) : []; rows = older ? [...rows, ...d.rows] : [...d.rows, ...stay].sort((a, b) => now === 'drafts' ? 0 : b.k - a.k); more = d.more; n = { ...d.counts, days: d.days }; for (const k of picked) if (!rows.some(m => key(m) === k)) picked.delete(k); if (cur && !rows.some(m => key(m) === cur)) { cur = null; blank(); }
        ctx.desk().drafts = n.drafts; setBadge('mail', n.unread); draw(); ctx.redraw(); if (!open && !cur) blank();
      };
      w.tally = c => { n = { ...n, ...c }; }; w.onclose = () => { turn++; reading++; clearTimeout(wait); }; w.turn = k => { now = k; q = find.value = ''; clearTimeout(wait); picked.clear(); cur = null; reading++; rows = []; more = false; loading = true; find.placeholder = k === 'trash' ? 'Search Trash' : 'Search all mail'; blank(); draw(); w.load(); };
      let wait = 0; find.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(() => { q = find.value.trim(); if (q && now === 'drafts') now = 'inbox'; picked.clear(); cur = null; reading++; blank(); w.load(); }, 250); });
      list.addEventListener('keydown', e => { const at = document.activeElement.closest('[data-k]'), all = [...list.querySelectorAll('[data-k]')], i = all.indexOf(at), d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d && all.length) { e.preventDefault(); const go = all[Math.max(0, Math.min(all.length - 1, i + d))], m = rows.find(x => key(x) === go.dataset.k); go.querySelector('.ld-line').focus(); if (now !== 'drafts' && m) choose(m); } if (e.key === 'Delete' && at) { e.preventDefault(); if (!picked.size) cur = at.dataset.k; tools(); [...top.querySelectorAll('.btn')].find(b => /^Delete/.test(b.textContent))?.click(); } if (e.key === ' ' && document.activeElement.matches('.ld-line')) { e.preventDefault(); at.querySelector('input').click(); at.querySelector('.ld-line').focus(); } });
      w.body.classList.toggle('nopane', !pane); w.body.append(top, h('div', { class: 'ld-find' }, find), side, h('div', { class: 'ld-inbox' }, list, view), said); blank(); draw(); w.load(); w.first = () => list.querySelector('.ld-line') || find;
    } });
  }

  /* ---------- writing ---------- */
  let nth = 0; const papers = () => wm().all().filter(w => w.kind === 'write');
  async function unfinished(id) { const was = papers().find(w => w.draftId() === id); if (was) return was.focus(); const d = await act(() => call('mail.draft', { id })); if (d?.id) write({ draft: d }); }
  async function write({ to = '', subject = '', body = '', reply_to = 0, draft, bring, about }) { // `about` is the letter that is being answered
    if (!has('mail')) return toast('Mail is not open to you.', 'bad'); const M = await client('mail'), n = ++nth; if (!ctx.desk()) return;
    wm().open('write:' + n, { kind: 'write', title: draft?.subject || subject || 'Write mail', icon: 'write', w: 560, h: 460, cls: 'ld-write', build: w => {
      const list = h('datalist', { id: 'ld-to-' + n }), t = h('input', { value: draft?.to ?? to, list: 'ld-to-' + n, autocomplete: 'off', required: true }), s = h('input', { value: draft?.subject ?? subject, maxlength: 120, oninput: () => w.retitle(s.value.trim() || 'Write mail') }), says = h('p', { class: 'ld-saved', role: 'status' }); let sent = false; M.complete(t, list, ctx.near); if (draft) reply_to = draft.reply_to;
      const box = composer({ label: 'Send now', placeholder: 'Your letter', signature: state.me.settings.signature, letter: true, init: body, extra: ta => about && quoteAll(ta, about, state.me.settings.signature, body), ready: draft?.files, onfiles: () => k.touch(), onsend: async (text, files) => { await k.hold(); try { await M.sendIt({ to: t.value, subject: s.value, body: text, files, reply_to }, k); } catch (e) { k.go(false); throw e; } sent = true; k.go(true); play('sent'); w.close(true); again(); } }); if (draft) box.box.value = draft.body;
      const something = () => draft ? !!(t.value.trim() || s.value.trim() || box.box.value.trim() || box.files()) : t.value.trim() !== to.trim() || s.value.trim() !== subject.trim() || box.changed();
      const k = M.keeper({ id: draft?.id, at: draft?.at, spare: d => ctx.spare.put(n, d), read: () => something() ? { to: t.value, subject: s.value, body: box.box.value, reply_to, files: box.ids() } : null, say: (st, x, r) => { says.replaceChildren(M.savedAt(st, x), ...(st === 'failed' ? [' ', h('button', { class: 'link', type: 'button', onclick: () => { k.touch(); k.save(); } }, 'Try again')] : [])); says.classList.toggle('ld-sorry', st === 'failed'); if (r && ctx.desk()) { counted(r.counts); again(); } } });
      w.draftId = () => k.id; w.unsent = () => !sent && something(); w.files = () => box.files(); w.busy = () => box.busy(); w.retry = () => k.dirty && k.save(); w.spareNow = () => !sent && k.spareNow();
      w.keep = async () => { if (sent || !k.dirty) return true; return k.save(); }; w.drop = already => { sent = true; return already ? k.hold().then(() => ctx.spare.put(n, null)) : act(() => k.drop(), again); };
      // Closing keeps it. Only when the board cannot does it ask.
      w.leaving = () => { if (sent) return true; if (box.busy()) { toast('Wait for the files to finish uploading.'); return false; } if (!something()) { if (k.id) w.drop(); return true; } w.keep().then(async ok => { if (ok) { toast('Kept in Drafts.', '', ['Open Drafts', () => mailbox('drafts')]); w.close(true); } else if (await confirmBox('Throw this letter away?', 'The board could not keep it.', 'Throw away')) { w.drop(true); w.close(true); } }); return false; };
      const toss = btn('Throw away', async () => { if (!something() || await confirmBox('Throw this letter away?', 'This cannot be undone.', 'Throw away')) { await w.drop(); w.close(true); } }); box.querySelector('.row:last-child .btn:last-of-type')?.after(toss);
      w.body.addEventListener('input', () => k.touch()); w.first = () => t.value ? s.value ? box.box : s : t; w.body.append(h('div', { class: 'ld-to' }, h('label', {}, h('span', {}, 'To'), t), h('label', {}, h('span', {}, 'Subject'), s)), list, box, says); if (body && !draft) setTimeout(() => box.box.setSelectionRange(reply_to ? body.length : 0, reply_to ? body.length : 0));
      if (draft?.lost.length) { says.textContent = `Not on the board any more, so attach again: ${draft.lost.join(', ')}.`; says.classList.add('ld-sorry'); }
      if (bring) act(() => call('mail.bring', bring), fs => { for (const f of fs) box.put(f); });
    } });
  }
  const unsent = () => papers().filter(w => w.unsent());
  // Before leaving: whatever is not finished goes to Drafts. It asks only about what the board could not keep.
  async function settle(what) {
    const l = unsent(), bad = []; if (l.some(w => w.busy())) { toast('Wait for the files to finish uploading.'); return false; } for (const w of l) if (!await w.keep()) bad.push(w); if (!bad.length) return true;
    const it = bad.length > 1 ? 'them' : 'it', v = await dialog(bad.length > 1 ? `${bad.length} letters could not be saved` : 'A letter could not be saved', h('div', {}, h('ul', { class: 'ld-drafts' }, bad.map(w => h('li', {}, w.title))), h('p', {}, `The board could not keep ${it} in Drafts. This browser can keep ${it} until next time, without files. On a computer you share, throw ${it} away.`)), [[`Keep, and ${what.toLowerCase()}`, 'keep'], ['Cancel', ''], ['Throw away', 'drop', 'danger']]);
    if (v === 'drop') for (const w of bad) await w.drop(true); if (v === 'keep') for (const w of bad) w.spareNow(); return v === 'keep' || v === 'drop';
  }
  // Letters this browser had to keep by itself go to the board as soon as it can take them.
  async function recover() { for (const [id, d] of ctx.spare.all()) { const save = files => call('mail.draft.save', { id: d.id, at: d.base ? 0 : d.at, to: d.to, subject: d.subject, body: d.body, reply_to: d.reply_to || d.base?.reply_to || 0, files }); try { await save(d.files || []).catch(e => { if (!e.code || !d.files?.length) throw e; return save([]); }); ctx.spare.drop(id); } catch { return; } } }
  async function greet() { await recover(); const d = await call('mail.folder', { folder: 'drafts' }).catch(() => null); if (!d || !ctx.desk()) return; ctx.desk().drafts = d.rows.length; ctx.redraw(); const last = String(d.rows[0]?.at || 0); if (d.rows.length && ctx.pref.get('drafttold') !== last) { ctx.pref.set('drafttold', last); toast(d.rows.length > 1 ? `You have ${d.rows.length} letters you have not sent.` : 'You have a letter you have not sent.', '', ['Open Drafts', () => mailbox('drafts')]); } }
  return { mailbox, letter, write, again, unsent, settle, greet, retry: () => papers().forEach(w => w.retry()), spareNow: () => papers().forEach(w => w.spareNow()), keepAll: () => Promise.all(unsent().map(w => w.keep())) };
}
