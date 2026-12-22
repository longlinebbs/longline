// The world of Candlemark. Everything here is plain data: rooms, creatures, goods, skills and errands.
// A room is [x, y, 'exits', name, text, extras]. Exits lead to the neighbouring square on the same level; `to` overrides that.
export const zones = {
  town: { name: 'Candlemark', z: 0, biome: 'town', safe: true, tier: 1 }, cellar: { name: 'The Owl\'s Cellar', z: -1, biome: 'cellar', dark: 1, tier: 1, lv: '1' },
  acres: { name: 'The Low Acres', z: 0, biome: 'field', tier: 1, lv: '1 to 4' }, wood: { name: 'Thornwood', z: 0, biome: 'wood', dark: 1, tier: 2, lv: '3 to 6' },
  delve: { name: 'The Delve', z: -1, biome: 'mine', dark: 2, tier: 3, lv: '5 to 9' }, fen: { name: 'The Sallow Fen', z: 0, biome: 'marsh', dark: 2, tier: 3, lv: '8 to 11' },
  abbey: { name: 'Saint Wick\'s Abbey', z: 0, biome: 'abbey', dark: 3, tier: 4, lv: '11 to 14' }, crypt: { name: 'The Abbey Crypt', z: -1, biome: 'crypt', dark: 4, tier: 4, lv: '12 to 14' },
  under: { name: 'Under the Beacon', z: -2, biome: 'under', dark: 5, tier: 5, lv: '14 to 18' },
};
export const START = 'square', CHAPEL = 'chapel';
const R = {
  town: {
    square: [0, 0, 'nsewd', 'Beacon Square', 'An iron basket the size of a hay cart stands on a stone pillar. Five flames used to burn in it. The whole town was built to stay inside their light.', { npc: ['oswin'], lock: { d: 'beacon' }, to: { d: 'stairfoot' }, beacon: true }],
    chapel: [0, -1, 's', 'Chapel of Small Lights', 'Hundreds of stub candles burn on the steps, one for each person still expected home.', { npc: ['vail'], rest: 3, inside: true }],
    tallow: [-1, 0, 'nsew', 'Tallow Street', 'Every doorway has a bracket for a lamp. About half of them are lit.', {}],
    chandlery: [-1, -1, 's', 'Tallow and Daughter', 'Lanterns hang from the beams in order of price. Bottles and jars fill the rest of the wall.', { npc: ['bram'], shop: 'chandler', inside: true }],
    counting: [-1, 1, 'n', 'The Counting House', 'A brass grille, a very small window, and a very large lock. Gold left here stays yours, whatever happens to you.', { npc: ['quince'], bank: true, inside: true }],
    owl: [-2, 0, 'ed', 'The Snuffed Owl', 'A low inn with a high fire. Somebody has chalked the names of the missing on the chimney breast, and somebody else has started rubbing them out as they come back.', { npc: ['ines'], rest: 3, inside: true, to: { d: 'cellar1' } }],
    hammer: [1, 0, 'nsew', 'Hammer Lane', 'Sparks blow across the cobbles from one side. From the other comes a smell of oiled leather.', {}],
    forge: [1, -1, 's', 'Coyle\'s Forge', 'Marta Coyle works with the doors open so that the street gets the light.', { npc: ['marta'], shop: 'forge', inside: true }],
    rivet: [1, 1, 'n', 'Stitch and Rivet', 'Coats, caps and shields hang in rows, with a tailor\'s dummy at the end that has plainly been stabbed many times on purpose.', { npc: ['pell'], shop: 'armour', inside: true }],
    row: [0, 1, 'ns', 'South Row', 'Narrow houses lean over the street. Children are playing lamplighters, and nobody wants to be the dark.', {}],
    southgate: [0, 2, 'ns', 'The South Gate', 'The gate stands open by day, which is a word people still use. Beyond it are the farms.', { npc: ['roke'] }],
    eastgate: [2, 0, 'ew', 'The East Gate', 'A cart road runs out from under the arch and into the trees. The last lamp hangs here.', {}],
  },
  cellar: {
    cellar1: [-2, 0, 'uw', 'Under the Owl', 'Barrels, bottles, and a steady sound of chewing.', { to: { u: 'owl' }, spawn: ['rat', 'rat', 'rat'] }],
    cellar2: [-3, 0, 'e', 'The Candle Store', 'Crates of best tallow, gnawed open. The things in here have done well out of it.', { spawn: ['rat', 'beetle', 'beetle'] }],
  },
  acres: {
    cart: [0, 3, 'nsew', 'The Cart Road', 'Deep ruts, dry ditches, and a milestone that says the town is nearer than it feels.', { spawn: ['crow'] }],
    barley: [-1, 3, 'esw', 'Barley Rows', 'The crop was never brought in. It stands grey and shoulder high, and parts of it are walking.', { spawn: ['strawman', 'crow'] }],
    hedge: [-2, 3, 'e', 'Gap in the Hedge', 'Something heavy has been coming through here every night for weeks.', { spawn: ['boar', 'boar'] }],
    scare: [1, 3, 'ws', 'Scarecrow Field', 'Nine poles in three rows. Six of them are empty.', { spawn: ['strawman', 'strawman', 'crow'] }],
    pond: [-1, 4, 'new', 'The Mill Pond', 'Flat black water with a broken sluice. A path of planks goes west into the reeds.', { spawn: ['boar', 'crow'] }],
    cross: [0, 4, 'nsew', 'Crossed Ways', 'Four roads meet at a gallows that nobody remembers building. The crows like it.', { spawn: ['crow', 'crow', 'strawman'] }],
    barn: [1, 4, 'nw', 'The Long Barn', 'Half the roof is gone. Straw has drifted into the shapes of people lying down.', { spawn: ['strawman', 'strawman'] }],
    mill: [0, 5, 'nu', 'The Burnt Mill', 'The sails are charred ribs. They are turning, and there is no wind. A light moves behind the loft window.', { spawn: ['strawman', 'boar'], to: { u: 'loft' } }],
    loft: [0, 6, 'd', 'The Mill Loft', 'A flame burns in a bucket in the middle of the floor. Something made of straw is warming its hands at it, and they do not burn.', { spawn: ['chaff'], to: { d: 'mill' }, level: 1, inside: true, biome: 'cellar' }],
  },
  wood: {
    road: [3, 0, 'ew', 'The Forest Road', 'The trees have been cut back twenty paces on either side. They have since come forward fifteen.', { spawn: ['wolf'] }],
    oaks: [4, 0, 'nsew', 'Under the Oaks', 'Roots as thick as barrels. Old lamp brackets have been swallowed by the bark.', { spawn: ['wolf', 'thornling'] }],
    fern: [4, -1, 'nse', 'Fern Hollow', 'Green up to the waist, and quite possible to hide in. You are not the first to think so.', { spawn: ['thornling', 'thornling'] }],
    glade: [5, -1, 'ws', 'The Webbed Glade', 'Every thread carries a bead of stolen lamp oil, and every bead is glowing.', { spawn: ['spider', 'spider'] }],
    giant: [5, 0, 'nsew', 'The Fallen Giant', 'A single oak lies on its side, long enough to walk along. Wolves have been sleeping under it.', { spawn: ['wolf', 'wolf'] }],
    burners: [4, 1, 'ne', 'Charcoal Burners\' Camp', 'A turf mound smokes quietly. This is the only fire in Thornwood that belongs to someone.', { npc: ['hesper'], safe: true, rest: 2, dark: 0 }],
    run: [5, 1, 'nw', 'Wolf Run', 'A narrow gully, trodden smooth. A rope has been strung across it at the height of a throat.', { spawn: ['wolf', 'thief', 'thief'] }],
    stones: [6, 0, 'nw', 'The Standing Stones', 'Seven stones in a ring. Offerings of buttons and teeth have been left at the foot of the eighth.', { spawn: ['thief', 'spider'] }],
    court: [6, -1, 's', 'The Antler Court', 'Shed antlers are heaped up like a throne. Between the two tallest hangs a flame, and what wears them is standing up.', { spawn: ['stag'] }],
    mouth: [4, -2, 'sd', 'Mouth of the Delve', 'A timbered hole in the hillside, with rails running in and nothing running out.', { spawn: ['thief'], to: { d: 'shaft' } }],
  },
  delve: {
    shaft: [4, -2, 'nue', 'Foot of the Shaft', 'The cage hangs by one chain. Somebody has made a kitchen out of two ore carts and a door.', { npc: ['moll'], safe: true, rest: 2, dark: 0, to: { u: 'mouth' } }],
    tunnel: [4, -3, 'nsw', 'Cart Tunnel', 'The rails are polished bright. Something still uses them.', { spawn: ['gutterling', 'bat'] }],
    cavein: [3, -3, 'e', 'The Cave-in', 'Boots stick out from under the rock. They are in pairs, and have been neatly laced.', { spawn: ['bat', 'bat', 'gutterling'] }],
    bell: [4, -4, 'se', 'The Shift Bell', 'A brass bell for calling the men up. Its rope has been plaited with something that is not rope.', { spawn: ['gutterling', 'gutterling'] }],
    gallery: [5, -4, 'wse', 'The Flooded Gallery', 'Knee-deep water, and a raft of helmets floating with their candles still in them.', { spawn: ['gutterling', 'shaman'] }],
    ore: [5, -3, 'ns', 'The Ore Floor', 'Heaps of spoil, sorted by colour. One of the heaps breathes.', { spawn: ['golem', 'gutterling'] }],
    powder: [5, -2, 'nw', 'The Powder Store', 'A painted sign forbids flame of any kind. Your lantern seems very loud.', { spawn: ['gutterling', 'shaman'] }],
    vein: [6, -4, 'ws', 'The Crystal Vein', 'White crystal runs up both walls and gives back your light from a long way inside.', { spawn: ['golem', 'shaman'], lock: { s: 'pitkey' } }],
    smelter: [6, -3, 'n', 'The Smelter', 'The furnace is lit with a single flame that needs no fuel. The foreman keeps the night shift going. It has been a long one.', { spawn: ['foreman'] }],
  },
  fen: {
    boards: [-2, 4, 'ew', 'The Rotting Boardwalk', 'Planks, then half planks, then a rope to hold while you guess. An eel boat is tied up at the end.', { npc: ['fenwick'], safe: true, rest: 2, dark: 0 }],
    reeds: [-3, 4, 'nse', 'The Reed Maze', 'The reeds close behind you. They are hollow, and when the wind drops they go on whistling.', { spawn: ['toad', 'leech'] }],
    pools: [-3, 3, 'sw', 'The Leech Pools', 'Warm, shallow and perfectly still, until you put a foot in.', { spawn: ['leech', 'leech', 'leech'] }],
    orchard: [-4, 3, 'es', 'The Drowned Orchard', 'Apple trees stand in water up to the first branch. The fruit is still coming, and it is still red.', { spawn: ['walker', 'leech'] }],
    hut: [-4, 4, 'n', 'The House on Stilts', 'One window, one chair, one kettle. The kettle is boiling over a flame that was never hers.', { spawn: ['murk'] }],
    flats: [-3, 5, 'nw', 'The Wisp Flats', 'Small lights drift over the mud, always a little further on. You can see what they have led here before.', { spawn: ['wisp', 'wisp'] }],
    causeway: [-4, 5, 'ew', 'The Sunken Causeway', 'A road of good dressed stone, a hand\'s breadth under water. It was built by people with somewhere to go.', { spawn: ['walker', 'toad'] }],
    abbeyroad: [-5, 5, 'ew', 'The Abbey Road', 'The ground rises and the stones come up dry. Ahead is a bell tower with no bell.', { spawn: ['walker', 'wisp'] }],
  },
  abbey: {
    lych: [-6, 5, 'enw', 'The Lychgate', 'A roofed gate where coffins used to wait for the priest. A very old man sits inside it with a very small lamp.', { npc: ['anselm'], safe: true, rest: 2, dark: 0 }],
    graves: [-7, 5, 'e', 'The Monks\' Graves', 'Plain crosses in straight lines. The earth in front of each is loose, and it is loose from below.', { spawn: ['skeleton', 'skeleton', 'ghoul'] }],
    cloister: [-6, 4, 'nsw', 'The Cloister', 'Four covered walks around a dead garden. Footsteps keep pace with yours on the far side.', { spawn: ['monk', 'skeleton'] }],
    script: [-7, 4, 'e', 'The Scriptorium', 'Sixty desks, sixty copies of the same page. The last line has been scraped out of every one.', { spawn: ['monk', 'wraith'] }],
    nave: [-6, 3, 'ns', 'The Nave', 'The windows have been painted black from the inside. Somebody has gone on holding services.', { spawn: ['monk', 'monk', 'wraith'] }],
    altar: [-6, 2, 'sd', 'The High Altar', 'The great candlestick has been turned upside down and driven into the stone. Steps go down behind it.', { spawn: ['wraith', 'wraith'], to: { d: 'ossuary' } }],
  },
  crypt: {
    ossuary: [-6, 2, 'ue', 'The Ossuary', 'Bones sorted by kind to the height of the roof. The count is kept in chalk and was last changed today.', { spawn: ['skeleton', 'ghoul'], to: { u: 'altar' } }],
    vault: [-5, 2, 'ws', 'The Candle Vault', 'Ten thousand candles, none of which has ever been lit. They lean a little towards your lantern.', { spawn: ['wraith', 'monk'] }],
    catacomb: [-5, 3, 'nw', 'The Catacomb', 'Shelves cut in the rock, and most of them are vacant.', { spawn: ['ghoul', 'ghoul', 'skeleton'] }],
    tomb: [-6, 3, 'e', 'The Abbot\'s Tomb', 'He was buried with the abbey\'s flame cupped in his hands, and has sat up to keep it from the draught.', { spawn: ['nox'] }],
  },
  under: {
    stairfoot: [0, 0, 'us', 'Foot of the Stair', 'So this is what the Beacon was built on top of. The light from the five flames falls as far as the last step.', { to: { u: 'square' }, rest: 1, safe: true, dark: 1 }],
    dead: [0, 1, 'nsew', 'The Hall of Dead Lamps', 'Every lamp that ever went out is here, hung in rows, with a label giving the hour.', { spawn: ['shadow', 'shadow'] }],
    waxwell: [-1, 1, 'es', 'The Well of Wax', 'A shaft full to the brim and not quite set. There are hand-marks all the way up the rim.', { spawn: ['knight', 'shadow'] }],
    smoke: [1, 1, 'ws', 'The Smoke Gallery', 'Portraits drawn in soot. You know some of the faces from the chimney breast at the Owl.', { spawn: ['shadow', 'choir'] }],
    moulds: [-1, 2, 'ne', 'The Moulds', 'Tall iron moulds stand open in two halves. They are the size and shape of men in armour.', { spawn: ['knight', 'knight'] }],
    mirrors: [1, 2, 'nw', 'The Mirror Walk', 'Black glass on both sides. Your lantern is in every pane, and in one or two of them it is out.', { spawn: ['shadow', 'shadow', 'choir'] }],
    quiet: [0, 2, 'nsew', 'The Black Choir', 'Stalls for a hundred voices, all holding their breath.', { spawn: ['choir', 'knight'] }],
    last: [0, 3, 'n', 'The Last Wick', 'There is one candle in the middle of the floor, and it is the first one ever lit. Something very tall is bending down to it.', { spawn: ['snuffer'] }],
  },
};
export const STEP = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }, DIRS = { n: 'north', s: 'south', e: 'east', w: 'west', u: 'up', d: 'down' }, BACK = { n: 's', s: 'n', e: 'w', w: 'e', u: 'd', d: 'u' };
export const rooms = {};
{
  const at = new Map(); for (const [z, set] of Object.entries(R)) for (const [id, [x, y, ex, name, text, o]] of Object.entries(set)) { const zone = zones[z], r = { id, zone: z, x, y, z: o.level ?? zone.z, name, text, biome: o.biome || (o.inside ? 'inside' : zone.biome), safe: !!(o.safe ?? zone.safe), dark: o.dark ?? zone.dark ?? 0, spawn: [], npc: [], lock: {}, ...o, ex }; rooms[id] = r; const k = `${x},${y},${r.z}`; if (at.has(k)) throw new Error(`Two rooms at ${k}`); at.set(k, id); }
  for (const r of Object.values(rooms)) { r.exits = {}; for (const d of r.ex) { const to = r.to?.[d] || (STEP[d] && at.get(`${r.x + STEP[d][0]},${r.y + STEP[d][1]},${r.z}`)); if (!rooms[to]) throw new Error(`${r.id} has no room to the ${DIRS[d]}`); r.exits[d] = to; } }
}

