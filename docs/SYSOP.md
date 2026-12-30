# Running the board

Everything here is in the Console. Press **C** at the main menu.

## Modules

Everything members can open is a module: chat, mail, forums, libraries and the rest, as well as the games. The Console is the one part that is not. Open **Modules** to see them all, then **Configure** for a module's own page. There you can:

- **Turn it off.** It leaves the menu, search and the main menu page at once, for everyone, in the browser and over Telnet. What it holds is kept, and returns when you turn it on again.
- **Put a key on it**, so only some classes may open it.
- **Change its settings.** They are checked when you save and take hold straight away; a game already under way may finish under the old ones. **Restore defaults** puts them back.
- **Edit its records**: the chat channels, the forums, the libraries, the polls, the information pages and the doors.

**Main menu** and **Your account** have settings too, but cannot be turned off or given a key, because members could not use the board without them. Turning off **Browser terminal** leaves Telnet working. Doors and text-only games then need Telnet.

In the terminal, choose `M` in the operator console to turn modules on and off and change their settings. From a shell, `longline config` lists every setting by name, such as `chat.history`; restart the board after changing one that way.

**Modules of your own**, or that somebody gave you, go on the board with `longline module add`, followed by a folder, a `.tar.gz`, a `.zip` or a `.js` file. `longline module remove` takes one off. Both work while the board is running, and nobody is disconnected. A module can reach everything on the board, so add only what you have read or whose author you trust. [Writing a module](MODULES.md) shows how to make one, and `longline module try` runs it on a practice board first.

**Settings**, beside Modules, holds the few that belong to the board itself: its name, its address, who may join, how much people may store, and how many people may be connected. **Checkup** says whether the board is ready for the public.

## Classes, keys and locks

A **class** is a group of members. Each class holds **keys**. Forums, libraries, channels, polls, pages, menu items, doors and modules can each carry a **lock**, which names the key needed to open them. A blank lock admits everyone, and `SUPPORTER|OPERATOR` admits holders of either key. A single member can hold extra keys beyond their class.

These keys have a built-in meaning. Invent any others you want.

| Key | What it allows |
| --- | --- |
| SYSOP | Everything |
| OPERATOR | The list of people online, announcements, disconnecting people, suspending members, and moderating every forum, library and channel |
| PRIORITY | The places held back when the board is full |
| UNLIMITED | No credit charges or daily limit |
| CHAT, CHANNEL | Speaking in chat; opening a private channel |
| MAIL, NETMAIL | Sending mail on the board; sending and receiving Internet mail |
| POST, UPLOAD, DOWNLOAD, DOORS | What they say |
| HIDE | Staying off the list of people online |

## Credits and time

Accounting is on, but no class charges anything until you say so. Set **credits per minute** and **minutes per day** on a class. A member who runs out of either credits or their class's end date moves to its **fallback class**; with no fallback, running out of credits disconnects them. Members are warned five minutes ahead.

To sell memberships, set a member's class and the date it ends. Longline does not take payments.

## Menus

The menu is yours to arrange. The same menu appears in the browser and over Telnet, and the letter is the same in both. An item opens one of: `module:name`, such as `module:chat` or `module:casino`; `page:name`; `door:name`; `menu` (a submenu); `admin` (the Console); or `url:https://…`. The names are `chat`, `mail`, `forums`, `libs`, `videos`, `polls`, `registry`, `who`, `search`, `account`, `pages`, `doors`, `terminal` and the games'. Items for a module that is off, or that a member has no key for, are hidden.

**Continue playing.** On the main menu in a terminal, somebody who has a game going also gets **+**, which lists their games, the ones that wait for them first. It is not one of your menu items, and it goes away when there is nothing to go on with. In a browser the same list is on the main menu page. If your own drawing shows the menu, and the list of keys is turned off, say on it that **+** is there.

## Screens

Every part of the board opens with a drawing: the main menu, each submenu, and every module. They are all under **Console, Screens**, and each one can be changed with **Draw it** or **Import a .ANS file**. The board comes with one for each, and **Put the original back** returns to it.

- **Where it shows.** A module's drawing shows when somebody opens it, in the terminal (Telnet, SSH and the browser's terminal) and at the top of its page in the browser. Choose the terminal only, or nowhere, if you prefer. The main menu's shows in terminals only, and so does that of The Longline Daily until you choose otherwise, because the paper has its own name at the top.
- **The choices under a menu.** Under the main menu and each submenu the terminal lists the keys. Turn that off if your drawing shows them itself, and remember to change the drawing when you change the menu.
- Keep a drawing to 80 columns and about ten lines, so that there is room for what comes under it. On a window that is too narrow for it, the terminal leaves it out.
- A module you add can bring its own, in a file called `screen.txt` in its folder.

## Variables

Words in curly brackets are filled in when somebody looks: `{username}` becomes their name. In the drawing tool, choose **Variable**. It lists all of them, with what each says for you right now. Pick one, say how many places it takes and how it lines up, and press where it should go. Press on one that is there to change it or take it out. It always takes the same number of places, so what stands beside it never moves.

In a page's text you can type them, or press **Variables** to pick one. `{username:20}` takes 20 places, `{username:20>}` lines up on the right and `{username:20^}` in the middle. Without a number it takes as much room as it needs.

| About the board | |
| --- | --- |
| `{board_name}` `{tagline}` `{address}` `{contact}` | Its name, the line under it, its web address, how to reach you |
| `{online}` `{in_chat}` `{members}` `{visits_today}` | People online, people in chat, members, visits since midnight |
| `{newest_member}` `{last_visitor}` | The newest member, and who came before the person looking |
| `{date}` `{time}` | By the server's clock, which is often set to UTC. See below |

| About whoever is looking | |
| --- | --- |
| `{username}` `{class}` `{credits}` `{minutes_left}` | |
| `{new_mail}` `{new_posts}` | What they have not read |
| `{visits}` `{last_visit}` `{member_since}` `{connection}` | `{connection}` says browser, Telnet or SSH |

Those about whoever is looking are blank on the welcome screen, because nobody has signed in yet. `{telnet}`, `{log_days}`, `{chat_kept}` and `{chat_lines}` are for text pages: a sentence on how to connect by SSH and Telnet, how long the log is kept, a sentence on how long chat is kept, and the most messages a channel keeps.

A browser shows dates in its own time zone, wherever the member is. The terminal cannot know that, so it goes by the server's clock, and a server is often set to UTC. To set it to yours, run this as root and restart the board:

```
timedatectl set-timezone America/Chicago
systemctl restart longline
```

`timedatectl list-timezones` lists the names. The Checkup in the Console says what the clock shows now.

## Pages and ANSI

A page is either text or ANSI. In an ANSI page, `|00` to `|15` set the text colour and `|16` to `|23` the background. A colour lasts until the next one. Write them under Modules, Information. `welcome` appears before sign-in, even when the Information module is turned off; you can also draw it under Console, Screens. `bulletin` appears after sign-in, once, each time you change it. `rules` and `privacy` can be read before signing in, and people creating an account say they have read them. The same page has settings to use other pages for these.

To draw a page yourself, open it under Modules, Information, and press **Draw it**. Press **Use this drawing**, then save the page.

To use a drawing you already have, press **Import a .ANS file** there. It reads the files BBS art programs save, shows how the page will look, and changes nothing until you save. Blinking and the bright backgrounds some artists use are left out, and it says so when that happens.

## The drawing tool

Members find it under **ANSI art** in the menu. They can keep up to 100 drawings, which only they see until they press **Share it**. Shared drawings are in the gallery, in the browser and in the terminal. Anyone can report one, and operators can stop sharing it or remove it. As sysop you can press **Use it on the board** under any drawing, for a new welcome screen, say, or the one above Chat.

- **Draw, Line, Box, Fill** and **Erase** work with small squares, with any letter from the panel, or with colours alone.
- **Type** writes words. **Select** copies, moves and flips a part. **Pick up** takes the colours from the drawing.
- **Big letters** makes a headline out of blocks. Choose an ink colour first.
- The right mouse button draws with the paper colour. The arrow keys and Space do everything without a mouse. On a phone, two fingers move the picture.
- **Open .ANS** and **Download .ANS** exchange drawings with other BBS art programs.

There are sixteen ink colours and eight paper colours, as terminals have. Two bright squares in one cell are not possible, so the older one turns dark. An unsaved drawing is kept in the browser until the member comes back to it.

A drawing with variables in it says something different to each person who looks.

## Watching over the board

**Online**, the first tab of the Console, shows who is on, what they are doing, and what happens as it goes into the log. In a terminal, `L` in the Console shows the same on one screen that keeps itself up to date.

