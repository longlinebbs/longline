# Longline BBS

A bulletin board system for Linux that many people can use at once. Members open it in a web browser, on a computer, tablet or smartphone, as pages or as a text terminal. Everyone sees the same board: the same chat, mail, forums, libraries, videos, polls, registry and games, at the same moment. SSH and Telnet are there too, for BBS terminal programs. Members can choose a new password by e-mail, and hear about replies on their phones.

It needs Node.js 22.13 or newer and nothing else. There are no packages to install and no build step.

## Try it

```
./bin/longline demo
```

Open http://localhost:8023 and sign in as `Sysop` with the password `demo-pass`. Use another browser to sign in as `Kit Arroyo` with the same password. The demo answers only your own machine and forgets everything when you start it again.

If it says Node.js is missing or too old, `sudo ./install.sh` fetches the right one.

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

## What is here

| Folder | Contents |
| --- | --- |
| `bin`, `lib` | The server. It handles connections, sign-in, the database, the menu and the Console, and nothing else. |
| `web` | The browser client. |
| `modules` | Everything members can open, one folder each. Parts of the board: chat, mail, forums, polls, bounties, videos, ANSI art, libraries, registry, who is on, search, information pages, e-mail and notices, the co-sysop, doors, the browser terminal, the main menu page and the account page. Games: the casino (bingo, slots, poker, craps, roulette, blackjack), Candlemark and Ashreach (MUDs in pictures and text), Trivia (a live quiz), Undertow (a shared adventure), Drop Four, and The Wall. |
| `deploy` | The systemd units, and Caddy and nginx examples. |
| `test` | Run with `npm test`. |
| `docs` | [Opening a public board](docs/PUBLIC.md), [installing](docs/INSTALL.md), [running the board](docs/SYSOP.md), [writing modules](docs/MODULES.md), [building areas for Ashreach](docs/ASHREACH.md), [design and comparison with Worldgroup](docs/DESIGN.md). |

Longline BBS is under the [MIT No Attribution licence](LICENSE) (MIT-0). You can use, change, share and sell it, and you do not have to credit anyone or keep the notice. Two fonts inside it keep their own licences. [THIRD-PARTY.md](THIRD-PARTY.md) has the details.

One person made it with Claude Opus 5.5, modelled on Worldgroup 3.x. [CREDITS.md](CREDITS.md) tells how, and who to thank.

It comes with no warranty. If you open a board to the public, you are the one responsible for what happens on it.
