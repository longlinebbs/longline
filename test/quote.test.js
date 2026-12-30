// Quote takes what somebody wrote, and not what they quoted themselves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { own, ownLetter } from '../web/quote.js';
test('A post from another board gives its own words', () => {
  assert.equal(own(['-=> Longline wrote to Gamgee <=-', '', ' Lo>   Re: Re: New software', ' Lo>   By: Gamgee to Longline on Thu', '', ' Lo> Which matters more?', '', 'Well, both are', 'required.  Thanks.', '', '', '... Gone crazy.', '--- MultiMail/Linux v0.52', ' ■ Synchronet ■ Palantir'].join('\n')), 'Well, both are\nrequired.  Thanks.');
  assert.equal(own('  Re: Hello\n  By: Ann to Bob on Thu Dec 24 2026 02:41 pm\n\nYes.\n---\n ■ Synchronet ■ Vert'), 'Yes.'); assert.equal(own('> old\nOne\n\n> older\n\nTwo\n--- Hub 1\n * Origin: Far (1:2/3)'), 'One\n\nTwo');
});
test('A post from here stays as it is, and one that is only a quote is still quoted', () => {
  for (const s of ['Hello\nthere', 'a -> b and 3 > 2', '... and then?\nMore', '---\nA line first', 'Re: your letter, yes']) assert.equal(own(s), s); assert.equal(own('> all of it'), '> all of it');
});
test('A letter gives its newest words, however much is quoted above them or signed below', () => {
  const old = Array.from({ length: 30 }, (_, i) => `>>> line ${i}`).join('\n'); assert.equal(ownLetter(`${old}\n>> middle\n\nMy newest words.\n\nMore of them.\n\n-- \nMark, sysop`), 'My newest words.\n\nMore of them.');
  assert.equal(ownLetter('Yes, please.\n\nOn Wed, 30 Dec 2026, Ann wrote:\n\n> Shall I?'), 'Yes, please.'); assert.equal(ownLetter('On the way:\nhome'), 'On the way:\nhome'); assert.equal(ownLetter('> only this'), '> only this'); assert.equal(ownLetter(Array(40).fill('row').join('\n')).split('\n').length, 40, 'nothing is cut off');
});
