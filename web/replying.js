// Answering a letter: what is quoted in it, and what happens when that would leave no room to write.
import { h, dialog, toast } from './ui.js';
import { left, marked, ownLetter, ROOM } from './quote.js';

const LITTLE = 'The quoted message leaves too little room for your reply. Quote a selection or reply without quoting.', far = m => m.from.includes('@'), start = s => marked(s) + '\n\n', fits = (s, sig) => left(s, sig) >= ROOM;
// The text that a reply to `m` begins with, or null when somebody would rather not reply. It asks only when the quote is too long.
export async function beginReply(m, sig) {
  const all = start(ownLetter(m.body, far(m))); if (fits(all, sig)) return all;
  const ta = h('textarea', { rows: 12, readonly: true, 'aria-label': 'The letter you are answering', value: m.body }); let part = ''; const look = () => { part = ta.value.slice(ta.selectionStart, ta.selectionEnd); }; for (const e of ['select', 'keyup', 'pointerup']) ta.addEventListener(e, look);
  for (;;) {
    const v = await dialog('This letter is long', h('div', { class: 'longletter' }, h('p', {}, LITTLE), ta), [['Quote the selection', 'some', 'primary'], ['Reply without quoting', 'none'], ['Cancel', '']]); if (v === 'none') return ''; if (v !== 'some') return null;
    if (!part.trim()) toast('Select the words you want to quote first.', 'bad'); else if (!fits(start(part), sig)) toast('That is still too long to quote. Select less of it.', 'bad'); else return start(part.replace(/^\n+|\s+$/g, ''));
  }
}
// A button that quotes all of the letter, for when what the board left out was wanted. What somebody has written already stays. `begun` is what the reply began with.
export function quoteAll(ta, m, sig, begun) {
  if (ownLetter(m.body, far(m)) === m.body.trim()) return null;
  const b = h('button', { class: 'btn', type: 'button', onclick: () => { const mine = ta.value.startsWith(begun) ? ta.value.slice(begun.length) : ta.value, next = start(m.body) + mine; if (!fits(next, sig)) return toast(LITTLE, 'bad'); ta.value = next; ta.dispatchEvent(new Event('input', { bubbles: true })); ta.focus(); ta.setSelectionRange(next.length, next.length); b.remove(); } }, 'Quote entire message'); return b;
}
