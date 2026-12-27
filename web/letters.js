// Where the links in the board's e-mails lead. They work whether or not you are signed in, and nothing happens until you press the button.
import { h, field, MISMATCH } from './ui.js';
import { api } from './app.js';
export const isLetter = r => ['reset', 'stop'].includes(r[0]) && !!r[1];
export async function letter([kind, token], done) {
  const app = document.getElementById('app'), home = () => { history.replaceState(null, '', location.pathname); location.reload(); }, page = (title, ...kids) => app.replaceChildren(h('main', { class: 'gate' }, h('h1', {}, title), kids)), back = h('button', { class: 'btn', onclick: home }, 'Go to the board');
  let who, weekly; try { ({ name: who, weekly } = await api(kind, { token })); } catch (e) { return page('This link does not work', h('p', {}, e.message), back); }
  if (kind === 'stop') return page(weekly ? 'Stop the weekly letters?' : 'Stop these letters?', h('p', {}, weekly ? `The board will no longer send ${who} a weekly letter of what is new.` : `The board will no longer e-mail ${who} about replies, mail and mentions. Letters about your password still come.`), h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: async () => { try { await api('stop', { token, yes: true }); page('Stopped', h('p', {}, 'You will get no more of them. You can turn them on again under Your account.'), back); } catch (e) { page('That did not work', h('p', {}, e.message), back); } } }, 'Stop them'), back));
  const err = h('p', { class: 'err', role: 'alert' }), a = h('input', { type: 'password', autocomplete: 'new-password', required: true, autofocus: true }), b = h('input', { type: 'password', autocomplete: 'new-password', required: true }), btn = h('button', { class: 'btn primary' }, 'Save the new password');
  page('Choose a new password', h('p', {}, 'For ', h('b', {}, who), '.'), h('form', { class: 'form', novalidate: true, oninput: () => { err.textContent = ''; }, onsubmit: async e => {
    e.preventDefault(); if (a.value !== b.value) { err.textContent = MISMATCH; b.focus(); return b.select(); } btn.disabled = true;
    try { await api('reset', { token, pass: a.value }); history.replaceState(null, '', location.pathname); done(who); } catch (x) { err.textContent = x.message; btn.disabled = false; }
  } }, h('input', { type: 'text', autocomplete: 'username', value: who, readonly: true, hidden: true }), field('New password', a, 'At least 8 characters.'), field('Confirm new password', b), err, btn)); a.focus();
}
