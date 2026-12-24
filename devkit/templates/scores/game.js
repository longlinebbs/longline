// The rules of {{Title}}. Nothing here knows about screens, so both the browser and the terminal use it, and a test can play it in no time.
//
// Roll a die and add it to your round, as often as you dare. A 1 loses the round. Bank it, and it counts.
// Everybody has five rounds a day.
export const ROUNDS = 5, FACES = 6, DATA = 1; // raise DATA when what you save changes its shape, and see upgrade() below

export class No extends Error {} // a move that is not allowed. Its words are shown to the player
const need = (ok, why) => { if (!ok) throw new No(why); };

// `store` keeps things in the board's database. `today` is the date, and `die` gives 1 to 6. A test brings its own.
export function game({ store, today, die }) {
  const fresh = () => ({ best: 0, total: 0, rounds: 0, day: '', left: ROUNDS, now: 0, last: 0 });
  const key = id => 'u:' + id;

  // A player as they are at this moment. A new day gives new rounds.
  function me(id) {
    const p = { ...fresh(), ...store.get(key(id), {}) };
    if (p.day !== today()) Object.assign(p, { day: today(), left: ROUNDS, now: 0, last: 0 });
    return p;
  }
  const save = (id, p) => { store.set(key(id), p); return p; };

  return {
    me,

    roll(id) {
      const p = me(id);
      need(p.left > 0, 'That was your last round for today. There are five more tomorrow.');
      p.last = die();
      if (p.last === 1) { p.now = 0; p.left--; } else p.now += p.last;
      return save(id, p);
    },

    // Returns the player, and what is worth telling others.
    bank(id) {
      const p = me(id);
      need(p.now > 0, 'There is nothing to bank yet. Roll first.');
      const won = p.now, first = p.rounds === 0, record = won > Math.max(0, ...this.all().map(x => x.best));
      p.total += won; p.best = Math.max(p.best, won); p.rounds++; p.left--; p.now = 0; p.last = 0;
      return { me: save(id, p), won, first, record };
    },

    // Everybody who has banked something: [{ id, best, total, rounds }]
    all: () => store.list('u:').map(([k, p]) => ({ id: Number(k.slice(2)), best: p.best, total: p.total, rounds: p.rounds })).filter(p => p.rounds),
  };
}

// When a new version of your module needs what it saved in another shape, change it here, once.
// `store` still has what the older version saved. The number in 'data' says which shape that is.
export function upgrade(store) {
  const from = store.get('data', DATA);
  // if (from < 2) for (const [k, p] of store.list('u:')) store.set(k, { ...p, streak: 0 });
  if (from > DATA) throw new Error('What is saved here comes from a newer version of this module. Put that one on again.');
  store.set('data', DATA);
}
