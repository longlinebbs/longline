# Opening a board to the public

This takes a fresh VPS to a board strangers can use, with HTTPS and nightly backups. Allow about fifteen minutes.

## What you need

- A VPS with Ubuntu 24.04, or Debian 12 or newer. Any provider will do. 1 GB of memory and 20 GB of disk suit a small board. Video needs more of both: converting it is slow on one processor, and it fills disks.
- A domain name. `bbs.example.org` stands for yours below.

## 1. Point the name at the server

Where you bought the domain, add an **A** record for `bbs` with the server's IPv4 address. Add an **AAAA** record too if the server has IPv6. It can take a few minutes to work.

## 2. Secure the server itself

Log in as your provider describes, then:

```
sudo apt update && sudo apt upgrade
sudo apt install ufw unattended-upgrades
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

Use SSH keys rather than a password if you can. Port 8023 stays closed on purpose: members come in through 443.

## 3. Install Longline BBS

Copy the download to the server, then:

```
tar xzf longline-2.52.0.tar.gz
cd longline
sudo ./install.sh --domain bbs.example.org
```

It fetches Node.js if the machine's own is too old, asks for a sysop username and password, sets up Caddy for HTTPS, starts the board, and turns on nightly backups. At the end it says whether anything still needs doing. You can ask again whenever you like:

```
sudo longline check
```

Open `https://bbs.example.org`. The certificate arrives within a minute of the name working.

## 4. Before you tell anyone

Sign in as the sysop.

1. **Your account:** turn on two-step sign-in. A sysop can read and change everything, so a password alone is not enough.
2. **Console, Settings:** set the board's name and your contact e-mail or web address. It is how people who are not signed in reach you.
3. **Console, Modules, E-mail and notices:** give the board a mail service, so that members who forget a password can choose a new one without you. [SYSOP.md](SYSOP.md#e-mail-and-notices) has the steps for Gmail and Hostinger. Do this before strangers join, because it helps only those who have added their address.
4. **Console, Modules, Information:** read the House rules and Privacy pages and make them yours. They are shown to everyone who creates an account. The privacy note describes what the software does. What the law asks of you depends on where you and your members live, and this is not legal advice.
5. **Console, Modules:** turn off what you do not want to look after. Videos and File libraries are the ones that take disk space and watching.
6. **Console, Checkup:** everything should say Fine, or be something you have decided to live with.

Then create an account from another browser and look round as a member would.

## Who may join

Under Console, Settings:

- **Straight away**, as it comes. Good while the board is quiet.
- **Question new members must answer.** Works as an invitation code, or as something only your kind of people know. It stops nearly all automatic sign-ups.
- **After the sysop approves them.**
- **Not at all.**

New members get the class `MEMBER`. To start them with less, make a class with fewer keys, such as `CHAT MAIL POST`, and choose it under Settings as the class for new members.

## Handling reports and managing access

- Members can **Report** a person, a post, a video or a piece of mail. Reports wait on the Console's Online tab.
- **Suspend** disconnects the member immediately and prevents them from signing in. Operators can do it as well as the sysop.
- **Block**, beside a person on that tab, shuts out an address. Blocked addresses are listed under Settings, where you can also block a whole range such as `203.0.113.0/24`.
- Deleting a member offers to **delete everything** they posted too, which suits a spammer.

Assign the `OPERATOR` class to trusted members who can review reports while you’re away.

If you are told about something illegal, take it down first. Many countries expect a quick answer, and some expect a report to the authorities.

## What holds a stranger back

These are on from the start. The numbers are under Settings or the module's page.

| | Limit |
| --- | --- |
| Wrong passwords | 8 for a username and 20 in all from one address in five minutes, and 50 an hour for a username from everywhere together |
| New accounts | 5 an hour from one address, 200 a day for the board |
| Connections | 20 from one address, 6 for one member, 256 in all |
| Posts and mail | 12 posts and 20 letters in five minutes; 300 and 200 a day |
| Files | 1 GB for each member, 25 MB for an attachment, 250 MB for a library file |
| Videos | 512 MB each, 2 GB for each member, and held until you approve them |
| Disk | No more files once less than 1 GB is free |

Every page is sent with strict rules about what it may load. Passwords are stored as scrypt hashes. Sign-in cookies cannot be read by scripts and are sent only over HTTPS. The service runs under its own account with no access to the rest of the machine.

It cannot hold back a determined flood of traffic. If that happens, put a service such as Cloudflare in front, or ask your provider.

## Backups

Every night the database goes to `/var/backups/longline`, and fourteen are kept. That is accounts, mail, posts and settings. **Uploaded files and videos are not in it**, because they can be very large. For those:

```
sudo longline backup /var/backups/longline
```

Copies on the same machine do not survive losing the machine. The board can send each one somewhere else as well: another server you can reach over SSH, or a storage service such as Google Drive through rclone. [INSTALL.md](INSTALL.md#backups-somewhere-else) has the steps. The Checkup reminds you until it is set up.

You can also fetch one yourself now and then. Only the board's account and root can read them. On the server:

```
sudo install -o "$USER" -m 600 /var/backups/longline/*-board-*.tar.gz ~/
```

Then, on your own computer, `scp you@bbs.example.org:*-board-*.tar.gz .` They hold everyone's private mail, so keep them somewhere safe.

To put one back: `sudo longline restore FILE`. It stops the board, puts the backup in place and starts it again. The board as it was a moment before is kept in a folder beside it, in case you change your mind.

## Keeping it up to date

`sudo longline update` installs the newest version from www.longlinebbs.tech. It checks the download's SHA-256, backs up the database, and then runs the new installer, which keeps your board and settings. `sudo longline update --check` only says whether there is one. Or unpack the newer version yourself and run `sudo ./install.sh` from it, as before.

Run `sudo apt upgrade` now and then as well, and `sudo ./install.sh --with-node` to renew a private copy of Node.js.

## SSH

It is on for a new board, at port 2222, and encrypted. If the company that rents you the server has a firewall of its own, open TCP port 2222 there too. To add it to a board from before 2.6, run the installer with `--ssh` once. [INSTALL.md](INSTALL.md#ssh) has more.

## Telnet

It is on, at port 2323. Anyone on the way can read what is typed over it, passwords included, so sign in as sysop through the browser, and tell members to use a password they use nowhere else. Programs that roam the Internet try every Telnet port they find, so expect failed sign-ins in the Log. They are slowed down, and an address that keeps at it can be blocked from the Online tab or under Settings.

If you would rather not have it, run the installer again with `--no-telnet`. SSH and the terminal in the browser give the same screens with encryption. [INSTALL.md](INSTALL.md#telnet) has more.

## Docker instead

```
DOMAIN=bbs.example.org docker compose up -d --build
docker compose logs board
```

The log shows a setup code. Open the site, type the code, and choose the sysop account. Back up with `docker compose exec board /opt/longline/bin/longline backup /data/board.tar.gz`, then `docker compose cp board:/data/board.tar.gz .`