// hp, hit and xp follow from the level; the numbers here bend them. aggro: attacks on sight. pack: helps its own kind.
const M = (lv, name, o = {}) => ({ lv, name, hp: 1, hit: 1, def: 0, speed: 2800, ...o });
export const mobs = {
  rat: M(1, 'a tallow rat', { hp: .7, hit: .8, junk: 'a greasy tail', look: 'Fat, yellow and slightly see-through. It has been eating candles.' }),
  beetle: M(1, 'a wick beetle', { hp: .9, hit: .8, def: 3, junk: 'a shiny wing case', look: 'Its shell is black and its belly glows, because of what it has swallowed.' }),
  crow: M(1, 'a gallows crow', { hp: .8, hit: .9, speed: 2200, roam: 1, junk: 'a long black feather', look: 'It looks at you the way a person looks at a menu.' }),
  strawman: M(2, 'a straw man', { weak: 'fire', roam: 1, junk: 'a button eye', look: 'Somebody\'s old coat, stuffed and sewn. Nobody put it here.' }),
  boar: M(3, 'a hedge boar', { hp: 1.15, aggro: 1, junk: 'a yellow tusk', look: 'Four hundredweight of bad temper with a hedge on top.' }),
  chaff: M(4, 'Old Chaff', { boss: 1, flame: 0, hp: 3.6, hit: 1.15, weak: 'fire', aggro: 1, special: { text: 'Old Chaff spreads his arms, and the loft fills with flying straw', name: 'a storm of straw', x: 1.5 }, look: 'The first scarecrow in the valley, and the reason for the others. He has a sack for a face and has drawn a smile on it.' }),
  wolf: M(3, 'a grey wolf', { aggro: 1, pack: 1, speed: 2300, hit: .85, roam: 1, junk: 'a wolf pelt', look: 'Lean, patient, and not alone.' }),
  thornling: M(4, 'a thornling', { def: 4, weak: 'fire', junk: 'a black thorn', look: 'A knot of brambles that has learned to stand.' }),
  spider: M(4, 'a lamp spider', { venom: 1, aggro: 1, junk: 'a coil of bright silk', look: 'Each of its eyes has a small flame in it.' }),
  thief: M(5, 'a snuff thief', { aggro: 1, gold: 2.2, speed: 2400, junk: 'a set of brass snuffers', look: 'Soft boots, a hood, and a bag of other people\'s lamps.' }),
  stag: M(6, 'the Hollow Stag', { boss: 1, flame: 1, hp: 4.2, hit: 1.2, aggro: 1, special: { text: 'The Hollow Stag lowers its antlers and paws the ground', name: 'a charge', x: 1.8 }, look: 'You can see the flame through its ribs. Nothing else is in there.' }),
  bat: M(5, 'a pit bat', { hp: .7, speed: 2000, hit: .75, aggro: 1, junk: 'a leathery wing', look: 'Blind, hungry, and drawn to warmth. You are warm.' }),
  gutterling: M(6, 'a gutterling', { pack: 1, aggro: 1, weak: 'light', roam: 1, junk: 'a stub of green candle', look: 'Small, pale and made mostly of elbows. It has a candle stuck to its hat, and the candle is out.' }),
  shaman: M(7, 'a gutterling wickbiter', { mends: 1, aggro: 1, kind: 'fire', key: 'pitkey', hp: .9, junk: 'a necklace of wicks', look: 'It mutters over a bowl of smoke, and the others stand up straighter.' }),
  golem: M(8, 'a spoil golem', { hp: 1.5, hit: 1.25, def: 8, speed: 3600, junk: 'a lump of bright ore', look: 'A heap of broken rock that objects to being stepped on.' }),
  foreman: M(9, 'Foreman Grudge', { boss: 1, flame: 2, hp: 4.6, hit: 1.25, def: 5, aggro: 1, special: { text: 'Foreman Grudge swings his hammer up to the roof', name: 'a fall of rock', x: 1.7 }, look: 'He was never told that the mine had closed, and he would not have agreed to it.' }),
  leech: M(8, 'a fen leech', { drain: 1, hp: .85, junk: 'a jar of something', look: 'As long as your arm. It was shorter a moment ago.' }),
  toad: M(9, 'a mire toad', { hp: 1.3, venom: 1, speed: 3200, junk: 'a toad stone', look: 'Wide, wet and smug. It is bigger than some horses.' }),
  walker: M(10, 'a bog walker', { aggro: 1, weak: 'light', hit: 1.1, roam: 1, junk: 'a bronze pin', look: 'He went into the fen a very long time ago. He has come out several times since.' }),
  wisp: M(10, 'a false light', { kind: 'fire', hp: .7, hit: 1.1, speed: 2300, weak: 'light', junk: 'a pinch of cold ash', look: 'From a distance it looks just like somebody waiting for you with a lantern.' }),
  murk: M(11, 'Mother Murk', { boss: 1, flame: 3, hp: 4.8, hit: 1.25, kind: 'fire', venom: 1, aggro: 1, special: { text: 'Mother Murk takes the lid off the kettle', name: 'a cloud of scalding steam', x: 1.7 }, look: 'She is very pleased to see you. She has put another cup out.' }),
  skeleton: M(11, 'a candle-bone monk', { def: 5, weak: 'light', aggro: 1, pack: 1, junk: 'a finger bone', look: 'There is a candle in its skull. It walks carefully, so as not to spill.' }),
  ghoul: M(12, 'a shelf ghoul', { hp: 1.15, speed: 2300, weak: 'light', aggro: 1, junk: 'a silver coffin nail', look: 'It has been lying down for so long that it stands the wrong way round.' }),
  monk: M(12, 'an ash monk', { mends: 1, kind: 'fire', weak: 'light', aggro: 1, junk: 'a soot-black psalter', look: 'A cowl full of slow grey smoke.' }),
  wraith: M(13, 'a smoke wraith', { drain: 1, hp: .9, def: 10, kind: 'fire', weak: 'light', aggro: 1, junk: 'a twist of cold smoke', look: 'What is left in the air when a candle is pinched out.' }),
  nox: M(14, 'Abbot Nox', { boss: 1, flame: 4, hp: 5, hit: 1.3, kind: 'fire', weak: 'light', aggro: 1, special: { text: 'Abbot Nox closes the book, and every light in the crypt leans away from him', name: 'the Last Office', x: 1.7 }, look: 'He has his finger in the page. He has been waiting for someone to read it to.' }),
  shadow: M(14, 'a lost shadow', { hp: .9, speed: 2300, weak: 'light', aggro: 1, pack: 1, junk: 'a scrap of dark', look: 'It has the outline of someone you have met.' }),
  knight: M(15, 'a wax knight', { hp: 1.45, def: 12, weak: 'fire', speed: 3200, hit: 1.15, aggro: 1, junk: 'a wax seal', look: 'White from helm to heel, with a thumbprint where the face should be.' }),
  choir: M(15, 'a silent chorister', { mends: 1, kind: 'fire', weak: 'light', aggro: 1, junk: 'a blank hymn sheet', look: 'Its mouth is open. You find that you are holding your breath.' }),
  snuffer: M(18, 'the Snuffer', { boss: 1, last: 1, hp: 11, hit: 1.6, def: 6, weak: 'light', drain: 1, aggro: 1, special: { text: 'The Snuffer reaches out with finger and thumb', name: 'the pinch', x: 1.8 }, look: 'It is as tall as the room, and it was once somebody\'s job.' }),
};
export const flames = ['the Harvest Flame', 'the Greenwood Flame', 'the Hearth Flame', 'the Fenland Flame', 'the Abbey Flame'], flameFrom = ['Old Chaff, in the mill loft', 'the Hollow Stag, deep in Thornwood', 'Foreman Grudge, at the bottom of the Delve', 'Mother Murk, in the Sallow Fen', 'Abbot Nox, under the Abbey'];

