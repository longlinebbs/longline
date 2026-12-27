// The calendar.
import * as cal from './service.js';
let api; const day = 864e5;
// A terminal cannot say where its caller lives, so times there are the server's, and say so.
const when = (at, o = {}) => new Date(at).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', ...o }), zone = at => new Date(at).toLocaleTimeString('en-US', { timeZoneName: 'short' }).split(' ').pop();
const say = d => ({ remind: d.at < Date.now() - 120000 ? `${d.title} started at ${when(d.at)} ${zone(d.at)}` : d.at <= Date.now() + 60000 ? `${d.title} is starting` : `Reminder: ${d.title}, at ${when(d.at)} ${zone(d.at)}`, moved: `${d.title} has moved to ${when(d.at)} ${zone(d.at)}`, off: `${d.title}, on ${when(d.at)} ${zone(d.at)}, has been called off`, on: `${d.title}, on ${when(d.at)} ${zone(d.at)}, is on after all` })[d.what];
export default {
  name: 'Calendar', version: '1.3.2', kind: 'service', sort: 3.5, guest: ['list', 'get'], descr: 'What is on and when, with reminders, and appointments of your own.', web: 'client.js', style: 'calendar.css', views: ['calendar'], background: true, rpc: cal.rpc,
  config: { lock: ['SYSOP', 'Key a member needs to put up events for everybody', { type: 'lock', hint: 'Anybody can keep appointments of their own.' }], home: [true, 'Show what is coming up on the main menu page'] },
  init(a) { api = a; cal.init(a); a.menuItem({ keys: 'CEYT', label: 'Calendar', descr: 'What is on, and when', main: true }); a.every(15000, () => cal.tick()); a.onRemoved(cal.forget); },
  hourly: cal.tidy, waiting: { event: cal.waiting }, home: (l, n) => api.cfg('home') ? cal.soon(l, Math.min(n, 8)) : null,
  news: (u, since) => { const t = Date.now(); return { title: 'On the calendar', items: cal.board(u, t, t + 7 * day).slice(0, 8).map(e => [`${e.title}, ${when(e.at)} ${zone(e.at)}`, `calendar/${e.id}/${e.at}`]) }; },
  greet: l => { const t = Date.now(), r = (cal.soon(l, 20) || []).filter(e => !e.off && e.at < t + day).slice(0, 3); return r.map(e => `|14${e.at <= t ? 'On now' : when(e.at, { weekday: undefined, month: undefined, day: undefined }) + ' ' + zone(e.at)}:|07 ${e.title.replace(/\|/g, '/')}`).join('\r\n') || null; },
  hear: { event: d => `|14*** ${say(d).replace(/\|/g, '/')}.` },
  async terminal(l, t, ui) {
    if (l.user.status === 'guest') { t.say('|07Create an account to use the calendar here.'); return t.pause(); }
    for (;;) {
      const { rows } = cal.rpc.list(l, {}), r = rows.slice(0, 15); t.say(); t.rule('Calendar'); if (!r.length) t.say('|07Nothing is planned for the next 60 days.');
      await t.page(r.map((e, i) => `|14${ui.pad(i + 1, 3)}|${e.off ? '08' : '15'}${ui.pad(when(e.at), 24)}|${e.off ? '08' : e.mine ? '11' : '07'}${ui.pad(ui.safe(e.title), 36).slice(0, 36)} |${e.off ? '12called off' : e.before !== null ? '10reminder' : '08'}`)); if (r.length) t.say(`|08Times are ${zone(Date.now())}.`);
      const s = (await t.line('|03Number to read, or |14Enter|03 to leave: ', { max: 3 })).trim(), e = r[Number(s) - 1]; if (!s || /^x$/i.test(s)) return; if (!e) continue;
      t.say(); t.rule(ui.safe(e.title)); t.say(`|15${when(e.at)}|07 to |15${when(e.ends, e.ends - e.at < day ? { weekday: undefined, month: undefined, day: undefined } : {})} |08${zone(e.at)}${e.repeat ? `, every ${e.repeat}` : ''}`); if (e.off) t.say('|12This has been called off.'); for (const x of ui.wrap(ui.safe(e.note || ''), Math.min(76, t.cols - 1))) t.say('|07' + x); if (e.mine) t.say('|08Only you see this.');
      if (e.off) { await t.pause(); continue; } const k = await t.pick(e.before === null ? '|14R|03emind me 10 minutes before, or |14Enter|03 to go back: |15' : '|14R|03emove the reminder, or |14Enter|03 to go back: |15', ['R', '\r', 'X']); if (k === 'R') try { cal.remind(l, { id: e.id, before: e.before === null ? 10 : null }); t.say(e.before === null ? '|10You will be reminded, if you are on.' : '|07No reminder.'); } catch (x) { if (!x.code) throw x; t.say('|12' + ui.safe(x.message)); }
    }
  },
};
