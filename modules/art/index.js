// ANSI art: members draw on an 80-column screen, keep their drawings, and share them if they like.
import { all, fresh, get, run } from '../../lib/db.js';
import { audit, broadcast, bus, int, isGuest, limit, need, now, str, text, userByName } from '../../lib/core.js';
import { showArt } from '../../lib/screens.js';
import { fill } from '../../lib/vars.js';
import { bare, cell, roomy, safe } from '../../lib/term/ui.js';
import { VAR } from '../../web/ansi.js';
import { fromCp437 } from '../../lib/term/term.js';
let api;
const isMod = l => l.can('OPERATOR'), mine = (l, a) => a.uid === l.user.id, PAGE = 24;
// Only the letters a DOS screen had, so nothing in a drawing can be a command to somebody's terminal.
const LETTERS = new Set([...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), ...fromCp437(Array.from({ length: 127 }, (_, i) => 128 + i)), ...'\n☺☻♥♦♣♠♫☼►◄↕‼¶§▬↨↑↓∟↔▲▼⌂']);
function clean(v) { const b = [...text(v, 200001)].map(c => LETTERS.has(c) ? c : '?').join(''), ls = b.split('\n'); need(b.trim(), 'There is nothing to save yet.'); need(b.length <= 200000 && ls.length <= 500, 'That drawing is too large to keep on the board.', 413); const cols = Math.max(...ls.map(x => bare(x.replace(VAR, (m, k, w) => w ? 'x'.repeat(+w) : m)).length)); need(cols <= 160, 'A drawing can be 160 columns wide at most.', 413); return { body: b, cols, rows: ls.length }; }
const open = (l, id) => { const a = get('SELECT * FROM art WHERE id=?', int(id)); need(a && (a.shared || mine(l, a) || isMod(l)), 'That drawing is gone.', 404); return a; };
const card = (l, a) => ({ id: a.id, title: a.title, who: a.who, at: a.at, cols: a.cols, rows: a.rows, shared: !!a.shared, mine: mine(l, a), peek: fill(a.body.split('\n').slice(0, 25).join('\n'), l) });
function list(l, { who = '', page = 0, per = PAGE } = {}) { per = Math.min(PAGE, Math.max(1, int(per) || PAGE));
  l.at('ANSI art'); const u = who ? userByName(who) : null, own = u?.id === l.user.id; need(!who || u, 'There is no member by that name.', 404);
  const rows = all(`SELECT * FROM art WHERE (?1=0 OR uid=?1) AND (shared=1 OR ?2) ORDER BY at DESC, id DESC LIMIT ${per + 1} OFFSET ?3`, u?.id || 0, own ? 1 : 0, Math.max(0, int(page)) * per); return { rows: rows.slice(0, per).map(a => card(l, a)), more: rows.length > per, who: u?.name || '', kept: isGuest(l.user) ? 0 : get('SELECT COUNT(*) n FROM art WHERE uid=?', l.user.id).n };
}
const view = (l, { id }) => { const a = open(l, id); l.at('ANSI art'); return { ...card(l, a), peek: undefined, body: a.body, shown: fill(a.body, l), mod: isMod(l), share: l.can('POST') }; };
function save(l, a) {
  const title = str(a.title, 80), d = clean(a.body); need(title, 'Give it a name first.'); limit('art:' + l.user.id, 60, 600000, 'You have saved a lot. Wait a minute and try again.');
  if (a.id) { const o = open(l, a.id); need(mine(l, o), 'That is not your drawing. Draw on a copy instead.', 403); run('UPDATE art SET title=?, body=?, cols=?, rows=?, at=? WHERE id=?', title, d.body, d.cols, d.rows, now(), o.id); return { id: o.id }; }
  const most = api.cfg('most'); need(get('SELECT COUNT(*) n FROM art WHERE uid=?', l.user.id).n < most || isMod(l), `You can keep ${most} drawings here. Remove one first.`, 413); return { id: Number(run('INSERT INTO art(id,uid,who,title,body,cols,rows,at,made) VALUES(?,?,?,?,?,?,?,?,?)', fresh('art'), l.user.id, l.user.name, title, d.body, d.cols, d.rows, now(), now()).lastInsertRowid) };
}
function share(l, { id, on }) { const a = open(l, id); need(mine(l, a) || (isMod(l) && !on), 'That is not your drawing.', 403); if (on) { need(l.can('POST'), 'You need the POST key to share drawings.', 403); if (!a.shared) limit('art-share:' + l.user.id, 20, 864e5, 'You have shared a lot today. Come back tomorrow.'); } if (!!a.shared === !!on) return; run('UPDATE art SET shared=?, at=? WHERE id=?', on ? 1 : 0, on ? now() : a.at, a.id); audit(l.user.name, `${on ? 'Shared' : 'Stopped sharing'} the drawing “${a.title}”${mine(l, a) ? '' : ` by ${a.who}`}`); }
function remove(l, { id }) { const a = open(l, id); need(mine(l, a) || isMod(l), 'That is not your drawing.', 403); run('DELETE FROM art WHERE id=?', a.id); run('DELETE FROM art_reports WHERE art=?', a.id); audit(l.user.name, `Removed the drawing “${a.title}” by ${a.who}`); }
function report(l, { id, reason }) { const a = open(l, id); limit('report:' + l.user.id, 5, 3600000, 'You have reported a lot. Try again in an hour.'); run('INSERT INTO art_reports(art,uid,who,reason,at) VALUES(?,?,?,?,?)', a.id, l.user.id, l.user.name, str(reason, 300), now()); audit(l.user.name, `Reported the drawing “${a.title}”`); broadcast('notice', { text: `${l.user.name} reported the drawing “${a.title}”.` }, x => x.can('OPERATOR')); }
function dismiss(l, { id }) { need(isMod(l), 'Only operators can do that.', 403); run('DELETE FROM art_reports WHERE id=?', int(id)); }
bus.on('user-deleted', id => { run('DELETE FROM art_reports WHERE uid=? OR art IN (SELECT id FROM art WHERE uid=?)', id, id); run('DELETE FROM art WHERE uid=?', id); });

