// The Wall: leave one line for the next member. Also the shortest complete example of a module.
let api;
export default {
  api: 1, name: 'The Wall', version: '1.1', descr: 'Leave a note for the next visitor.',
  config: { keep: [20, 'Notes that stay on the wall', { min: 1, max: 200 }], length: [56, 'Longest note, in letters', { min: 10, max: 70 }], write: ['', 'Key needed to write on it', { type: 'lock', hint: 'Blank means everyone.' }] },
  init(a) { api = a; api.onRemoved((uid, name, wipe) => { const all = api.store.get('lines', []); api.store.set('lines', wipe ? all.filter(x => x.who !== name) : all.map(x => x.who === name ? { ...x, who: 'former member' } : x)); }); },
  async terminal(line, term, ui) {
    const wall = api.store.get('lines', []);
    term.say(); term.rule('The Wall');
    if (!wall.length) term.say('|07Bare brick. You could be the first.');
    for (const w of wall) term.say(`|11${ui.pad(ui.safe(w.who), 20)} |07${ui.safe(w.text)}`);
    term.say();
    if (!line.can(api.cfg('write'))) return term.pause();
    const most = api.cfg('length'), text = api.str(await term.line('|03Write something, or press Enter to leave: ', { max: most }), most);
    if (!text) return;
    api.store.set('lines', [...api.store.get('lines', []), { who: line.user.name, text }].slice(-api.cfg('keep')));
    term.say('|10It is on the wall.');
  },
};
