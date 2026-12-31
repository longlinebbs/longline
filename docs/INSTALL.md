# Installing Longline BBS

To open a board to the public, start with [PUBLIC.md](PUBLIC.md). This page has the details.

## What you need

- Linux on any processor Node.js supports.
- Node.js 22.13 or newer. The installer fetches a private copy if the machine's own is missing or older, and checks it against the checksum nodejs.org publishes. `--with-node` fetches one regardless.
- `script` for doors and `ffmpeg` for converting video. The installer adds them if it can. Without ffmpeg the board still takes MP4 and WebM files.

## The service

```
sudo ./install.sh --domain bbs.example.org   open it to the Internet, with HTTPS
sudo ./install.sh                            this machine only
sudo ./install.sh --lan                      everyone on the local network, without encryption
sudo ./install.sh --uninstall                remove the program and keep the board
```

| What | Where |
| --- | --- |
| The program | `/opt/longline` |
| Your board | `/var/lib/longline` |
| Where it answers | `/etc/longline.conf` |
| Nightly backups | `/var/backups/longline` |

Run it again from a newer copy to upgrade. Your board and its settings are not touched. To answer no questions, for a script of your own, set `LONGLINE_SYSOP` and `LONGLINE_PASSWORD`.

```
sudo longline check                           is it ready for the public?
sudo systemctl restart longline
journalctl -u longline -f
sudo longline passwd USERNAME                 set a member's password, and turn off their two-step sign-in
sudo longline config                          list every setting, the modules' included
sudo longline module                          make, try, check, add and remove modules
sudo longline config chat.history 500         change one; restart the board afterwards
sudo longline update                          install the newest version, after a backup
```

## Stopping and starting

```
sudo systemctl stop longline                  stop it until the machine starts again
sudo systemctl start longline                 start it again
sudo systemctl disable --now longline         stop it, and keep it stopped after a restart
sudo systemctl enable --now longline          start it, and start it with the machine again
```

Members who are on when it stops are disconnected. Nothing on the board is lost. The nightly backup still runs while the board is stopped. To stop that too, use the same commands with `longline-backup.timer`.

## Removing it

From the folder you unpacked:

```
sudo ./install.sh --uninstall
```

That removes the program, the `longline` command and the service, and leaves your board, its settings and its backups where they are. To start again with an empty board, also remove those, and the account the board ran as:

```
sudo rm -rf /var/lib/longline /var/backups/longline /etc/longline.conf
sudo userdel longline
```

This deletes the board for good: its members, posts, files and backups. With `--domain`, `--uninstall` also takes the board out of Caddy, and leaves Caddy itself running for any other sites. Packages the installer added, such as Caddy or ffmpeg, stay installed.

## Upgrading from version 1

Unpack the new version over the old one, or run `install.sh` again, then start the board. It moves your settings to the modules they now belong to, along with the key on the video library, and your menu stays as you arranged it. Make a backup first: a board that version 2 has opened cannot go back to version 1.

Unpacking over a 1.x folder leaves `lib/services` and `web/videos.js` behind. Nothing reads them, and you can delete them.

## HTTPS

`install.sh --domain` does this with Caddy. If ports 80 and 443 already belong to another web server, it leaves that alone, and you do this instead:

1. In `/etc/longline.conf`, set `LONGLINE_HTTP=127.0.0.1:8023` and `LONGLINE_TRUST_PROXY=1`, then restart the board.
2. Give your web server `deploy/nginx.conf` or `deploy/Caddyfile`, with your domain and certificate.
3. In the Console, under Settings, set the address members use.

`LONGLINE_TRUST_PROXY` makes the board believe the address the proxy reports. It only listens to a proxy on the same machine or a private network. Leave it out when there is no proxy.

To serve HTTPS without a proxy, start the board with `--cert FILE --key FILE`.

## SSH

A new board answers SSH on port 2222, wherever its pages can be reached. It shows the same screens as Telnet, and everything is encrypted:

```
ssh -p 2222 bbs.example.org
```

SSH asks for no password of its own. The board then asks for a username and password, as it does over Telnet. SyncTERM, PuTTY and Windows' own `ssh` all work. SyncTERM will not connect over SSH without a user ID: put any name, such as `guest`, in **Username** in its directory entry. The board takes no notice of it and asks for the real one.

This is the board's own SSH, and has nothing to do with the one you use to run the server. It leads to the board's screens and nowhere else: no shell, no commands, no files and no forwarding. The first time somebody connects, their program shows a fingerprint. Yours is in the Console, under Checkup, for anyone who wants to compare. The keys are in the `ssh` folder of the board's data, and are part of the backups.

If another program on the machine already has port 2222, the installer chooses the next free one, such as 2223, and says so at the end. On a Chromebook, ChromeOS uses 2222 itself. If a port is taken later, the board runs without SSH, and the Checkup says so.

`install.sh --no-ssh` turns it off. An upgrade from 2.5 or earlier leaves it off until you run `install.sh --ssh`. Or set `LONGLINE_SSH` in `/etc/longline.conf`, as for Telnet below.

