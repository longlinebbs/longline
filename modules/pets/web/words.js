// What came of something, in words, for both screens.
import { FOODS, STAGES, TRICKS, WEAR } from './kinds.js';
export const HIDES = ['Behind the curtain', 'Under the cushion', 'In the box'];
export function words(r, name) {
  const up = r.up ? ` ${name} is ${['', 'half-grown', 'grown up', 'an old friend'][r.up]} now!` : '';
  const D = { adopt: () => `${name} has moved in.`, feed: () => r.like ? `${name} loves it, and looks for more.${up}` : r.hate ? `${name} eats it, to be polite.${up}` : `${name} eats it all.${up}`, play: () => (r.won ? `There! ${name} jumps out at you.` : `Not there. ${name} was ${HIDES[r.was].toLowerCase()} the whole time.`) + (r.c ? ` ${r.c} crumb${r.c === 1 ? '' : 's'}.` : '') + up, pat: () => `${name} leans into your hand.${up}`, train: () => (r.learned ? `${TRICKS[r.trick][2].replaceAll('@', name)} It has learned that now, and you get 10 crumbs.` : `${name} is ${r.at < 35 ? 'puzzled, but game' : r.at < 70 ? 'getting there' : 'nearly there'}.`) + (r.love ? ' That was just the thing to give it.' : '') + up, walk: () => `${name} found ${r.what}.${up}`, buy: () => `It is yours, for ${r.price} crumbs.`, enter: () => `${name} is in the show.`, far: () => 'It is off to the meadow.', near: () => `${name} is home again.`, name: () => 'Renamed.' };
  return D[r.do]?.() || '';
}
// What somebody has on, in words.
export const outfit = p => Object.values(p.wear || {}).map(k => WEAR[k]?.[0].toLowerCase()).filter(Boolean).join(', ');
export const mood = p => p.asleep ? 'Asleep' : p.food < 35 ? 'Hungry' : p.joy < 45 ? 'A little bored' : p.joy > 85 ? 'As happy as can be' : 'Content';
export { FOODS, STAGES };
