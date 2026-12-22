// The town of Saltmere. Edit freely: rooms, creatures and goods are plain data.
// tide: 'low' rooms can only be entered while the water is out; anyone still there when it turns is swept to `wash`.
export const START = 'quay';
export const rooms = {
  quay: { name: 'The Old Quay', text: 'Granite steps go down into black water. A bell hangs from an iron arm, and the mooring posts are worn to the shape of rope.', exits: { n: 'market', e: 'ropewalk', s: 'slip' }, safe: true },
  market: { name: 'Tidewater Market', text: 'Canvas stalls lean together out of the wind. Mother Quill sells what the sea gives back, at prices the sea would be ashamed of.', exits: { s: 'quay', n: 'chapel', w: 'inn' }, safe: true, shop: true },
  inn: { name: 'The Lamp and Eel', text: 'Low beams, a peat fire, and a floor that slopes toward the harbour. Nobody sleeps in the room above the cellar.', exits: { e: 'market', d: 'cellar' }, safe: true, rest: true },
  cellar: { name: 'Inn Cellar', text: 'Barrels stand ankle deep in seawater. Something has been at the cheese, and then at the shelves.', exits: { u: 'inn', e: 'drain' }, spawn: ['rat', 'rat'] },
  drain: { name: 'Brick Drain', text: 'A tunnel of slick brick, wide enough to crouch in. The water runs uphill here.', exits: { w: 'cellar', s: 'cistern' }, spawn: ['rat', 'crab'] },
  cistern: { name: 'The Great Cistern', text: 'Pillars march off into the dark. Every drip answers itself three times.', exits: { n: 'drain', e: 'vault' }, spawn: ['eelman', 'eelman'] },
  vault: { name: 'Harbourmaster\'s Vault', text: 'The door was cut open from the inside. Ledgers float spine up, and the coin scales still swing.', exits: { w: 'cistern' }, spawn: ['harbourmaster'] },
  ropewalk: { name: 'The Ropewalk', text: 'A shed a quarter mile long where the town once twisted its rope. Strands hang from the rafters, and some of them are moving.', exits: { w: 'quay', e: 'yard' }, spawn: ['crab', 'gull'] },
  yard: { name: 'Breaker\'s Yard', text: 'Ribs of ships stand against the sky. A figurehead with no face watches the gate.', exits: { w: 'ropewalk', n: 'cliff' }, spawn: ['gull', 'wrecker'] },
  cliff: { name: 'Cliff Path', text: 'The path is two boots wide. Far below, the lighthouse stands on its rock with no light in it.', exits: { s: 'yard', w: 'chapel' }, spawn: ['wrecker'] },
  chapel: { name: 'Chapel of the Drowned', text: 'Names cover the walls from floor to roof. A few of the dates have not happened yet.', exits: { s: 'market', e: 'cliff', d: 'crypt' }, safe: true },
  crypt: { name: 'Salt Crypt', text: 'The dead were packed in salt so they would keep. They have kept very well.', exits: { u: 'chapel' }, spawn: ['saltman', 'saltman'] },
  slip: { name: 'The Boat Slip', text: 'Weed covers the ramp where the boats came in. At low water it runs on, out across the harbour floor.', exits: { n: 'quay', s: 'flats' }, spawn: ['crab'] },
  flats: { name: 'The Harbour Floor', text: 'You walk where the keels used to pass. Anchors stand up out of the mud like a field of crosses.', exits: { n: 'slip', s: 'causeway', e: 'wreck' }, tide: 'low', wash: 'slip', spawn: ['crab', 'eelman'] },
  wreck: { name: 'Wreck of the Constance', text: 'She lies on her side with her cargo door open. Her lamps are lit.', exits: { w: 'flats' }, tide: 'low', wash: 'slip', spawn: ['saltman', 'mate'] },
  causeway: { name: 'The Causeway', text: 'Cut stones lead out to the rock. They are dry for a few minutes at a time.', exits: { n: 'flats', u: 'lighthouse' }, tide: 'low', wash: 'lighthouse', spawn: ['eelman'] },
  lighthouse: { name: 'Foot of the Lighthouse', text: 'The door is twice the height it needs to be. Wet footprints go in, and none come out.', exits: { d: 'causeway', u: 'lamp' }, spawn: ['saltman'] },
  lamp: { name: 'The Lamp Room', text: 'The great lens turns with nothing behind it, and where its beam should fall the dark is thicker.', exits: { d: 'lighthouse' }, spawn: ['keeper'] },
};
// hp, hit: [min,max], def lowers damage taken, xp, shells: [min,max], drop: { item: chance }, back: seconds before it returns
export const mobs = {
  rat: { name: 'a cellar rat', hp: 8, hit: [1, 3], def: 0, xp: 8, shells: [0, 3], back: 25 },
  crab: { name: 'a harbour crab', hp: 14, hit: [2, 5], def: 1, xp: 15, shells: [1, 5], back: 30, drop: { tonic: 0.15 } },
  gull: { name: 'a one-eyed gull', hp: 12, hit: [2, 6], def: 0, xp: 15, shells: [0, 6], back: 30 },
  eelman: { name: 'an eelman', hp: 32, hit: [4, 9], def: 2, xp: 42, shells: [4, 14], back: 45, drop: { tonic: 0.25, knife: 0.1 } },
  wrecker: { name: 'a wrecker', hp: 38, hit: [5, 10], def: 2, xp: 50, shells: [8, 22], back: 50, drop: { gaff: 0.12, oilskin: 0.12 } },
  saltman: { name: 'a salt-cured man', hp: 55, hit: [7, 13], def: 4, xp: 85, shells: [10, 26], back: 60, drop: { tonic: 0.3, mail: 0.06 } },
  mate: { name: 'the First Mate of the Constance', hp: 90, hit: [9, 17], def: 4, xp: 170, shells: [30, 60], back: 180, drop: { cutlass: 0.35 } },
  harbourmaster: { name: 'the Harbourmaster', hp: 110, hit: [10, 19], def: 5, xp: 230, shells: [50, 110], back: 240, drop: { mail: 0.3, cutlass: 0.15 } },
  keeper: { name: 'the Keeper of the Dark', hp: 220, hit: [15, 28], def: 8, xp: 700, shells: [150, 300], back: 600, drop: { lance: 0.5, lantern: 1 } },
};
export const items = {
  knife: { name: 'a gutting knife', kind: 'weapon', hit: 3, cost: 25 }, gaff: { name: 'a boat gaff', kind: 'weapon', hit: 6, cost: 90 }, cutlass: { name: 'a cutlass', kind: 'weapon', hit: 10, cost: 260 }, lance: { name: 'a whale lance', kind: 'weapon', hit: 17, cost: 900 },
  jersey: { name: 'a fisherman\'s jersey', kind: 'armour', def: 1, cost: 20 }, oilskin: { name: 'an oilskin coat', kind: 'armour', def: 3, cost: 110 }, mail: { name: 'a coat of shark mail', kind: 'armour', def: 6, cost: 420 },
  tonic: { name: 'a bottle of tonic', kind: 'heal', heal: 30, cost: 15 }, lantern: { name: 'the Keeper\'s lantern', kind: 'trophy', cost: 500 },
};
export const stock = ['knife', 'gaff', 'cutlass', 'jersey', 'oilskin', 'mail', 'tonic'];
