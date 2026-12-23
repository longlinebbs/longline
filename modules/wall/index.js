// The Wall: leave one line for the next member. Also the shortest complete example of a module.
let api;
export default {
  api: 1, name: 'The Wall', version: '1.2', descr: 'Leave a note for the next visitor.',
  config: { keep: [20, 'Notes that stay on the wall', { min: 1, max: 200 }], length: [56, 'Longest note, in letters', { min: 10, max: 70 }], write: ['', 'Key needed to write on it', { type: 'lock', hint: 'Blank means everyone.' }] },
  // A note is known by its member's number, since a name can change and go to somebody else. Notes from before 1.2 have only a name, so they stay until the sysop takes them down or newer ones push them off.
  init(a) { api = a; api.onRemoved((uid, name, wipe) => { const all = api.store.get('lines', []); api.store.set('lines', wipe ? all.filter(x => x.uid !== uid) : all.map(x => x.uid === uid ? { text: x.text, who: 'former member' } : x)); }); },
  async terminal(line, term, ui) {
    const wall = api.store.get('lines', []);
    term.say(); term.rule('The Wall');
    if (!wall.length) term.say('|07Bare brick. You could be the first.');
    const sysop = line.can('SYSOP'); wall.forEach((w, i) => term.say(`${sysop ? `|14${String(i + 1).padStart(3)} ` : ''}|11${ui.pad(ui.safe(w.who), 20)} |07${ui.safe(w.text)}`));
    term.say();
    if (sysop && wall.length) {
      const n = Number(await term.line('|03Number of a note to take down, or press Enter: ', { max: 3 })), gone = wall[n - 1];
      if (gone) { const now = api.store.get('lines', []), at = now.findIndex(x => x.who === gone.who && x.text === gone.text); if (at >= 0) now.splice(at, 1); api.store.set('lines', now); return term.say('|10It is taken down.'); }
    }
    if (!line.can(api.cfg('write'))) return term.pause();
    const most = api.cfg('length'), text = api.str(await term.line('|03Write something, or press Enter to leave: ', { max: most }), most);
    if (!text) return;
    api.store.set('lines', [...api.store.get('lines', []), { uid: line.user.id, who: line.user.name, text }].slice(-api.cfg('keep')));
    term.say('|10It is on the wall.');
  },
};