It is built in, and small, but nobody outside has examined it. If you would rather not rely on it, leave it off and offer the terminal in the browser.

## Telnet

A new board answers Telnet on port 2323, wherever its pages can be reached: this machine, your network, or the Internet. Any Telnet program or BBS terminal such as SyncTERM will do:

```
telnet bbs.example.org 2323
```

**Telnet has no encryption.** Anyone on the way can read what is typed over it, passwords included. Members should use a password they use nowhere else, and a sysop should sign in through the browser. SSH and the terminal in the browser show the same screens with encryption.

`install.sh --no-telnet` turns it off, and `install.sh --telnet` turns it on for a board that has it off. An upgrade never changes it. You can also set `LONGLINE_TELNET` in `/etc/longline.conf` and restart:

- `off` closes it.
- `127.0.0.1:2323` answers only this machine.
- `0.0.0.0:2323` opens it to everyone, and `[::]:2323` does so for IPv6 as well. Open the port in your firewall too.
- `0.0.0.0:23` is the traditional port. Run `install.sh` again after setting it, which gives the service permission to use it.

## Room for videos

Video fills disks. Allow roughly 20 MB for each minute at the size the board keeps, and up to twice the size of an upload while it is being converted. The board stops taking files when less than 1 GB would be left, which you can change under Settings. The console's Traffic tab shows how much is free.

Behind nginx, `client_max_body_size` must be at least as large as the biggest video you allow.

## Letters from the board

