LONGLINE DEVELOPER KIT 1.0.1
For people who write games and other add-ons for Longline BBS.

It makes a small game that works, runs it on a practice board, tests it from a browser's
place and a terminal's, and packs it so that others can put it on their boards. It can
also make a catalog, which is how sysops find your add-ons and hear of newer versions.

This is a tool for your own computer. It is not a module, and nothing of it goes on a
board. You need Linux, Node.js 22.13 or newer, and an unpacked download of Longline BBS.


BEGIN

  The kit is in every download of Longline, in the folder devkit. As an ordinary user and
  not as root:

    tar xzf longline-2.33.0.tar.gz

    node longline/devkit/kit.mjs new lucky-dice
    node longline/devkit/kit.mjs try lucky-dice

  That gives you a dice game, and a board to play it on. The board has sample members and
  answers only your own computer. It says where to find it, in a browser and in a terminal.
  Change something in the lucky-dice folder and save it, and the board takes it on. Ctrl+C
  ends the board and throws it away. Your real board is never touched.

  If Longline is somewhere else, add --longline PATH.


WHAT IS IN THE GAME

  game.js         the rules. They know nothing of screens, so they are quick to test
  index.js        joins the game to the board: settings, menu, scores, what others may ask
  terminal.js     how it looks in a terminal
  web/            how it looks in a browser
  screen.txt      the drawing people see when they open it
  module.json     who wrote it, what it needs, and what it saves
  hub.js          how add-ons hear of each other. Leave it as it is
  test/           tests. They are not in the package

  Make it yours from there. docs/MODULES.md in Longline lists everything a module can do.


HOW THE GAME JOINS IN WITH THE REST

  All of this is in index.js, in the function called bank.

  Credits        api.award gives them. The game does it once a day for each member, so
                 that nobody can earn without end. The sysop can change how many.
  Leaderboards   The game has a table of its own. scores() hands the totals to Bounties,
                 which come with Longline, and to the Tournaments add-on.
  Achievements   An event with a badge in it gives that badge, in Achievements 1.1 or newer.
                 Tell it as often as you like. It is given once.
  The newspaper  An event with a text in it can be printed in The Longline Daily.
  Continue       playing() puts the game on the main menu page of those who play it.
    playing

  An event looks like this:

    hub().emit('event', {
      id: 'mygame:win:12',        the same every time you tell of the same thing
      source: 'mygame',           your module's name
      kind: 'milestone',          a word of your own. Not "badge", which is taken
      user: 12, name: 'Ann', at: Date.now(), href: '#/module/mygame',
      audience: 'public',         or 'private', if the member asked not to be listed
      text: 'Ann won.',           for the newspaper, if it is news
      badge: { id: 'win', name: 'First Win', how: 'Win a game', tier: 1, icon: 'star' },
    })

    tier is 1, 2 or 3, for bronze, silver and gold. icon is one of talk, vote, disk, brush,
    film, sun, moon, term, glass, map, star, four, cup, dice, puzzle, flame, crown, card
    and heart. Any other gives a star.

  If those add-ons are not on the board, nothing happens and nothing goes wrong. To see
  them together:

    node longline/devkit/kit.mjs try lucky-dice --with achievements-1.1.1.tar.gz


TESTS

  node longline/devkit/kit.mjs test lucky-dice

  test/game.test.mjs plays the rules without a board. test/board.test.mjs starts a real
  board, with one member in a browser's place and in a terminal at once. board.mjs in the
  kit says what else a test can do there.

  To know which boards your module fits, test it with several versions of Longline:

  node longline/devkit/kit.mjs test lucky-dice --longline longline-2.11.1 --longline longline


SHARE IT

  node longline/devkit/kit.mjs pack lucky-dice

  First fill in module.json. The kit checks the module, runs the tests, and puts three files
  in the folder "dist": the package, its checksum, and a .json file for catalogs. The first
  one is all that a sysop needs:

    longline module add lucky-dice-1.0.tar.gz

  For a new version, raise the version in index.js and pack it again. The kit will not
  make a second, different package with the same version.

  In module.json:

    author, license          who you are, and what others may do with it
    source                   a web address where the program can be read
    tags                     a few words to find it by
    longline                 the oldest Longline BBS it works with
    longlineBelow            the first one it does not work with any more, if there is one
    node                     the oldest Node.js, if it needs a newer one than Longline
    needs                    other add-ons it cannot do without:
                             [{ "id": "puzzles", "version": "1.0", "name": "Puzzles" }]
    goesWith                 others it works better with: ["achievements"]
    saves                    what it keeps in the database, in plain words
    dataChange               what this version changes about that, if anything
    goBack                   how to go back to the version before
    news                     what is new, one line for each thing

  The rest, such as the name and the module api, comes from index.js.

  If a new version saves things in another shape, raise DATA in game.js and write the
  change in upgrade(). An older version then refuses to start with newer data, and does not
  spoil it.


A CATALOG OF YOUR OWN

  Pack everything into one folder with --out, and make a catalog of it:

    node longline/devkit/kit.mjs pack lucky-dice --out catalog
    node longline/devkit/kit.mjs catalog catalog --name "Ann's add-ons"

  That writes catalog.json, and a page for people, index.html. Put the whole folder on a
  website that begins with https. The address of catalog.json there is what sysops add in
  their Console, under Modules, Module Catalog. Their boards look at it once a day.

  Keep the older packages in the folder, so that a board with an older Longline is offered
  the newest version that fits it.

  If a version turns out to be harmful, write why in its .json file, as "withdrawn": "It
  loses scores", and make the catalog again. Boards that have it are told, and it is not
  offered any more. Better still, bring out a fixed version at the same time.
  It stays withdrawn when you pack or make the catalog again. You can delete the package
  itself, but keep its .json file, because that is what tells the boards. If it was a
  mistake, add --reinstate to both commands.

  A module can need up to 50 others, and a catalog can have up to 5,000 releases. The kit
  says so when something is too long, and never leaves anything out by itself.

  A checksum shows that a package arrived whole. It does not show who wrote it. Keep the
  website and its password to yourself.


NEW IN 1.0.1   (from a review of 1.0)

  A withdrawn version stays withdrawn when it is packed again.
  Everything in "needs" is published. Before, only the first ten were. If you have shared a
  module that needs more than ten others, pack a new version of it with this kit.
  The page of a catalog offers the newest version, also when a module has a new name.
  Anything that is too long in module.json is an error, and is not cut short.


The kit is free, under the MIT-0 license in the file LICENSE. So is everything in the game
it makes, so you can use that for whatever you like and need not say where it came from.