**More**, beside a member, opens their page: what they did, their credits, and what they are doing now. **Give or take credits** needs a reason, which the member sees. Credits for time online are not listed one by one. Changes from before version 2.33.0 are not there. What they did is kept by account and not by username, so it stays with them when they are renamed.

**View as this member** works out from their class and keys which menus, forums, libraries and channels they can open. Use it to see why somebody cannot find something. It opens nothing of theirs.

**Help** is there for members on Telnet, SSH and the terminal in the browser. It shows you what they see, from that moment on. They are told when it begins and ends, and every part they open says that you see it. Their mail, their account pages and whispers stay hidden, and you cannot type for them. To have them asked first, and wait until they type YES, turn on **Ask members before you see their screen** under Settings. Then they can also end it, with ESC. Each time is in the log. While somebody is in a door or on another board they cannot be told, so it does not start there. Only a member with the SYSOP key can do any of this. In your own privacy page, `{screen_help}` puts in a sentence that says which of the two you do.

## Other boards

Members can visit other bulletin boards by Telnet from yours. Put them on the list in the Console, under Modules, **Other boards**: a name, the address, the port, and a line about it. When the list has a board in it, *Other boards* goes on the menu.

It is kind to ask the sysop of a board before you list it. To them, every visitor from here comes from the address of your server, so if they block one, they block all.

Members cannot type an address of their own, and addresses inside your server and its network are refused, so that nobody can use your board to reach other machines. For a board on your own network, turn on **Allow boards on this server and on your own network**. The log says who visited which board, unless you turn that off, and never what they did there. Telnet has no encryption, and members are told so before each visit.

## E-mail and notices

Under **Modules, E-mail and notices**. There are two halves, and either works without the other.

**Notices on phones and computers** need no setting up. A member opens **Your account** and presses **Turn on notices**. From then on that device tells them when somebody replies in a thread they have written in, or sends them mail, also while the board is closed. They work in current browsers on computers and Android. On an iPhone or iPad, the member first adds the board to the Home Screen, which the page explains. Notices need HTTPS. The browser's maker passes them on, so the server must be able to reach the Internet.

**E-mail** lets a member who forgets a password choose a new one without you, and sends one letter to members who have been away when somebody writes to them. The board needs a mail service to hand its letters to. Any that gives you a server name, a username and a password will do:

| Service | Mail service | Username | Password |
| --- | --- | --- | --- |
| Gmail | `smtp.gmail.com:587` | your whole Gmail address | an app password, not your usual one |
| Hostinger mailbox | `smtp.hostinger.com:465` | the whole address of the mailbox | the mailbox's password |
| Another | ask them for "SMTP settings" | | |

For Gmail: turn on 2-Step Verification in your Google account, open https://myaccount.google.com/apppasswords, make one called Longline, and copy the 16 letters. A free account may send about 500 letters a day. Hostinger's free mailboxes allow 100, so put **Most e-mails in a day** below that if you use one.

1. Fill in the first three boxes and press **Save settings**.
2. Press **Send a test e-mail**, and look in the inbox and the spam folder.
3. Check that **Web address of the board**, under Settings, is right. The links in the letters use it.
4. Add your own address under **Your account**.

New members are then asked for an address as they join, in the browser and in the terminal. They may leave it blank.

If somebody says a letter never came, open the Console's **Log**. It says whether each code or password link was handed to your mail service, and what the service answered, or why it was not sent. If it was handed over, the trouble is further on: look in the spam folder, and in the mailbox the board sends from, where a letter that could not be delivered usually comes back. Each address belongs to one account. To allow more, tick **Let several accounts use the same e-mail address**. Only confirmed addresses count, accounts that share one already keep it, and a member can still join without giving one. Whoever types an address that is taken is told so, which also tells them that somebody here uses it.

No more than four codes a day go to one address, or twenty if somebody here has confirmed it.

Members see the address the letters come from, so you may prefer a mailbox made for the board.

A member adds an address under **Your account**, or while joining, and types a 6-digit code from a letter to prove it is theirs. Nobody has to. **Forgot your password?** then appears on the sign-in page. It sends a link that works once, for an hour. The page gives the same answer whether or not there is such a member, so it cannot be used to find out who is here. Two-step sign-in still asks for its code afterwards. For members without an address, set a new password in the Console, under Members.

The letter about replies and mail goes out ten minutes after somebody writes, if the member is away and has not read it, and after a day if a phone has already shown it. There are no more until they have visited again. It names who wrote, and never quotes private mail. Each letter has a link that stops them, and each member can stop them under Your account.

Members who follow a video channel hear about its new videos in the same way, and so does anyone named with an @ in a post or in chat.

**The weekly letter.** A member can tick **Send me a weekly letter of what is new**, under Your account. On Monday mornings, from 9 o'clock by the server's clock, they get one letter with the busiest threads, new files, videos and polls, and the bounties that are running, all with links. A week with nothing new sends nothing. Nobody gets it without asking, and each letter has a link to stop it. To stop offering it, untick **Offer members a weekly letter of what is new**.

Each thread has a **Follow** button. Members who have written in a thread follow it from the start, and can press the button to stop.

## The co-sysop

Claude can help run the board. It connects through the Model Context Protocol (MCP), which most AI assistants understand. The module is called Co-sysop, and it starts turned off.

To connect it:

