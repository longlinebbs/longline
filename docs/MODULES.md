# Writing a module

Everything on the board except the Console is a module, so every folder in `modules` is an example to copy from. A module is a folder with an `index.js`, written in JavaScript.

## Quick start

```
longline module new mygame       make a small working module, in a folder called mygame
longline module try mygame       see it running, and change it as you go
longline module check mygame     look it over for mistakes
longline module add mygame       put it on your board
```

On a board set up with `install.sh`, run these as root or with `sudo`. A module's code still runs as the board's own account, never as root. Without an installed board, unpack the download and use `./bin/longline` in place of `longline`.

- **`new`** makes a bell that everybody shares, with a terminal side, a browser side, a setting and a drawing. `--terminal` or `--browser` makes only that side. The folder's name is how the board knows the module, so use letters, numbers and dashes.
- **`try`** starts a practice board with sample members and your module on it, and says where to find it. Save a change and the board starts again with it, and open pages reload. What the module saved is kept between changes, and all of it is thrown away when you press Ctrl+C. If a change has a mistake, the last version that worked stays up. Anything the module prints with `console.log` shows there. Your real board is never touched. The practice board answers only the machine it runs on; if that machine is far away, `try` prints the `ssh` command that brings it to your own browser.
- **`check`** finds what would stop the module working: code that cannot be read, with the line, a setting that refuses its own default, a missing browser file, a misspelt name. `try` and `add` run it too. It loads the module but does not play it, so a clean check does not mean it does what you meant.
- **`add`** takes a folder, a `.tar.gz`, a `.zip` or a single `.js` file, checks it, and puts it in `modules` inside your data folder (`/var/lib/longline/modules/`). If the board is running, it takes the module on at once, and nobody is disconnected. The same command puts a newer version in place of the old one and keeps what it saved. Anybody who has the old one open is sent back to the menu, or sees the page load again. `--restart` restarts the board instead. Upgrades of the board leave your modules alone, and full backups include them.
- **`remove mygame`** takes it off again, also while the board runs. What it saved is kept in case you add it back; `--forget` deletes that too.

To share a module, pack its folder: `tar czf mygame-1.0.tar.gz mygame`.

Modules run inside the server with full access. Read one before you add it.

A game that runs in the browser only, such as one made with Godot, needs none of what follows and has no such access. See GAMES.md.

## The smallest useful one

`modules/wall/index.js` is complete in under 25 lines. The shape is:

```js
let api;
export default {
  api: 1, name: 'The Wall', version: '1.0', descr: 'Leave a note for the next visitor.',
  init(a) { api = a; },
  async terminal(line, term, ui) {
    const name = await term.line('|03Your name: ');
    term.say(`|11Hello, ${ui.safe(name)}.`);
  },
};
```

## Settings

Describe the settings and the Console draws the form, checks what is typed, and keeps the answers. Read one with `api.cfg('name')` each time you need it, and a change takes hold at once.

```js
config: {
  rounds: [10, 'Questions in a game', { min: 3, max: 50 }],
  talk:   [true, 'Let members talk', { hint: 'They also need the CHAT key.' }],
  look:   ['plain', 'Table', { options: [['plain', 'Plain'], ['oak', 'Oak']] }],
  motto:  ['', 'Motto', { check: v => v.length > 40 ? 'Keep the motto under 40 letters.' : '' }],
},
changed() { /* optional: runs after a setting is saved, or the module is turned on or off */ },
```

Each is `[default, label, options]`. The default decides the kind: a whole number, a yes or no, or a line of text. `type: 'lines'` gives several lines, `'lock'` a key, `'class'` a class, and `'secret'` a password, which is never sent back to the browser. `options` gives a choice, and may be a function. `check` returns what is wrong, or nothing.

The board's own modules keep records, such as the chat channels, in `lists`, and the Console offers Add, Change and Delete for them. That needs a table in the database, which a module of your own cannot have. Keep yours with `api.store`.

