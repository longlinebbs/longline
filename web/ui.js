import { drawnTo, endOf, isArt } from './ansi.js';
import { LONGEST, signed } from './quote.js';
// Small DOM helpers. Text always goes in as text nodes, so nothing a member writes can become markup.
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected' || k === 'indeterminate') el[k] = v; else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) el.style.setProperty(a, b); else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids); if (tag === 'select' && props?.value !== undefined) el.value = props.value; return el;
}
export function add(el, kids) { for (const k of [].concat(kids).flat(Infinity)) if (k !== null && k !== undefined && k !== false) el.append(k instanceof Node ? k : String(k)); return el; }
export const $ = (s, r = document) => r.querySelector(s);

// What somebody pressed last, and when the page last told them something.
let spoke = 0, press = { at: -1e9, link: false, button: null }, ended = -1e9, began = 0; const jobs = new Set(), soon = new Set(), held = new Map(); let note = null, clockwork = 0;
const pressed = e => { const el = e.target.closest?.('button, a, summary, label, input, select'), b = el?.closest('button'); press = { at: performance.now(), link: !!el?.closest('a[href]'), button: b && !b.closest('dialog') ? b : e.target.closest?.('dialog') ? press.button : null }; };
// A button waits while what it asked for is under way. Enter in a field also presses the button of its form: that goes through, so that quick typing in chat loses nothing.
const hold = b => { if (b?.isConnected) b.setAttribute('aria-busy', 'true'); held.set(b, (held.get(b) || 0) + 1); }, free = b => { const n = held.get(b) - 1; if (n > 0) return held.set(b, n); held.delete(b); b?.removeAttribute('aria-busy'); };
document.addEventListener('click', e => { const wait = e.target.closest?.('button[aria-busy=true]'); if (wait && !(e.detail === 0 && document.activeElement !== wait)) { e.preventDefault(); e.stopImmediatePropagation(); return; } pressed(e); }, true); document.addEventListener('change', pressed, true); document.addEventListener('keydown', e => { if (e.key === 'Enter') pressed(e); }, true);
function drawNote() {
  const now = performance.now(), l = [...jobs], j = l.filter(x => x.say).at(-1) || l[0], s = Math.floor((now - Math.min(...l.map(x => x.at))) / 1000);
  if (!note?.isConnected) { note = h('div', { class: 'toast working' }, h('span', {}, h('b', {}), h('small', { 'aria-hidden': 'true' }), h('progress', { 'aria-label': 'Working' }))); $('#toasts')?.prepend(note); }
  const b = note.querySelector('b'), text = j.say || (j.link ? 'Loading.' : 'Working on it.'); if (b.textContent !== text) b.textContent = text; note.querySelector('small').textContent = s >= 5 ? `${s} seconds` : ''; const p = note.querySelector('progress'); if (typeof j.part === 'number') p.value = j.part; else p.removeAttribute('value');
}
// For everything that is asked of the board after a press. What takes more than a moment gets a note with a moving bar, and its button waits. When nothing else says how it ended, the note does.
export function working() {
  const now = performance.now(); if (now - press.at > 1000 && (press.link || now - ended > 200)) return { step() {}, end() {} };
  // What follows right after it, such as the page fetching itself again, belongs to the same thing.
  const j = { at: now - press.at > 1000 || press.at < began ? began : now, say: '', link: press.link, button: press.button, shown: false, held: false }, show = () => { soon.delete(j); clearTimeout(t); j.shown = true; if (j.button && !j.held) { j.held = true; hold(j.button); } jobs.add(j); drawNote(); clockwork ||= setInterval(drawNote, 1000); }, t = setTimeout(show, 700); began = j.at; j.show = show; soon.add(j);
  if (j.button && now - press.at < 50) { j.held = true; hold(j.button); } // what the press itself asked for, and not something that the page does on the side
  return { step(say, part) { if (say) j.say = say; j.part = part; if (j.shown && jobs.has(j)) drawNote(); }, end(ok) {
    clearTimeout(t); soon.delete(j); ended = performance.now(); if (j.held) { j.held = false; free(j.button); } if (!j.shown) return; jobs.delete(j); const long = ended - j.at > 2000; if (jobs.size) return drawNote(); clearInterval(clockwork); clockwork = 0;
    setTimeout(() => { if (jobs.size) return; if (!j.link && soon.size) return [...soon].forEach(x => x.show()); note?.remove(); note = null; if (ok && long && !j.link && spoke < j.at) toast('Done.'); }, 150);
  } };
}
export function toast(text, kind = '', action) {
  spoke = performance.now();
  const box = $('#toasts'), t = h('div', { class: 'toast ' + kind }, h('span', {}, text), action && h('button', { class: 'btn', onclick: () => { t.remove(); action[1](); } }, action[0]), h('button', { class: 'x', 'aria-label': 'Dismiss', onclick: () => t.remove() }, '×'));
  box.append(t); while (box.children.length > 6) box.querySelector('.toast:not(.working)').remove(); setTimeout(() => t.remove(), action ? 15000 : 7000);
}
// A dialog that resolves to the button pressed, or null when dismissed. Enter presses the first one given, and only that one.
// `firm` is for one that would lose something if it closed by accident: a press outside it does nothing, and nor does a key or a press left over from what was open before.
export function dialog(title, body, buttons, firm) {
  spoke = performance.now();
  return new Promise(ok => {
    const d = h('dialog', { 'aria-label': title }); const opened = performance.now(), done = v => { if (firm && performance.now() - opened < 400) return; d.close(); d.remove(); ok(v); };
    const f = h('form', { method: 'dialog', onsubmit: e => { e.preventDefault(); done(e.submitter?.value ?? buttons[0][1]); } }, h('h2', {}, title), body, h('div', { class: 'row end' }, [...buttons].reverse().map(([label, v, cls], i) => h('button', { class: 'btn ' + (cls ?? (i === buttons.length - 1 ? 'primary' : '')), value: v, formnovalidate: v === '', ...(i === buttons.length - 1 ? { type: 'submit' } : { type: 'button', onclick: () => done(v) }) }, label))));
    d.append(f); d.addEventListener('cancel', e => { e.preventDefault(); done(null); }); 
    // A press that starts and ends outside the box closes it. Dragging over text and letting go outside does not, and neither does anything once something has been typed.
    let from = false, typed = !!firm; const outside = e => { const r = d.getBoundingClientRect(); return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
    d.addEventListener('input', () => { typed = true; }); d.addEventListener('pointerdown', e => { from = outside(e); }); d.addEventListener('click', e => { if (from && !typed && outside(e)) done(null); }); document.body.append(d); d.showModal();
  });
}
// Wherever a password is made it is typed twice, so a slip of the finger cannot lock anyone out.
export const MISMATCH = 'The two passwords do not match. Type them again.';
export const confirmBox = (title, text, yes, danger = true) => dialog(title, h('p', {}, text), [[yes, 'yes', danger ? 'danger' : 'primary'], ['Cancel', '']]).then(v => v === 'yes');
export async function promptBox(title, label, init = '', yes = 'Save', lines = false) { const i = lines ? h('textarea', { rows: 6, class: 'mono', required: true, autofocus: true, value: init }) : h('input', { value: init, required: true, autofocus: true }); const v = await dialog(title, h('label', { class: 'field' }, h('span', {}, label), i), [[yes, 'yes'], ['Cancel', '']]); return v === 'yes' ? i.value : null; }

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
export function ago(t) { if (!t) return 'never'; const s = (t - Date.now()) / 1000, a = Math.abs(s); if (a < 60) return 'just now'; for (const [u, n] of [['minute', 60], ['hour', 3600], ['day', 86400], ['week', 604800]]) if (a < { minute: 3600, hour: 86400, day: 604800, week: 2419200 }[u]) return rtf.format(Math.round(s / n), u); return new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); }
export const stamp = t => h('time', { datetime: new Date(t).toISOString(), title: new Date(t).toLocaleString() }, ago(t));
export const clock = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
export const size = n => n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`;
export const plural = (n, w, p = w + 's') => `${Number(n).toLocaleString()} ${n === 1 ? w : p}`;
export const links = { person: true, me: 0 }; // a name is a link while the registry is open; `me` is who this page is signed in as
export const person = name => links.person && !String(name).includes('@') ? h('a', { class: 'person', href: '#/registry/' + encodeURIComponent(name) }, name) : h('span', { class: 'person' }, name);

/* ---------- message text: a few marks, drawn as elements ---------- */
const INLINE = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\s][^*\n]*\*)|(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]])/g;
// @names stand out, and your own most of all. A name can have spaces, so yours is looked for whole.
let marks = null, marked = '';
let known = ''; // names with spaces are matched whole when they are known: yours, and those of people online
const markRe = () => { const names = [links.myName, ...(links.names || [])].filter(n => n && (n === links.myName || /\s/.test(n))), key = names.join('\n'); if (marks && known === key) return marks; known = key; marked = links.myName || ''; const esc = n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), mine = names.length ? `(?:${[...new Set(names)].sort((a, b) => b.length - a.length).map(n => '@' + esc(n)).join('|')})(?![\\p{L}\\p{N}_])|` : '';
  return marks = new RegExp(`${INLINE.source}|(?<![\\p{L}\\p{N}_])(${mine}@[\\p{L}\\p{N}_](?:[\\p{L}\\p{N}_.-]*[\\p{L}\\p{N}_])?)`, 'giu'); };
export function inline(s) {
  const out = []; let at = 0;
  for (const m of s.matchAll(markRe())) { if (m.index > at) out.push(s.slice(at, m.index)); const t = m[0]; out.push(m[1] ? h('code', {}, t.slice(1, -1)) : m[2] ? h('strong', {}, t.slice(2, -2)) : m[3] ? h('em', {}, t.slice(1, -1)) : m[5] ? h('span', { class: marked && t.toLowerCase() === '@' + marked.toLowerCase() ? 'mention me' : 'mention' }, t) : h('a', { href: t, target: '_blank', rel: 'noopener noreferrer nofollow' }, t)); at = m.index + t.length; }
  if (at < s.length) out.push(s.slice(at)); return out;
}
const linked = s => { const out = []; let at = 0; for (const m of s.matchAll(/https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]/g)) { out.push(s.slice(at, m.index), h('a', { href: m[0], target: '_blank', rel: 'noopener noreferrer nofollow' }, m[0])); at = m.index + m[0].length; } return [...out, s.slice(at)]; };
// A drawing in the letters of a DOS screen. `rows` are its lines as lists of [words, ink, paper]. It takes the room there is, and a narrow window makes the letters smaller.
const DOS = ['#000000', '#0000aa', '#00aa00', '#00aaaa', '#aa0000', '#aa00aa', '#aa5500', '#aaaaaa', '#555555', '#5555ff', '#55ff55', '#55ffff', '#ff5555', '#ff55ff', '#ffff55', '#ffffff'];
function dos(rows) {
  const pre = h('pre', { class: 'dos' }), wide = Math.max(1, ...rows.map(r => r.reduce((n, [t]) => n + [...t].length, 0)));
  rows.forEach((r, i) => { if (i) pre.append('\n'); for (const [t, f, b] of r) { if (f === 7 && !b) { add(pre, linked(t)); continue; } const e = h('span', {}, linked(t)); if (f !== 7) e.style.color = DOS[f]; if (b) e.style.backgroundColor = DOS[b]; pre.append(e); } });
  const box = h('div', { class: 'dosbox' }, pre); box.style.setProperty('--cols', wide); return box;
}
// The lines of a drawing with | codes. A color holds until the next one, also over the end of a line.
function inked(art) {
  let f = 7, b = 0; return String(art).split('\n').map(ln => { const out = []; for (const m of ln.matchAll(/\|([01]\d|2[0-3])|(?:(?!\|(?:[01]\d|2[0-3]))[^])+/g)) if (m[1]) { const n = +m[1]; if (n > 15) b = n - 16; else { f = n; if (n < 8) b = 0; } } else out.push([m[0], f, b]); return out; });
}
// `art` is given with a post from another board that has a drawing in it: the same lines as in the text, with their colors.
export function prose(text, art) {
  const el = h('div', { class: 'prose' }), lines = String(text || '').split('\n'), ink = art ? inked(art) : null; let i = 0;
  if (ink) { // mostly a drawing: all of it is shown as one, and only what programs add at the end is not
    const end = endOf(lines), up = lines.slice(0, end); let n = 0, all = 0; for (let k = 0; k < end;) { const j = Math.max(k + 1, drawnTo(lines, k)), some = lines.slice(k, j).filter(x => x.trim()).length; all += some; if (drawnTo(lines, k) > k) n += some; k = j; }
    if (n >= all * .4 && !up.some(x => x.length > 132 || /^>/.test(x))) { while (i < end && !lines[i].trim() && !ink[i]?.length) i++; let z = Math.min(end, ink.length); while (z > i && !ink[z - 1].length) z--; if (z > i) { el.append(dos(ink.slice(i, z))); i = end; } }
  }
  while (i < lines.length) {
    const ln = lines[i];
    if (/^```/.test(ln)) { const b = []; i++; while (i < lines.length && !/^```/.test(lines[i])) b.push(lines[i++]); i++; el.append(h('pre', {}, b.join('\n'))); continue; }
    if (/^>/.test(ln)) { const b = []; while (i < lines.length && /^>/.test(lines[i])) b.push(lines[i++].replace(/^>\s?/, '')); const q = h('blockquote'); q.append(...prose(b.join('\n')).childNodes); el.append(q); continue; }
    { const j = drawnTo(lines, i); if (j > i) { const part = lines.slice(i, j); el.append(ink?.[i] && isArt(part) ? dos(ink.slice(i, j)) : isArt(part) ? dos(part.map(x => [[x.trimEnd(), 7, 0]])) : h('pre', { class: 'drawn' }, linked(part.join('\n').trimEnd()))); i = j; continue; } }
    if (/^[-*]\s+/.test(ln)) { const b = []; while (i < lines.length && /^[-*]\s+/.test(lines[i])) b.push(h('li', {}, inline(lines[i++].replace(/^[-*]\s+/, '')))); el.append(h('ul', {}, b)); continue; }
    if (!ln.trim()) { i++; continue; }
    const p = h('p'); let first = true; while (i < lines.length && lines[i].trim() && !/^(```|>|[-*]\s)/.test(lines[i]) && (first || drawnTo(lines, i) === i)) { if (!first) p.append(h('br')); add(p, inline(lines[i++])); first = false; } el.append(p);
  } return el;
}

