// The text side of the board, in the browser.
import { head } from '/ui.js';
import { openTerminal } from '/views.js';

function terminal(c) { const t = openTerminal(c); c.show(head('Terminal'), t); t.focusKeys(); }

export const views = { terminal };