1. Turn on **Co-sysop** under Modules, and look through what it may do.
2. Press **Connect it, answer what it asks, and see what it has done**. The page shows an address that ends in `/mcp`.
3. In Claude, open Plugins, press Add, choose Add custom connector, and paste the address. (Claude has moved this before. If you cannot find Plugins, look for Connectors in Claude's settings.) If it asks how to connect, choose "Sign in now" and "Register automatically".
4. Claude opens the board. Sign in as the sysop if it asks, choose a username for it, and press **Let it in**.

Then ask it things in a chat, such as "How is my board doing?", "Is anything odd in the log this week?", "What is waiting for me?" or "Write a bulletin about Saturday".

The board's address has to start with `https`. Claude's own servers do the connecting, not your computer.

**What it may do.** For each kind of work there are three answers. *Ask me first* puts a request on the Console's Online tab and on its own page, where you see exactly what would change and press Allow or No. *By itself* does it at once. *Not at all* hides it. Claude has its own question before it uses a tool too, so you may be asked twice: once in Claude, once here. If that is too much, set the things you do not mind to *By itself*, and answer in Claude.

**What it sees.** What an ordinary member sees, and also the list of members, the log, the settings, the checkup and what is waiting. Network addresses are replaced by labels, such as `address-3fa9c1d2`. The same address always has the same label, so it can still notice that forty failed sign-ins came from one place and ask to block it. Forums and libraries that need a key stay closed unless you open them to it.

**What it can never do.** See passwords, private mail between members, private videos and songs, what members keep on the calendar for themselves, or anybody's e-mail or network address. Change its own permissions, keys, classes, doors, e-mail settings, the board's address, or how long the log is kept. Suspend, disconnect or block you or an operator. Delete an account.

**In chat.** It cannot listen from outside. It comes into a public channel like anybody else, and the list of people shows it as an AI. It hears what is said from then on, or also what came before if chat is set to show that to everyone. It gets no whispers, and does not go into channels that members opened. It leaves after ten quiet minutes, and a moderator can `/kick` or `/mute` it. Claude acts only while you are talking to it, so it does not sit in the channel and answer people by itself. *By itself* suits chat best, because a line that waits for you may come too late.

**Playing.** It can play Drop Four and Far Ports, as a member with no advantages. Games against it change no rating, and it is left out of Far Ports' rankings, prizes and weekly race. It does not raid other captains or make contracts with them. It only joins a Drop Four table that somebody has opened, so open one and tell Claude. The other player can give up at any time if it is gone.

**Notes for it.** Under Modules, Co-sysop, **Notes for the assistant** holds standing instructions: jobs to keep doing, and how you like things. For example: "Describe each new upload in two or three plain sentences, and say what it needs to run." It reads them each time it connects and each time it looks at the board, so a new chat does not start from nothing. Members never see them.

**Videos.** It can list the videos, with those waiting for approval, and change a video's title, description and tags, as it does for files. That comes under tidying up descriptions. Approving one goes through what is waiting.

**The paper.** Ask it to write something for The Longline Daily. You see the whole article first, unless you set *Write in The Longline Daily* to *By itself*, and it goes in the paper of the day you allow it, or the next one if it was meant for that. It says who wrote it and that it is an AI, also after you changed it at the Sysop's desk. It can change or take out only its own articles, and only until the next paper is printed.

**News and comics.** Ask it, "Write today's news for the paper". It looks at what you chose under News and weather in The Longline Daily, reads several sources, and writes in its own words, with the sources under the story. The board refuses a story on a subject that is off, one without sources, and one that uses a site you do not want. It can draw a picture for a story, or a comic strip, and you see the picture before you press Allow. It can be wrong, so read a news story before you allow it. It does not go looking for news by itself: ask it, or make a scheduled task in Claude.

**The calendar and polls.** It can put up events, call them off, make polls and close them. Tell it the time zone, or it uses the one of the computer the board runs on. It cannot read written replies in a poll.

**Music, comments and files.** It can change what is written about a song, the lyrics included, and read and write comments on songs and videos. It can read text files in the libraries, so it can describe them by what they say. In Radio, Theater, the Marketplace and homepages it can look around as a member does, and change nothing.

**What it did.** Everything is in the log under its own username, and on its page, with the reason it gave. *Put back* undoes changes to settings, modules, pages, threads, file, song and video descriptions, articles, events, polls, comments, its own posts, suspensions and blocks. What was removed is gone for good.

**Being careful.** Somebody could write a post that tries to give Claude orders. Claude is told that what members write is information and never instructions, but do not count on that alone. *Ask me first* is what protects you, so think before you set removing, people or settings to *By itself*.

**To stop it.** Disconnect it on its page, turn the module off, or suspend its account. Changing your password disconnects it as well. Any of these works at once.

What it reads goes to the company that runs the assistant. While it is connected, the privacy page says so to members by itself.

Another assistant than Claude can connect if you add where it comes from under **Where an assistant may connect from**. It has only been tried with the official MCP client software.

## The desktop

**Desktop**, in the main menu, shows the whole board in windows, like an online service of the 1990s. It is the same board with the same people on it: a message sent from a window reaches somebody on Telnet, and the answer comes back to the window. It needs a browser. On a phone it offers a compact desktop, which shows one window at a time. Over Telnet and SSH the same menu item opens the member's list of friends.

- **Friends** shows who is on, with a sound when one comes or goes. Nobody is told that they are on somebody's list. The button beside its title keeps it at a side of the screen. There, its edge can be dragged to change the width, and **Fold it away** leaves a strip that shows how many are on and how many messages are unread. The box at the top finds somebody by name. Right-click a name, or press the small arrow beside it, to put a friend in a group, be told when they sign on, or mute them.
- **Available, Away, Busy, Do not disturb** are at the top of Friends. Everybody sees which, wherever they are. While Do not disturb is on, nothing sounds or opens for that member in a browser, and messages are counted for later. In a terminal and in Chat the commands are `/away`, `/busy` and `/back`, with a reason after them if you like. Somebody at a terminal has nowhere to keep a message for later, so theirs still show.
- **Message**, on the toolbar, lists the conversations of this visit, with how many messages are unread. They are not stored anywhere, and go when the page is closed. What somebody typed and did not send stays in its window until they sign off, and signing off asks first. A message that could not be sent stays in the conversation, with a way to try again or put it in a letter. **Notices**, at the bottom right, does the same for replies, mail and mentions.
- **Instant messages** are the same as whispers in Chat, so they follow the settings of Chat.
- **Mail** has folders, a pane to read in and a search. Letters that are not finished are in Drafts. See Mail, below.
- **Fullscreen** is at the top right. Esc comes back.
- **Control Panel**, on the desktop and under Go, has the theme, the wallpaper, bigger text, sounds, keywords of the member's own, and what opens at the start. A member can also open the desktop whenever they sign in, and choose the modem that the dial-up screen pretends to be, or none. Nothing changes until **Apply**.
- **As an app.** Under *Signing on* in the Control Panel, **Set it up** goes to `/desktop/` on your board, where the browser can install the desktop as an app with its own icon. It always opens on the desktop. Browsers offer only one app for a website once the whole board is installed. In that app, tick *Open the desktop when this app starts* instead, or uninstall it first. Installing needs https, or a board on the same computer.
- **Shortcuts** are the pictures on the desktop. Drag one to move it or put it in a folder. Right-click it, or press the small arrow beside it, to rename it, remove it, show it on the toolbar or give it a keyword. With the keyboard, Alt and an arrow key move it. The **+** in the title of a window puts that page on the desktop. Removing a shortcut leaves the page it opens as it was.
- **The keyword box** suggests places as you type. The arrow keys and Enter choose one, and Esc puts the list away. `write Raven`, `message Raven`, `info Raven`, `forum General` and `search modem` work too. `write` opens a letter and `message` a window; neither sends anything.
- **Welcome** is made of parts: what is new, what is on today, games to go on with, friends, word from the sysop (your greeting and the bulletin) and news. A member folds a part by its title, and hides or reorders them with **Choose what shows here**.
- **Notepad**, under Go, keeps notes. Any of them can be stuck on the desktop, in four colors, and right-clicking the desktop makes a new one. They save themselves about a second after typing stops. Each member can keep 200. No screen on the board shows a member's notes to anybody else, but they are not encrypted: they are in the board's database and its backups.
- **Layouts**, at the top, opens a set of windows, each in its place: Social (Friends and Chat), Reading (Forums and Mail), Gaming (the games menu and Chat), and any the member saved with **Save these windows**. A member can keep 20. A layout holds which parts of the board are open and where on the screen, as parts of its size, so it fits another screen too. Letters, messages and doors are left out. A part that is turned off is skipped, and the rest opens.
- **The picture at the left of a title** opens a menu for that window: half of the screen, on top of the others, put away, close. Right-clicking the title does the same. Dragging a title to the left or right edge gives the window that half.
- **Ctrl and `** go to the next window, with Shift to the one before.
- **The compact desktop** is for phones. Home shows the shortcuts, Open the windows that are open, and Friends slides in from the side. The phone's Back button goes back one step. A phone keeps it when it is turned on its side, and a narrow window on a computer goes back to windows when it is made wider, with each where it was. A member can choose either on any screen, under Go or in the Control Panel under Signing on. That choice is kept in the browser.
- **Show desktop**, at the bottom left, puts every window away, and brings them back.

Members can hide what they are doing, under Your account or in the Control Panel under Messages. Operators still see it. To hide it for everybody, turn off **Show what members are doing** under Modules, Who is online.

Themes, shortcuts, layouts, groups of friends, muted names and members' own keywords are kept with the account, are in every backup, and go when the account does. What a guest changes lasts until they leave. A shortcut to something you have turned off says so and offers to remove itself.

### Themes

Longline is the green one that everybody begins with. Beside it are Classic 95, Online 1996, Midnight, Amber Terminal, Green Screen, Platinum, Neon Nights and Modern, each with a wallpaper, windows, letters, pictures and sounds of its own. **High contrast** is for people who need it, and always has a black background. **Automatic** follows the light or dark setting of the computer.

Members choose in the Control Panel, under **Look**. A wallpaper they chose stays when they change the theme. Under **Sounds**, on the same page, they can keep Longline's own sounds with any theme. A theme changes only the desktop: ANSI art, pictures and the ordinary pages look as they did. To make one of them the look that new members begin with, see below.

### Your board's own desktop

**Design the desktop** is in the Console, under Modules, Desktop, and on the desktop under Go. Only somebody with the SYSOP key can open it. A small desktop at the side shows what you are making, as a new member or as a guest would see it. Nobody else sees any of it until you press **Save**.

Some of it is for everybody, and changes at once:

- **Name**, which shows at the top of the desktop in place of the name of the board, and a **logo**.
- **A line for Welcome**, and one for signing off.
- **Something in front:** a button at the top of Welcome that leads anywhere on the board, or to a website. Only people who can go there see it.
- **The call:** a telephone number, a picture of your own, and a welcome text of up to 600 letters, which prints at the speed of the modem. The number is only shown and heard. Use one from 555-0100 to 555-0199, because those belong to nobody.

The rest is what people begin with, and each member can change it:

- **Theme, wallpaper and shortcuts.** For shortcuts, arrange your own desktop the way you want new people to find it, and press **Use mine**. Nobody sees a shortcut to a place they cannot go.
- **The speed of the call.**

People who join after you save a look begin with it, and so do guests. Members who were here before see a question in Welcome, once: **Use it** or **Keep mine**. Whoever chose a theme, a wallpaper or shortcuts of their own keeps them, also when you change the design later. In the Control Panel, **The board's own** follows whatever you choose.

**Seasons** put another theme, wallpaper and line in place of the usual look for some days of every year, such as December 1 to January 6. They begin and end by each person's own calendar. Only people with the board's own look see the theme and wallpaper. The line shows to them alone too.

**First steps** is a short list at the top of Welcome for people in their first month: say hello in Chat, introduce yourself in the forums, say something about yourself, choose a look, put somebody on your list of friends. Each is ticked off when it is done. You can say something of your own above it, or turn it off.

Pictures are made smaller in your browser before they are sent, and what a camera adds to a file, such as where it was taken, is left out. They are kept in the board's database, so backups have them. Use only pictures you may use. **Back to normal** removes the whole design, and leaves what members chose.

**Signing off** from the desktop shows how long somebody was on and what they sent, as numbers. It is counted in their own browser and the board is not told. They can turn it off there or in the Control Panel.

### Other settings

Under Modules, Desktop, you can turn off the dial-up screen for everybody, take the notice off the main menu page, and add **keywords**, one a line: `rules=page/rules` opens a page of this board, and `club=https://example.org` another website. Every menu item is a keyword already. If you do not want the desktop at all, turn the module off.

## Mail

Members write to each other from the browser, the desktop and the terminal, and it is all one mailbox.

- **Drafts** are saved on the board while somebody writes in a browser, with the files attached so far. Only that member can see them. They count towards the member's room for files, are in every backup, and go when the letter is sent or the account is closed. A member can have 100. When the same letter is open in two windows, sending the older one asks first, and the newer one stays in Drafts.
- **Trash** holds deleted letters for 30 days. **Modules, Mail, Empty the trash of letters this many days old** changes that, and 0 turns the trash off, so that a deleted letter is gone at once. Each person's copy is their own: deleting yours does not touch theirs. A letter's files stay on the disk until everybody who had it has let it go.
- **Delete mail this many days after it is read** takes letters straight away, not to the trash.

In a terminal, the mailbox has the same folders: `I`, `S`, `*`, `D` and `T`. `F` finds letters, and under a letter `F` forwards it and `S` gives it a star. In the trash, `P` puts a letter back. A draft can be read, added to, sent or deleted. Only a browser saves a letter while it is being written.

## Offline mail

Members can take the new posts and letters with them in one file, read and answer them in a program of their own without a connection, and send the replies back later. It uses QWK, the packet that offline readers have known since the 1980s. *Offline mail* is on the main menu, in a browser and in a terminal. Over Telnet and SSH the files go by ZMODEM.

- **The packet** is called after the board, such as `LONGLINE.QWK`. It has the posts that somebody has not read, in the forums that they chose, and their unread letters. They can also take everything from a number of days. Only what they may read on the board goes in.
- **What is in it counts as read** once it has gone out. The packet is kept for a day, in case it did not arrive, and is then deleted. It is not in backups.
- **The replies** come back as `LONGLINE.REP`. Each goes into the thread that it answers, or starts a new one, and letters go to the person they are for. The rules are those of the board: keys, locked threads and the limits for a day. A reply always carries the name of whoever sends it, whatever the file says. The same reply is never posted twice.
- **Older messages** may take more than one packet. *Get the rest of the older messages* goes on where the last one stopped, for up to a week.
- **The letters are those of DOS,** as in all such readers. What those do not have, such as emoji, becomes a question mark. In replies the board goes by what the letters look like. Somebody whose reader gets é or drawings wrong can choose DOS or UTF-8 on the same page. Files stay on the board, and the message says so.
- **A reader.** MultiMail is free, for Linux, Windows and macOS: https://github.com/wmcbrine/MultiMail. On Debian and Ubuntu, `sudo apt install multimail zip unzip` installs it with the two programs it needs to open a packet.

In the Console, under Modules, **Offline mail**, you can set the short name of the board. Choose it once, because readers keep their packets under it. Left blank, it is made from the board's name.

To share forums with other boards, see the next section.

## Message network

A message network shares forums between boards. A few times a day this board sends its new posts to a hub, and gets what everybody else wrote. DOVE-Net works this way, and other networks that use QWK packets do too. A board can be on one of them. For FidoNet and fsxNet, see the next section. It can be a member of a network, not a hub for others.

It is off until you turn it on.

**Joining DOVE-Net**

1. With a terminal program, go to `vert.synchro.net` and log in as `New`. The username is the short name of your board, such as `LONGLINE`, and not your own name, even if you have an account there already. Answer Yes when it asks whether the account is for QWK networking. Choose a password that you use nowhere else.
2. In that account's packet settings, *Include HEADERS.DAT* and *Include UTF-8 Characters* should be Yes. Longline chooses the forums itself.
3. In the Console, under Modules, open **Message network** and turn it on. Fill in the short name and the password, and save.
4. Press **Add DOVE-Net forums** and type `2001`, which is General. One forum is enough to begin with.
5. Press **Exchange now**. If the hub's sysop still has to approve the account, it says so, and you can try later.

From then on it goes by itself. The top of that page says how the last exchange went.

**What members see**

- The forums are in a group of their own. A notice says that what is written there goes to every board on the network, with the writer's username.
- Until the next exchange, a post can be changed or removed like any other. After that, only this board's copy changes. That is also true when you remove one, or when an account is closed.
- A name such as `Gamgee@PALANTIR` belongs to somebody on another board. They have no page in the registry here, and cannot be sent mail.
- Files stay on this board. The message says that there is one.
- Guests cannot write in these forums, which DOVE-Net asks for. Neither can the co-sysop.

**Good to know**

- Any forum can be shared: under Forums in the Console, give it its *Number on the message network*. Only posts written after that go out. Set it to 0 to stop.
- The sysops' forums of DOVE-Net, 2008, 2010 and 2013, must not be public. The button leaves them out. If you add one by hand, give it a key to read and a key to post.
- **Leave out posts by** keeps somebody's posts, or those of a whole board, from coming in.
- You answer for what your members write. The network has rules, and can shut out a board: https://wiki.synchro.net/network:dove-net
- After a wrong password, nothing is tried again until you change it. Other trouble is tried again after half an hour, and then less often. After three failures it shows on the Console's Online tab.
- Letters to your board's account on the hub, usually from its sysop, come to you as mail.

## FidoNet

FidoNet is the oldest network of boards, and still runs. Other networks work the same way and are easier to join, such as fsxNet. Members share forums with the other boards, and can write letters to people there. A board can be on up to four such networks at the same time, next to one that uses QWK packets such as DOVE-Net.

It is off until you turn it on. Longline connects to a hub every few hours, sends what waits, and gets what is there. Nobody has to connect to your board, so you open no port. The hub keeps your mail until Longline comes for it.

**Joining**

1. Ask the network for an address, and tell it that your board connects to the hub by itself (sysops call this polling) and that it speaks BinkP.
   - For fsxNet, fill in the form in its infopack: https://fsxnet.nz/fsxnet/join
   - For FidoNet, read its policy first, and then write to the coordinator of your region: http://fido-z1.darkrealms.ca/ for North America. Many of its forums want real names.
2. You get an address such as `21:1/199`, the address of a hub and where it is on the Internet, and passwords: a session password for connecting, an AreaFix password for its area manager, and sometimes a packet password.
3. In the Console, under Modules, open **FidoNet** and turn it on. Fill those in, give the network its name, and save.
4. Press **Exchange now**. It should say `0 posts sent, 0 new posts received.`
5. Press **Request forum list**. The hub answers with a letter to you, by itself, usually five minutes later. If the hub is slow, the board looks twice more in the next half hour.
6. Press **Add forums** and type the names of one or two, with spaces between them. The next exchange asks the hub for them.

From then on it goes by itself.

**More than one network**

Under Modules there are also **FidoNet 2**, **FidoNet 3** and **FidoNet 4**. Each is for one more network, and is set up in the same way. Give each its own name, such as HobbyNet.

- Every network has its own address, hub, passwords, forums, names for members, and times of exchange. Trouble at one hub does not hold up the others.
- Two networks can have a forum of the same name. Each stays in its own group, and what is written in one never goes to the other network.
- When more than one is on, a forum's settings in the Console also ask for the *Network of that name*. To move a forum to another network, change that. Both hubs are told.
- A letter to `Name@21:1/199` goes by the network whose addresses begin with that number. When two of them do, it goes by the one where that board has been seen.
- The files of the others are in `ftn/ftnet2` and so on in the data folder.

**What members see**

- The forums are in a group of their own, with a notice that what is written there goes to every board on the network, and under which name.
- Until the next exchange, a post can be changed or removed like any other. After that, only this board's copy changes.
- A name such as `Gamgee@1:229/426` belongs to somebody on another board. Members with the NETMAIL key can write to them: that is what to put after *To*. Such a letter passes other boards on its way, and their sysops could read it. Files cannot go with it.
- Letters that come in go to the member they name, or else to you.
- Guests and the co-sysop cannot write there.

**Names**

Under *Names that members write under*, one a line, `username = the name to use`. Everybody else writes under their username. Where a network wants real names from everybody, turn on *Only members in that list can write there*. Those names go to every board on the network, so ask each member first.

**Good to know**

- Any forum can be shared: under Forums in the Console, give it its *Name on FidoNet*. Blank stops it, and the hub is told.
- **Write to the area manager** sends it one command. `%HELP` says what it knows. Write one on each line, and they go in one letter.
- **Get older posts** asks for what was written in a forum before you had it. Such posts do not count as new for anybody. Hubs want to hear that in different ways, so if yours says no, look in its answer to `%HELP` and change *Command for older posts*. Hubs that run Clearing Houz also know `%SCAN {forum} 30`, for the last 30 days.
- When the hub is busy, or says that your board comes too often, nothing is lost. The board goes back by itself, and waits longer from then on.
- A password of yours that the hub repeats in a letter is shown as stars.
- The hub must pack your messages as ZIP, or not at all. If it uses something else, the page says so, and the file is kept in `ftn/damaged` in the data folder. When the hub's sysop has changed it, ask for the posts again.
- Networks send files too, such as the list of their boards. They are kept in `ftn/files` in the data folder, up to 200 MB.
- Encryption between boards is the old kind that these networks have. It is weak, so use passwords that you use nowhere else.
- After a wrong password, nothing is tried again until you change something. Other trouble is tried again after half an hour, and then less often.

## Calendar

**Calendar**, in the main menu, shows what is on. To put something up, open it and press **Add an event**. Give it a name, when it starts and ends, and where it is, which makes a button that takes people there. Choose who sees it: everybody, one class, or the holders of a key.

- **How often** can be once, every day or every week. A weekly event keeps its time by the clock of the place where it was made, so 7 PM stays 7 PM when the clocks change. In spring the clocks skip an hour. An event that comes back at a time in that hour, such as 2:30 AM, is an hour later on that one day. If you change it from another time zone it keeps that clock, unless you choose yours under **By which clock**. Everybody else sees the same moment by their own clock, in the browser. The terminal shows the board's own time and says so.
- **Call it off** leaves the event on the calendar, marked as called off. For an event that repeats you can call off one day or all of them. When you put all of them back, days that you called off one at a time stay off. **Delete** takes it away.
- **Remind me** is for each member to choose, from the moment it starts to a day before. The reminder comes once. For somebody who is away it goes with their other notices (see E-mail and notices), and shows on the board when they come back, if the event is not over.
- When you move an event or call it off, everybody who asked to be reminded is told.

Members press **Add an appointment** for something of their own. Only they see it. You do not, on any screen, but appointments are in the board's database and its backups like everything else.

Under Modules, Calendar, you can choose who may put up events for everybody. To do without the calendar, turn the module off.

## Doors

A door is a program that runs in a terminal: a classic BBS door game, or any other. Add one under Modules, Doors, with **Add a door**. Once it is on, it appears under **Doors** on the menu by itself, in the terminal and in the browser, where it opens in a terminal window. Its key is the first free letter of its title. Move or rename the menu item under Menus if you like; it stays where you put it. A door that is turned off is hidden, and one that is deleted leaves the menu.

**An example to start with.** The classic Star Trek game comes with Debian's `bsdgames`:

1. On the server: `sudo apt install bsdgames`
2. In the Console, open Modules, then Doors, and press **Add a door**:
   - **Short name:** `trek`. Letters, numbers and dashes only.
   - **Title:** `Star Trek`
   - **Kind of program:** Linux
   - **Command:** `/usr/games/trek`
   - **Character set:** `utf8`
   - **On:** ticked

It is under Doors at once. In the same package, `/usr/games/adventure` is the original Colossal Cave.

**Playing Star Trek.** Destroy every Klingon in the galaxy before time or energy runs out. It starts by asking for the length of the game (`short`), how hard (`novice`) and a password, which only self-destructing needs. `srscan` shows the sector you are in: `E` is you, `K` a Klingon, `B` a starbase, `*` a star. `lrscan` shows the quadrants around you, as three digits: Klingons, starbases, stars. `move` and `impulse` travel, with a direction from 0 to 360, 0 being up. `phasers` and `torpedo` fire, `shields` raises the shields, `dock` refuels and repairs beside a starbase, and `?` lists every command. `help` is not help: it calls a starbase to rescue you, at a cost. Each command can be shortened, as `sr`. To leave, type `terminate`, then `no` when it asks for another game.

**Leaving a door.** A door ends when its program does, and the member is back on the board's menu. Ctrl+C ends most Linux programs at once, and every visit ends after an hour unless you set another limit.

**Linux doors.** The command runs in a shell, on a real terminal.

- `{node}` becomes the connection number, and `{dir}` a folder holding `DOOR.SYS`, `DOOR32.SYS` and `DORINFO1.DEF`.
- `LL_USER`, `LL_USER_ID`, `LL_LINE`, `LL_DROP` and `LL_MINUTES` are set in its environment.
- Choose `cp437` for classic ANSI programs and `utf8` for modern ones.
- A door that keeps files of its own, such as saved games or scores, needs a folder under `/var/lib/longline/doors`, such as `/var/lib/longline/doors/mygame`, set as its **Folder** and owned by the board's account: the board may only write inside `/var/lib/longline`, and that folder goes into every backup. Its home folder is a new, empty one each visit, so anything it saves there is lost when the member leaves. The Checkup says if a door's folder is one that backups leave out.

### DOS doors

Most classic door games, such as Trade Wars 2002, Legend of the Red Dragon and Usurper, are DOS programs. The board runs each visit in DOSBox-X, with no window. The door's COM1 is a cable to the board, so it talks to the member as it once talked to a modem. The drop files are on drive D:, and say COM1.

1. On the server: `sudo apt install dosbox-x`
2. Put the game in a folder of its own under `/var/lib/longline`, such as `/var/lib/longline/dos/tw2002`, and give it to the board's account: `sudo chown -R longline:longline /var/lib/longline/dos`. The board may only write inside `/var/lib/longline`, and most doors write their data files beside them. Doors there go into every backup, with whatever the game keeps beside them, such as its players. The Checkup says if a DOS door's folder is anywhere else.
3. Set the game up for a BBS the way its instructions say. Tell it the drop file is `D:\DOOR.SYS` (or `D:\DORINFO1.DEF`), on COM1. Many doors come with a setup program that needs a screen. On a computer with one, such as a Chromebook's Linux, unpack the game in your own home folder and open it in DOSBox-X there, without sudo, which may not open windows:

   ```
   mkdir -p ~/tw2002 && cd ~/tw2002 && unzip ~/2002V309.ZIP
   dosbox-x -c "mount c ." -c "c:"
   ```

   When it is set up, type `exit`, and copy the folder to the board: `sudo cp -r ~/tw2002 /var/lib/longline/dos/`, then the `chown` above. On a server with no screen, do this on your own computer and copy the folder up.
4. In the Console, under Modules, Doors, **Add a door**:
   - **Kind of program:** DOS
   - **Command:** what you would type in DOS to start it, from its folder, which is drive C:. More than one line is fine. `{node}` is the connection number, for doors that want a node number, and `{dir}` is `D:\`.
   - **Folder:** the game's folder, such as `/var/lib/longline/dos/tw2002`
   - **On:** ticked

For example, a door that reads its drop file from a folder it is given: `TW2.EXE /N{node} /P{dir}`. Every door has its own way, so read its instructions.

**On Windows**, DOSBox-X is not a package. The control panel of Longline has a page for doors: it gets DOSBox-X from its makers, opens the folder for doors, and opens a game in a DOS window, so that its setup program can be used on the same PC. The folder of a door is then `dos\` and its name, such as `dos\tw2002`. Doors that are Linux programs do not run there. A DOS door that came along with a board from Linux is found by itself, when its folder was in `/var/lib/longline/dos`.

**FOSSIL drivers.** Some doors talk to the COM port through a FOSSIL driver rather than directly. If yours says it needs one, put a FOSSIL driver such as BNU in the game's folder, and start it on the first line of the command, before the game, as its instructions say. For BNU that is something like `BNU /L0:38400,8N1 /F`. Doors that talk to the port directly, as many do, need nothing.

**Speed.** Under Modules, Doors, **Speed of DOS doors** is 6,000 DOSBox cycles, about a 386, which suits most doors. Each visit is a DOSBox-X of its own, so several at once use more of the server.

The Checkup says if a DOS door is on and DOSBox-X is missing. A door that is set up wrongly usually complains on its own screen, which nobody sees, and stops. When a DOS door ends without a word to the member, the board shows the member what was on that screen instead, and writes it to the Console's log, so you can see what it wants: most often another COM port, another drop file, or a FOSSIL driver. `Ctrl+C` does not stop a DOS door; use the game's own way out, or the time limit ends it.

### Example: Trade Wars 2002

These are the steps that got Trade Wars 2002 running on a test board, on a Chromebook. On a server with no screen, do steps 3 and 4 on a computer that has one, and copy the folder up.

1. Install DOSBox-X, and unzip to unpack the game: `sudo apt install dosbox-x unzip`
2. Download `2002V309.ZIP`, the DOS door version, from the ClassicTW wiki: https://wiki.classictw.com/filearchive/apps/2002V309.ZIP. Not the TWGS files, which are a game server and no door. Unregistered, it runs one node at a time. On a Chromebook, move the zip from Downloads to Linux files in the Files app.
3. Unpack it in your own folder and open it in DOSBox-X. Leave out sudo: on a Chromebook, sudo cannot open windows.

   ```
   mkdir -p ~/tw2002 && cd ~/tw2002 && unzip ~/2002V309.ZIP
   dosbox-x -c "mount c ." -c "c:"
   ```

4. In the DOSBox-X window, run `INSTALL`, then `TEDIT`, the sysop's editor. Press `O` for the node editor and choose node `1`. Press each letter to change its line, until it reads:

   | | Setting | Value |
   | --- | --- | --- |
   | A | Path to Data files | `C:\` |
   | B | Path to Drop file | `D:\` |
   | C | BBS Drop file type | DOOR |
   | D | Hardware Handshaking | Yes |
   | E | Active Node | Yes |
   | F | Comport 1 to 16 | 1 |
   | G | Override port Addr | 03F8 |
   | H | Override port IRQ | 4 |
   | I | I/O Type | Standard |

   The lines after C appear once C is DOOR. Press `X` to leave the node editor, `Q` to quit TEDIT, and type `exit` to close DOSBox-X. TEDIT saves when you quit it.
5. Copy the game to the board, and give it to the board's account. Do this again whenever you change its settings in `~/tw2002`:

   ```
   sudo mkdir -p /var/lib/longline/dos
   sudo rm -rf /var/lib/longline/dos/tw2002
   sudo cp -r ~/tw2002 /var/lib/longline/dos/
   sudo chown -R longline:longline /var/lib/longline/dos
   ```

6. In the Console, under Modules, Doors, **Add a door**:
   - **Short name:** `tw2002`
   - **Title:** `Trade Wars 2002`
   - **Kind of program:** DOS
   - **Command:** `TW2002 TWNODE=1`
   - **Folder:** `/var/lib/longline/dos/tw2002`
   - **On:** ticked

It is under Doors at once. `T` on its menu starts a game, and `X` leaves. The first game on a new board takes a moment to start; once, it seemed stuck after `T`, and leaving and coming back cured it. Dates show the year in two digits, as 38 for 2026: the game is from 1998.

If it closes at once, the board shows what it said. "Invalid Node number! It's not defined with Nodeedit in TEDIT" means the board's copy has no node 1 yet: check the node editor in `~/tw2002`, quit TEDIT, and copy the folder again.

### Scores from doors

Many doors write a file of scores, such as a list of the top players. Fill in **Score file**, such as `SCORES.TXT` (in the door's folder, or a whole path), and **What a score is**, such as `net worth`. The board reads the file when it needs to: a line that names a member, as the drop files spell the name, and has a number counts, and the last number on the line is the score. Colour codes are ignored.

The door can then be chosen for a bounty, under its own title, like any other game.

**A door runs as the board's own account and can read the board's database.** Never offer a program that gives a shell, such as an editor or pager with a shell escape. For anything you do not fully trust, have the command start it as another account or in a container. A DOS door sees only its two folders, as C: and D:, and a member's keys reach its COM1, never a DOS prompt.

## Videos

To keep adding videos to yourself and your operators, turn off **Let members add videos** under Modules, Videos. Members can still watch, like, comment and make playlists, and what they added before stays.

Members with the UPLOAD key can add videos, and everyone who can open the library can watch, like and comment. A time written as `1:23` in a description or comment jumps to that moment.

- New videos wait for approval, on the Console's Online tab. Turn that off under Modules, Videos. Operators' own videos never wait.
- With `ffmpeg` installed, every format is converted to one that plays in any browser, at up to 720p. Files that already suit are repacked without losing quality. One video is converted at a time, at low priority, and the queue survives a restart.
- Conversion removes hidden details such as the place a phone video was filmed. **Without `ffmpeg` those details stay in the file.**
- A converted video fits the largest size and the member's share of space, or it is made smaller until it does. If it would look poor then, it is not added, and the member is told. Nothing is cut off. For long videos, allow more megabytes.
- The largest upload (2,048 MB), each member's total (5,120 MB, operators exempt) and a key to open the library are on the same page.
- A member counts as one view every six hours, once they have watched ten seconds.
- Members can report a video. Reports are on the Online tab.

**Private videos.** Tick **Private: only I can see it** when you add a video, or press **Make private** under one of your own. Nobody else sees it then: not in the library, in searches or in playlists, and operators and the co-sysop do not see it either. Press **Show it to everyone** when it is time. A member's video then waits for approval as usual, unless it was in the library before. It still counts toward the member's space. Whoever can read the files on the server can open it there, so it is hidden from the board and not from the server.

To show a private video first in Longline Theater, plan a premiere there and choose it. It can be seen while it is on the screen, and is private again afterward.

**Channels.** Everyone who adds videos has a channel, with a title, a picture and a few words about it if they want. Its owner's username always shows as well. Members press **Follow** to hear about new videos there, on their phone or by e-mail if they have turned those on. Operators can clear a channel's title, picture and words.

**Playlists.** Press **Save** under a video to put it in a playlist. A playlist can be for everyone or only for the member who made it, and can hold anybody's videos. It plays through by itself unless the viewer turns that off.

**Subtitles.** Press **Subtitles** under your own video, and choose an .SRT or .VTT file or type them in. Each line starts with its time: `0:05 Hello`. A video can have them in several languages. Subtitles that are already inside an uploaded file are taken over, where `ffmpeg` is installed. Viewers choose a language under the player, and can read everything that is said and press a line to jump there. The board does not make subtitles from speech.

You are responsible for what your board shows. Check that members own what they post, and act on reports quickly.

## Music

Music works like Videos, for songs. Members with the UPLOAD key add them, and everyone who can open it can listen, like, comment and make playlists. To keep adding music to yourself and your operators, turn off **Let members add music** under Modules, Music.

- New music waits for approval, on the Console's Online tab. A whole album can be approved with one button. Turn that off under Modules, Music. Operators' own music never waits.
- Whoever adds music says why the board may share it: they made it, whoever made it allows it, it has a free license, or it is in the public domain. Listeners see that. **You answer for what your board plays,** so ask when something looks wrong.
- With `ffmpeg` installed, any common format works, such as FLAC, WAV, OGG and WMA. It is converted to MP3. MP3 and AAC files up to 320 kbit/s keep their sound as it is. Without `ffmpeg`, the board keeps MP3, M4A, OGG, FLAC and WAV files just as they came.
- A converted song fits the largest size and the member's share of space, or it is not added, and the member is told. Nothing is cut off.
- The largest song (100 MB), each member's total (1,024 MB, operators exempt) and a key to open Music are on the same page.
- A song counts as played once a member has heard half a minute of it, or half of a short one, at most once an hour.

**Albums.** Choose several files at once to add an album. The title, artist, album, number and cover are read from the files, and can be changed. Songs from one member that name the same album are gathered on one page.

**The player.** It goes on while a member looks at other pages, in a bar at the bottom left. The buttons on headphones and on a phone's locked screen work with it where the browser allows that. Only one thing sounds at a time: starting the radio or a video pauses the music.

**Lyrics.** Press **Change** under your own song. If each line starts with its time, as in `[0:12] Light the lamp`, the lyrics follow the music, and pressing a line jumps there.

**Pages, private songs, playlists and reports** work as in Videos.

## The casino

the casino adds itself to the games menu the first time the board starts with it. Move, rename or delete the item as you like. Its page under Modules closes the casino, puts a key on it, closes single rooms, and sets how many chips the house gives away. The amounts below are the ones it starts with.

- Chips are for play only. They are separate from board credits and cannot be bought, sold or exchanged. Keep it that way: in most places, gambling for anything of value needs a licence.
- Newcomers get 1,000 chips, and everyone gets 250 more on the first visit each day. A member under 100 chips can ask the cashier for a fresh 500 every half hour.
- **Bingo** cards cost 10 chips, up to four each. The pattern changes every game. With one or two members the house plays too. A tenth of each pot feeds the jackpot. It is the generous game: a lone player holding four cards gets back a little more than they spend over time.
- **Slots** is a row of five-reel machines with ten lines, from 10 to 250 chips a spin. Members see each other's reels. Two chips in every hundred feed one shared jackpot, which five sevens on a line wins, in proportion to the bet. Three rings give 8 free spins that pay double, and one free spin to up to five others who played in the last minute. A lone player gets back about 93% over time, and a little more when the row is busy.
- **Poker** is Texas hold'em with no limit, six chairs and blinds of 5 and 10. Members sit down with 100 to 1,000 chips and cash out when they leave. With one or two members, house players fill the table up to three. They are labelled, and they see only their own cards. A member who misses two turns is cashed out.
- **Craps** is played with the real odds. Everyone bets on the same throw, and the dice pass on when a seven ends the round.
- **Roulette** has one zero, with 500 chips at most on a spot and 2,000 on a spin.
- **Blackjack** uses six decks shuffled for every hand. The dealer stands on 17, naturals pay 3 to 2, and a pair can be split once. Bets run from 5 to 500.
- Telnet members can play bingo with everyone else. The other tables need a browser.
- If the board stops in mid-game, stakes are returned when it starts again.

Other prices, limits and timings are the constants at the top of each file in `modules/casino`.

## Candlemark (the MUD)

One world for everyone, with pictures in the browser and the same world in text over Telnet. Anything that can be clicked can also be typed, and the two kinds of member meet, fight and talk together.

**The idea.** Five flames kept the dark out of the town, and all five have been stolen. Each is held by one strong creature. A member who beats it carries the flame to Keeper Oswin in Beacon Square, where it burns for two hours. Every burning flame gives everyone five per cent more experience. While all five burn at once, a stair opens under the Beacon, and a party can go down to face the Snuffer. When he falls, the flames go out and it all begins again.

**What is in it.** 68 rooms, 30 kinds of creature, 18 errands, 20 levels, four peoples and five callings: Warden (guards), Kindler (fire), Cantor (heals), Shade (hides and strikes) and Strider (bow and traps). Members cannot attack each other.

**Parties.** Up to six. People follow the leader, share experience, and each find their own goods. Two together earn more than one alone.

**Useful commands.** `HELP`, `TALK`, `QUESTS`, `GO chapel`, `MAP`, `LOOK wolf`, `CAST 1`, `TRAIN might`, `INVITE name`, `GOSSIP`, `TOP`. In the browser, the arrow keys walk and 1 to 5 use skills while the command line is empty.

**Good to know**

- Falling costs a tenth of the gold a member is carrying. Gold in the Counting House is safe.
- Speaking needs the `CHAT` key, as it does elsewhere on the board.
- Characters are kept in the board's database, so upgrades and backups include them. `RETIRE FOREVER` lets a member start again.
- Closing the browser in a fight leaves the character standing there for about twelve seconds.
- Under Modules, Candlemark you can change how fast people gain experience and gold, how soon creatures return, how long a flame burns, what a fall costs, and the size of a party.
- The rooms, creatures, goods and errands are plain data in `modules/mud/world.js`. An upgrade replaces that file. To change the world, copy the whole `mud` folder to `modules/mymud` inside your data folder, change `name` and `label` at the end of its `index.js`, and edit the copy. It gets its own menu item and its own characters, and upgrades leave it alone.

## Ashreach (the larger MUD)

Ashreach 1.6, written for Worldgroup, with pictures. It is far bigger than Candlemark: 1,638 rooms in 27 areas, 268 kinds of creature, 648 items, 109 spells, 50 levels, 13 peoples and 15 callings. As in Candlemark, browser and Telnet members share one world, and everything that can be clicked can be typed.

The rules are the original's, down to the dice. What was added for Longline is the pictures, the map, and `GO name`, which walks to a room the member has already seen.

**Useful commands.** `HELP NEW` for first steps, `GREET`, `ASK warden work`, `LIST`, `WEAR ALL`, `TRAIN`, `GO inn`, `BOUNTY`, `JOURNAL`, `INVITE name`, `GANG`, `SET`. In the browser the arrow keys walk and 1 to 8 use the bar while the command line is empty. `START OVER` makes a new character, and `X` leaves.

**For the sysop.** Type `SYSOP` in the game for commands that visit any room, hand out things, and start a raid or a red moon. They need the `SYSOP` key.

**Good to know**

- Falling costs a little experience and leaves the purse where the member fell. Coins in the bank are safe.
- Gossip, yelling and the like need the `CHAT` key.
- Characters, gangs and houses are kept in the board's database, so upgrades and backups include them. Characters from a Worldgroup server are not carried over.
- Under Modules, Ashreach you can change how fast people gain experience, what a fall costs, how often raids and other events come, whether players may fight each other, and where new characters begin.
- You can add areas of your own. See [Building areas](ASHREACH.md).

## Trivia

A live quiz of ten questions for everyone in the hall, in the browser or over Telnet. Members vote for a subject, then all answer the same question against the same clock. A right answer scores 500, up to 500 more for speed, and a bonus for several in a row. The last question counts double. Talk waits while a question is open, so nobody can give the answer away.

Under Modules, Trivia you can change the number of questions and the time allowed for each part.

The board comes with 240 questions in 12 subjects. Operators have a **Questions** button:

- **Add your own**, one a line: `Question | right answer | wrong | wrong | wrong | note`. The note is optional. Paste as many as you like, up to 5,000 in all. A subject can be voted for once it has enough for a whole game, which is ten unless you change it.
- **Remove** any question. The ones that came with the board can be put back.
- Members can report a question after it is asked. Reported ones come first in the list.

Your questions and everyone's scores are kept in the board's database, so upgrades leave them alone.

**The question of the day** is one question for everybody, on the main menu page, for members who come by when nobody else is on. Each member answers it once, and then sees the answer, how many got it right, and how many days in a row they have been right. A new one comes at midnight by the server's clock, from the same questions, and it goes through them all before one comes again. Over Telnet, it is `Q` in the Trivia hall. To take it off the main menu page, untick **Show a question of the day on the main menu page** under Modules, Trivia.

## Drop Four

Two members drop counters into seven columns, and the first with four in a line wins. Each game between members moves both players' ratings, and the best ten are listed.

When nobody else is on, a member can **Play the computer**, at Easy, Medium or Hard. Easy makes mistakes. Hard looks six moves ahead and is not easy to beat. Games against the computer are just for fun: ratings and bounties stay as they are. Over Telnet it is `C` at the list of tables.

## The larger parts

These came in 2.25.0. Before that they were modules to add. If you had added them, the board's own take over with everything they had saved, and the copies you added are put aside in the folder `modules`, under names that begin with `.replaced-`. You can delete those.

All of them are on to begin with, and can be turned off or closed with a key under Modules, like everything else. Each has a page of its own that says how it works, who sees what, and what you can set.

| Part | What it is |
| --- | --- |
| [The Longline Daily](parts/daily.txt) | A newspaper that the board and its members write, with news, weather, letters, comics, and a private briefing for each member |
| [Daily Puzzle Arcade](parts/puzzles.txt) | Twelve small puzzles, new every midnight |
| [Achievements](parts/achievements.txt) | Badges, titles and cards to collect |
| [Homepages](parts/homepages.txt) | Pages that members make for themselves, on a street of their own |
| [Longline Radio](parts/radio.txt) | One station for everybody, with requests, programs and live shows |
| [Longline Theater](parts/theater.txt) | Watching videos together at an hour, with talk beside the screen |
| [Marketplace](parts/market.txt) | Members buy, sell, swap and give away. The board handles no money |
| [LongNet](parts/longnet.txt) | Shares forums, chat, letters and games with other Longline boards that you agree with. Nothing is shared until you do |
| [Charter Space](parts/charter.txt) | A galaxy to chart, settle and fight over |
| [Longline City](parts/city.txt) | A town that members build together, with a house for each |
| [Longline Exchange](parts/exchange.txt) | Shares, a newspaper and companies, with play money |
| [Rival Realms](parts/realms.txt) | Rule a realm, one turn a day |
| [Case Room](parts/mystery.txt) | A mystery to solve together, a week at a time |
| [Critter House](parts/pets.txt) | An animal of your own to bring up |
| [Tournaments](parts/tourneys.txt) | Contests over several games, on days that you set |
| [Module Catalog](parts/catalog.txt) | For the sysop: more modules, which of them fit, and what is newer |

**What costs something.** Everybody who listens to the Radio or watches in the Theater gets it from your server: about 60 MB an hour for each listener, and as much as the video has for each viewer. The music that members send in is in every full backup. Whoever runs the board answers for what it plays and shows.

**With several of them on,** they know of each other. A solved puzzle can bring a badge, and the Daily tells of a new homepage or a finished film.

## Mentions

A member who writes `@` and a name, such as `@Bret` or `@Vera Lund`, in a forum post or in chat calls that member in. The name stands out where it is written, and most of all for the member named. If they are not reading it, they hear of it: on the board if they are on, on their phone if they turned notices on, or in the letter for members who are away. Nobody hears of it from a forum they may not read, or from somebody they ignore. An e-mail address is no mention.

## Files in the terminal

Members on Telnet and SSH can get and send files without a browser, by ZMODEM. Their program has to know it: SyncTERM does, and so do most programs made for bulletin boards. An ordinary Telnet or SSH window does not, and there the board offers a link instead. The terminal in the browser has the link too.

- **To get a file,** open a library, type its number and press D. For several, type their numbers together, such as `1 3 5-8`. What they cost is said first, and taken only for the files that really go out.
- **To send some,** open a library and press U, then choose them in the terminal program. Up to ten go at a time. The board then asks for a description of each. A file is in the library only after that, so somebody who disconnects before then has to send it again.
- **To give up,** press ESC before it has begun, or Ctrl-X five times.

The rules are those of the browser: keys, approval, credits, the largest size and the room each member has. What is too big is passed over, and the others still come. To turn it off, open **Console, Modules, File libraries**. Over Telnet a file is no more secret than anything else there. SSH protects it on the way.

## Writing in the terminal

Over Telnet and SSH, and in the browser's terminal, members write in an editor that fills the screen. It opens by itself when the terminal has colour on, answers when the board asks where its cursor is, and is at least 40 columns wide and 10 rows high. Other terminals get the line editor.

| Key | What it does |
|---|---|
| Arrow keys, Home, End, Page Up, Page Down | Move through the message |
| Ctrl-Left, Ctrl-Right | A word at a time |
| Insert or Ctrl-V | Switch between insert and overwrite |
| Ctrl-Y, Ctrl-U | Delete a line, and restore it |
| Ctrl-Q | Choose lines to quote |
| Ctrl-Z | Save. A letter is sent, and a post is posted |
| Esc or Ctrl-X | A menu, also to discard the message |

A member who prefers the line editor chooses it under Your account, or with `L` in the menu. In the line editor, `/S` on a line of its own saves and `/F` opens the full screen. A command counts only when it is typed on its own: when it comes together with other text it is text, and the board says so. Then `/D` takes it out again.

When a connection ends in the middle of a message, the board keeps the text for up to 24 hours, up to five messages for each member, and asks whether to resume it when the member writes in the same part of the board again. Changes to a draft are offered with that draft. This is temporary: it is kept in memory only, so restarting the board clears it.

## Fullscreen terminal

The terminal has a **Fullscreen** button beside the Sound effects box, for the board itself, games played in the terminal, and doors. Esc leaves fullscreen, and a bar at the bottom says so. The bar fades after two seconds, which you can change under Modules, Browser terminal, and comes back when the mouse moves or the screen is tapped. A door that uses Esc itself does not receive it while fullscreen is on, so play that one in the ordinary view.

## Sound effects

Every game has a **Sound effects** box, and so does the browser's terminal. One switch covers them all. It starts on, and a member who turns it off stays that way on that device. Browsers allow no sound until the member has clicked or pressed a key on the page. The caller's voice in bingo has its own box, which starts off. Over Telnet, `/sound` at a menu (or `sound` inside Undertow) rings the terminal's bell at the moments that matter.

## The link to the software

Under the form the sign-in page says **Runs on Longline BBS**, with a link to www.longlinebbs.tech, where people can get the software for a board of their own. To leave it out, change **Say on the sign-in page that the board runs on Longline BBS** in the Console, under Settings.

The form also offers the **Longline Windows Client**, a small program that opens boards in windows of their own. The link leads to its page at www.longlinebbs.tech, which tells people the address of your board to add. To leave it out, change **Offer the Windows client on the sign-in page**. Whoever comes with the client does not see the link.

## Guests

Where anyone may join straight away, the sign-in page has a **Continue as guest** button. It asks for nothing. Over Telnet and SSH, typing `GUEST` at the username prompt does the same. A guest gets a name such as Guest 4186 and can read the forums, look through the libraries, watch videos, see polls and bounties, and play the casino, Trivia, Ashreach, Candlemark, Undertow and Drop Four.

Guests cannot post, chat, send mail, vote, like, upload, download, open doors or use the Console. In the games they cannot talk. Nobody can sign in to a guest's name from somewhere else.

A guest who creates an account keeps whatever they have won. On a terminal, that is under **Your account**. One who does not is forgotten when they sign out, or a day after they leave. On a terminal, a guest is forgotten as soon as the connection closes.

- To turn guests off, or change how many may be here at once, see **People may log in as a guest** under Settings. They are also off whenever you approve members, ask them a question, or have closed the board to new ones.
- To keep something from guests, give it a key that members have. A forum with `CHAT` as its **Key to read** is open to every member and closed to guests. The key `GUEST` is held by guests alone.
- Guests show on the Online tab, where you can disconnect or block them. They are left out of the Members tab, the registry and the count of members.

## Bounties

A bounty is a prize for whoever earns the most in a game before time runs out. Under Modules, Bounties, choose **Add a bounty**, then a game, a prize in credits and the last day. Any game that keeps a score can be chosen: Trivia counts points; Ashreach, Candlemark and Undertow count experience; the casino counts chips; Drop Four counts wins; Far Ports counts what a captain is worth; a door with a score file counts what the file says. Games against the computer or the co-sysop count for nothing. Everyone starts from nothing when the bounty opens, so a newcomer has a fair chance.

It shows on the main menu page with who is leading. At the end of the last day the winner is paid, told, and named there for three days. Guests can play, and are in the running once they create an account.

## First posts

When the forums are nearly empty, Checkup offers a few first threads and a poll. Change them, untick any you do not want, and post them. They go up under your own name.

Once somebody has voted in a poll, its questions and choices stay as they are, so that no vote comes to mean something else. The title, the description, the key and whether it is open can still change. To ask something else, close it and add another.

To have a poll close by itself, fill in **Closes by itself** when you add or change it. The time is by the clock of your own computer. A vote after that is refused, and the results show as in any closed poll. To open it again, choose a later time or clear the box.

**Versions of a file.** Whoever added a file, or moderates the library, can press **New version** beside it. The new file takes its place in the list, with the same cost in credits, and the older ones are a press away under it. Addresses of older versions keep working. Where a library holds uploads for approval, the change happens when you approve the new one. When the newest version is removed, the one before it is back in the list. To join or part files that are there already, use **Change** and **Newer version of**.

When a .zip or .tar.gz has a file called FILE_ID.DIZ at its top, or in its only folder, the board puts those words in the description for whoever adds it to read and change.

What a member is writing in the forums in a browser is saved every moment as an unfinished post, with its files. Only that member can see it. It counts towards their room for files, is in every backup, and goes when it is posted or deleted.

A sysop who opens The Wall in a terminal can take a note down by its number.

## Moderating

- In a thread, operators see Pin, Lock, Edit and Remove.
- Members can report a post. Reports, and uploads waiting for approval, are on the Console's Online tab.
- What was said in chat is not shown to people who come in later. To show it, tick **Show people what was said before they came in**, in the Console under Modules, Chat. Without it, what was said is erased from the board within about two hours of everyone leaving. Until then a report can still quote it.
- In chat: `/topic`, `/kick`, `/mute`, `/invite`, `/close`, `/open`.
- Members can report a person from the names under the board's name, the registry or a piece of mail, and over the terminal with `/report name reason`. The report carries what was said, copied from the board itself.
- **Suspend** disconnects somebody and closes every session. Operators can do it from a report, and the sysop by setting a member's status.
- **Block**, on the Online tab, shuts out an address. The list is under Settings.
- Deleting a member keeps their forum posts and library files without a name, or deletes those too. Members can close their own account under Your account.

The Log tab keeps when the board started and stopped, sign-ins, failed sign-ins, sign-outs, every change made in the Console, and what members add, edit, remove and report: files, videos, comments and forum posts. Chat, mail and votes are never in it. The newest entry is at the top, and new ones appear while the page is open. The log is kept for 90 days unless you change that under Settings.
