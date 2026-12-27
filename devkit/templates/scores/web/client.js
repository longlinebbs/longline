// {{Title}} in a browser. `host` is what the board gives you: h makes page elements, call asks index.js, on hears what it tells.
export function mount(root, host) {
  const { h, call, on, sound, toast } = host;
  const die = h('div', { class: '{{id}}-die', role: 'img' });
  const status = h('p', { role: 'status' });
  const rows = h('tbody');
  const roll = h('button', { class: 'btn primary', type: 'button', onclick: () => play('roll') }, 'Roll');
  const bank = h('button', { class: 'btn', type: 'button', onclick: () => play('bank') }, 'Bank it');

  const showTable = t => rows.replaceChildren(...(t.length
    ? t.map(r => h('tr', {}, h('td', {}, r.name), h('td', {}, r.best), h('td', {}, r.total)))
    : [h('tr', {}, h('td', { colspan: 3 }, 'Nobody has banked a round yet.'))]));

  function show({ me, won, table }) {
    showTable(table);
    die.textContent = me?.last ? '⚀⚁⚂⚃⚄⚅'[me.last - 1] : '⚅';
    die.setAttribute('aria-label', me?.last ? `The die shows ${me.last}` : 'A die');
    roll.disabled = !me?.left;
    bank.disabled = !me?.now;
    status.textContent = !me ? 'Create an account to play.'
      : won ? `${won} points are safe. ${left(me)}`
      : me.last === 1 ? `A one. The round is lost. ${left(me)}`
      : me.now ? `${me.now} points in this round. Roll again, or bank it?`
      : left(me);
  }
  const left = me => me.left ? `${me.left} ${me.left === 1 ? 'round' : 'rounds'} left today.` : 'That was the last round for today.';

  async function play(what) {
    roll.disabled = bank.disabled = true; // no second click until the first one has an answer
    try {
      const d = await call(what);
      show(d);
      sound.play(what === 'bank' ? 'win' : d.me.last === 1 ? 'lose' : 'tick');
    } catch (e) {
      toast(e.message, 'bad');
      call('look').then(show, () => {});
    }
  }

  root.append(h('div', { class: '{{id}}' },
    h('p', {}, 'Roll as often as you dare. What you roll adds up, and a one loses the round. Bank it, and it is yours.'),
    die, status, h('div', { class: 'row' }, roll, bank, sound.toggle(h)),
    h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Who'), h('th', {}, 'Best round'), h('th', {}, 'Altogether'))), rows)));

  on(d => showTable(d.table)); // somebody banked a round
  call('look').then(show).catch(e => toast(e.message, 'bad'));
}
