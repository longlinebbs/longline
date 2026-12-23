# Security

**Running a board:** `longline check`, or Checkup in the Console, says whether it is ready for the public. [docs/PUBLIC.md](docs/PUBLIC.md) explains each step.

**Found a weakness in a board you use?** Tell its sysop. The sign-in page has a contact link if they have set one.

**Found one in Longline BBS?** Please report it privately before publishing it: on [GitHub](https://github.com/longlinebbs/longline/security), press **Report a vulnerability**. If you pass Longline on, put your own address here so people can reach you.

## What to rely on

- The server has no outside packages. It needs Node.js, and uses `ffmpeg` and `script` if they are there.
- Keep Node.js and the system up to date. They are where most fixes will come from.
- Doors are outside programs, and run with the same rights as the board. Offer only ones you trust.
- A module is code, with the same rights as the board. The same goes for those.
- Private mail is private from other members, and not from the person who runs the machine.
- SSH, at port 2222, is the board's own and leads only to its screens. It uses Node.js for the encryption itself, but the part around it was written for this board and has not been examined by anyone outside. `LONGLINE_SSH=off` turns it off.
- The password of the mail service is kept in the board's database as it is, because the board has to use it. Backups hold it too, which is one reason why only the board's account can read them. Keep copies of them just as private. Use an app password, or a mailbox made for the board.
- Whoever can read a member's e-mail can choose a new password for them, unless they use two-step sign-in. A sysop should.
- Telnet has no encryption. It is on as the board comes, at port 2323. `LONGLINE_TELNET=off` turns it off.