/* ---------- uploads and the message box ---------- */
export function upload(file, onProgress, kind = '', signal) {
  return new Promise((ok, no) => { const x = new XMLHttpRequest(); x.open('POST', `/api/upload?name=${encodeURIComponent(file.name)}${kind ? '&kind=' + kind : ''}${links.me ? '&as=' + links.me : ''}`); x.upload.onprogress = e => e.lengthComputable && onProgress?.(e.loaded / e.total); x.onload = () => { let d = {}; try { d = JSON.parse(x.responseText); } catch { /* not json */ } x.status === 200 ? ok(d) : no(new Error(d.error || 'The upload failed.')); }; x.onerror = () => no(new Error('The connection dropped during the upload. Try again.')); signal?.addEventListener('abort', () => { x.abort(); no(new Error('The upload was stopped.')); }); x.send(file); });
}
// How an upload is getting on, in words: 43%, 12 seconds left.
const pace = say => { const began = performance.now(); return p => { const s = (performance.now() - began) / 1000, left = s / p - s; say.textContent = p >= 1 ? 'Finishing' : `${Math.floor(p * 100)}%${s > 2 && p > 0 ? `, ${left > 90 ? `${Math.round(left / 60)} minutes` : plural(Math.max(1, Math.round(left)), 'second')} left` : ''}`; }; };
// Files being uploaded, one above the other: name and size, a bar, and how it is getting on. The bar stays when it is done, so nothing on the page jumps.
// `ready` are files that are on the board already, as with a draft. `onchange` hears when one comes or goes.
export function fileTray({ ready = [], onchange } = {}) {
  const files = [], list = h('ul', { class: 'tray' }), running = new Set(); let busy = 0;
  const put = r => { files.push(r); list.append(h('li', {}, h('div', { class: 'row' }, h('span', { class: 'grow' }, h('b', {}, r.name), h('span', { class: 'quiet' }, ` ${size(r.size)}`)), h('button', { type: 'button', class: 'x', 'aria-label': 'Remove ' + r.name, title: 'Remove', onclick: e => { files.splice(files.indexOf(r), 1); e.currentTarget.closest('li').remove(); onchange?.(); } }, '×')))); }; ready.forEach(put);
  const take = fs => [...fs].slice(0, 10 - files.length - busy).forEach(async f => {
    const bar = h('progress', { max: 1, value: 0, 'aria-label': `Uploading ${f.name}` }), say = h('small', { role: 'status' }, 'Starting'), step = pace(say), ctl = new AbortController(); let r = null, off = false;
    const li = h('li', {}, h('div', { class: 'row' }, h('span', { class: 'grow' }, h('b', {}, f.name), h('span', { class: 'quiet' }, ` ${size(f.size)}`)), h('button', { type: 'button', class: 'x', 'aria-label': 'Remove ' + f.name, title: 'Remove', onclick: () => { off = true; if (r) files.splice(files.indexOf(r), 1); else ctl.abort(); li.remove(); onchange?.(); } }, '×')), bar, say);
    list.append(li); busy++; running.add(ctl);
    try { r = await upload(f, p => { bar.value = p; step(p); }, '', ctl.signal); if (off) return; files.push(r); bar.value = 1; bar.setAttribute('aria-label', `${f.name} is uploaded`); say.textContent = 'Uploaded'; onchange?.(); } catch (e) { li.remove(); if (!off) toast(e.message, 'bad'); } finally { busy--; running.delete(ctl); }
  });
  const input = h('input', { type: 'file', multiple: true, class: 'hide', tabindex: -1, 'aria-hidden': 'true', onchange: e => { take(e.target.files); e.target.value = ''; } });
  return { el: h('div', {}, list, input), button: h('button', { type: 'button', class: 'btn', onclick: () => input.click() }, 'Attach files'), take, put: r => { put(r); onchange?.(); }, get ids() { return files.map(f => f.id); }, get busy() { return busy > 0; }, stop() { list.querySelectorAll('.x').forEach(x => x.click()); } };
}
// Keeps something on the board while it is being written, so a closed page or a lost connection costs nothing. `store` saves it and drops it. `read()` gives what
// there is, or null for nothing worth keeping. `say(state, detail)` hears: saving, saved with a time, or failed with why. `spare(data)` may keep a copy when the board cannot.
export function keeper({ store, read, say = () => {}, spare = () => {}, id = 0, at = 0, wait = 800 }) {
  let timer = 0, dirty = false, off = false, running = null;
  async function once() {
    dirty = false; const d = read(); if (!d) { if (id) { const was = id, had = at; id = at = 0; const r = await store.drop({ ids: was, at: had }).catch(() => null); spare(null); say('', 0, r); return true; } spare(null); say(''); return true; }
    say('saving'); try { const r = await store.save({ ...d, id, at }); id = r.id; at = r.at; spare(null); if (!dirty) say('saved', r.at, r); return true; } catch (e) { dirty = true; spare({ ...d, id, at }); say('failed', e.message); return false; }
  }
  const save = async () => { clearTimeout(timer); while (running) await running; if (off || !dirty) return !dirty; running = once().finally(() => { running = null; }); return running; };
  return { touch() { if (off) return; dirty = true; clearTimeout(timer); timer = setTimeout(save, wait); }, save, get id() { return id; }, get at() { return at; }, get dirty() { return dirty; }, spareNow() { const d = read(); if (dirty && d && !off) spare({ ...d, id, at }); },
    // While it is being sent nothing is saved. `go(true)` ends it for good, and `go(false)` goes on as before.
    async hold() { clearTimeout(timer); off = true; while (running) await running; }, go(sent) { off = sent; if (sent) spare(null); else { dirty = true; this.touch(); } }, async drop() { await this.hold(); spare(null); if (!id) return; const r = await store.drop({ ids: id, at }); if (r.kept) toast(store.kept || 'A newer version of it, from another window, is still there.'); return r; } };
}
export function composer({ onsend, label = 'Post', placeholder = '', init = '', cancel, signature = '', letter = false, extra, ready, onfiles }) { // `letter` puts the signature where mail programs look for it
  const ta = h('textarea', { rows: 6, placeholder, 'aria-label': placeholder || 'Message' }), tray = fileTray({ ready, onchange: onfiles }), btn = h('button', { class: 'btn primary', type: 'submit' }, label); ta.value = init;
  const whole = () => letter ? signed(ta.value, signature) : ta.value + (signature && ta.value.trim() ? `\n\n${signature}` : ''), room = h('span', { class: 'quiet', role: 'status' }), count = () => { const n = LONGEST - whole().length; room.textContent = n < 0 ? `${plural(-n, 'character')} too many` : n <= 5000 ? `${plural(n, 'character')} left` : ''; }; for (const e of ['input', 'focus']) ta.addEventListener(e, count); count();
  const f = h('form', { class: 'composer', onsubmit: async e => { e.preventDefault(); if (tray.busy) return toast('Wait for the files to finish uploading.'); btn.disabled = true; try { await onsend(whole(), tray.ids); } catch (x) { toast(x.message, 'bad'); } finally { btn.disabled = false; } } }, ta, tray.el, h('div', { class: 'row' }, btn, tray.button, cancel && h('button', { class: 'btn', type: 'button', onclick: cancel }, 'Cancel'), extra?.(ta), room, h('span', { class: 'quiet hint' }, '**bold**, *italic*, `code`, > quote. Ctrl+Enter sends.')));
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); f.requestSubmit(); } }); ta.addEventListener('paste', e => { if (e.clipboardData?.files.length) { e.preventDefault(); tray.take(e.clipboardData.files); } }); f.addEventListener('dragover', e => e.preventDefault()); f.addEventListener('drop', e => { e.preventDefault(); tray.take(e.dataTransfer.files); });
  f.box = ta; f.changed = () => ta.value !== init || tray.busy || tray.ids.length > 0; f.files = () => tray.ids.length + (tray.busy ? 1 : 0); f.ids = () => tray.ids; f.busy = () => tray.busy; f.put = r => tray.put(r); return f;
}
export const attachments = files => files?.length ? h('ul', { class: 'atts' }, files.map(f => /\.(png|jpe?g|gif|webp)$/i.test(f.name) ? h('li', { class: 'pic' }, h('a', { href: `/att/${f.id}`, target: '_blank' }, h('img', { src: `/att/${f.id}`, alt: f.name, loading: 'lazy' }))) : h('li', {}, h('a', { href: `/att/${f.id}?save` }, f.name), h('span', { class: 'quiet' }, ' ' + size(f.size))))) : null;
export const field = (label, input, hint) => h('label', { class: 'field' }, h('span', {}, label), input, hint && h('small', {}, hint));
export const check = (label, on, name) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!on, name }), h('span', {}, label));

