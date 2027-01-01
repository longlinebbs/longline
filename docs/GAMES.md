# Games that run in the browser

A game made with Godot, Phaser, plain JavaScript or anything else that ends up as a web page can be a module of the board. It needs no code for the server at all. The board shows it in a frame that is shut off from everything else, so a sysop can put on a game by somebody they do not know.

To make and check a sample game:

```
longline module new mygame --game    make a small game that works, in a folder called mygame
longline module try mygame           play it on a practice board, and change it as you go
longline module check mygame         look it over for mistakes
longline module add mygame           put it on your board
```

Longline 2.40.0 or newer is needed, 2.52.0 for `author-url`, `css`, `poster`, `icon` and `stop()`, and 2.53.1 for a `run` in `stats`. An older board leaves out what came with 2.52.0 and still runs the game, as long as the game does without `stop()` there. It does not take a game with a `run`. To share a game, pack its folder: `tar czf mygame-1.0.tar.gz mygame`.

A game that people play against each other, or whose score has to be beyond doubt, needs a side on the server. That is an ordinary module: see MODULES.md.

## What is in the folder

- `game.json` describes the game.
- `assets` holds everything else: the page, the scripts, the pictures, the sounds.

```json
{
  "name": "Grumpy the Cat",
  "version": "1.0",
  "descr": "A cat, a basement, and far too many rats.",
  "author": "Somebody",
  "author-url": "https://example.org/",
  "page": "index.html",
  "css": "game.css",
  "poster": "poster.png",
  "icon": "icon.png",
  "size": [1280, 720],
  "stats": [
    { "key": "rats", "label": "Most rats", "type": "points" },
    { "key": "escape", "label": "Fastest escape", "type": "time" },
    { "key": "ninelives", "label": "Nine lives", "type": "done" }
  ],
  "net": []
}
```

Only `name` is required. The other properties are optional:

| Property | Description |
| --- | --- |
| `api` | Longline module API level the game was written for. The board warns if that level is newer or older than it supports. |
| `name` | Game name (up to 60 characters). |
| `version` | Version label (up to 30 characters). |
| `descr` | Short description (up to 200 characters), shown in the menu and on the game page. |
| `author` | Author name (up to 80 characters). |
| `author-url` | Optional HTTPS URL for the author. If set, the author name links to it and opens in a new tab. |
| `license` | Accepted for compatibility, but not currently displayed or used by the board. |
| `page` | Relative path to the HTML page in `assets`; defaults to `index.html`. |
| `css` | Relative path to a CSS file in `assets`, applied to the board's game page outside the game frame. |
| `poster` | Relative path to a PNG, JPEG, WebP, GIF or AVIF image in `assets`, shown behind Play before the game starts. |
| `icon` | Relative path to a PNG, JPEG, WebP, GIF or AVIF image in `assets`, used in the desktop Games menu, game window title bar and window strip. |
| `size` | Two whole-number dimensions from 100 to 10,000, such as `[1280, 720]`. The board keeps this aspect ratio and fits the stage to the available space. Defaults to `[1280, 720]`. |
| `stats` | Up to 60 score or achievement entries. Each needs a unique `key` (1–60 letters, numbers, dots, dashes or underscores); `label` is optional. `type` is `points`, `time` (thousandths of a second, zero or more), `done`, or `run` for several numbers that belong together (see below). `"best": "low"` makes lower scores better; it defaults to `low` for times and `high` otherwise. |
| `net` | Up to 10 HTTPS addresses the game may fetch from besides its own files. The sysop sees them before installation, and each host must allow the board's origin with `Access-Control-Allow-Origin: *`. |
| `key` | Preferred one-character letter or number for the game's menu shortcut. |

## Scores with more than one number

A stat of its own keeps the best of each player, whichever round it came from. So the best time and the most biscuits of a player can come from two different rounds. To keep what was reached in one round together, use a `run`:

```json
"stats": [
  { "key": "escape", "label": "Escapes", "type": "run", "columns": [
    { "key": "biscuits", "label": "Biscuits" },
    { "key": "time", "label": "Time", "type": "time" }
  ] }
]
```

```js
await board.score('escape', { biscuits: 18, time: 92310 });
```

The game's page shows one table, and players press the name of a column to sort by it. Each player has one row: their best run by that column, with the other numbers of the same run. Sorted by time, a player who ran straight to the exit shows that time with the few biscuits they had.

