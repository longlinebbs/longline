// The cards. Four sets of six. Each drawing is the left half of a picture twelve squares wide, and the right half is its mirror.
// k ink, w white, r red, y yellow, g green, b blue, o brown, s gray, p purple, c cyan, m pink. `r` is how rare: 1 common, 2 uncommon, 3 rare.
const C = (id, name, set, r, line, art) => ({ id, name, set, r, line, art: art.split(' ') });
export const SETS = { machines: 'Old Machines', sky: 'Night Sky', creatures: 'Night Creatures', line: 'Along the Line' };
export const CARDS = [
  C('terminal', 'The Terminal', 'machines', 1, 'It waits, and the cursor blinks.', '...... ssssss sskkkk skkkkk skggkk skkkkk skgggk skkkkk sskkkk ssssss ...sss .sssss'),
  C('modem', 'The Modem', 'machines', 1, 'It sings before it speaks.', '...... ...... ..k... ..k... ..k... ssssss sksksk srsysg ssssss ssssss .kk... ......'),
  C('floppy', 'The Floppy', 'machines', 1, 'Everything you owned fit on nine of them.', '...... kkkkkk kkkkkk kwwwww kwwwww kkkkkk kkkkkk kkkkks kkkkks kkkkkk kkkkkw kkkkkk'),
  C('stick', 'The Joystick', 'machines', 2, 'Up, up, down, and then an argument.', '...... ....rr ...rrr ...rrr ....rr .....s .....s .....s ..kkkk .kkkkk kkrkkk kkkkkk'),
  C('phone', 'The Telephone', 'machines', 2, 'Nobody else may use it until midnight.', '...... .rrrrr rrrrrr rrr..r rr..rr ...rrr ..rrww .rrrwr .rrwrw .rrrwr rrrrww rrrrrr'),
  C('robot', 'The Robot', 'machines', 3, 'It swept the hall for eleven years.', '.....y .....s ..ssss ..scss ..ssss ..sskk .....s .sssss s.sssr s.ssss ..ss.. .kkk..'),
  C('moon', 'The Moon', 'sky', 1, 'Up before the sun is down.', '...... ...yyy ..yyyy .yyyyo .yoyyy yyyyyy yyyyyy yyoyyy .yyyyo .yyyyy ..yyyy ...yyy'),
  C('star', 'The Star', 'sky', 1, 'Lost by day without being stolen.', '...... .....y .....y ....yy ....yy yyyyyw .yyyww ..yyyw ..yyyy .yyyy. .yy... .y....'),
  C('sun', 'The Sun', 'sky', 1, 'It signs on at dawn.', '.....y .y...y ..y... ...yyy ..yyoo ..yooo yyyooo ..yooo ..yyoo ...yyy ..y... .y...y'),
  C('planet', 'The Ringed Planet', 'sky', 2, 'It wears its hat all the way around.', '...... ...... ...ooo ..oooo ..ooyy ..oooo ccoooo .ccccc ..oocc ..oooo ...ooo ......'),
  C('rocket', 'The Rocket', 'sky', 2, 'It leaves, and does not write.', '.....w ....ww ....ww ...wwb ...wbb ...wwb ...www ..rwww .rrwww .rrwww ....yy .....o'),
  C('satellite', 'The Satellite', 'sky', 3, 'It passes over every ninety minutes, and says hello.', '...... .....s .....s ....ss bbb.sw bcb.ss bbbsss bcb.ss bbb.sw ....ss .....s ....y.'),
  C('cat', 'The Cat', 'creatures', 1, 'It sits on whatever you need next.', '...... .k.... .kk... .kkkkk .kkkkk .kykkk .kkkkm .kkkkk ..kkkk ..kkkk .kkkkk .kkkkk'),
  C('owl', 'The Owl', 'creatures', 1, 'Awake at three, like you.', '...... .o.... .ooooo .oyyyo .oykyo .oyyyy .ooooy .ooooo .owowo .oowow ..oooo ...y..'),
  C('frog', 'The Frog', 'creatures', 1, 'One note, repeated until spring.', '...... ...... .ggg.. .gwkg. .ggggg gggggg gkkkkk gggggg .ggwww .ggwww gggwww gg.ggg'),
  C('bee', 'The Bee', 'creatures', 2, 'It has somewhere to be.', '...... ...k.. ....kk .ccyyy ccckyk .cckkk ..cyyy ...kkk ...yyy ...kkk ....yy .....k'),
  C('bat', 'The Bat', 'creatures', 2, 'It hears where everything is.', '...... ...... ....p. ....pp pp..pp ppppyp pppppp ppppww p.p.pp .....p ...... ......'),
  C('fox', 'The Fox', 'creatures', 3, 'There was proof of it, and nobody saw it.', '...... o..... oo.... oooo.. oooooo oookoo wwoooo wwwooo .wwwoo ..wwww ....ww .....k'),
  C('lantern', 'The Lantern', 'line', 1, 'Somebody left it on for you.', '....kk ...k.. ...k.. ..kkkk ...kkk ..kyyy ..kyww ..kyww ..kyyy ..kyyy ..kkkk ..kkkk'),
  C('pole', 'The Pole', 'line', 1, 'A thousand of these, and then your town.', '.....o s....o oooooo s....o .s...o .ooooo .s...o .....o .....o .....o .....o ggggoo'),
  C('letter', 'The Letter', 'line', 1, 'Forty years late, to the right house.', '...... ...... wwwwww wswwww wwswww wwwsww wwwwsr wwwwrr wwwwrr wwwwwr wwwwww ......'),
  C('bell', 'The Bell', 'line', 2, 'Press G while holding Control.', '.....y ....yy ...yyy ..yyyy ..yywy ..yywy ..yyyy ..yyyy .yyyyy yyyyyy .....o .....o'),
  C('train', 'The Night Train', 'line', 2, 'Someone shared oranges. Someone had a guitar.', '...... ..kkkk .kbbbb .kbccb .kbccb .kbbbb .krrrr .kyrrr .krrrk .kkkkk ..k..k .k..kk'),
  C('light', 'The Lighthouse', 'line', 3, 'He wished the ships good luck by name.', '.....k ....kk yy..yy yyyyyy ....kk ....ww ....rr ....ww ...rrr ...www ...rrr ssssss'),
];
export const BY = new Map(CARDS.map(c => [c.id, c])), KIND = ['', 'Common', 'Uncommon', 'Rare'], WEIGHT = [0, 10, 4, 1];
export const full = c => c.art.map(r => r + [...r].reverse().join(''));
export const setsOf = have => Object.keys(SETS).filter(s => CARDS.every(c => c.set !== s || have[c.id]));