## Terminal side

`terminal(line, term, ui)` runs once for each member who opens the module and ends when it returns. It serves Telnet members and the browser's terminal alike. If the member disconnects, or the module is replaced while they have it open, the next `await` throws, so do any saving in a `finally` block and do not catch that error and carry on.

| Call | Does |
| --- | --- |
| `term.say(text)` | Prints a line. `|00` to `|15` set colour. |
| `term.line(prompt, { max, mask, init })` | Reads a line |
| `term.pick(prompt, ['Y', 'N'])` | Reads one key from a list |
| `term.yes(prompt)`, `term.pause()`, `term.cls()`, `term.rule(title)` | As named |
| `term.rule(title)` | A title, with an empty line under it |
| `term.page(lines)` | Shows lines a screen at a time. An entry with several lines may be a list of its own, and then an empty line stands between the entries. One stands before the next question too |
| `term.notify(text)` | Prints above whatever the member is typing. Safe from timers and other members. While `term.pick` waits for a key, it is kept until afterwards. |
| `ui.safe(text)` | **Use on anything a member wrote.** Removes control characters and colour codes. |
| `ui.pad(text, width)`, `ui.wrap(text, width)` | Layout |

`line.user` is the member (`id`, `name`, `class`, `credits`), and `line.can('KEY')` checks a key.

## Browser side

Add `web: 'client.js'` to the export and put that file in the module's `web` folder. Everything in `web` is public.

```js
export function mount(root, host) {
  host.on(data => { /* sent by api.tell or api.broadcast */ });
  host.call('move', { col: 3 }).then(result => { /* … */ });
  root.append(host.h('button', { class: 'btn', onclick: () => {} }, 'Play'));
  return () => { /* leaving the page */ };
}
```

For looks of its own, put a stylesheet in the `web` folder too and name it in `index.js`, as `style: 'client.css'`. The board has it ready before your page is shown, and keeps it until another page has taken its place, so nothing flashes past without it. Begin every rule with a class of your own, such as `.mygame h3`.

For sound, call `host.sound.play(name)` and put `host.sound.toggle(host.h)` somewhere on the page. Sounds are on unless the member has switched them off, and nothing is heard until they have clicked or pressed a key on the page. Names include `chip`, `chips`, `card`, `flip`, `turn`, `tick`, `win`, `big`, `lose`, `push`, `no`, `pop`, `drop`, `rattle` and `land`; the full list is in `web/sound.js`. In the terminal, `term.sound(name)` does the same.

For a microphone, call `navigator.mediaDevices.getUserMedia({ audio: true })` when somebody clicks a button that says so, and stop its tracks when they are done. The browser asks them first. This works from Longline 2.24.11 on, and only over HTTPS or on the same computer. The camera and the location stay closed.

### Big files

Put the pictures, the sounds, the levels and the program of a large game in a folder called `assets`, beside `web`. When the module is added they go into a database of their own, `assets.db`, and never into memory, so a game of hundreds of megabytes does not weigh on the board.

```js
const music = new Audio(host.asset('sound/theme.ogg'));
const level = await (await fetch(host.asset('levels/1.pck'))).arrayBuffer();
```

`host.asset(name)` gives the address of one, with the name as it is in the folder. A module with `views` uses `assetOf(module, name)` from `/app.js`.

- A program can ask for a part of a file, with a `Range` header, and so load a level as it goes.
- Everything in `assets` is public, like `web`.
- A browser keeps what it has fetched until there is a new version of the module, and then fetches all of it again.
- A new version replaces all of them in one go. Whoever has the old one open keeps its files for an hour. Removing the module removes them.
- A board takes 250 MB from one module, unless its sysop changes that under Settings. The Module Catalog takes packages of up to 64 MB. A bigger one is put on with `longline module add`.
- `longline module try` leaves them in your folder, so a change to one shows at once.
- The rest of a module, without `assets`, may be 64 MB in 2,000 files.

