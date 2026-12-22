// Browser side of Drop Four. A module's client gets an element to fill and a small host object.
export function mount(root, host) {
  const { h, call } = host; let table = null, me = '', lob = { tables: [], top: [] };
  const snd = host.sound; let heard = null; // what the last sound was about
  function listen(t) { const n = t.board.filter(Boolean).length, seat = t.names.indexOf(me), was = heard; heard = { id: t.id, n, over: t.over, two: !!(t.names[0] && t.names[1]) }; if (!was || was.id !== t.id) return; if (n > was.n) snd?.play('drop'); if (t.over && !was.over) setTimeout(() => snd?.play(seat < 0 || !/wins/.test(t.over) ? 'push' : t.over.endsWith(`${me} wins.`) ? 'win' : 'lose'), 350); else if (!t.over && seat === t.turn && (n > was.n || (heard.two && !was.two))) setTimeout(() => snd?.play('turn'), 320); }
  const go = async (fn, args) => { try { return await call(fn, args); } catch (e) { host.toast(e.message, 'bad'); } };
  async function refresh() { const d = await go('lobby'); if (!d) return; lob = d; me = d.name; if (d.mine) table = d.mine; draw(); }
  function draw() {
    if (table) {
      listen(table);
      const seat = table.names.indexOf(me), myTurn = !table.over && table.names[1] && table.names[0] && seat === table.turn;
      const cells = table.board.map((c, i) => h('button', { class: `d4-cell${c ? ' d4-p' + c : ''}${table.line?.includes(i) ? ' d4-win' : ''}${i === table.last ? ' d4-last' : ''}`, disabled: !myTurn, 'aria-label': `Column ${i % 7 + 1}, row ${Math.floor(i / 7) + 1}: ${c ? table.names[c - 1] : 'empty'}`, tabindex: i < 7 ? 0 : -1, onclick: () => go('drop', { id: table.id, col: i % 7 }).then(t => { if (t) { table = t; draw(); } }) }, h('i')));
      root.replaceChildren(h('div', { class: 'd4' },
        h('p', { class: 'd4-names' }, h('span', { class: 'd4-tag d4-p1' }), table.names[0] || 'Waiting', ' against ', h('span', { class: 'd4-tag d4-p2' }), table.names[1] || 'an empty chair'),
        h('p', { role: 'status', class: 'd4-status' }, table.over || (!table.names[1] || !table.names[0] ? 'Your table is open. You will hear when someone sits down.' : myTurn ? 'Your turn. Pick a column.' : `${table.names[table.turn]} is thinking.`)),
        table.friendly ? h('p', { class: 'quiet' }, 'A friendly game. Ratings stay as they are.') : null,
        h('div', { class: 'd4-board' }, cells),
        h('div', { class: 'row' }, table.over || seat < 0 ? h('button', { class: 'btn', onclick: () => { table = null; refresh(); } }, 'Back to the tables') : h('button', { class: 'btn', onclick: () => go('resign', { id: table.id }).then(t => { if (t) { table = t.over === 'Table closed.' ? null : t; table ? draw() : refresh(); } }) }, table.names[1] ? 'Give up' : 'Close this table'), snd?.toggle(h))));
      return;
    }
    root.replaceChildren(h('div', { class: 'd4' }, h('p', {}, `Your rating is ${lob.me?.r ?? 1200}.`), h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => go('open').then(t => { if (t) { table = t; draw(); } }) }, 'Open a table'), snd?.toggle(h)), h('div', { class: 'row' }, h('span', {}, 'Play the computer:'), ...['easy', 'medium', 'hard'].map(k => h('button', { class: 'btn', onclick: () => go('computer', { level: k }).then(t => { if (t) { table = t; draw(); } }) }, k[0].toUpperCase() + k.slice(1)))),
      h('h2', {}, 'Tables'), lob.tables.length ? h('ul', { class: 'rows' }, lob.tables.map(t => h('li', {}, h('span', { class: 'grow' }, t.open ? `${t.names[0]} is waiting for a player` : `${t.names[0]} against ${t.names[1]}`), h('button', { class: 'btn', onclick: () => go(t.open ? 'join' : 'watch', { id: t.id }).then(x => { if (x) { table = x; draw(); } }) }, t.open ? 'Sit down' : 'Watch')))) : h('p', { class: 'quiet' }, 'No tables are open. Open one and someone may sit down.'),
      lob.top.length ? [h('h2', {}, 'Top players'), h('ol', { class: 'rows' }, lob.top.map(p => h('li', {}, h('span', { class: 'grow' }, p.name), h('span', { class: 'num' }, p.r))))] : null));
  }
  host.on(d => { if (d.table && table && d.table.id === table.id) { table = d.table; draw(); } else if (d.lobby) { lob.tables = d.lobby; if (!table) draw(); } });
  refresh(); return () => {};
}