// ---- goods. Gear comes in five tiers; a found piece may carry a blessing, written id:blessing:strength. ----
const T = { blade: ['a notched short sword', 'a watchman\'s sword', 'a steel longsword', 'a ridged greatblade', 'a blade of white iron'], axe: ['a wood axe', 'a bearded axe', 'a miner\'s greataxe', 'a double axe', 'an axe of white iron'], mace: ['a candlestick', 'an iron mace', 'a flanged mace', 'a bell-metal maul', 'a maul of white iron'], dagger: ['a paring knife', 'a wick trimmer', 'a long stiletto', 'a pair of fen hooks', 'a sliver of black glass'], staff: ['a lamplighter\'s pole', 'an ash staff', 'a charred rowan staff', 'a staff with a glass eye', 'a staff of living ember'], bow: ['a hunting bow', 'a yew bow', 'a horn bow', 'a long war bow', 'a bow strung with light'], cloth: ['a patched robe', 'a wool mantle', 'a quilted robe', 'a vestment', 'a robe of woven flame'], leather: ['a leather jerkin', 'a studded coat', 'a boiled leather coat', 'a coat of eelskin', 'a coat of shadow hide'], mail: ['a ring shirt', 'a coat of mail', 'a breastplate', 'a suit of plate', 'a suit of white iron'], shield: ['a barrel lid', 'a round shield', 'a kite shield', 'a tower shield', 'a mirror shield'], head: ['a felt hat', 'a leather cap', 'a pot helm', 'a crested helm', 'a crown of candles'], light: ['a tin lantern', 'a horn lantern', 'a brass lantern', 'a storm lantern', 'a pilgrim\'s lantern'], charm: ['a lucky button', 'a saint\'s medal', 'a moonstone ring', 'a cat\'s-eye ring', 'a ring of black wax'] };
const SLOT = { blade: 'weapon', axe: 'weapon', mace: 'weapon', dagger: 'weapon', staff: 'weapon', bow: 'weapon', cloth: 'body', leather: 'body', mail: 'body', shield: 'shield', head: 'head', light: 'light', charm: 'charm' }, DMG = { blade: 1, axe: 1.2, mace: 1.05, dagger: .78, staff: .7, bow: 1.05 }, SPEED = { blade: 2600, axe: 3100, mace: 2800, dagger: 1900, staff: 2800, bow: 2700 }, ARM = { cloth: 2, leather: 4, mail: 6.5, shield: 3.5, head: 1.5 };
export const LV = [1, 3, 6, 10, 14], COST = [12, 70, 260, 800, 2200], slots = ['weapon', 'shield', 'body', 'head', 'light', 'charm'];
export const blessings = { keen: ['keen', 'might'], clear: ['clear', 'wits'], stout: ['stout', 'grit'], lucky: ['lucky', 'luck'] };
const base = {
  tonic: { name: 'a red tonic', kind: 'potion', heal: 35, cost: 8, tint: 'red' }, tonic2: { name: 'a strong red tonic', kind: 'potion', heal: 90, cost: 30, lv: 6, tint: 'red' }, tonic3: { name: 'a black cherry tonic', kind: 'potion', heal: 190, cost: 90, lv: 11, tint: 'wine' },
  draught: { name: 'a blue draught', kind: 'potion', mana: 30, cost: 10, tint: 'blue' }, draught2: { name: 'a deep blue draught', kind: 'potion', mana: 80, cost: 40, lv: 8, tint: 'blue' }, salts: { name: 'smelling salts', kind: 'potion', cure: 1, heal: 10, cost: 6, tint: 'white' }, home: { name: 'a homing candle', kind: 'potion', home: 1, cost: 15, tint: 'gold' },
  pitkey: { name: 'the pit key', kind: 'key', cost: 0, text: 'Opens the smelter door, south of the Crystal Vein.' },
  crook: { name: 'Old Chaff\'s pitchfork', kind: 'staff', tier: 2, unique: 1, plus: { wits: 2, might: 2 } }, antler: { name: 'the Antler Bow', kind: 'bow', tier: 2, unique: 1, plus: { luck: 3, might: 2 } }, grudge: { name: 'Grudge\'s hammer', kind: 'mace', tier: 3, unique: 1, plus: { might: 4, grit: 3 } }, lid: { name: 'the kettle lid', kind: 'shield', tier: 4, unique: 1, plus: { grit: 4, wits: 3 } }, book: { name: 'the abbot\'s bookmark', kind: 'dagger', tier: 4, unique: 1, plus: { luck: 5, might: 4 } }, snuff: { name: 'the Snuffer\'s thimble', kind: 'charm', tier: 5, unique: 1, plus: { might: 4, wits: 4, grit: 4, luck: 4 } }, wick: { name: 'the First Candle', kind: 'light', tier: 5, unique: 1, plus: { wits: 6, grit: 4 } },
};
flames.forEach((name, i) => { base['flame' + i] = { name, kind: 'flame', flame: i, cost: 0, text: 'Take it home to Keeper Oswin in Beacon Square.' }; });
for (const [k, names] of Object.entries(T)) names.forEach((name, i) => { base[k + (i + 1)] = { name, kind: k, tier: i + 1 }; });
export const uniques = { chaff: ['crook'], stag: ['antler'], foreman: ['grudge'], murk: ['lid'], nox: ['book'], snuffer: ['snuff', 'wick'] };
const cache = new Map();
export function item(id) {
  id = String(id); if (cache.has(id)) return cache.get(id); let it = null; const [b, bl, n] = id.split(':');
  if (b.startsWith('j-') && mobs[b.slice(2)]?.junk) { const m = mobs[b.slice(2)]; it = { id, name: m.junk, kind: 'junk', cost: Math.round(6 + m.lv * 4) }; }
  else if (Object.hasOwn(base, b)) {
    it = { id, ...base[b] }; if (it.tier) {
      const t = it.tier, k = it.kind; it.slot = SLOT[k]; it.lv = LV[t - 1]; it.cost = Math.round(COST[t - 1] * (it.slot === 'charm' || it.slot === 'light' ? .8 : 1) * (it.unique ? 1.6 : 1)); it.plus = { ...it.plus };
      if (DMG[k]) { const d = (3.2 + t * 3.1) * DMG[k] * (SPEED[k] / 2600); it.dmg = [Math.round(d * .75), Math.round(d * 1.25)]; it.speed = SPEED[k]; if (k === 'staff') it.mag = t * 2; } if (ARM[k]) it.arm = Math.round(ARM[k] * (t + .5)); if (k === 'light') it.light = t; if (k === 'charm') it.plus.luck = (it.plus.luck || 0) + t;
      if (blessings[bl] && n > 0 && n < 10) { const [w, a] = blessings[bl]; it.name = it.name.replace(/^(a|an|the) /, '') + ''; it.name = `a ${w} ${it.name}`; it.plus[a] = (it.plus[a] || 0) + +n; it.cost = Math.round(it.cost * (1 + n * .2)); it.blessed = +n; }
    }
  }
  if (cache.size > 5000) cache.clear(); cache.set(id, it); return it;
}
export const shops = {
  chandler: { keeper: 'bram', name: 'Bram Tallow', stock: ['tonic', 'draught', 'salts', 'home', 'tonic2', 'draught2', 'tonic3', 'light1', 'light2', 'light3', 'charm1', 'charm2'] },
  forge: { keeper: 'marta', name: 'Marta Coyle', stock: ['blade', 'axe', 'mace', 'dagger', 'staff', 'bow'].flatMap(k => [k + 1, k + 2, k + 3]) },
  armour: { keeper: 'pell', name: 'Old Pell', stock: ['cloth', 'leather', 'mail', 'shield', 'head'].flatMap(k => [k + 1, k + 2, k + 3]) },
};

