# Longline BBS

A bulletin board system for Linux, and in beta for Windows, in the spirit of The Major BBS and Worldgroup. People open it in a web browser, over SSH or over Telnet, and they all share the same board: the same chat, mail, forums, files, polls and games, at the same moment.

| Kit is in a browser | Vera is in a terminal |
| --- | --- |
| ![The chat in a web browser](docs/images/chat-browser.png) | ![The same chat in an 80-column terminal](docs/images/chat-terminal.png) |

**See one running:** [longlinebbs.tech](https://longlinebbs.tech). Press **Continue as guest**, or `telnet longlinebbs.tech` and type `GUEST`. No account needed.

- **Talk:** live chat, forums, private mail, polls, a calendar with reminders, and news of replies by e-mail or on a phone
- **Share:** file libraries, videos, music with albums and lyrics, a radio station, a theater for watching together, homepages, a marketplace, and an ANSI art editor
- **Come back for:** a daily newspaper that members write for, twelve small puzzles every day, badges, and tournaments
- **Look:** ordinary pages, an 80-column terminal, or a desktop with windows, themes, shortcuts, friends and instant messages, which works on a phone too
- **Play:** a casino, two MUDs, trivia, Drop Four, a town to build, a galaxy, rival realms, a stock exchange, mysteries to solve and animals to bring up, plus DOS and Linux door games
- **Connect:** share forums, chat, letters and games with other Longline boards
- **Run it:** HTTPS, nightly backups, restore and updates, each with one command
- **Free:** [MIT-0](LICENSE). No ads, no tracking, and no packages to install besides Node.js 22.13 or newer

It is new, and the code was written with AI: one person directed and tested it, and Claude wrote it, with contributions from others. Nobody outside the project has checked its security. [CREDITS.md](CREDITS.md) and [SECURITY.md](SECURITY.md) say more.

## Try it

Download the newest version from [Releases](https://github.com/longlinebbs/longline/releases), or copy the project with `git clone https://github.com/longlinebbs/longline.git`. Then, in its folder:

```
./bin/longline demo
```

Open http://localhost:8023 and sign in as `Sysop` with the password `demo-pass`. Use another browser to sign in as `Kit Arroyo` with the same password. The demo answers only your own machine and forgets everything when you start it again.

If it says Node.js is missing or too old, `sudo ./install.sh` fetches the right one.

## On a Windows PC (beta)

Longline Server for Windows is a setup program for 64-bit Windows 10 and 11, with a control panel, backups, HTTPS and DOS door games. Get it from [www.longlinebbs.tech](https://www.longlinebbs.tech/server.html), which also says how to check the download. It is not signed, so Windows warns about an unknown publisher.

## Open a public board

On a VPS with a domain name pointing at it:

```
sudo ./install.sh --domain bbs.example.org
```

That sets up the service, HTTPS and nightly backups. [docs/PUBLIC.md](docs/PUBLIC.md) goes through it step by step, with what to do before you tell anyone.

## Run it at home

```
sudo ./install.sh              # this machine only
sudo ./install.sh --lan        # everyone on your network, without encryption
```

Or without installing anything:

```
./bin/longline setup
./bin/longline start --http 0.0.0.0:8023
```

![The main menu in a terminal](docs/images/menu-terminal.png)

![The desktop: chat, mail and friends in windows](docs/images/desktop.png)

![Welcome, the calendar and a sticky note on the desktop](docs/images/desktop-welcome.png)

![The desktop on a phone: Welcome, the home screen, chat, and friends at the side](docs/images/desktop-phone.png)

![Designing the desktop: a season with snow, tried on a small desktop at the side](docs/images/desktop-design.png)

![Eight themes for the desktop: Classic 95, Online 1996, Midnight, Amber Terminal, Green Screen, Platinum, Neon Nights and Modern](docs/images/desktop-themes.png)

![Mail on the desktop, with folders and a pane to read in](docs/images/desktop-mail.png)

![The same desktop in its Midnight theme, with the Control Panel open](docs/images/desktop-midnight.png)

## Help and ideas

Report a problem or suggest something under [Issues](https://github.com/longlinebbs/longline/issues), or leave a note on [the board](https://longlinebbs.tech).

## What is here

| Folder | Contents |
| --- | --- |
| `bin`, `lib` | The server. It handles connections, sign-in, the database, the menu and the Console, and nothing else. |
| `web` | The browser client. |
| `modules` | Everything members can open, one folder each. Parts of the board: chat, mail, forums, polls, bounties, videos, music, ANSI art, libraries, registry, who is on, search, information pages, the calendar, e-mail and notices, the co-sysop, doors, the browser terminal, the desktop, the main menu page, the account page, the newspaper, the radio, the theater, homepages, the marketplace, achievements, tournaments, LongNet and the catalog of modules. Games: the casino (bingo, slots, poker, craps, roulette, blackjack), Candlemark and Ashreach (MUDs in pictures and text), Trivia (a live quiz), Undertow (a shared adventure), Drop Four, The Wall, the Daily Puzzle Arcade, Charter Space, Longline City, Longline Exchange, Rival Realms, the Case Room and Critter House. |
| `devkit` | A kit for people who write modules: it makes a small game to begin with, tries it on a practice board, tests it and packs it. |
| `deploy` | The systemd units, and Caddy and nginx examples. |
| `test` | Run with `npm test`. |
| `docs` | [Opening a public board](docs/PUBLIC.md), [installing](docs/INSTALL.md), [running the board](docs/SYSOP.md), [writing modules](docs/MODULES.md), [the larger parts](docs/parts), [building areas for Ashreach](docs/ASHREACH.md), [design and comparison with Worldgroup](docs/DESIGN.md). |

Longline BBS is under the [MIT No Attribution license](LICENSE) (MIT-0). You can use, change, share and sell it, and you do not have to credit anyone or keep the notice. Three fonts inside it keep their own licenses. [THIRD-PARTY.md](THIRD-PARTY.md) has the details.

One person made it with Claude Opus 5.5, modeled on Worldgroup 3.x. [CREDITS.md](CREDITS.md) tells how, and who to thank.

It comes with no warranty. If you open a board to the public, you are the one responsible for what happens on it.