`host.call(name, args)` runs `rpc[name](line, args)` on the server. Treat `args` as hostile: check everything there, and never trust the browser to keep score. `modules/dropfour` shows both sides, and lets browser and Telnet members play each other.

That is all a game needs. A module that fills a whole page at an address of its own, as the forums do, lists the addresses in `views: ['forums', 'thread']`, and its client exports `views = { forums(c), thread(c) }` in place of `mount`. `c.args` holds the rest of the address, `c.show(...)` fills the page, `c.listen(event, fn)` and `c.cleanup(fn)` end with it, and `c.moved([...])` says that the page now shows another address of its own, without drawing it again. Import what you need from `/ui.js` and `/app.js`.

## Joining in with the rest of the board

All of these are optional. `l` is the connection asking, called a line in the code.

| In `index.js` | Does |
| --- | --- |
| `kind: 'service'` | Lists it under Parts of the board rather than Games |
| `guest: true` | Lets people who are logged in as a guest use the module. Give a list, such as `guest: ['list']`, to open only those calls. Leave it out and guests do not see the module. With a list, the module's terminal screen stays closed to guests, because it does not go through those calls. Guests hold no keys but `GUEST`, so check `l.can('CHAT')` before showing anybody's words to others. |
| `scores()` | Returns `{ unit, rows: [[userId, total], ...] }`, what each player has earned altogether. Any game that has it can be chosen for a bounty, under its own name. |
| `scoreboards()` | For a module with several games, such as Doors: `[{ name, enabled, scores }]`, where `scores()` returns what `scores()` above does. Each can have a bounty under its own name. |
| `news(user, since)` | Returns `{ title, items: [[text, 'path'], ...] }`, what is new since that time, for the weekly letter. A path is the part of an address after `#/`, such as `thread/12`. Check what that member may see. |
| `home(l, n)` | Returns up to `n` things for the main menu page, or `null`. The client exports `panel(data)` to draw them. |
| `vacant(l)` | `true` while there is nothing in the module for this member. The menu leaves it out until there is, and it keeps its place and its key |
| `playing(l)` | For a game: what this member has going, as `{ text: 'Your turn', to: 'module/mygame', now: true }`, or `null` if they have never played. `text` is a few words. `to` is the part of an address after `#/`; leave it out for the module's own page. `now: true` says the game waits for them, and puts it first. The main menu, in a browser and in a terminal, and Welcome show it under Continue playing. |
| `search(l, words)` | Returns rows for Search. The client exports `results(rows)`, which returns `[heading, element]`. |
| `hits(rows, l)` | What those rows look like in a terminal: `{ title: 'Posts', rows: [{ t: 'Boats', by: 'in General', s: 'a line of it', open: 12 }] }`, in the same order. `by` and `s` can be left out. When somebody chooses a line, `terminal` is called with `{ open: 12 }` as its fourth argument, and should show that and return. Without `hits`, Search in a terminal only says how many there are. |
| `badge(l)` | A number beside the menu item |
| `greet(l)` | A line shown when a Telnet member reaches the main menu |
| `tally(l, user)` | `[number, 'post', address]` for a member's registry entry |
| `todo(l)` | Things waiting for the sysop, shown on the Console's Online tab |
| `stats()` | `[label, value]` pairs for the Traffic tab |
| `waiting: { kind: (userId, ref, post) => true }` | Whether something a member was told of is still unread. Tell them with `bus.emit('wrote', userId, { kind, ref, who, subject })`, as `modules/videos/channels.js` does. |
| `hear: { event: (data, l) => text }` | What a Telnet member sees when something happens |
| `slash(l, text, term)` | Handles a `/command` typed at a menu; returns true if it did |
| `actions: [{ label, call, ask, hint }]` | Buttons under the settings. Each asks for one line and sends it, as `{ value }`, to one of your calls in `rpc`. Write the call with the module's name in front, such as `call: 'mygame.reset'`. The call returns `{ text }`, and must check that the member is the sysop. |
| `screen.txt`, a file beside `index.js` | The drawing shown when somebody opens the module, with colour codes and variables. The drawing tool makes one: copy the text of a page. |
| `clears: true` | The terminal side wipes the screen as it starts, so the drawing waits for a key first |
| `background: true` | The client's `start()` runs at sign-in, not just when the page opens |
| `hourly()` | Housekeeping |
| `stop()` | The board is closing, or the module is being replaced or taken off. Save what is not saved yet, and clear timers you started yourself. Those from `api.every` end by themselves |