For lost passwords and news of replies, the board only needs a mail service to hand letters to, such as Gmail. It is set in the Console, and [SYSOP.md](SYSOP.md#e-mail-and-notices) has the steps. The section below is something else: giving each member an address of their own.

## Internet mail

Longline does not talk to the Internet's mail servers itself. Put Postfix or another mail server in front of it.

1. In the Console, open **Modules**, then **Mail**, and set the Internet mail domain, such as `bbs.example.org`, and the mail server that sends outgoing mail. The default is `127.0.0.1:25`.
2. Set `LONGLINE_SMTP=127.0.0.1:2525` and restart.
3. Tell Postfix to hand that domain to the board: in `main.cf`, `relay_domains = bbs.example.org` and `transport_maps = inline:{bbs.example.org=smtp:[127.0.0.1]:2525}`.
4. Give the NETMAIL key to the classes that may use it.

The listener accepts mail only for members on the board who hold NETMAIL, so it cannot be used as a relay. Spam filtering, SPF and DKIM are Postfix's job.

## Backups

A copy of the database is made every night and fourteen are kept. It holds accounts, mail, posts and settings, added modules, and door games kept in `/var/lib/longline/dos` (DOS) and `/var/lib/longline/doors` (Linux) with their players and scores, and not uploaded files, videos or the big files of games that you added. If you ever restore from such a copy on a new server, add those games again. A door kept in another folder is not in the backup. To include those every night, take `--database` out of `/etc/systemd/system/longline-backup.service`.

```
sudo longline backup /var/backups/longline               everything, now
sudo longline backup /var/backups/longline --database    without files and videos
sudo longline restore /var/backups/longline/longline-bbs-board-2026-12-21.tar.gz
```

To try something out on a copy of your board, restore its backup on another computer with `--copy` after the file. The copy leaves the message networks and LongNet, and sends no e-mail or notices, so it does not take mail that was meant for your board or write to your members.

A backup is named for the board, the kind and the day: a board called Longline BBS makes `longline-bbs-board-2026-12-21.tar.gz` and `longline-bbs-database-2026-12-21.tar.gz`. `sudo longline backup` with no folder after it uses `/var/backups/longline`. Backing up is safe while the board runs. The board's account writes the files, so choose a folder that account can write to.

Only the board's account can read a backup. Each one is opened again after it is written, and takes its place only when it is whole, so one that fails leaves the older copy under the same name as it was. When a backup fails, the command says so. Check **Console → Checkup** for backup errors. To receive email alerts, configure **E-mail and notices** and confirm the sysop account’s email address.

`--keep 14` removes older backups of the same kind, and needs a folder that is there already. A board removes only its own: if two boards use one folder, each keeps its own count, and backups it does not know are left alone. The Checkup also says when the last backup with files and videos was made, since the nightly one leaves them out.

`restore` stops the board, puts the backup in place, and starts the board again. Members who are on are disconnected. The board as it was a moment before goes into a folder in `/var/lib/longline` called `before-restore-` and the date; delete it once you are happy. A database backup leaves uploads and the media database in place. Restoring it can still roll back modules, DOS doors and SSH settings. Make a full backup before restoring. A backup from a newer version of Longline is refused until you install that version.

### Backups somewhere else

A backup on the same server is lost with the server. Each backup can also be sent to another place, the nightly one included. There are two kinds.

**Another server**, that you can reach with SSH: a second VPS, a computer at home, or a storage box. Make a folder there for the backups, then on the board's server:

```
sudo longline offsite you@other.example.org:/home/you/bbs-backups
```

It makes the board a key of its own and shows it. On the other server, add that line to the end of `~/.ssh/authorized_keys` of that account, then press Enter. It sends a small test file, and if that arrives, every backup goes there from then on. If that server's SSH is on another port, put the port after the name: `you@other.example.org:2222:/home/you/bbs-backups`.

**A storage service** such as Google Drive, Dropbox, OneDrive or S3, through [rclone](https://rclone.org). Install it with `sudo apt install rclone`, then set up the service with `sudo rclone config`. For Google Drive on a server without a browser, rclone gives you a command to run on a computer that has one, such as a Chromebook's Linux terminal with rclone installed. Then:

```
sudo longline offsite gdrive:bbs-backups
```

where `gdrive` is the name you gave it in rclone. If you have more than one board, give each a folder of its own, since there the newer of two with the same name replaces the older. The board keeps its own copy of rclone's settings, in `/var/lib/longline/offsite`.

Google Drive needs a client ID of your own: the one rclone comes with is shared by everyone and is usually refused with `rate_limit_exceeded`. In the Google Cloud console, make a project, turn on the Google Drive API, and under Google Auth Platform fill in the branding (an app name, your e-mail address, and your board's address as its home page and privacy page), add the `drive.file` scope, publish the app ("In production"), and make an OAuth client of the kind "Desktop app". Give its client ID and secret to `sudo rclone config` when it asks, and leave the other questions at their defaults.

**Getting a backup back.** To restore from one kept somewhere else, copy it to the board's server first. From a storage service, using the board's copy of the rclone settings, as the board's own account (rclone can rewrite those settings, and if root does it, the board can no longer read them):

```
mkdir -p ~/restore
sudo -u longline rclone --config /var/lib/longline/offsite/rclone.conf cat gdrive:bbs-backups/longline-bbs-board-2026-12-21.tar.gz > ~/restore/longline-bbs-board-2026-12-21.tar.gz
sudo longline restore ~/restore/longline-bbs-board-2026-12-21.tar.gz
```

From another server, `scp you@other.example.org:/home/you/bbs-backups/longline-bbs-board-2026-12-21.tar.gz ~/restore/` does the same. Delete `~/restore` afterwards.

The Checkup says when the last backup arrived, or why it did not. Check **Console → Checkup** for backup errors. To receive email alerts, configure **E-mail and notices** and confirm the sysop account’s email address. Old copies are not removed from the other place, so clear them out now and then. The nightly ones are small. `sudo longline offsite off` keeps backups on this server only.

## Updating

```
sudo longline update            install the newest version
sudo longline update --check    only say whether there is one
```

It reads the list of versions on www.longlinebbs.tech, downloads the newest, and checks its SHA-256. If it matches, it backs up the database to `/var/backups/longline/longline-before-` and the version, then runs the new `install.sh`, which keeps your board and settings and restarts it. The list and the download come from the same website over HTTPS, so this is as safe as downloading it yourself, and no safer.

Or download it yourself, unpack it and run `sudo ./install.sh` from it, as before.

The new version is put together beside the old one and looked through first, and then takes its place in one go. If anything goes wrong before that, the old version is still there, whole. After it, the installer restarts the board and waits until the new version answers, and says so if it does not.

### Going back

The version you had before is kept in `/opt/longline.before`, and the database from just before the update in `/var/backups/longline/longline-before-` and the new version. They belong together. Running the installer again with the same version, to turn SSH on or off for example, leaves both as they are. To go back from 2.24.7, for example:

```
sudo /opt/longline.before/install.sh
sudo longline restore /var/backups/longline/longline-before-2.24.7.tar.gz
sudo systemctl restart longline
```

What members wrote since the update is not in that backup. Uploaded files and videos stay as they are now. From 2.24.6 on, a version of Longline that is older than the board's database leaves the board alone and says so, so nothing is spoiled if you forget the second step.

## Alerts

The board e-mails the sysop when something is wrong: it stopped unexpectedly and started again, a backup failed or is more than eight days old, the disk is nearly full, the Checkup finds something to fix, or the server has used 80% or 95% of its monthly data allowance. Each one comes once a day at most. It needs E-mail and notices set up and a confirmed address on the sysop's account, under Your account. A sysop who has notices on a phone gets them there too.

For the allowance, set **Monthly data allowance of this server, in GB** under Settings. It counts everything that goes in and out of the server's network card, the website and updates included, as hosts do. The Console's Traffic tab shows the month so far. It starts counting when 2.13.0 first runs, so the first month shows less than the host does. To turn alerts off, set **E-mail the sysop when something is wrong** to No.

## Docker

`compose.yaml` runs the board with HTTPS in front:

```
DOMAIN=bbs.example.org docker compose up -d --build
docker compose logs board      # shows the setup code for the first sign-in
```

Or the board alone, for this machine only:

```
docker build -t longline .
docker run -d --name bbs -p 127.0.0.1:8023:8023 -v longline:/data longline
docker logs bbs
```
