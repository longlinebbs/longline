// A row of choices that is wider than its window, such as the folders of Mail on a small screen. It shows an arrow at a side where there is more,
// and keeps the chosen one in sight when it is chosen, when the screen is turned and when the words get bigger.
export function strip(el) {
  const cue = () => { const over = el.scrollWidth - el.clientWidth; el.classList.toggle('more-l', over > 2 && el.scrollLeft > 2); el.classList.toggle('more-r', over > 2 && el.scrollLeft < over - 2); };
  const show = () => { if (el.scrollWidth - el.clientWidth > 2) { const on = el.querySelector('.on'); if (on) { const a = on.getBoundingClientRect(), v = el.getBoundingClientRect(), z = v.width / el.offsetWidth || 1, room = 22 * z; if (a.right > v.right - room) el.scrollLeft += (a.right - v.right + room) / z; else if (a.left < v.left + room) el.scrollLeft -= (v.left + room - a.left) / z; } } cue(); };
  el.classList.add('ld-scrolls'); el.addEventListener('scroll', cue, { passive: true }); new ResizeObserver(show).observe(el); el.show = show; return el;
}