Check permission in every function. The board checks only that the member may open the module.

## The api's number

What this page describes is the module api, and it has a number, now **8**. Write `api: 8` in your module to say which one it was made for. `api.version` is the board's own.

The number goes up when something is added or changed, and the changes are listed here. If a module asks for a newer number than the board has, or one so old that something it may rely on is gone, the module still loads, and the sysop sees a warning in the Console, the checkup and the log. Only what this page lists is promised. The files in the board's `lib` folder, and names used by the board's own modules that are not listed here, can change with any version. So can the database's tables, and for that reason `lists`, which needs a table, is only for modules that come with the board.

| Number | Since | What came with it |
| --- | --- | --- |
| 1 | 2.9.0 | Everything else on this page |
| 2 | 2.11.1 | `style` |
| 3 | 2.12.1 | `api.assistant` |
| 4 | 2.19.0 | `playing`. Leave `api: 3` if you do not need it, and older boards stay happy. |
| 5 | 2.30.0 | `hits`, the fourth argument of `terminal`, and `ui.open(module, what)`, which opens another module, at `what` if you give it. Leave a lower number if you do not need them. |
| 6 | 2.40.0 | `host.asset`, the `assets` folder, and games with a `game.json` |
| 7 | 2.52.0 | For games: `author-url`, `css`, `poster` and `icon` in `game.json`, and `Longline.stop()`. Other modules can leave a lower number. |
| 8 | 2.53.1 | For games: a stat of the type `run`, with `columns`, and a third argument for `top`. Other modules can leave a lower number. |

## What `api` offers

| Call | Does |
| --- | --- |
| `api.cfg(name)` | The value of one of your settings |
| `api.store.get(key, default)`, `.set`, `.del`, `.list(prefix)` | Keeps values in the board's database, private to your module |
| `api.tell(userId, data)`, `api.broadcast(data)` | Sends to your browser code, and to `line.onModule` in the terminal |
| `api.notify(userId, text)` | Shows a notice wherever the member is |
| `api.charge(user, credits, what)` | Takes credits, or refuses with a clear message |
| `api.award(userId, credits, why)` | Gives credits. `why` shows on the member's page in the Console, and is the name of the module if you leave it out |
| `api.need(condition, message)` | Refuses with a message the member sees |
| `api.menuItem({ keys: 'CK', label, descr })` | Adds the module to the menu the first time it loads, using the first free key |
| `api.every(ms, fn)` | A timer that pauses while the module is turned off |
| `api.onOffline(fn)`, `api.isOnline(userId)`, `api.userByName(name)` | Who is here |
| `api.assistant()` | The user id of the AI assistant that helps the sysop, or `null`. If it can play your game, leave it out of rankings and prizes. On a board older than 2.12.1 there is no such call, so a module that should run there too writes `api.assistant?.()` |
| `api.onRemoved(fn)` | Runs `fn(userId)` when an account is deleted, so you can forget it |
| `api.personal('score:')` | Says that keys such as `score:12` belong to the member with that number. They go when the account does |
| `api.dir` | A folder inside the data folder for files the sysop gives your module. It may not exist |

`modules/casino` shows shared tables on a server clock, with private and public state. `modules/mud` is the largest example: its engine knows nothing of screens, sends each member only what changed, and is tested by playing it on a pretend clock. Its drawings are made by plain code that runs on both sides, so Telnet members see the same creatures as block art.
