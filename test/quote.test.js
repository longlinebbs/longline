// Quote takes what somebody wrote, and not what they quoted themselves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../modules/forums/web/client.js', import.meta.url), 'utf8'), own = new Function(`${src.match(/export function own\([\s\S]*?\n}\n/)[0].replace('export ', '')} return own;`)();
test('A post from another board gives its own words', () => {
  assert.equal(own(['-=> Longline wrote to Gamgee <=-', '', ' Lo>   Re: Re: New software', ' Lo>   By: Gamgee to Longline on Thu', '', ' Lo> Which matters more?', '', 'Well, both are', 'required.  Thanks.', '', '', '... Gone crazy.', '--- MultiMail/Linux v0.52', ' ■ Synchronet ■ Palantir'].join('\n')), 'Well, both are\nrequired.  Thanks.');
  assert.equal(own('  Re: Hello\n  By: Ann to Bob on Thu Dec 24 2026 02:41 pm\n\nYes.\n---\n ■ Synchronet ■ Vert'), 'Yes.'); assert.equal(own('> old\nOne\n\n> older\n\nTwo\n--- Hub 1\n * Origin: Far (1:2/3)'), 'One\n\nTwo');
});
test('A post from here stays as it is, and one that is only a quote is still quoted', () => {
  for (const s of ['Hello\nthere', 'a -> b and 3 > 2', '... and then?\nMore', '---\nA line first', 'Re: your letter, yes']) assert.equal(own(s), s); assert.equal(own('> all of it'), '> all of it');
});
