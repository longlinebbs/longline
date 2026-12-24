import { clamp, int, need, pick, shuffle } from '../util.js';
const PEOPLE = [['Nora', 'Theo', 'Iris', 'Gus'], ['Mabel', 'Otis', 'Ruth', 'Hank'], ['Clara', 'Felix', 'June', 'Walt'], ['Dot', 'Amos', 'Vera', 'Leo'], ['Pearl', 'Jonah', 'Edie', 'Ray']];
const SETS = [
  { t: 'Pet', v: ['cat', 'dog', 'parrot', 'turtle'], who: x => `the ${x} owner`, is: x => `has the ${x}`, no: x => `does not have the ${x}` },
  { t: 'Drink', v: ['tea', 'coffee', 'cocoa', 'lemonade'], who: x => `the ${x} drinker`, is: x => `drinks ${x}`, no: x => `does not drink ${x}` },
  { t: 'Game', v: ['chess', 'checkers', 'poker', 'trivia'], who: x => `the ${x} player`, is: x => `plays ${x}`, no: x => `does not play ${x}` },
  { t: 'Plays', v: ['piano', 'banjo', 'flute', 'drums'], who: x => `whoever plays the ${x}`, is: x => `plays the ${x}`, no: x => `does not play the ${x}` },
  { t: 'Bakes', v: ['bread', 'pies', 'cookies', 'muffins'], who: x => `the one who bakes ${x}`, is: x => `bakes ${x}`, no: x => `does not bake ${x}` },
];
const TIME = { t: 'Comes at', v: ['6 PM', '7 PM', '8 PM', '9 PM'], who: x => `the ${x} visitor`, is: x => `comes at ${x}`, no: x => `does not come at ${x}` };
const PERMS = (function f(l) { return l.length < 2 ? [l] : l.flatMap((x, i) => f([...l.slice(0, i), ...l.slice(i + 1)]).map(p => [x, ...p])); })([0, 1, 2, 3]), ALL = PERMS.flatMap(a => PERMS.flatMap(b => PERMS.map(c => [a, b, c])));
// Who a thing belongs to: things are [column, value], and column -1 is the person.
const own = (w, [c, v]) => c < 0 ? v : w[c].indexOf(v), up = s => s[0].toUpperCase() + s.slice(1);
export const holds = (w, [k, a, b]) => { const x = own(w, a), y = own(w, b), t = p => w[2][p]; return k === 'is' ? x === y : k === 'not' ? x !== y : k === 'before' ? t(x) < t(y) : t(y) - t(x) === 1; };
export default {
  id: 'logic', name: 'Who Is Who', about: 'Four people, a few clues, one answer.', how: 'Work out what goes with each of them, and fill in the table. Looking whether it is right costs 20 points when it is not, and the third time ends it. A hint fills in one square for 15.',
  make(r) {
    const who = pick(r, PEOPLE), sets = [...shuffle(r, SETS).slice(0, 2), TIME], w = [0, 1, 2].map(() => pick(r, PERMS)), name = ([c, v]) => c < 0 ? who[v] : sets[c].who(sets[c].v[v]), things = [-1, 0, 1, 2].flatMap(c => [0, 1, 2, 3].map(v => [c, v]));
    const say = ([k, a, b]) => k === 'is' ? `${up(name(a))} ${sets[b[0]].is(sets[b[0]].v[b[1]])}.` : k === 'not' ? `${up(name(a))} ${sets[b[0]].no(sets[b[0]].v[b[1]])}.` : k === 'before' ? `${up(name(a))} calls earlier than ${name(b)}.` : `${up(name(a))} calls exactly an hour before ${name(b)}.`;
    const pool = shuffle(r, things.flatMap(a => things.filter(b => b[0] > a[0]).flatMap(b => [['is', a, b], ['not', a, b]]).concat(things.filter(b => b[0] !== a[0] && a[0] !== 2 && b[0] !== 2 || b[0] === -1 && a[0] === -1 && a[1] !== b[1]).flatMap(b => [['before', a, b], ['next', a, b]]))).filter(c => holds(w, c)));
    const weight = { is: 2, not: 1, before: 0, next: 0 }, list = pool.map(c => [weight[c[0]] + r() * 2.2, c]).sort((a, b) => a[0] - b[0]).map(x => x[1]); let left = ALL, clues = [], is = 0;
    for (const c of list) { if (left.length === 1) break; if (c[0] === 'is' && is >= 3) continue; const n = left.filter(x => holds(x, c)); if (n.length < left.length * (left.length > 200 ? .8 : 1)) { if (n.length < left.length) { left = n; clues.push(c); if (c[0] === 'is') is++; } } } for (const c of list) { if (left.length === 1) break; const n = left.filter(x => holds(x, c)); if (n.length < left.length) { left = n; clues.push(c); } }
    for (const c of shuffle(r, clues)) { const rest = clues.filter(x => x !== c); if (ALL.filter(x => rest.every(y => holds(x, y))).length === 1) clues = rest; }
    return { who, heads: sets.map(s => s.t), vals: sets.map(s => s.v), w, clues: shuffle(r, clues.map(say)), raw: clues };
  },
  start: () => ({ a: [0, 1, 2].map(() => [-1, -1, -1, -1]), bad: 0, shown: [] }), view: (p, s) => ({ who: p.who, heads: p.heads, vals: p.vals, clues: p.clues, a: s.end ? p.w : s.a, shown: s.shown, bad: s.bad }),
  act(p, s, a) {
    const right = () => p.w.every((l, c) => l.every((v, i) => s.a[c][i] === v)), put = (c, i, v) => { if (v >= 0) for (let k = 0; k < 4; k++) if (s.a[c][k] === v) s.a[c][k] = -1; s.a[c][i] = v; };
    if (a.k === 'hint') { const l = p.w.flatMap((x, c) => x.map((v, i) => [c, i, v])).filter(([c, i, v]) => s.a[c][i] !== v); need(l.length, 'Everything you have is right.'); const [c, i, v] = l[int(Math.random, l.length)]; put(c, i, v); s.shown.push(c * 4 + i); const t = `${p.who[i]}: ${p.vals[c][v]}.`; if (right()) { s.end = 'won'; return `${t} That is everybody.`; } return t; }
    if (a.k === 'check') { need(s.a.every(l => l.every(v => v >= 0)), 'Fill in the whole table first.'); if (right()) { s.end = 'won'; return 'That is everybody.'; } s.bad++; if (s.bad === 3) { s.end = 'lost'; return 'Not quite, and that was the third try.'; } return `Not yet. ${p.w.flatMap((l, c) => l.map((v, i) => s.a[c][i] === v)).filter(Boolean).length} of 12 are right.`; }
    const c = Number(a.c), i = Number(a.i), v = Number(a.v); need([0, 1, 2].includes(c) && [0, 1, 2, 3].includes(i) && [-1, 0, 1, 2, 3].includes(v), 'Choose from the table.'); need(!s.shown.includes(c * 4 + i), 'That one was filled in by a hint.'); need(v < 0 || !s.shown.some(x => Math.floor(x / 4) === c && s.a[c][x % 4] === v), 'A hint gave that to somebody else.'); put(c, i, v); return '';
  },
  fell: s => s.bad === 3, // lost by playing, and not by giving up
  points: (p, s) => clamp(100 - 20 * s.bad - 15 * s.shown.length, 10, 100), answer: p => p.who.map((n, i) => `${n}: ${p.w.map((l, c) => p.vals[c][l[i]]).join(', ')}`).join('; '), share: (p, s) => s.end === 'won' ? `${s.bad + 1} ${s.bad ? 'tries' : 'try'}, ${s.shown.length || 'no'} hint${s.shown.length === 1 ? '' : 's'}` : 'they kept their secret',
  text: { help: 'Type a name and what is theirs, such as NORA CAT. CHECK when the table is full. HINT fills in one.', prompt: 'Name and thing: ', lines: v => [...v.clues.map((c, i) => `|15${String(i + 1).padStart(2)}. |07${c}`), '', '|14   ' + ['', ...v.heads].map(h => h.padEnd(12)).join(''), ...v.who.map((n, i) => `   |15${n.padEnd(12)}` + v.a.map((l, c) => l[i] < 0 ? '|08-           ' : `${v.shown.includes(c * 4 + i) ? '|11' : '|10'}${v.vals[c][l[i]].padEnd(12)}`).join('')), `|08   To choose from: ${v.vals.map(l => l.join(', ')).join(' / ')}`],
    parse(t, v) { if (/^(check|hint)$/i.test(t)) return { k: t.toLowerCase() }; const m = /^(\S+)\s+(.+)$/.exec(t), i = m ? v.who.findIndex(n => n.toLowerCase() === m[1].toLowerCase()) : -1; if (i < 0) return null; const x = m[2].toLowerCase().replace(/\s+/g, ''); for (let c = 0; c < 3; c++) { const k = v.vals[c].findIndex(y => { const z = y.toLowerCase().replace(/\s+/g, ''); return z === x || z === x + 'pm'; }); if (k >= 0) return { c, i, v: k }; } return null; } },
};