- A run has two to four `columns`. Each has a `key`, a `label`, a `type` of `points` or `time`, and `best`, which work as they do for `stats`.
- The table is sorted by the first column until somebody chooses another. Where two runs are level, the other columns decide, and then the earlier one.
- A score needs a number for every column. One without is refused, and says why.
- `score` gives `{ best, record, records, place, places, count, saved }`. `best` is the player's best run by the first column, `place` the place by that column, and `places` has the place by each of them. `records` lists the columns by which this run is now the player's best.
- `await board.top('escape', 10, 'time')` gives the table by a column, or by the first one if you leave it out. The `value` of each row is an object such as `{ biscuits: 18, time: 92310 }`.
- In Godot: `await Board.ask("score", ["escape", { "biscuits": 18, "time": 92310 }])`.
- In a terminal, the table is shown once for each column.
- For a guest, `records` is empty, and `places` has `null` for each column.
- Changing a stat from `points` or `time` into a `run` starts its table anew. Give the run a key of its own, and leave the old stat out when you no longer want it.

### When you change the columns

Only the best run by each column is kept, and not every run there ever was. When a new version of the game has other columns, another order or another `best`, the board chooses each player's best again, from the runs it still has. A run that was dropped before cannot come back, so the new table may miss one that would have been best under the new rules. An added column is empty until somebody gets a score with it.

If the table has to be right from the start, or a column has come to mean something else, such as points that are now seconds, give the run a new `key`. The table begins anew, and you can leave the old one in `stats` so that people still see it.

## Styling the game page

To add custom styles, put a CSS file in `assets` and name it in `game.json`:

```json
{
  "name": "My Game",
  "css": "game.css"
}
```

For example, put these rules in `assets/game.css`:

```css
[data-game="mygame"] {
  --bg: #000;
  --paper: #000;
  --ink: #fff;
  --soft: #fff;
  --line: #333;
  background: #000 url("background.png") center / cover no-repeat !important;
  color: #fff !important;
}

[data-game="mygame"] .head h1,
[data-game="mygame"] .head,
[data-game="mygame"] .quiet {
  color: #fff !important;
}

[data-game="mygame"] .game-author {
  color: #fff !important;
  text-decoration-color: #fff;
}

[data-game="mygame"] .game-button {
  color: #fff !important;
  background: #111 !important;
  border-color: #fff !important;
}

[data-game="mygame"] .game-button:hover {
  background: #333 !important;
}

[data-game="mygame"] .playbox {
  margin-inline: auto;
}
```

Replace `mygame` with the game's module ID (usually its folder name). Put `background.png` in the same `assets` folder as the CSS file; relative URLs resolve from that file. 
Longline leaves `@import` and `@font-face` rules out of the scoped stylesheet. It scopes the remaining rules to the game page, so they cannot style other parts of the board. 
This stylesheet can style the board's game page, including its Play, Stop, Start again and Full screen buttons; it cannot style the game running inside its isolated frame. The container's background may need `!important` to override the board's default `#main` background. To disable the stylesheet, remove the `css` property from `game.json` rather than commenting it out, since JSON does not support comments.

A board takes 250 MB from one game, unless its sysop changes that. The files go straight from the disk to the player and can be fetched in parts, with a `Range` header. Programs, scripts and text are sent compressed.

## Talking to the board

Put this in the page. The board gives the file, so you do not have to have it:

```html
<script src="longline.js"></script>
```

```js
const board = await Longline.ready;
board.player;                                  // { id: 12, name: 'Walt', guest: false }
await board.save('level', { n: 3, lives: 2 }); // kept on the board, for this player
await board.load('level');                     // null if there is none
const r = await board.score('rats', 41);       // { best, record, place, count, saved }
await board.score('ninelives');                // an achievement needs no number
const t = await board.top('rats', 5);          // { rows: [{ place, name, value, at, me }], count, mine }
board.settings.set('loud', false);             // kept on this computer
board.settings.get('loud', true);              // here at once, with what to use if there is none
board.on('scores', key => {});                 // somebody has reached something. An empty key means that the tables were cleared
await board.stop();                            // return to the board's Play screen; false when opened by itself
```

`keys()` lists what is saved, and `remove(key)` takes one away. A call that goes wrong throws, and says why.