export default { guest: ['list', 'get'],
  name: 'ANSI art', version: '1.0', kind: 'service', sort: 6, descr: 'Members draw in letters and sixteen colours, and share what they make.', web: 'client.js', views: ['art'], rpc: { list, get: view, save, share, remove, report, dismiss },
  config: { most: [100, 'Drawings each member may keep', { min: 1, max: 10000 }] },
  init(a) { api = a; }, tally: (l, u) => [get('SELECT COUNT(*) n FROM art WHERE uid=? AND shared=1', u.id).n, 'drawing', '#/art/by/' + encodeURIComponent(u.name)], stats: () => [['Drawings', get('SELECT COUNT(*) n FROM art').n]],
  todo: l => isMod(l) ? { title: 'Reported drawings', rows: all('SELECT r.id,r.art,r.who,r.reason,a.title,a.who author FROM art_reports r JOIN art a ON a.id=r.art ORDER BY r.id LIMIT 50').map(r => ({ text: `${r.title}, from ${r.author}`, sub: `${r.who} says: ${r.reason || 'no reason given'}`, href: `#/art/${r.art}`, acts: [['Dismiss', 'art.dismiss', { id: r.id }]] })) } : null,
  async terminal(l, t, ui) {
    let page = 0; for (;;) {
      const d = list(l, { page, per: 18 }); t.say(); t.rule('ANSI art'); if (!d.rows.length) t.say('|07Nobody has shared a drawing yet. Drawings are made in a browser.'); d.rows.forEach((a, i) => t.say(`|14${ui.pad(i + 1, 3, true)} |15${cell(a.title, roomy(t, 44))} |07${ui.pad(safe(a.who), 20)}|08${a.cols} by ${a.rows}`)); t.say();
      const s = (await t.line(`|03Number to see it${d.more ? ', |14N|03 for more' : ''}${page ? ', |14P|03 for the ones before' : ''}, |14X|03 to leave: `)).trim().toUpperCase(); if (s === 'X' || !s) return; if (s === 'N' && d.more) { page++; continue; } if (s === 'P' && page) { page--; continue; } const a = d.rows[ui.num(s) - 1]; if (!a) continue; t.say(); await showArt(t, fill(open(l, a.id).body, l)); t.say(`|08“${safe(a.title)}” by ${safe(a.who)}`); await t.pause();
    }
  },
};
