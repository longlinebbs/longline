// The Longline Exchange, a part of Longline BBS: a stock market that a whole board plays in. exchange.js has the rules, and this joins it to the board.
import { hub } from './hub.js';
import { No, market } from './exchange.js';
import { terminal } from './terminal.js';
import { START, money, say, signed } from './web/rules.js';
let api, ex; const busy = new Map(), guest = l => l.can('GUEST') && !l.can('SYSOP'), who = l => ({ id: l.user.id, name: l.user.name, guest: guest(l), mod: l.can('OPERATOR') });
const kind = fn => (l, a) => { try { return fn(who(l), a || {}, l); } catch (e) { if (e instanceof No) api.need(false, e.message); throw e; } }, slow = r => { const t = Date.now(), b = (busy.get(r.id) || []).filter(x => x > t - 10000); api.need(b.length < 30, 'Not so fast.'); b.push(t); busy.set(r.id, b); };
// Somebody who is unlisted in the Registry is not named in the newspaper of the board.
const listed = name => { const u = api.userByName(name); let s = u?.settings; if (typeof s === 'string') try { s = JSON.parse(s); } catch { s = {}; } return !!u && !s?.unlisted; };
const brief = b => { const w = ex?.waits(b.user); if (w) b.add(`You own ${money(w.n)} marks on the Exchange now. ${w.d ? `You ${w.d > 0 ? 'made' : 'lost'} ${money(Math.abs(w.d))} marks on the last day` : 'Nothing changed on the last day'}`, '#/exchange/mine', 'exchange'); };
const boss = l => api.need(l.can('SYSOP'), 'Only the sysop can do that.');
export default {
  api: 1, kind: 'game', sort: 23, name: 'Longline Exchange', version: '1.0.3', descr: 'Trade shares, read the paper, and build a company of your own.', web: 'client.js', style: 'exchange.css', views: ['exchange'], guest: ['floor', 'paper', 'share', 'table', 'streets', 'firms'],
  config: { days: [60, 'Days in a season', { min: 14, max: 365, hint: 'Then everybody starts again, and the richest are remembered.' }], late: [100, 'Extra marks for a new member, for each day the season is old', { min: 0, max: 1000, hint: `Everybody starts with ${say(START / 100)}.` }] },
  actions: [{ label: 'Check the books', call: 'exchange.check', ask: 'Whose? A username, or ALL', hint: 'Adds up accounts from their ledgers, and compares the prices with what was printed.' }, { label: 'Start a new season', call: 'exchange.restart', ask: 'Type YES to end this one', hint: 'Everybody loses shares, money, property and company, and starts again. The richest and the old papers are kept. This cannot be undone.' }],
  init(a) {
    api = a; api.personal('u:'); ex = market({ store: api.store, cfg: k => api.cfg(k), tell: (uid, t) => { if (api.isOnline(uid)) { api.notify(uid, `Exchange: ${t}`); api.tell(uid, { news: true }); } }, told: e => { if (listed(e.name)) hub().emit('event', { source: 'exchange', at: Date.now(), audience: 'public', href: '#/exchange', ...e }); } });
    hub().on('briefing', brief); api.onRemoved((uid, name) => ex.forget(uid, name)); api.menuItem({ keys: 'XEQ', label: 'Longline Exchange', descr: 'Shares, a newspaper and companies of your own' }); api.every(30000, () => { if (ex.tick()) api.broadcast({ all: true }); });
  },
  stop() { hub().off('briefing', brief); }, hourly() { busy.clear(); },
  rpc: Object.fromEntries(Object.entries({
    floor: (r, a, l) => { l.at('Longline Exchange'); return ex.floor(r); }, paper: (r, { day }) => ex.paper(r, day), share: (r, { s }) => ex.share(r, s), purse: r => ex.purse(r), ledger: (r, { before }) => ex.ledger(r, before), firm: r => ex.firm(r), firms: r => ex.firms(r), streets: r => ex.streets(r), table: r => ex.table(r),
    do: (r, { name, args }) => { slow(r); return ex.act(r, name, args); }, report: (r, { u, id }) => { slow(r); ex.report(r, u, id); return null; }, desk: r => { api.need(r.mod, 'Only operators can do that.'); return ex.reports(); }, strike: (r, { k, seen }) => { ex.settle(r, k, { strike: true, seen }); return null; }, dismiss: (r, { k }) => { ex.settle(r, k); return null; },
    check: (r, a, l) => { boss(l); const v = String(a?.value ?? '').trim(), one = v && v.toUpperCase() !== 'ALL' ? v : '', x = ex.audit(one); api.need(!one || x.of, 'Nobody by that name has an account on the Exchange.'); for (const [n, t] of x.bad) console.error(`exchange: ${n}: ${t}`); return { text: x.bad.length ? `Something is wrong with ${x.bad.map(y => `${y[0]}: ${y[1]}`).join('. ')}.` : `The books agree. ${x.of} ${x.of === 1 ? 'account' : 'accounts'} and every price were checked.` }; },
    restart: (r, a, l) => { boss(l); api.need(String(a?.to ?? a?.value ?? a?.text ?? Object.values(a || {})[0] ?? '').trim().toUpperCase() === 'YES', 'Type YES to start a new season.'); ex.restart(); api.broadcast({ all: true }); return { text: 'A new season has begun.' }; },
  }).map(([k, f]) => [k, kind(f)])),
  terminal: (l, t, ui) => terminal(l, t, ui, { ex, who: () => who(l), slow: () => slow(who(l)) }),
  playing: l => { const w = !guest(l) && ex.waits(l.user.id); return w ? { text: `${money(w.n)} marks${w.d ? `, ${signed(w.d)} in the last day` : ''}`, to: 'exchange', now: w.new && !!w.d } : null; },
  // After who and how much come two more things for a contest: what the account was opened with, and the season.
  scores: () => ({ unit: 'marks', rows: ex.ranks(9999).map(x => [x.u, Math.round(x.n / 100), Math.round(x.start / 100), x.no]) }),
  todo: l => { if (!l.can('OPERATOR')) return null; const r = ex.reports(); return r.length ? { title: 'Reported names of companies', rows: r.map(x => ({ text: x.name === x.current ? x.name : `${x.name}, now called ${x.current}`, sub: `${x.owner}'s. Reported by ${x.by}`, href: '#/exchange/ranks', acts: [[x.name === x.current ? 'Take the name away' : 'Take the new name away', 'exchange.strike', { k: x.k, seen: x.current }], ['Leave it', 'exchange.dismiss', { k: x.k }]] })) } : null; },
  stats: () => [['Accounts on the Exchange', ex.count()]],
};
