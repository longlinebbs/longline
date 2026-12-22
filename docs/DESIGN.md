# Design

## The benchmark

The aim was to match or beat Worldgroup 3.x. The Major BBS reached version 6.x; it was then renamed Worldgroup, whose numbering restarted at 1 and reached 3.x; the line now continues as The Major BBS v10. Longline is measured against what those versions offer between them. [CREDITS.md](../CREDITS.md) says who made them.

| | Major BBS / Worldgroup | Longline |
| --- | --- | --- |
| Runs on | DOS and Unix early on; Worldgroup 3.2 is 32-bit Windows | Linux |
| Graphical client | Worldgroup Manager, a Windows program; web pages from version 3 | Any current browser, phones included |
| Terminal mode | ANSI over dial-up and Telnet | ANSI inside the browser and over SSH and Telnet; CP437 or UTF-8, detected; reads .ANS files |
| Chat | Channels, whispers, actions, paging | The same, with history, muting and invitations |
| Mail | With attachments, SMTP and POP3 | With attachments and receipts; SMTP through your mail server; **no POP3** |
| Forums | Threaded messages | Threads, new-post tracking, full-text search, reports |
| Libraries | With approval, FTP access | Approval, costs, rewards, checksums, resumable downloads; **no FTP** |
| Videos | None | Upload, conversion, channels, playlists, subtitles, comments, likes, resuming |
| Menus and screens | ANSI screens the sysop replaces, with text variables | The same, for the main menu, submenus and every module, with a list of variables to pick from |
| ANSI drawing | With other programs | Built in, with a gallery; reads and writes .ANS files |
| Polls, registry, menus | Yes | Yes |
| Accounts | Classes, keys, credits | Classes, keys, credits, daily time, expiring classes, two-step sign-in, new passwords by e-mail |
| Notices while away | Through add-ons | On phones and computers, and by e-mail |
| Help from an AI assistant | None | Claude, or another, as a co-sysop that asks before it acts |
| Add-ons | Compiled C and C++ DLLs, with decades of games behind them | JavaScript modules, plus doors on a real pty; **cannot run Worldgroup DLLs, so no MajorMUD or Tele-Arena**. Comes with two MUDs of its own, Candlemark and Ashreach |
| Linking boards | Through add-ons | **Not yet** |

The last column's bold entries are where Longline falls short. If your members come for MajorMUD, run The Major BBS v10.

## Shape

One process, one database file, one folder of uploads.

```
 browser ── WebSocket /ws ──┐                    ┌─ chat   ─┐
 browser ── WebSocket /term ┼─► Line ─► modules  ┼─ mail    ├─► SQLite
 SSH, Telnet ── TCP ────────┘   (who, keys,      ├─ forums  │   and files/
                                 credits)        └─ library…┘
```

**A Line is a Line.** Every connection becomes a `Line` (`lib/core.js`), the code's name for a connection, with a number, a member and a place. Modules accept a Line and some arguments. They do not know whether a browser or a 1985 terminal is at the other end, and that is why the two modes cannot drift apart.

**Everything but the Console is a module.** The core keeps lines, sign-in, the database, the menu and the Console. Chat, mail and the rest use the same kind of folder as the games, and describe themselves: their settings, their records, what they add to the main menu page and to search. The core asks every module that is switched on, so none needs to know which others exist, and the test suite runs the board with each one missing in turn. Only the main menu page and the account page cannot be turned off. The Console stays in the core so that a mistake in a module can always be put right.

**Permission lives in the module.** The browser hides buttons you cannot use, but the check that matters is the one beside the database query. `test/board.test.js` tries the forbidden calls directly.

**Text stays text.** The client builds every element by hand and never parses a member's words as HTML. The page also forbids inline and third-party scripts. In the terminal, `safe()` strips control characters, so nobody can send an escape code to someone else's screen.

**Events go to people, not sockets.** `tell(user)` reaches every place that person is signed in. `broadcast` takes a filter, so a post in a locked forum is announced only to those who can read it.

## Choices

- **No dependencies.** Node supplies HTTP, SQLite and scrypt. The WebSocket layer is about 60 lines in `lib/ws.js`. Nothing to audit, update or lose. The cost: `node:sqlite` is still marked experimental in Node 22, so prefer Node 24.
- **SSH written here.** Node has no SSH server, and the choice was a package, the system's own OpenSSH, or a small one. A small one leaves nothing to set up, and cannot lead anywhere but the board. The ciphers come from Node; the messages around them are in `lib/term/ssh.js`.
- **SQLite, in one process.** A board has hundreds of members at once, not hundreds of thousands. In testing, 250 connections shared one channel, 25 of them talking at once, and every message reached every one, with the sender's reply arriving within 51 ms 95% of the time on two processor cores. Splitting the board across machines would mean replacing this layer.
- **`script` for doors.** It ships with Linux and opens a real pseudo-terminal, which avoids a compiled add-on.

## The look

Under the board's name is the number of people online. Everything below is set like a telephone directory: one family (Archivo), condensed for lists, wide for headings, with dot leaders joining a name to its detail. The letters beside the menu are live keys, as they were in 1986.

## Next

In the order I would do them: board-to-board chat links; ZMODEM for terminal members; more than one window of chat at a time.