// ---- people ----
export const ATTRS = { might: 'Might', wits: 'Wits', grit: 'Grit', luck: 'Luck' };
export const kins = {
  wolder: { name: 'Wolder', text: 'Farm and town folk. Good at most things.', plus: { might: 1, wits: 1, grit: 1, luck: 1 } }, delver: { name: 'Delver', text: 'Short, broad, and hard to move.', plus: { might: 1, grit: 3 } },
  reedling: { name: 'Reedling', text: 'Small marsh people. Quick, and lucky with it.', plus: { luck: 3, wits: 1 } }, ashborn: { name: 'Ashborn', text: 'Grey-skinned, with embers for eyes. Magic comes easily.', plus: { wits: 3, might: 1 } },
};
// t: foe, foes, self, ally or party. x multiplies your weapon (or your magic, where mag is set).
const S = (id, lv, name, mana, cd, t, text, o) => ({ id, lv, name, mana, cd: cd * 1000, t, text, ...o });
export const callings = {
  warden: { name: 'Warden', text: 'Stands in front. Heavy armour, and the most health.', hp: 11, mp: 2.5, attrs: { might: 5, wits: 1, grit: 5, luck: 2 }, wear: ['mail', 'leather', 'cloth'], wield: ['blade', 'axe', 'mace'], shield: true, start: ['blade1', 'mail1', 'shield1'], grow: ['might', 'grit'], skills: [S('bash', 1, 'Bash', 4, 8, 'foe', 'A heavy blow that stuns for a moment.', { x: 1.5, stun: 2500 }), S('challenge', 3, 'Challenge', 4, 12, 'foes', 'Every foe turns on you, and your guard goes up.', { taunt: 1, buff: ['guard', .25, 10] }), S('cleave', 5, 'Cleave', 7, 7, 'foes', 'One swing, everyone in reach.', { x: .95 }), S('standfast', 8, 'Stand Fast', 8, 40, 'self', 'Catch your breath and brace.', { healpct: .3, buff: ['guard', .4, 12] }), S('avalanche', 12, 'Avalanche', 14, 14, 'foe', 'Everything you have, in one swing.', { x: 3 })] },
  kindler: { name: 'Kindler', text: 'Throws fire. Does the most harm, and takes it badly.', hp: 6.5, mp: 7, attrs: { might: 1, wits: 7, grit: 2, luck: 3 }, wear: ['cloth'], wield: ['staff', 'dagger'], start: ['staff1', 'cloth1'], grow: ['wits', 'wits'], skills: [S('spark', 1, 'Spark', 3, 0, 'foe', 'A quick dart of fire.', { mag: 1, x: 1.2, kind: 'fire' }), S('ward', 3, 'Ember Ward', 8, 18, 'self', 'A shell of heat that soaks up harm.', { mag: 1, shield: 2.4 }), S('flare', 5, 'Flare', 9, 6, 'foes', 'Fire for the whole room.', { mag: 1, x: 1.1, kind: 'fire' }), S('brand', 8, 'Brand', 8, 8, 'foe', 'Sets a foe alight, and it goes on burning.', { mag: 1, x: .6, dot: .55, kind: 'fire' }), S('pyre', 12, 'Pyre', 20, 12, 'foe', 'A pillar of white fire.', { mag: 1, x: 3.2, kind: 'fire' })] },
  cantor: { name: 'Cantor', text: 'Sings people well again. Wanted in every party.', hp: 8, mp: 6, attrs: { might: 2, wits: 6, grit: 3, luck: 2 }, wear: ['leather', 'cloth'], wield: ['mace', 'staff'], shield: true, start: ['mace1', 'cloth1'], grow: ['wits', 'grit'], skills: [S('mend', 1, 'Mend', 5, 3, 'ally', 'Closes wounds, yours or a friend\'s.', { mag: 1, heal: 1.9 }), S('rebuke', 2, 'Rebuke', 4, 0, 'foe', 'A note of hard light. The dead hate it.', { mag: 1, x: 1.25, kind: 'light' }), S('hymn', 5, 'Marching Hymn', 10, 30, 'party', 'Everyone with you hits harder for a while.', { buff: ['hymn', .2, 30] }), S('chorus', 8, 'Chorus', 14, 8, 'party', 'Mends everyone with you.', { mag: 1, heal: 1.6 }), S('dawn', 12, 'Dawn', 20, 22, 'foes', 'For one moment it is morning.', { mag: 1, x: 1.6, kind: 'light', stun: 2500 })] },
  shade: { name: 'Shade', text: 'Hides, and strikes from hiding for triple harm.', dodge: .08, hp: 7.8, mp: 3.5, attrs: { might: 5, wits: 2, grit: 2, luck: 5 }, wear: ['leather', 'cloth'], wield: ['dagger', 'blade'], start: ['dagger1', 'leather1'], grow: ['might', 'luck'], skills: [S('hide', 1, 'Hide', 2, 8, 'self', 'Step out of the light. Your next blow does triple harm.', { hide: 1 }), S('venom', 3, 'Venom', 5, 8, 'foe', 'A coated blade that goes on working.', { x: 1, dot: .5 }), S('dust', 5, 'Pocket Dust', 5, 14, 'foe', 'Blinds a foe, who misses several turns.', { x: .3, stun: 4500 }), S('flurry', 8, 'Flurry', 9, 8, 'foe', 'Three cuts in the time of one.', { x: .85, times: 3 }), S('lightsout', 12, 'Lights Out', 12, 12, 'foe', 'Triple harm to anything already badly hurt.', { x: 1.6, finish: 3 })] },
  strider: { name: 'Strider', text: 'Shoots first. Traps, herbs, and a good eye.', hp: 8, mp: 4.2, attrs: { might: 5, wits: 3, grit: 3, luck: 3 }, wear: ['leather', 'cloth'], wield: ['bow', 'blade', 'dagger'], start: ['bow1', 'leather1'], grow: ['might', 'luck'], skills: [S('aim', 1, 'Aimed Shot', 4, 6, 'foe', 'Breathe out, then loose.', { x: 1.9 }), S('snare', 3, 'Snare', 5, 10, 'foe', 'Tangles a foe, who attacks at half speed.', { x: .6, slow: 9000 }), S('poultice', 5, 'Poultice', 7, 10, 'ally', 'Herbs, for you or a friend.', { mag: 1, heal: 1.8 }), S('volley', 8, 'Volley', 10, 8, 'foes', 'Arrows for everyone.', { x: 1.05 }), S('heartseeker', 12, 'Heartseeker', 14, 14, 'foe', 'It always finds the gap.', { x: 1.9, sure: 1 })] },
};
export const npcs = {
  oswin: { name: 'Keeper Oswin', hi: 'Bring me a flame and I will put it back where it belongs. When all five burn at once, the stair under this pillar opens, and we can finish this.' }, vail: { name: 'Sister Vail', hi: 'If you fall, this is where you will wake. Sit down for a while. You mend quickly here.' }, bram: { name: 'Bram Tallow', hi: 'A better lantern is worth more than a better sword, down there. You cannot hit what you cannot see.' }, quince: { name: 'Teller Quince', hi: 'Fall in the dark and you will drop some of the gold you carry. Not a penny of what you leave with me.' },
  ines: { name: 'Ines of the Owl', hi: 'Sit by the fire as long as you like. Upstairs is for sleeping and downstairs is for rats.' }, marta: { name: 'Marta Coyle', hi: 'I make three grades. Anything better than that, you will have to take off somebody.' }, pell: { name: 'Old Pell', hi: 'Wardens wear mail. Everyone else just likes to think they could.' }, roke: { name: 'Captain Roke', hi: 'Farms to the south. Do not go past the mill alone until you have found your feet.' },
  hesper: { name: 'Hesper the Burner', hi: 'Keep to the firelight and you are my guest. Step out of it and you are somebody\'s supper.' }, moll: { name: 'Digger Moll', hi: 'I was off sick, the day it happened. Best cold I ever had.' }, fenwick: { name: 'Fenwick Eel', hi: 'If you see a light out there, that is not me. I never carry one, so as to keep it simple.' }, anselm: { name: 'Brother Anselm', hi: 'I went out to buy ink. That was forty years ago. I have been trying to go back in ever since.' },
};
const Q = (id, npc, lv, name, ask, kill, gold, o = {}) => ({ id, npc, lv, name, ask, kill, gold, ...o });
export const quests = [
  Q('rats', 'ines', 1, 'Something in the Cellar', 'There are rats down there as big as boots. See to five of them, would you?', { rat: 5 }, 12, { item: ['tonic', 3], done: 'I can hear myself think. Here, you will want these.' }),
  Q('beetles', 'ines', 1, 'The Candle Store', 'Further in, past the barrels. Beetles, and they are eating the candles. Four should do it.', { beetle: 4 }, 15, { after: 'rats', item: ['light1', 1], done: 'Then we have light for the winter. Take a lantern. Take it everywhere.' }),
  Q('birds', 'roke', 2, 'Bad Harvest', 'The scarecrows have got down off their poles. Put four back, and thin out the crows while you are there. Four of those too.', { strawman: 4, crow: 4 }, 25, { item: ['head1', 1], done: 'You came back. That puts you ahead of the last three I sent.' }),
  Q('boars', 'roke', 3, 'Through the Hedge', 'Boars, west along the barley. Four of them, and then maybe the farmers will go home.', { boar: 4 }, 40, { after: 'birds', item: ['tonic', 4], done: 'Good. There will be bacon. Now talk to Oswin, if you have not already.' }),
  Q('flame0', 'oswin', 4, 'The Harvest Flame', 'One of the five is in the loft of the Burnt Mill, south of the crossed ways. Old Chaff has it. He is stronger than he looks, so go when you are fourth level, or take a friend.', { chaff: 1 }, 60, { done: 'One. I had forgotten what colour it was.' }),
  Q('wolves', 'hesper', 4, 'Teeth in the Trees', 'Five wolves and three spiders, and I might sleep tonight.', { wolf: 5, spider: 3 }, 70, { item: ['charm1', 1], done: 'I heard them stop, one after another. It was the best thing I ever heard.' }),
  Q('thieves', 'hesper', 5, 'Snuff Thieves', 'It is not only beasts. There are men out here who steal lamps and sell them to the dark. Find five.', { thief: 5 }, 90, { after: 'wolves', item: ['tonic2', 3], done: 'They had my brother\'s lantern. Thank you.' }),
  Q('flame1', 'oswin', 6, 'The Greenwood Flame', 'The second went into Thornwood and something put it on like a coat. Look past the Standing Stones.', { stag: 1 }, 120, { after: 'flame0', done: 'Two. You can see as far as the gate again.' }),
  Q('gutter', 'moll', 6, 'The New Shift', 'Gutterlings. They moved in when the men went out. Six, please, and four of the bats.', { gutterling: 6, bat: 4 }, 130, { item: ['tonic2', 4], done: 'Quieter already.' }),
  Q('spoil', 'moll', 8, 'Breakages', 'The wickbiters have been waking the spoil heaps. Three of each. One of the biters will have the pit key on it. You need that to reach the smelter.', { golem: 3, shaman: 3 }, 180, { after: 'gutter', item: ['light3', 1], done: 'My old lantern. It has been to the bottom and back more often than I have.' }),
  Q('flame2', 'oswin', 9, 'The Hearth Flame', 'The third is heating a furnace at the bottom of the Delve. The foreman will not want to let it go.', { foreman: 1 }, 260, { after: 'flame1', done: 'Three. People have started leaving their doors open.' }),
  Q('leeches', 'fenwick', 9, 'Bait', 'Five leeches and three toads. I do not want them for anything. I just want there to be fewer.', { leech: 5, toad: 3 }, 220, { item: ['draught2', 4], done: 'Lovely. Well, not lovely. You know what I mean.' }),
  Q('lights', 'fenwick', 10, 'False Lights', 'Four of those drifting lights, and four of the people they have walked into the mud. It is a kindness, really.', { wisp: 4, walker: 4 }, 280, { after: 'leeches', item: ['charm3', 1], done: 'It is darker now. That is the first time I have been glad of it.' }),
  Q('flame3', 'oswin', 11, 'The Fenland Flame', 'The fourth is under a kettle in the fen, north of nowhere and west of the pools. Do not drink anything.', { murk: 1 }, 400, { after: 'flame2', done: 'Four. You should hear them singing in the Owl.' }),
  Q('bones', 'anselm', 12, 'Out of Their Beds', 'My brothers are up and about, and they should not be. Six of the candle-bones, and four of the ghouls.', { skeleton: 6, ghoul: 4 }, 380, { item: ['tonic3', 4], done: 'I knew most of them. Rest, now. Rest.' }),
  Q('smoke', 'anselm', 13, 'The Wrong Service', 'Somebody still leads the prayers in there. Four ash monks and four wraiths, and it may stop.', { monk: 4, wraith: 4 }, 460, { after: 'bones', item: ['charm4', 1], done: 'Silence. It was always my favourite part.' }),
  Q('flame4', 'oswin', 14, 'The Abbey Flame', 'The last is with the Abbot. He was a friend of mine. Be quick.', { nox: 1 }, 650, { after: 'flame3', done: 'Five. Look at it. Just look at it.' }),
  Q('end', 'oswin', 15, 'The First Candle', 'When all five flames burn together, the stair will open. Go down with everyone you trust. Put an end to the Snuffer.', { snuffer: 1 }, 2000, { after: 'flame4', item: ['light5', 1], done: 'It will come back. The dark always does. But so, I notice, do you.' }),
];
export const MAX = 20;
export const mobHp = m => Math.round((9 + 7 * m.lv + m.lv * m.lv * 1.15) * m.hp), mobHit = m => (2 + 1.35 * m.lv + m.lv * m.lv * .035) * m.hit, mobXp = m => Math.round((8 + 5 * m.lv + m.lv * m.lv) * (m.boss ? 7 : 1) * (m.last ? 2 : 1)), need = lv => lv >= MAX ? Infinity : Math.round((8 + 5 * lv + lv * lv) * (5 + 1.6 * lv + .12 * lv * lv));