- Something you save can be anything that JSON can hold. One thing can take 64 KB. A game can keep 200 things for one player on the board, 256 KB together, and 64 KB of settings on their computer. All of these are counted as JSON in UTF-8.
- An answer takes a moment, and the player may have begun a new round by then. Put what belongs to a round aside before the first `await`, and do not read it from the running game afterwards. Look at `main.gd` in the Godot example, or at what `longline module new NAME --game` makes.
- The board may not answer, when it restarts or the player's connection drops. Let the game go on without it.
- A setting that the board does not take goes back to what it was, and the call says why.
- A game can ask the board for something 60 times in ten seconds.
- Only the best score of each player is kept. The board shows the tables on the game's page, also when nobody plays, and people in a terminal can read them.
- **Whoever plays can cheat**, because the game runs on their own computer. So these scores count for the game's own tables and for nothing else. The sysop can remove a player from them, or clear them, on the game's page in the Console.
- For a guest, `save` gives `false`, `load` gives `null`, and `score` says `saved: false`. Everything else goes on as usual.
- Opened by itself, without a board, `Longline.alone` is `true`, and everything is kept until the page closes. Scores then follow the `game.json` beside the `assets` folder, if the folder that holds both is served by a web server. Otherwise the game does not know it: the higher number counts as the better one, and `top` for a `run` gives an error. `longline module try` has none of these limits.

## What a game cannot do

It has an origin of its own. So it has no cookies, no `localStorage` and no IndexedDB, and it cannot see the page around it, open windows, or send forms. It can fetch its own files and the addresses in `net`, and nothing else. WebAssembly, WebGL, sound, workers made from a blob, gamepads, holding on to the mouse and full screen all work. Shared memory between threads does not.

Write the names of files without a slash in front: `img/cat.png`, not `/img/cat.png`.

## Godot

Tried with Godot 4.4+, with the Compatibility renderer.

1. In **Project, Export**, add **Web**. Turn **Thread Support** off. In **Head Include**, put `<script src="longline.js"></script>`.
2. Export to `assets/index.html` in the folder of your game, and write a `game.json` beside `assets`.
3. Under **Project Settings, Display, Window, Stretch**, set **Mode** to `canvas_items` and **Aspect** to `keep`. Without that the game is drawn in one size, in the top left corner, and does not grow with the frame or the full screen.
4. Save the script below as `longline.gd`, and add it under **Project Settings, Globals, Autoload**, with the name `Board`.

```gdscript
# Bridge to Longline BBS game hosting Javascript
# Usage:
#   var who = await Board.ready_to_play()        # { player = { id, name, guest }, board, settings }
#   await Board.ask("save", ["level", 3])
#   var level = await Board.ask("load", ["level"])
#   await Board.ask("score", ["points", 1200])
extends Node

signal answered(id: int, ok: bool, value: Variant)
var _js: JavaScriptObject
var _held := {} # the browser lets go of a function that nobody keeps
var _last := 0

func is_there() -> bool:
	return OS.has_feature("web") and JavaScriptBridge.get_interface("Longline") != null

# null when something went wrong, or when the game runs somewhere else.
func ask(what: String, args: Array = []) -> Variant:
	if not is_there(): return null
	_js = JavaScriptBridge.get_interface("Longline")
	_last += 1
	var id := _last
	_held[id] = JavaScriptBridge.create_callback(func(a): _done.call_deferred(id, bool(a[0]), str(a[1])))
	_js.ask(what, JSON.stringify(args), _held[id])
	while true:
		var r: Array = await answered
		if r[0] == id: return r[2] if r[1] else null
	return null

func _done(id: int, ok: bool, json: String) -> void:
	_held.erase(id)
	var value: Variant = JSON.parse_string(json)
	if not ok: push_warning("Longline: %s" % value)
	answered.emit(id, ok, value)

func ready_to_play() -> Variant:
	return await ask("who")

func stop() -> bool:
	if not is_there(): return false
	return bool(await ask("stop"))

```

- Besides the calls above, Godot has `who`, `set` and `get` for the settings, such as `await Board.ask("set", ["vsync", false])`.
- Numbers come back as floats, as always from JSON in Godot.
- `user://` works, and is empty again the next time. Use `save` for what should last.
- To load a resource pack as the game goes, fetch it with `HTTPRequest` from beside the page: `JavaScriptBridge.eval("new URL('level2.pck', location.href).href")`. Save it to `user://`, and open it with `ProjectSettings.load_resource_pack`.
- To make a Godot exit button return to the board's Play screen, call `JavaScriptBridge.eval("window.Longline.stop();")` when running on the board. This has the same effect as the Stop button.
- Godot writes in the browser's console that IndexedDB and service workers are not there. That does no harm.
