// What `longline module new` writes. `sides` is { terminal, browser }.
import { readFileSync } from 'node:fs';
import path from 'node:path';

export function starter(id, title, sides) {
  const both = sides.terminal && sides.browser, art = readFileSync(path.join(import.meta.dirname, 'screen.txt'), 'utf8').replace('{title}', title);
  const keys = [...new Set(title.toUpperCase().replace(/[^A-WYZ]/g, ''))].join('').slice(0, 4) || 'B'; // X leaves a menu
  const index = `// ${title}. Change anything here to make it your own.
// Try it as you work:  longline module try ${id}
// The guide to everything a module can do is docs/MODULES.md.
let api;

const bell = () => api.store.get('bell', { rings: 0, who: '' }); // kept in the board's database

${both ? '// Both sides use this, so people in a browser and in a terminal ring the same bell.\n' : ''}function ring(user) {
  const now = { rings: bell().rings + 1, who: user.name };
  api.store.set('bell', now);
  api.broadcast(now); // tells everyone who has this module open
  return now;
}

export default {
  api: 1, // the version of the board's module api this was written for
  name: '${title}',
  version: '1.0',
  descr: 'One bell for everybody. Ring it and the others hear.',

  // Each of these becomes a box in the Console, under Modules.
  config: {
    motto: ['Ring it once for luck.', 'Words beside the bell'],
  },

  // Runs once, when the board starts.
  init(a) {
    api = a;
    api.menuItem({ keys: '${keys}', label: '${title}', descr: 'One bell for everybody' });
    api.onRemoved((id, name) => { if (bell().who === name) api.store.set('bell', { ...bell(), who: '' }); }); // forget a deleted account
  },
${sides.browser ? `
  // The browser side. These are the calls web/client.js may make.
  web: 'client.js',
  rpc: {
    look: () => ({ ...bell(), motto: api.cfg('motto') }),
    ring: line => ring(line.user),
  },
` : ''}${sides.terminal ? `
  // The terminal side, for Telnet, SSH and the browser's terminal. It ends when this function returns.
  async terminal(line, term, ui) {
    line.onModule = ({ id, d }) => { if (id === api.id && d.who !== line.user.name) term.notify(\`|14Ding! |07That was \${ui.safe(d.who)}.\`); };
    const { rings, who } = bell();
    term.say(\`|15\${ui.safe(api.cfg('motto'))}\`);
    term.say(who ? \`|07Rings so far: |15\${rings}|07. The last was by |11\${ui.safe(who)}|07.\` : '|07Nobody has rung it yet.');
    while (/^r/i.test(await term.line('|03R to ring it, or Enter to leave: ', { max: 1 }))) {
      term.sound('win');
      term.say(\`|14Ding! |07That makes \${ring(line.user).rings}.\`);
    }
  },
` : ''}};
`;
  const client = `// The browser side of ${title}. \`host\` is what the board gives you: h makes page elements, call asks index.js, on listens to it.
export function mount(root, host) {
  const { h, call, on, sound, toast } = host;
  const motto = h('p'), last = h('p');
  const show = d => { last.textContent = d.who ? \`Rings so far: \${d.rings}. The last was by \${d.who}.\` : 'Nobody has rung it yet.'; };
  const ring = () => call('ring').then(() => sound.play('win')).catch(e => toast(e.message));

  root.append(h('div', { class: 'form' }, motto, last, h('div', { class: 'row' },
    h('button', { class: 'btn primary', onclick: ring }, 'Ring the bell'), sound.toggle(h))));

  on(show); // somebody rang it
  call('look').then(d => { motto.textContent = d.motto; show(d); }).catch(e => toast(e.message));
}
`;
  return new Map([['index.js', index], ...(sides.browser ? [['web/client.js', client]] : []), ['screen.txt', art]]);
}
