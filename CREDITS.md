# How Longline BBS was made, and who to thank

## How it was made

One person made Longline BBS in 2026 with Claude Opus 5.5, an AI model from Anthropic.

The person decided what the board should be, asked for each part, ran it on their own computer and on a public server, and sent back what was wrong, confusing or missing. Claude wrote the code, the drawings, the sounds, the trivia questions, the tests and these documents, except for what the people below added.

**Wes C** wrote the game pages that games can style themselves, with their own poster, icon, author link and Stop, and the colored results of `longline check`. Both came with 2.52.0. His was the first code from anybody else.

The program was written from scratch and needs no packages from anyone else. Automatic tests cover the board and its games, and you can run them with `npm test`. Nobody outside the project has checked its security. [SECURITY.md](SECURITY.md) says how to report a problem.

## What it was based on

Longline is modelled on **Worldgroup 3.x**, the bulletin board software from Galacticomm, and on The Major BBS, which came before it. These ideas come from there:

- one board that many people use at the same moment, as graphical pages or as a text terminal
- modules that a sysop adds, removes and sets up one by one
- classes, keys and credits that decide what each member may do
- chat, mail, forums, file libraries, polls and a registry of members, side by side with multiplayer games
- menus worked with single letters

Only the ideas were borrowed. Longline contains no code, artwork or text from Worldgroup or The Major BBS, and cannot run their modules. [docs/DESIGN.md](docs/DESIGN.md) compares them, including where Longline falls short.

**Ashreach** is the one part that existed before. It was a game for Worldgroup, version 1.6, and belongs to the person who made Longline. Its world and rules are the originals. The program that runs them here, and the pictures, are new.

## Thank you

**Tim Stryker and Galacticomm.** Tim Stryker (1954 to 1996) founded Galacticomm in 1985 and created The Major BBS. It became Worldgroup in 1995, and version 3.0 followed in 1997. A great many people first met strangers online through a board that ran one or the other.

**The people who kept it alive.** Rick Hadsall of Elwynor Technologies bought the rights in 2005 and looked after them for years. The Major BBS Restoration Project carries the software on today as The Major BBS v10. If you want the real thing, go to [themajorbbs.com](https://www.themajorbbs.com/).

**The authors of the games people came back for**, among them Tele-Arena by Sean Ferrell and MajorMUD by West Coast Creations. Candlemark and Undertow are new games, but they belong to the kind of shared text adventure those made popular on these boards. Roy Trubshaw and Richard Bartle wrote the first one, MUD, in 1978.

**The makers of the three fonts inside.** Archivo, by the Archivo Project Authors, Spleen, by Frederic Cambus, and BlockZone, by Stefan Vogt, Andy Herbert, Frederic Cambus and Brian Cassidy. Their licences are in [THIRD-PARTY.md](THIRD-PARTY.md).

**The free software it stands on.** Node.js and SQLite run the board. Caddy gives it HTTPS, and ffmpeg converts videos. They are separate programs with licences of their own.

**Every sysop** who left a computer running in a spare room so that other people had somewhere to go.

## Names

Worldgroup, The Major BBS, MajorMUD, Tele-Arena, Claude and the other names here belong to their owners. None of those owners made, approved or sponsored Longline BBS.

This page is here because credit is due. The [licence](LICENSE) does not ask you to keep it, or to credit Longline.