/* ---------- the parts of a page ---------- */
export const go = to => { location.hash = to; };
export const act = async (fn, done) => { try { const r = await fn(); if (typeof done === 'string') toast(done); else done?.(r); return r ?? true; } catch (e) { toast(e.message, 'bad'); } };
export const head = (title, ...actions) => h('header', { class: 'head' }, h('h1', {}, title), actions.filter(Boolean).length ? h('div', { class: 'row' }, actions) : null);
export const empty = (text, ...b) => h('div', { class: 'empty' }, h('p', {}, text), b);
export const crumb = (href, label) => h('a', { class: 'crumb', href }, '‹ ', label);
// The question that goes with "why may the board show this", for videos, music and the radio. It fits what was chosen, says when it may stay empty, and is not there for what somebody made themselves.
const PROOF = { allowed: ['Who gave permission?', 'Jane Smith, by e-mail'], free: ['Which license does it have?', 'CC BY 4.0'], old: ['Why is it in the public domain? (optional)', 'Released in 1925'] };
export function proof(sel, value = '', name = '') {
  const i = h('input', { maxlength: 200, value }), t = h('span'), eg = h('small'), el = h('label', { class: 'field' }, t, i, eg), draw = () => { const p = Object.hasOwn(PROOF, sel.value) && PROOF[sel.value]; el.hidden = !p; if (!p) return; t.textContent = p[0]; eg.textContent = `For example: ${p[1]}. Everybody can read what you write here.`; if (name) i.setAttribute('aria-label', `${p[0]} ${name}`); };
  sel.addEventListener('change', draw); draw(); return { el, say: () => el.hidden ? '' : i.value.trim(), missing: () => sel.value === 'allowed' && !i.value.trim() ? 'Say who gave permission.' : sel.value === 'free' && !i.value.trim() ? 'Say which license it has.' : '' };
}
