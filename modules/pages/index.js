// Information pages: the welcome screen, the bulletin, the rules, and any others the sysop writes.
import { all, get, run } from '../../lib/db.js';
import { need, now, str } from '../../lib/core.js';
import { fill } from '../../lib/vars.js';
import { asPages, front, showArt, showFront } from '../../lib/screens.js';
import { modules } from '../../lib/modules.js';
import { safe, wrap } from '../../lib/term/ui.js';
let api;
const row = slug => slug && get('SELECT * FROM pages WHERE slug=?', slug), list = () => [['', 'None'], ...all('SELECT slug,title FROM pages ORDER BY title').map(p => [p.slug, p.title || p.slug])];
// The rules and the privacy note are open to people who have not signed in yet.
const outside = () => [['rules', row(api.cfg('rules'))], ['privacy', row(api.cfg('privacy'))]].filter(([, p]) => p).map(([k, p]) => [k, also(p)]);
// While an assistant is connected, the privacy note says so by itself.
const also = p => { const c = modules.get('cosysop'), s = p.slug === api.cfg('privacy') && p.kind !== 'ansi' && c?.enabled ? c.x.note() : ''; return s ? { ...p, body: `${p.body.trimEnd()}\n\n${s}` } : p; };
const open = l => all('SELECT slug,title,lock FROM pages ORDER BY title').filter(p => l.can(p.lock));
function page(l, { slug }) { const p = row(str(slug, 60)); need(p && l.can(p.lock), 'That page does not exist.', 404); l.at(p.title); return { ...p, body: fill(also(p).body, l) }; }
async function show(t, p) { if (p.kind === 'ansi') await showArt(t, p.body); else { t.rule(safe(p.title)); await t.page(safe(p.body).split('\n').flatMap(x => wrap(x, Math.min(t.cols, 80) - 1))); } }
const fresh = l => { const b = row(api.cfg('bulletin')); return b && l.can(b.lock) && b.at > l.user.bulletin_seen ? { ...b, body: fill(b.body, l) } : null; }, seen = l => { l.user.bulletin_seen = now(); run('UPDATE users SET bulletin_seen=? WHERE id=?', l.user.bulletin_seen, l.user.id); };
export default { guest: ['get', 'seen', 'list'],
  name: 'Information', version: '2.0', kind: 'service', sort: 0, descr: 'Pages you write: the welcome screen, the bulletin, the rules and so on.', web: 'client.js', views: ['page'], rpc: { get: page, seen, list: l => open(l).map(({ slug, title }) => ({ slug, title })) },
  config: { login: ['welcome', 'Page shown before sign-in', { options: list }], bulletin: ['bulletin', 'Page shown after sign-in, whenever it has changed', { options: list }], rules: ['rules', 'House rules, shown to people creating an account', { options: list }], privacy: ['privacy', 'Privacy note, shown to people creating an account', { options: list }] },
  open: () => outside().map(([k, p]) => ({ k, title: p.title })), openPage: k => { const x = outside().find(([n]) => n === k)?.[1]; return x ? { title: x.title, kind: x.kind, body: fill(x.body) } : null; }, showPage: async (t, k) => { const x = outside().find(([n]) => n === k)?.[1]; if (x) await show(t, { ...x, body: fill(x.body) }); },
  lists: { pages: { title: 'Pages', one: 'page', id: 'slug', cols: ['slug', 'title', 'kind', 'lock'], stamp: 'always', also: asPages, fields: [['slug', 'Short name', 'text', 'Used in menus as page:name.'], ['title', 'Title'], ['kind', 'Kind', 'select:text,ansi', 'ANSI pages keep their layout and take colour codes such as |11.'], ['body', 'Text', 'body'], ['lock', 'Key to read', 'lock', 'Key a member must hold. Blank means everyone.']] } },
  init(a) { api = a; }, front, showFront,
  async arrive(l, t) { const b = fresh(l); if (!b) return; await show(t, b); seen(l); t.say(); await t.pause(); }, home: fresh,
  async terminal(l, t, ui, slug) { // page:rules opens one page; module:pages lists them all
    if (slug) { t.say(); await show(t, page(l, { slug })); return t.pause(); } const ps = open(l);
    for (;;) { t.say(); t.rule('Information'); ps.forEach((p, i) => t.say(`|14${ui.pad(i + 1, 3, true)} |15${safe(p.title)}`)); const s = (await t.line('|03Page number, |14X|03 to leave: ')).trim(); const p = ps[s - 1]; if (!p) return; t.say(); await show(t, page(l, p)); await t.pause(); }
  },
};
