// {{Title}} in a terminal: Telnet, SSH, and the browser's own terminal.
import { No } from './game.js';

export async function terminal(line, term, ui, game) {
  if (line.can('GUEST') && !line.can('SYSOP')) { term.say('|07Create an account to play.'); return term.pause(); }

  const showTable = rows => {
    term.say();
    term.say(`|11${ui.pad('Who', 24)}${'Best round'.padStart(12)}${'Altogether'.padStart(12)}`);
    // ui.safe goes around everything that a member wrote, their name as well
    for (const r of rows) term.say(`|15${ui.pad(ui.safe(r.name), 24)}|07${String(r.best).padStart(12)}${String(r.total).padStart(12)}`);
    if (!rows.length) term.say('|07Nobody has banked a round yet.');
    term.say();
  };

  showTable(game.look(line).table);
  for (;;) {
    const { me } = game.look(line);
    term.say(`|07This round: |15${me.now}|07. Rounds left today: |15${me.left}|07.`);
    const key = await term.pick('|14R|03oll, |14B|03ank, |14T|03able, |14X|03: ', ['R', 'B', 'T', 'X']);
    if (key === 'X') return;
    try {
      if (key === 'T') showTable(game.look(line).table);
      if (key === 'R') { const p = game.roll(line); term.say(p.last === 1 ? '|12You rolled a 1. The round is lost.' : `|10You rolled a ${p.last}.`); term.sound(p.last === 1 ? 'lose' : 'tick'); }
      if (key === 'B') { const { won } = game.bank(line); term.say(`|14${won} points are safe.`); term.sound('win'); }
    } catch (e) {
      if (!(e instanceof No)) throw e; // somebody hung up, or there is a mistake. Neither is for the player
      term.say(`|12${e.message}`);
    }
  }
}
