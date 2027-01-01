# Changes

## 2.53.1

After a review of 2.53.0, which was not published.

- A table of scores keeps the names of its columns when nobody has a score in the one it is sorted by. After a game had got a new column, they were gone, and so was the way back.
- When a new version of a game ranks its runs by other rules, each player's best is chosen again from the runs that are kept. It was still the best by the old rules. docs/GAMES.md says what to watch for.
- A time that the clocks skip in spring, such as 2:30 AM on March 14, 2027, is not taken for an appointment, a showing in the theater or the end of a poll, and the page says why. It was moved on by an hour without a word. An appointment in the hour that comes twice in the fall keeps its length.
- A game played by a guest gets the same fields in the answer to a run as for a member.
- A game opened without a board sorts its runs as the board does, by its `game.json`, or says that it cannot.
- In a terminal, the numbers of a run always have room between them. Where they do not fit in one line, each has its own, and none is cut short.
- The Internet tab on Windows does not fail when the system does not say which networks there are.

## 2.53.0

- A game in the browser can keep several numbers of one round together, such as biscuits and time. Its page shows them in one table, and players press the name of a column to sort by it. Each player has one row, with their best round by that column. In a terminal, the table is shown once for each column. See docs/GAMES.md.
- For authors: module api 8, with the type `run` for a stat.
- The idea of the sortable table is by Wes C.

## 2.52.0

- A game can have a page of its own look. In `game.json` it can name a poster that is shown before it starts, an icon for the desktop, a link to its author, and a stylesheet for the page around it. The stylesheet cannot change any other part of the board. See docs/GAMES.md.
- A game can go back to its Play screen by itself, with `Longline.stop()`, so an Exit button in a game works.
- The author of a game stands on a line of its own, above the description.
- `longline check` and `longline module check` show OK in green, WARN in yellow and FIX in red. In a file, or with `NO_COLOR` set, the results have no color.
- For authors: module api 7.
- The game pages and the colors are by Wes C, the first code in Longline from somebody new. Thank you, Wes!

## 2.51.3

- Reply on the desktop quotes the newest words of a letter, as Mail in a browser and in a terminal do. It still quoted the first twelve lines.
- A letter that is too long to quote no longer gives a reply that cannot be sent. The board asks first: quote a selection, or reply without quoting. When little room is left, the page counts the characters. A long letter can be forwarded too.
- A line of dashes, or a line such as 2026>2025, is no longer taken out of a quote, and is no longer shown as a quote in the forums. When the quote leaves something out that you want, press **Quote entire message**.
- The signature of a letter written in a browser is set apart as in one from a terminal, so a reply leaves it out. Letters sent before this stay as they are.
- Drawings from other boards that use columns, or that erase part of a line, come out right.
- New wording in Mail, INSTALL.md and PUBLIC.md.

## 2.51.2

- Newly imported network posts preserve more ANSI spacing and colors, including colors from Synchronet and Mystic. The browser uses the BlockZone font for detected drawings. Color terminals also display the artwork over SSH and Telnet. Existing posts keep the spacing and colors they came in with.
- Mail in a browser and in a terminal tries to leave out earlier quoted messages when you reply. Mail on the desktop still quotes the first 12 lines, which 2.51.3 corrects.

## 2.51.1

- The second beta of Longline Server for Windows, after a review of the first, which was not published.
- The Internet tab of the control panel does not tell you to share an HTTPS address whose certificate has expired, or to try a domain name that leads somewhere else or is not known.
- A service that could not be checked is shown as not checked, and no longer as failed. An answer without encryption on the port for HTTPS does not count as HTTPS.
- When something else answers on port 80, the Internet tab says so, and does not call the port unreachable.
- The control panel, the manual and the read-me file have new wording in many places. The steps for moving a board make the last backup after the original is stopped, so that nothing is missing from it.

## 2.51.0

- The first beta of Longline Server for Windows.
- The Console's Log says when the board started and stopped, with which version, and when it had stopped unexpectedly.
- On Windows, the Internet tab of the control panel asks from outside whether port 80 works too. A port that you forwarded by hand is no longer shown as a conflict when people get through. With a domain name of your own, it says so when port 80 is needed and cannot be reached.
- On Windows, the Internet tab says to share the whole address when the board is not on port 443, and why.
- On Windows, Setup asks you to close the manual before it changes anything.
- On Windows, the button that takes a module off is called Remove. The manual is rewritten in many places after a review.

## 2.50.5

- On Windows, the buttons of the control panel that put settings into use are called Apply, and the one that takes the domain name off is called Remove.

## 2.50.4

- On Windows, a domain name of your own can be chosen on the Domain name page. The free one from DuckDNS stayed chosen before, and the field for your own stayed shut.

## 2.50.3

- On Windows, the page of the control panel that was called Name is now called Domain name, and it uses the words that DuckDNS uses: domain and token. The messages, the manual and the read-me file say the same.

## 2.50.2

- On Windows, the list of backups reads out of each backup what it covers, and does not go by its name or by where it lies. A backup from before 2.50 did not record that, and is shown as unknown.
- A backup counts as one of this board only when this board made it and the file is still the same. For any other, the control panel asks whether it is a copy to try things out or a move.
- Bringing in the board of an earlier version on Windows keeps every backup. Two different ones with the same name are both kept.
- Before it restores, the control panel says what a backup can roll back: modules, games, DOS doors and SSH settings too, with both kinds.
- The Internet page of the control panel lists only what failed as something to repair, says which port the router declined, also for port 80, and does not offer a name to share that leads somewhere else. It does not say any more that nobody can reach a board when only the addresses differ.
- Much of the wording of that page, and of the manual, is new after a second review.
- When a reply is removed, the thread names the right person as the last to write, also when two replies came in the same moment.

## 2.50.1

- The program for visiting boards is called the Longline Windows Client. It was Longline for Windows, which was easy to take for Longline Server for Windows.

## 2.50.0

- A full backup says what it covers. When you restore it, a module, a door or a file that came later goes into the before-restore folder too, instead of staying on the board. A backup of the database alone still leaves uploaded files and large game assets where they are. For older backups, which do not say what they cover, restoring names what it left.
- On Windows, bringing in the board of an earlier version never touches what is in its new place already. It says so when the backups or the settings could not be copied, and Setup can try that again.
- The list of backups on Windows shows Longline backups only, and tells a full one from one of the database by what it is, not by a word in its name.
- Two ways in cannot be given the same port, HTTPS and the page that sends people on to it included.
- The wording of Setup, the control panel, the Longline Windows Client and the manual is plainer in many places, after a review.

## 2.49.1

- On Windows, the page Settings of the control panel says that the board has to be restarted after longline.conf was changed by hand.
- The shortcuts of the server for Windows show its yellow icon, also on a PC that had an earlier version. Windows went on showing the old one there.

## 2.49.0

- The server for Windows comes with Far Ports, Cobalt Lance, The Lantern Deep and the Longline Windows Client, the program for visiting boards. Setup asks which of them to put on. A game that you take off later stays off when you update.
- Setup can get DOSBox-X from its makers, so that The Lantern Deep is open right away. Without it, the game opens as soon as the control panel has got DOSBox-X.
- The server for Windows has a manual, a PDF. It is in the Start menu, and a button in the control panel opens it.

## 2.48.0

- Whoever leaves out https:// in front of an address with a port, such as bbs.example.com:8024, is sent on to the encrypted page. Until now the browser only said that the page isn't working. This works wherever Longline has the certificate itself.
- On Windows, when the router does not open port 443 for a program, the page Internet of the control panel offers a higher port, and one button changes to it.
- "People can get in" is said about HTTPS only when the board itself answered from outside. Before, anything that took the connection was enough.
- The page Internet says when only some ways in work, shows all its lines without scrolling, and says that the address outside often does not open from inside your own home.
- On the page Board, the address for other computers at home is no longer cut off.

## 2.47.0

- On Windows, the control panel has a page for modules. It lists the ones that were added, with their versions, and adds a module from a file, a newer version of it too. Before that it says what the module is and what it can reach. It also takes modules off, and keeps what they saved unless you say otherwise.
- The Module Catalog in the browser can put modules on by itself on Windows, once that is allowed on the page Modules of the control panel. What it says about commands and servers is said for Windows there.
- The control panel shows the version of Longline.

## 2.46.2

- On Windows, the key from DuckDNS can be pasted however it was copied. With a line break in front, as it often comes from a web page, the box took nothing.

## 2.46.1

- The server for Windows has an icon of its own, yellow with two units of a server. It had the same one as the Windows client.

## 2.46.0

- On Windows, a board can have a name and HTTPS. The control panel has a page for it: a free name from DuckDNS, which follows the PC when its address changes, or a name of your own, and a free certificate from Let's Encrypt, which renews itself while the board runs.
- A board with a certificate answers strangers over HTTPS only. Whoever comes without encryption from outside is sent on to it, and cannot sign in without it. At home the plain page stays.
- A board on Windows is not opened to the Internet while the Checkup says that something must be fixed.
- The check from outside knows HTTPS.

## 2.45.0

- On Windows, the control panel can open a board to the Internet, for a short test. It changes the firewall, asks the router to let people in, takes that back when the board stops, and has a page that says how far the Internet gets and what to do about it. Encryption comes in a later version.
- A board on a server can tell boards at home whether the Internet can reach them: "Tell boards at home whether the Internet can reach them", in the Console under Settings. It is off unless the sysop turns it on. The board only connects back to whoever asked.

## 2.44.0

- DOS doors work on Windows. The control panel has a page for them: it gets DOSBox-X, the program they run in, from its makers and checks that it is the right file, opens a game in a DOS window to set it up, and shows which doors are on.
- A DOS door goes along when a board moves between Linux and Windows. Its folder is found by itself when it was in the folder `dos` of the board.
- The folder of a door can be written from the data folder on, such as `dos/tw2002`.
- On Windows, the control panel says so when Windows treats the network as a public one and keeps the other computers at home out, and opens the page in Windows Settings to change it.

## 2.43.3

- The test version for Windows has a control panel. It shows whether the board runs, where to reach it and who is on, and it starts, stops and restarts the board. It has pages for the ports, for the backups and for the log. Open it from the icon beside the clock or from the Start menu.
- Letting the home network in is one choice in the control panel. It also makes the rule for the firewall of Windows, which kept other computers out without saying so. The rule covers a private network and the computers on it, and goes when Longline is removed.
- A backup from another computer is chosen in a window, and it asks whether the board is a copy or moves here for good. Nothing changes on Linux.

## 2.43.2

- The test version for Windows has a setup program. The board then runs as a service: it starts together with Windows, before anybody signs in, and goes on without a window. An icon beside the clock opens, stops and starts the board, makes backups, puts them back and shows the log.
- The setup program can go on with the board of an earlier test version, and a newer setup program updates an installed board after a backup. Removing Longline keeps the board unless you ask otherwise.
- On Windows, the setup code is filled in already when the icon opens a new board. Nothing changes on Linux.

## 2.43.1

- `longline restore FILE --copy` makes a copy of a board to try things out. The copy leaves the message networks and LongNet, writes to nobody and forgets the web address, so that it does not get in the way of the board it came from.
- The test version for Windows makes backups and puts them back. It saves the board once a day while it runs, and "Back Up Now" and "Restore" are files to double-click. A backup from Linux can be restored on Windows, and the other way round.

## 2.43.0

- First steps towards a version for Windows. The same program now also runs on a Windows PC, as a test version with a zip of its own. Backups, updates and doors do not work there yet. Nothing changes on Linux.

## 2.42.6

Faults from a bug report about writing in the terminal.

- A paste that stalls on the way, right after a line with `/S` or `/A`, no longer sends or discards the message, also in terminals that do not say what is pasted. The board says when such a line was added as text, and `/D` takes it out again.
- Pasted text that ends in `/A`, `/S` or `/D` stays text when Enter is pressed by hand after it.
- Signing a guestbook over Telnet: what is too long is not cut and signed any more. The board says how much is too much, and the text stays there to be shortened. The same goes for letters' addresses, chat, polls, homepages and other fields where the words matter.
- A very long line in the line editor is refused with a reason instead of being cut at 60,000 letters, and when something does not fit in a message at all, the board says so.
- Tabs in pasted text keep their columns in the line editor, as in the full screen.
- The terminal in the browser takes a paste of up to 200,000 letters whole, and says so when it is more. Nothing is cut, and no emoji is split.
- An unfinished message with 1,000 lines and one more line that was not finished does not get past the limit when it is resumed. The extra line waits until there is room, and is not lost.
- A large paste no longer holds up the board. 60,000 letters took about three seconds, and nobody else was answered in that time.

## 2.42.5

- The bottom row of the full-screen editor is always the same: Esc for the menu, Ctrl-Z to save, Ctrl-Q to quote and Ctrl-Y to delete a line.
- `/S`, `/A` and `/Q` are only for the line editor now. In the full screen they are text like any other. Ctrl-Z saves, Ctrl-Q quotes, and Esc has the rest.

## 2.42.4

- The full-screen editor has its dark blue bars on black over Telnet and SSH too, whatever colors the theme of the terminal uses. Some terminals, such as the one on a Chromebook, showed pale blue on gray. The rest of the board keeps the theme's colors.

## 2.42.3

Faults from a bug report about writing in the terminal, and clearer words.

- In the line editor, `/S` in the middle of pasted text sent what came before it. Now a command that comes together with other text is text, however it arrives, and nothing that is left over answers the next question. The board also asks the terminal to say what is pasted.
- Text pasted into the line editor stays whole, also when it is longer than 4,000 letters or has very long lines.
- About you, the journal and guestbooks cut off what was too long and said that it was saved. Now nothing is cut: the board says how much is too much, and the text stays open.
- A copy that says nothing new is not kept or offered any more. An older copy could come back after the draft had been changed and saved.
- An unfinished line that begins with a slash, such as `/home`, is kept too.
- Ctrl-U works at the longest a message can be, and no way past 1,000 lines is left in the line editor.
- Of the five unfinished messages, the ones worked on last stay.
- The editors say what saving does: Send for letters, Post for forums and the journal, and Save for drafts and pages.
- FidoNet: AreaFix password, and clearer hints for the passwords.

## 2.42.2

- The passwords of FidoNet have the names that hubs use: Session password, Packet password and Areafix password. The same goes for FidoNet 2, 3 and 4. What is saved in them stays.

## 2.42.1

Faults from a bug report about the new editor, and clearer words.

- The line editor sent a message by itself when it went past 1,000 lines. Now nothing is sent until the writer saves it. At 1,000 lines the board says so, and the message can still be changed, saved or discarded.
- Changes to a draft of a letter, or to the text about yourself, that were cut off by a lost connection were thrown away when it was opened again. Now the board asks whether to resume them. They are offered only with the text they belong to, and that text stays as it was until it is saved.
- A second lost connection, during that question or right after it, no longer takes the kept message with it. It stays until it is saved, discarded or a day old. Up to five are kept for each member.
- In the line editor, the line somebody was still typing is kept too.
- Ctrl-U puts a deleted line back where it was, with the cursor in the same place. After several, it brings them back one by one.
- `/S` works however a terminal sends Enter. Pasted text that happens to have a line with `/S` in it still stays whole.
- Backspace takes a letter together with its accent.
- When forwarding a letter or writing in the journal, the questions come before the writing, so that a lost connection does not take the text with it.

## 2.42.0

**A full-screen editor over Telnet, SSH and in the browser's terminal**

- Posts, letters and pages open in an editor that fills the screen. The arrow keys go anywhere in the message, so a word can be mended wherever it is. Home, End, Page Up, Page Down, Insert and Delete work too, also as SyncTERM and other BBS terminals send them.
- Long lines go on in the next row between two words, and no line breaks are added to what was written.
- Ctrl-Q or `/Q` shows the message being answered. Choose the lines to quote there.
- Ctrl-Z saves, and so does `/S` on a line of its own. Esc opens a menu with everything else.
- It opens by itself where the terminal can show it. The line editor stays for the others, and for members who prefer it: choose it under Your account, or with `L` in the menu. `/F` goes the other way.
- News from the board shows in the bottom row, and does not disturb the text.
- A draft of a letter, and the text about yourself on your homepage, can now be changed in the terminal. Before, a draft could only be added to.

**Recovering interrupted messages**

- When the connection ends while somebody is writing, the text is kept for a day. The board offers it when they write in the same part of the board again. It does not outlast a restart of the board.
- The same goes for a post that the board does not take, for example because the thread was locked in the meantime.

## 2.41.0

**Several networks at once**

- A board can be on up to four networks like FidoNet at the same time, such as fsxNet and HobbyNet. Under Modules there are now also FidoNet 2, 3 and 4. Each has its own address, hub, passwords, forums and times.
- Two networks can have a forum of the same name. What is written in one never goes to the other.
- A letter to somebody on another board goes by the network that the address belongs to.
- The network that a board is on already stays as it is, with all its settings and posts.

**Writing over Telnet and SSH**

- Every BBS program ends a message in its own way. Somebody who tries another one's way, such as a line with only X or a dot, is asked whether the message is finished. Before, that line became part of the message.
- After two blank lines, the board says once how to save. `/?` shows all the commands, and `/X`, `/SEND` and `/EXIT` save too.

**The weekly letter**

- A member who turned it on during a Sunday evening in America did not get the one of the next morning.

**Games in the browser**

- Safari no longer reports an unknown sandbox flag when a game opens.

## 2.40.3

Faults from a bug report about the new games, and clearer words.

- When several scores came in close together, a game heard only of the first.
- The game that `longline module new NAME --game` makes: it opens and goes on when the board does not answer, a hit after the end of a round does not count, a press beside the picture does nothing, and holding S turns the sound off once.
- Guests who leave are told that games in the browser cannot carry over what they did.

## 2.40.2

- The guide to games says how a Godot game fills its frame and the full screen, and the game that `longline module new NAME --game` makes keeps its shape there.

## 2.40.1

Faults from a bug report about the new games, and clearer words on their pages.

- A game could send a time below zero, and it became the record. It is refused now, and one that was kept is left out.
- A key in `stats` that is a number, and not text, is refused when the game is looked over.
- When the board did not take a setting, the game still saw it. The one before it comes back now.
- The game that `longline module new NAME --game` makes could send the score of a new round in place of the one that had just ended.
- The limits on what a game saves are counted in bytes, as the guide says.

## 2.40.0

**Games from anybody**

- A game that runs in the browser, such as one made with Godot, can be put on the board without a line of code on the server. It has a `game.json` and a folder of files, and the board shows it in a frame that is shut off from the board: it cannot see who is signed in where, read anything, or act for the player.
- It can ask the board who is playing, save and load for that player, keep settings on that computer, and send scores, times and achievements. The tables are on the game's page, also when nobody plays, and in a terminal. They count for that game only, because a game in a browser can always be cheated.
- Guests can play. Nothing of theirs is kept, and they are told.
- `longline module new NAME --game` makes a small one that works. The guide is docs/GAMES.md.

**Room for big games**

- A module can bring big files, such as the pictures, sounds and levels of a game, in a folder called `assets`. They go into a database of their own, `assets.db`, and from there straight to the browser, so a game of hundreds of megabytes takes none of the board's memory. A game can fetch a part of a file, and so load a level as it goes.
- An update of a module replaces all of its big files in one go, and removing the module removes them.
- **Megabytes of big files that one module may bring**, in the Console under Settings, says how much you allow. It begins at 250. A module's page in the Console says what it brings.
- They are in every full backup, and not in the nightly copy of the database.
- Large files in a module's `web` folder are no longer kept in memory either.
- For authors: `host.asset(name)`, with module api 6. See *Big files* in docs/MODULES.md.

**Other boards**

- Under Modules, Forums, the sysop can list the names they have on other boards. A post without a quote is then addressed to the last other person in the thread, and not to the sysop's own name there. In a thread of nobody else, it goes to All.

## 2.39.5

Four faults from a bug report, all in the hub's list of forums, one in file transfers, and clearer words.

- Dots that lead from a name to its description, as in `FSX_GAMES...... Games`, were taken for a part of the name.
- A forum that was in one list twice, the second time by name alone, lost its description.
- Short lists with names such as `LOCAL.CHAT:` were not read.
- Names of two letters, such as `AI`, were not read.
- Over a noisy line, a ZMODEM transfer gave up when the announcement of a file was spoiled on the way. It is now sent again.
- *Login as guest* is now *Continue as guest*, and *Open an account* is *Create an account*, on every page and in the terminal, where its key is now A. *Ask for the list of forums* is now *Request forum list*.

## 2.39.4

- New mail stands out. In the list, a letter that you have not read is bold with a red **New** in front of its subject, and one that you have read is plain. The mail window of the desktop has a red dot beside new letters.

## 2.39.3

Three faults from a bug report, all in the hub's list of forums, and clearer words.

- A list that came with *Reply to %LIST* as its subject was passed over.
- Lines such as `FSX_BOOKS: Book club` were not read, so the forum came without its description.
- A later list with names alone took away the descriptions that an earlier one had brought.
- The boxes for adding forums, older posts and commands say more clearly what to type. *Password again* is now *Confirm password*.

## 2.39.2

Clearer words, after a review of what Longline says.

- The pages of FidoNet and of message networks name what is missing by the label of its setting, and say *Address of this board*, *Waiting to be sent* and *Next exchange*.
- The sign-in page offers **Longline for Windows** by that name. Setting up a board ends with **Create the sysop account**.
- The desktop's Windows menu has **Restore all windows**.

## 2.39.1

Three faults from a bug report, all in FidoNet.

- When the hub did not take a command for its area manager, Longline said that the hub had it. It now says that the command waits, and when it goes out.
- A command longer than 200 characters was cut without a word. It is now refused before anything is sent, and Longline says which line it was.
- Right after you asked for the list of forums, another answer of the hub could still add names to that list.

## 2.39.0

**A client for Windows**

- The sign-in page offers **Longline for Windows**, a small program with a phone book of boards and a window for each. The link leads to its page at www.longlinebbs.tech. To leave it out, change **Offer the Windows client on the sign-in page** in the Console, under Settings.
- In the client, the page after signing off has an **Exit** button, which goes back to the phone book.
- The page after signing off had a scroll bar with nothing to scroll to.

**FidoNet**

- When the hub is busy or says that the board comes too often, Longline says that nothing is lost and when it goes back. From then on it waits longer for the answers of that hub.
- **Get older posts** asks the hub for what was written in a forum before you had it. If your hub wants another command for that, change *Command for older posts*.
- **Write to the area manager** takes several commands, one a line.
- The hub's list of forums gives their descriptions to forums that have none yet. Other answers of the hub are no longer taken for that list, which made *Add forums* say that a name was not in it.
- When the hub repeats a password of yours in a letter, it is shown as stars.
- A name on another board is always written the same way, without the `.0` that some programs put behind its address.

**Forums and mail**

- Threads, and the last post of a forum, go by when something was written. Older posts that came late from another board pushed newer ones down.
- Drawings and columns in posts and letters are shown in letters of one width, so that they line up.

## 2.38.0

**The desktop as an app**

- The desktop can be installed as an app of its own, with its own icon and window. It opens on the desktop every time, and pages in the browser stay as they are. Open `/desktop/` on your board, or press **Set it up** in the Control Panel, under *Signing on*.
- If the whole board is installed as an app already, that app can open on the desktop when it starts. This is a choice of its own now, apart from the one for the browser.
- Right-clicking the board's app, or holding its icon on a phone, offers **Desktop**.

**Forums**

- **Quote** takes what somebody wrote. In posts from other boards it took what they had quoted themselves, and the first lines that their program adds. The lines at the end are left out too.
- **Link** gives the ordinary address of a post, also from inside the desktop's app.

## 2.37.1

Six faults from a bug report.

**FidoNet**

- After you asked for the list of forums, the answer did not come by itself on a board with no forums yet. The board now looks for it after 5, 10 and 15 minutes more, and goes on connecting every few hours with or without forums.
- A name that is too long for the network was cut, so a letter could have gone to somebody else. It is now refused before anything is sent. The same goes for the names that members write under.
- The same address twice in *To* sends one letter.
- A reply to somebody on another board keeps their name, even if a member here has the same username and writes under another name there.
- A member cannot be given a name there that is another member's username.
- Text marked as CP850, and five other sets of letters from DOS, is read right.

**Mail and forums**

- A letter or post of more than 60,000 characters could lose its end without a word. It is now refused, and the draft keeps all of it, up to 200,000.

## 2.37.0

**FidoNet**

- A new module shares forums with FidoNet, and with networks that work the same way, such as fsxNet. It is off until you turn it on under Modules in the Console. *docs/SYSOP.md* says how to join.
- The board connects to a hub every few hours and gets its mail there. No port has to be opened.
- The hub can be asked for its list of forums from the same page, and forums are added by name.
- Members with the NETMAIL key can write letters to people on the network's other boards, as `Name@1:229/426`. Letters from there find the member, or else the sysop.
- Members can write under another name there, such as their real one, where a forum wants that.
- It works next to a network that uses QWK packets, such as DOVE-Net.

**Message network**

- A reply is addressed to the last person before you who wrote in the thread. If the last post was your own, it went to yourself.

**Offline mail**

- The page says that MultiMail also needs `zip` and `unzip` on Debian and Ubuntu.

**Going back**

- The database changes in this version. To go back to an older one, you need a backup from before the update.

## 2.36.3

Five faults from a bug report.

**Offline mail**

- A private reply could be taken for one that was sent before, if the member had written the same words to somebody else. It was then not sent.
- With more than 1,000 replies in one packet, sending that packet a second time posted some of them twice. What was posted is now kept for a year, however many there are.
- Replies in Japanese are read right without choosing UTF-8 first.

**Message network**

- Rows of numbers in posts from other boards, such as |10|12|15|, are no longer taken for color codes.

**In the browser**

- A second quick press on a button does nothing while the first is still under way. Pressing Enter quickly in chat still sends every line.

## 2.36.2

- **A press that takes a while says so.** After a moment a note with a moving bar comes up, and the button waits, so that nothing is asked for twice. When it is done, the page says how it went. This goes for every button and link in the browser.
- *Exchange now* says which step it is at, such as asking the hub for new posts.
- Something that takes longer than 30 seconds is waited for. Before, the page said that the board took too long to answer, while the board was still working on it.
- Removing a very large file, such as a video, no longer holds up the board while the disk gives its room back.
- Posts from other boards: a line in the letters of DOS under words in UTF-8 is read right, and the color codes of other programs, such as |04, are left out.

## 2.36.1

Eight faults in offline mail and the message network, all from a bug report.

**Message network**

- Two letters or posts without a number of their own could be taken for the same one, and the second was lost. They are now told apart by everything in them.
- The first exchange of a new forum marked everything in it as read, also what members here had just written. Now only the older messages that came in are marked.
- A time given in UTC was read as the time of the server.

**Offline mail**

- A private reply with the same words as a public one, in the same packet, was taken for a copy and not sent.
- Older messages that did not fit in one packet could not be reached. *Get the rest of the older messages* goes on where the last packet stopped.
- With more than 500 unread letters, nothing said that there were more.
- In a packet of older messages, a post that was left out between two others is no longer marked as read.
- Members can choose how their reader writes special letters, for when the board guesses wrong.

## 2.36.0

**Message network**

- **A board can share forums with other boards, by QWK networking.** This is how DOVE-Net works. A few times a day the board sends its new posts to a hub, and gets what everybody else wrote.
- It is off until the sysop turns it on: Console, Modules, *Message network*. One button adds the public forums of DOVE-Net, and another exchanges at once. The guide has the steps for joining.
- Replies land in the thread that they answer, on this board and on the others. Whoever follows a thread hears of answers from other boards.
- Shared forums say so before somebody writes. Until the next exchange a post can still be changed or removed, and one that was removed never goes out.
- Older messages that a new forum begins with do not count as new posts for anybody.
- Guests and the co-sysop cannot write in shared forums. The sysop can leave out posts by a name or a whole board.
- The connection is encrypted when the hub offers it.

## 2.35.0

**Offline mail**

- **Members can take their messages with them, in the QWK format.** A packet has the posts and letters that they have not read. They open it in an offline reader such as MultiMail, answer without a connection for as long as they like, and send the replies back.
- It is on the main menu, in a browser and over Telnet and SSH, where the files go by ZMODEM.
- Each reply goes into the thread that it answers, and each letter to the person it is for. A packet that is sent twice posts nothing twice, and one reply that cannot be posted does not stop the others.
- Members choose which forums go in, and can start with older messages. What is in a packet counts as read once it has gone out. The packet is kept for a day in case it did not arrive.
- The rules are those of the board. Nobody gets what they may not read, and a reply carries the name of whoever sent it, whatever the file says.
- To turn it off, or to choose the short name of the board in packets: Console, Modules, *Offline mail*.

**The Console**

- The log has every sign-in on Telnet and SSH, also by somebody who is on already. The second one was left out.

## 2.34.3

Fixes for what a review of 2.34.2 found.

**Files in the terminal**

- **A file that the board cannot read costs nothing.** It was paid for a moment before it was opened. Now it is opened and read from first. The member hears what happened.
- **File numbers above 999 are shown whole.** They were cut to three digits, so that several files had the same number. This holds for every list in the terminal.
- **Two files never arrive under one name.** Names that come out alike in the letters of an older terminal, or in small and capital letters, get a number, such as `Art-2.txt`. The board says so before it asks. Letters that file names cannot have become `_`.
- **The price asked is the price paid.** Members with unlimited credits, and boards that do not count credits, were asked about a price that nobody took.
- **A range that runs backward is refused,** with a word of how to type it. `1 3-2` got the first file only. The same goes for anything else in the line that is not a number.
- **The name of a file that somebody sends is read in the letters of their terminal.** When it could be read in another way too, the board asks which is right before the file goes into the library.

**The terminal**

- The question for more comes before the screen is full, also when lines are longer than the screen is wide. Colors go on into the next row.

## 2.34.2

**The Console**

- What you can do with somebody who is online has a bar between each: More | Help | Disconnect | Block.
- Members on SSH show as *SSH* in that list. The place was empty before.
- The line that tells a member that you see their screen begins with `***` and has the color of the board's other notices, like the line that says it is over.

## 2.34.1

**The terminal**

- **An empty line stands under every title,** in every part of the board, on Telnet, SSH and the terminal in the browser.
- **Lists whose entries take several lines have an empty line between them,** such as files with their descriptions, search results, guestbooks and other boards. Lists with one line for each entry stay close together, as before.
- **A list no longer runs into the question under it.**
- A long list leaves room for its title, so that the title does not run off the top of the first screen.

**For people who write modules**

- `term.rule(title)` puts the empty line there by itself. `term.page` takes an entry of several lines as a list of its own, and sets such entries apart.

## 2.34.0

**Files in the terminal, by ZMODEM**

- **Members on Telnet and SSH can get files right there.** Choose a file in a library and press D. SyncTERM starts by itself. The link for a browser is still offered, with L.
- **Several at once.** Type the numbers, such as `1 3 5-8`. The board says how many files that is, how big they are and what they cost before it starts.
- **They can send files too,** with U, up to ten at a time. After that the board asks what a browser asks: whether it is a newer version of a file that is there, and a description. A file that carries a FILE_ID.DIZ can use that.
- The same rules hold as in a browser: keys, approval, rewards, the largest size, room for files, and credits, which are taken once and only when a file really goes out.
- A download that was cut off can go on where it stopped, if the terminal program can do that. Errors on the line are found and put right.
- Notices wait until the files are over. ESC gives up before it has begun, and Ctrl-X five times at any moment.
- An ordinary Telnet or SSH window does not know ZMODEM. The board waits a moment, says so, and offers a link instead.
- To turn it off: Console, Modules, *File libraries*.

**For people who write modules**

- `lib/term/transfer.js` has `sendFiles` and `takeFiles`.

## 2.33.2

**The Console**

- **Help shows a member's screen at once, without asking them first.** They are told when it begins and when it ends, and every part they open says that you see it. Their mail and account pages stay hidden, and you still cannot type for them. To ask first, as before, choose that in the Console under Settings, *Ask members before you see their screen*.
- The privacy page says which of the two your board does. A page that you have rewritten stays as it is; there you can put it in with `{screen_help}`.

## 2.33.1

Fixes for what a review of 2.33.0 found.

**The Console**

- **What somebody did stays with their account when a username changes hands.** After Ann became Alice, a new Ann had the old Ann's actions on her page, and Alice had none. The log now keeps the number of the account too. Older entries are on a member's page only where it is certain whose they are. The whole log has them all.

**Forums**

- **A link into the middle of a thread no longer marks the posts before it as read.** Neither does an answer you write. Once you have read what you skipped, the thread counts as read.

**File libraries**

- **Changing a description leaves the older version where it is.** In a library with more than a thousand files the older version was missing from the choices, and saving parted the two. Where there are many files, you can now type part of a name to find the one you mean.

**Other boards**

- **A board with several addresses is tried at each of them.** Only the first was tried, so a board could seem to be off when it was not.
- A new address or port starts afresh, without "It did not answer the last time" from the old one.
- When the list is empty again, the part leaves the menu. It keeps its key and its place for when there is a board on it.

**For people who write modules**

- `vacant` says that a module has nothing for a member yet, and the menu leaves it out.

## 2.33.0

A live Console, and visits to other boards.

**The Console**

- **Online shows what happens, as it happens.** Below the list of who is on stand the last entries of the log. In a terminal, **L** in the Console shows both on one screen that keeps itself up to date.
- **A page for each member,** under *More*: what they did, where their credits came from and went, and what they are doing now. In a terminal it is `I` and their number.
- **Give or take credits** there, with a reason. The member is told, and the log keeps it. In a terminal, `C 3 50 for the drawing`.
- **View as this member** shows which menus, forums, libraries and channels they can open, and which key the others need. It shows nothing of theirs and changes nothing.
- **Help this member** shows you the screen of somebody on Telnet, SSH or the terminal in the browser. They are asked first and have to type YES. Each part they open says that you see it, mail and account pages stay hidden, you cannot type for them, and ESC ends it. The log says who looked and when.

**Other boards**

- **Members can visit other bulletin boards from yours,** by Telnet, in the browser or in a terminal. You choose which: the list is in the Console, under Modules, Other boards. It goes on the menu when it has a board in it. Members cannot type an address of their own, and addresses inside your server and its network are refused.
- To come back, type `+++` and wait a second, or press Ctrl+].
- Files cannot be sent or fetched during a visit.

**For people who write modules**

- `api.award` takes a third argument, what the credits are for. The member's page shows it.

The database of the board changes with this version, so an older version cannot open it afterward. The backup that an update makes first can.

## 2.32.0

Versions of a file, answers in Chat, and an address for every post.

**File libraries**

- **A file can be a newer version of another.** Press **New version** beside it, or choose the older one when you add a file. Only the newest is in the list, and the older ones are found under it. Where uploads wait for approval, the older one stays in place until then. For files that are on the board already, **Change** has it too.
- **The description fills itself in** from FILE_ID.DIZ, when a .zip or .tar.gz has one inside. You can change it before the file goes in. Longline itself carries one now.

**Chat**

- **Answer a line.** Press **Reply** beside it, and the line stands in small above your answer. Press that to go to it. On Telnet and SSH every line has a number, and `/r 12` with your words answers line 12. Whoever has left the channel hears that you answered them.

**Forums**

- **Every post has a Link,** which copies its address. It opens the right page and shows the post. Search leads to the post too, and no longer only to its thread.

**Mail on Telnet and SSH**

- **Starred, Drafts and Find.** A draft can be read, added to, sent or deleted there, and **S** under a letter gives it a star. A letter that cannot be sent is kept in Drafts. It was lost.

The database of the board changes with this version, so an older version cannot open it afterward. The backup that an update makes first can.

## 2.31.0

Nothing you write in the forums gets lost, polls close by themselves, and every list goes on to its end.

**Lists that stopped too soon**

- **A file library shows every file,** a hundred on a page. It stopped at 500, and older files could only be found by name. On Telnet and SSH there is also **F** to find a file and **S** to sort.
- **The ANSI art gallery on Telnet and SSH shows every drawing.** With more than 18, numbers 19 to 24 were left out.
- **Videos, Music and the Registry on Telnet and SSH have a next page.** They showed the first page and no more.

**Forums**

- **An unfinished post is kept.** A new thread or a reply is saved while you write it in a browser, with its files. When you come back you can go on with it or delete it. *Unfinished posts*, on the Forums page, lists them all. If a thread is locked or removed in the meantime, your words are still there.

**Polls**

- **A poll can close by itself** at a day and time you choose. A vote that comes later is refused, also from a page that was left open.

**Mail**

- **Forward** is on the page of each letter, and on **F** in a terminal. Take off any file that should not go along. The desktop had it already.

**Chat**

- **A line shows where you left off,** and a button goes to the newest line when you have scrolled up. Between visits it needs *Show people what was said before they came in*, because without that Chat starts empty.

The database of the board changes with this version, so an older version cannot open it afterward. The backup that an update makes first can.

## 2.30.0

Find things from a terminal, go on where you left off, and see tomorrow's paper today.

**Search on Telnet and SSH**

- **It finds everything that Search in a browser finds.** What was in the newspaper, on homepages, in the Marketplace and in the Theater was left out, and it said "Nothing matches".
- **Every result has a number.** Type it to open that post, file, paper or page. When you leave it you are back at the list. Type other words to search again.

**Continue playing**

- **The main menu page shows the games you have going,** up to three, the ones that wait for you first. Only the desktop did.
- **On Telnet and SSH, + on the main menu lists them,** and a number goes on with one. A game that has no terminal side is marked, with its address.

**The Longline Daily**

- **See the next paper before it is printed,** at the Sysop's desk, as a member or as a guest sees it. It says what is held back and why, what waits for you to decide, and what is for a later day. Looking at it changes nothing.

**For people who write modules**

- Module api 5: `hits` says what search results look like in a terminal, `terminal` is told what to open, and `ui.open` opens another module. Modules written for older boards work as before.

## 2.29.7

The Longline Daily, with real stories in it, and numbers that are used only once.

**The Longline Daily**

- **A whole story goes across the front page,** in two columns when it is long, and the short ones stand below it. It was one narrow column with an empty space beside it.
- **News stories fill the page.** The first one has the headlines from the feeds beside it, and the others stand two by two below. They made one long column, and the other side was empty.
- **A headline from a feed is left out when a story in the paper came from that page.** They stood beside each other.
- **The weather says "High 54°F" or "Low 27°F".** It showed the highest of the day as if it was that warm now.

**For all of the board**

- **A number is never used twice.** When the newest file, video, song, drawing, poll, bounty, playlist, letter or comment was deleted, the next one got its number. An old link could lead to something else, and the paper told of a new file as yesterday's news. The first new ones after this update skip about a hundred numbers.

## 2.29.6

Fixes for the Calendar and The Longline Daily, from a report on 2.29.5.

**Calendar**

- **A long event does not hold up the reminder for the next one.** With a daily event of four hours and a reminder a day ahead, the one for tomorrow came only when today's was over. Notices by e-mail and on a phone had the same fault.
- **Times that you called off stay off.** After 200 of them, calling off one more brought back the oldest, also when it was still to come.
- **An event that pauses for more than a year is not taken for finished.** It opens at its next time, and you can be reminded of it.
- **A time with impossible seconds,** such as 11:30:99, is refused. This was only in what the co-sysop writes.

**The Longline Daily**

- **The number of news stories you want also holds when the co-sysop turns an article into news.** A story that is in the paper already can still be corrected.
- **A source that was taken away stays away** when the article waits for a later paper. It came back when the paper was printed.
- **An ad that the paper had no room for does not count** toward what a member can send in a day.
- **Long links from news feeds are whole.** They were cut at 300 letters and led nowhere. One of more than 2,000 letters is left out, and the news page says so. An address in an article or a source that is too long is refused, and not cut.
- **When you put part of a case first, and a newer part comes the same day, the newer one takes its place.** Both were in the paper. Old papers keep what they had.
- **The weather belongs to the place you chose,** also when another town has the same name. Until the new forecast came, the old town's could stay.

## 2.29.5

The Longline Daily, after a look at a real one.

- **The weather says what comes down:** rain, snow or both, by day and by night, in the words of the forecast. It always said "Rain or snow".
- **A long list says how many more there are.** "10 new songs" named six and stopped. The same goes for videos, drawings, files, threads, journals, houses and badges.
- **The drawing at the top shows on terminals only,** because the page has the paper's name in large letters right below it. Its line no longer runs into the frame. To have it in the browser too, choose that in the Console, under Screens. One that you drew yourself stays where it was.
- **"The board had 13 visits yesterday"** is what it says now. It said that the board took calls.
- **Headlines from outside make two columns** on a wide screen.
- **No large empty space beside the weather.** When the right side of the front page is longer, stories from further down move up beside it.
- **The two columns of a long story begin at the same height.**
- **News that comes in parts, such as a case in the Case Room, is in today's paper once,** with the newest part. Your own briefing still has it too.

**Longline Exchange**

- **The briefing says what you made or lost on the last day,** in words. It said "The last day brought -736.33".

## 2.29.4

Fixes for The Longline Daily and the Calendar, from a report on 2.29.3.

**The Longline Daily**

- **What waits for the next paper is not lost when printing fails.** A paper is kept whole or not at all, and what waited goes in once when it is printed again.
- **Taking out a story does not take its picture out of an older paper** that has the same one. A picture goes when the last paper with it goes. One that is in a paper for everybody also stays open to guests when it is used again for members only.
- **"In the next paper" is never today's.** Just after midnight, before anybody had opened the paper, it could be.
- **News by the co-sysop keeps to the number you want, also when it was written ahead.** What is over stays at the Sysop's desk, marked as held back, and goes in when there is room. News on a subject that you turned off since then waits too.
- **Correcting a headline keeps the drawing as it was sent in.** It brought in what was drawn on it since. To send the newer one, choose the drawing again.
- **What you sent shows each piece once** just after midnight.
- **Old papers lists each paper by the story that came first,** also when the sysop chose it.

**Calendar**

- **An event at the hour that comes twice,** when the clocks go back, is at the one it was put at. The first one of a weekly or daily event could move an hour.
- **An event that comes back at a time the clocks skip in spring,** such as 2:30 AM, is an hour later on that one day. It was an hour earlier. The co-sysop cannot put a new event at a time that does not exist.
- **The co-sysop's times with a time zone that does not exist,** such as +03:99, are refused.

## 2.29.3

- **Console: the headings of what waits for you stand in the middle between their lines.** On the Online page they stood right under the line above them.

## 2.29.2

- **The Longline Daily: all of your own drawings can go in the paper.** The list had only the ones you share in ANSI Art. One that only you can see is marked, and stays yours alone in ANSI Art. The paper prints it as it was when you chose it, so what you draw on it later does not show. To take it out of the paper, take back what it is in.

## 2.29.1

Fixes for The Longline Daily.

- **The weather at night has a moon**, and frost has a picture of its own. A clear or frosty night had a sun.
- **The chance of rain or snow says when.** The higher number of the day and the night stood beside the day, so a sunny day could seem to have a wet one.
- **The buttons and the Extra! line are as wide as the paper.** On a wide screen they reached past its edge.
- **A part with nothing in it takes one line.** Letters and small ads each took a whole band to say that there were none.
- **A long line of code no longer shows at the bottom of the window** when the mouse is over a picture.

## 2.29.0

**The Longline Daily is a real newspaper now.** The board still writes most of it. Now members write in it too, and it can have news from outside, the weather and comics.

- **Letters to the editor, articles, small ads and comics** from members. They press **Write for the paper**. You see everything first at the Sysop's desk, and print it today, in the next paper or on a day you choose, or turn it down and say why. You can answer a letter, and give a regular writer a column with a name. Members can take back what they wrote, also out of an old paper.
- **Pictures** with a caption, from a computer or from ANSI Art. A browser makes a photo smaller and leaves out what the camera wrote into it. A comic strip folds up on a phone, one panel under the other. Drawings from ANSI Art show on Telnet too.
- **News from outside, on the subjects you choose.** Under **News and weather** you turn subjects on and off, add your own, and say how many stories a paper takes, which words to leave out and which sites not to use. Politics, world news and most others begin turned off. Headlines come from feeds that you add: the headline, the source and a link, never the story. Members can leave subjects out of their own copy, if you let them.
- **News stories and comics by the co-sysop.** Claude can read the news when you ask it to, write a story in its own words with its sources under it, draw a picture for it, and draw a comic strip. The board refuses one on a subject that is off or without sources. You see the whole story and its picture before it is printed.
- **The weather** from the National Weather Service, for a town in the United States. It is off until you choose a place.
- **Put it first.** You choose what leads the front page, or let the paper choose. **Drafts** can wait at the desk until they are ready.
- **Extra!** prints a headline above today's paper and tells everybody online.
- **On Sundays** the paper is bigger, with the week in review and a member to meet, from what they say in the Registry.
- **Who leads in each game**, new listings from the Marketplace, tonight on Radio and in the Theater, what was in the paper a month or a year ago, and corrections.
- **Talk about this** under a story opens a thread about it in the forum you name.
- **Print it** prints the paper as a newspaper, without the menus.
- In a terminal the paper has all of this too, and members can write a letter there.

## 2.28.0

The co-sysop, Claude or another AI assistant, can reach more of the board. All that is new and changes something starts on **Ask me first**, under Modules, Co-sysop.

- **The Longline Daily.** It can read the paper, and write articles for today's issue or the next one. You see the whole article before it is printed. An article always says that the board's AI assistant wrote it, and has a part of the paper of its own, **From the co-sysop**. It can change or take out its own articles and nobody else's.
- **The calendar and polls.** It can put events up, change them, call them off, make polls and close them. It never sees what members keep on the calendar for themselves, nor written replies in a poll.
- **Comments and corrections.** It can read and write comments on songs and videos, and correct its own posts. Removing somebody else's comment needs your permission to remove things too.
- **Songs.** It can read the lyrics, and change the artist, the album and the lyrics as well as the title, description and tags. This comes under tidying up descriptions, so if you set that to *By itself*, it can do this by itself too.
- **Text files.** It can read what is in a text file, old ones from DOS included, so it can describe an upload by what it says.
- **A look around** in Radio, Theater, the Marketplace and homepages. It sees what any member sees, and changes nothing there. Its search finds things in them and in the paper too.
- **Fixed: one kind of notice stopped its list of what is waiting.** A notice without buttons, such as new music for the radio or a case to look at in the Case Room, made the list and the state of the board fail for it. The Console was never affected.
- **Fixed: some approvals counted as removals.** Approving a whole album, accepting a showing, letting a listing go up and leaving a report alone needed your permission to remove things. They need the one to approve things now. Blocking somebody from another board needs the one for people.

## 2.27.5

- **Music: paused stays paused, also when a song cannot be read.** After Pause and Next, a song whose file was missing made the player go on to the one after it and play that. Now it says that the song cannot be played, and waits. The same goes for a song that is removed while the music is paused, and for choosing another place in the song.

## 2.27.4

- **Music: a comment you are writing is kept wherever you go on the board.** It was kept when you chose another song from the list, and what you wrote after that was lost when you left the page another way. It is gone once you post it, delete it or sign out.
- **Music: Next and Previous leave the music paused** when it is paused. They began to play the next song.
- **A connection that was quiet for a moment is not closed any more just when it is used again.** With a proxy in front of the board, that could make a page or an upload fail now and then.

## 2.27.3

- **Music: choosing another song from the list beside the player only changes the song.** The list stays where it is, nothing else comes or goes, and what was playing goes on with the song you chose. If the music was paused, it stays paused. The same goes for Next, Previous, and when one song ends and the next begins.
- **The list is always there,** also before you press Play. It says what Play will go through. **More to hear** is gone, because it took the place of the list.
- **What you were writing stays.** While you write a comment, the page waits with the song you write about, and what you wrote is still there when you come back to it.

## 2.27.2

- **It is clear now what to write about a video or a song that you share.** The box in Longline Theater was easy to take for a question about who may watch. It has a label that fits what you chose: who gave permission, which license, or why it is in the public domain. An example stands below it. The same goes for Music and Longline Radio.
- **There is no such box for what you made yourself.**
- **For the public domain** you can leave it empty.

## 2.27.1

Fixes for Music, and for Videos where it had the same faults. **Look at your long videos:** `longline check` and the Console name the ones that may have lost their end.

- **A converted video or song is never cut short any more.** When it grew past the largest size allowed, the converter stopped there, and what came after was lost without a word. Now it is made again a little smaller so that all of it fits. If that would look or sound poor, it is not added, and the member is told why. A file whose end is missing already is refused as well.
- **Converted files keep to each member's share of space.** They could grow past it.
- **The song you open is the song that plays,** also from an album with more than 200 songs.
- **An album shows and plays all of its songs,** however many. Before, it stopped at 500.
- **A playlist is saved whole or not at all.** When one of its songs had just gone, half a playlist stayed behind. One that would be too long is refused instead of being shortened.
- **All playlists can be reached,** in Music and in Videos, and all albums of a member who has more than 60.
- **The player gives up** after three songs in a row that cannot be played, also with Repeat on. Pressing Play tries again.
- **Approve all** approves the whole album, and says how many songs that is. Songs that were added after you looked still wait.

## 2.27.0

- **Music, a new part of the board.** Members add songs to pages of their own, and everybody can listen, like, comment, follow and make playlists, as in Videos. It is in the menu under Videos.
- **Whole albums at once.** Choose several files, and the titles, artist, numbers and cover are read from them. An operator can approve an album with one button.
- **The music goes on while you look around,** in a bar at the bottom left. Starting the radio or a video pauses it, and starting a song stops the radio.
- **Lyrics** can follow the music, line by line. The terminal shows them too.
- **Private songs,** as with videos: tick **Private: only I can hear it.**
- Songs are in the search, on the front page, in the weekly letter, in The Longline Daily, in Achievements (a badge for a first song), in what members can download about themselves, and in what the co-sysop can list and tidy.

## 2.26.0

- **Private videos.** Tick **Private: only I can see it** when you add a video, or press **Make private** under one of your own. Nobody else sees it then, not even the operators. Press **Show it to everyone** when it is time.
- **A premiere for a private video.** Longline Theater lists your private videos when you plan a showing. Everybody sees the video while it is on the screen, and it is private again afterward. When a member plans one, the studio can look at the video before it accepts the premiere.
- **Longline Radio: the bar with the song is back where it was,** at the bottom left. On the desktop the menus now open on top of it.
- **The menus of the desktop end where the screen ends.** With large text a long menu went on below the screen, and its last entries, such as Leave the desktop, could not be reached.

## 2.25.0

Sixteen larger parts that used to be modules to add now come with the board, and a kit for people who write their own.

- **To read:** The Longline Daily, a newspaper that the board writes every night.
- **To do every day:** the Daily Puzzle Arcade, Achievements, and Tournaments.
- **To play:** Charter Space, Longline City, Longline Exchange, Rival Realms, the Case Room and Critter House.
- **To share:** Homepages, the Marketplace, Longline Radio, Longline Theater, and LongNet, which connects boards that agree to it.
- **For the sysop:** the Module Catalog. The developer kit is in the folder `devkit` of the download.

They are on to begin with. Turn off what you do not want in the Console, under Modules. `docs/SYSOP.md` lists them under The larger parts, and each has a page of its own in `docs/parts`.

**If you had added some of them,** the board's own take over the next time it starts, with everything they had saved: points, badges, music, showings and settings. The copies you added are put aside in the folder `modules`, under names that begin with `.replaced-`.

- **Longline Radio: the bar with the song no longer covers anything.** It lay on top of the Go menu on the desktop, and on the main menu beside the page. On the desktop it is in the bar at the bottom now, beside Notices, and elsewhere it has a row of its own under the page.
- **Longline Radio counts you as a listener at once.** It said "0 people listening" to somebody who had just begun to listen. The house band writes its tunes down when somebody first looks at the radio, and not while the board starts.
- **Case Room** is among the games you have going only when you have looked at the case.

## 2.24.11

- **Modules can use a microphone.** The board told every browser that its pages may never ask for one, so nobody could speak in a live program of Longline Radio. Now its own pages can ask, and the browser asks you before it turns the microphone on. Nothing in Longline itself uses it. The camera, your location and the rest stay closed.

## 2.24.10

- **Pages fit a phone again.** When something far along the menu had a number beside it, such as Console when the co-sysop asks something, a phone laid the page out up to three times as wide as its screen, and everything was tiny.
- **Adding a module no longer says that the board does not look at `news`.** It does, for the weekly letter, as docs/MODULES.md says. The same went for `scoreboards`.

## 2.24.9

- **A link to the software on the sign-in page.** It says "Runs on Longline BBS" beside House rules, Privacy and Contact, and opens www.longlinebbs.tech, so that people who like your board can get one of their own. To leave it out, change **Say on the sign-in page that the board runs on Longline BBS** in the Console, under Settings.
- **The desktop's Fullscreen button is in the middle,** with the same space on each side, between the name of the board and Sign off.
- **`longline update` makes one backup instead of two.** It made one itself and then the installer made the same one again, so "Saved" appeared twice. The installer still makes it before anything is touched, and installs nothing without it.

## 2.24.8

- **`longline demo` works again.** It stopped with an error in 2.24.2 to 2.24.7. Boards that were set up in the usual way were not affected.
- New pictures in the README.

## 2.24.7

Corrections to the installer, from a review of 2.24.6.

- **There is always a backup before an update.** `install.sh` left it out, without a word, when the `longline` command was missing or could not be run. The new version makes that backup now, whatever state the old one is in, and nothing is installed without it.
- **The way back is kept.** Running `install.sh` again with the same version, as to turn Telnet on or off, threw away the older version in `/opt/longline.before`. It stays until there is another version that works, and so does its backup.
- **A board that could not be restarted is no longer taken for a new one.** The installer looks at whether the restart worked, whether the service is running and which version answers.

## 2.24.6

Safer updates, from two reviews of 2.24.5.

- **An update that is cut short no longer leaves two versions mixed together.** The new version is put together beside the old one, looked through, and takes its place in one go. Until then nothing about the old one changes.
- The old version is kept in `/opt/longline.before`, so that you can go back. `docs/INSTALL.md` says how, under Going back. Running `install.sh` yourself makes a backup first, as `longline update` does.
- After an update the installer waits for the board to answer. If it does not, it says so, and how to go back.
- Options that do not go together, such as `--ssh` and `--no-ssh`, are refused before anything is touched.
- **An older version of Longline no longer works on a board that a newer one has used.** It leaves the board alone and says what to do.
- **Desktop: in a very short window with large letters,** the list of letters in Mail could shrink to nothing. It keeps room for a few lines now, and so does the list of friends, and the window scrolls.

## 2.24.5

- **Desktop: Fullscreen looks like a button,** the same as the one under the terminal, in the colors of each theme.

## 2.24.4

- **Desktop: names in the Chat window begin at the left.** There was an empty strip before short ones.
- **The drawing above the Calendar** is mended. The lower part of its letters was one place too far to the left.

## 2.24.3

- **Desktop: the folders of Mail are a list again.** In 2.24.2 they stood side by side in a window of ordinary size, and most of them were out of sight. The lists at the side of the Control Panel and of Design the desktop were wrong in the same way.

## 2.24.2

Corrections, from five reviews of 2.24.1. **If your board was first installed with 2.14.10 or newer, run `sudo longline check` after this:** it says whether backups work.

Backups

- **A new installation had no folder for its nightly backups,** so they failed. The installer makes it now, also when it upgrades. If a file is in the way, it stops and leaves the file alone.
- **A backup that failed could say that it worked.** It counts now only when it has been written, opened again and looked through. If not, the command fails, the Checkup shows why, and you get an e-mail.
- **A backup that failed could destroy the older one under the same name.** The older one stays until the new one is whole.
- **Two boards that share a folder no longer delete each other's backups,** or write over them when they have the same name.
- Only the board's own account can read a new backup. The Checkup also says when files and videos were last backed up, since the nightly backup leaves them out.
- An attachment or file that is missing from the disk, as after a backup without files was put back, says so instead of "Something went wrong".

Members and records

- **A file in the libraries costs credits when it is sent.** Looking at its details, asking for a part that is not there, and a file that is missing cost nothing and are not counted as downloads.
- **A poll keeps its questions and choices once somebody has voted.** Before, putting the choices in another order gave the votes to other choices.
- **The Wall** knows a note by its writer's account, so that a new name, or an old name taken by somebody else, no longer mixes them up. A sysop can take a note down. Notes from before this version have only a name, and stay until you take them down or newer ones push them off.
- `longline module add` no longer says that no board is running when one is and could not be reached.

Desktop

- With the largest letters in a small window, what a letter says about being saved no longer lies over its buttons, and all of them can be reached.
- Welcome scrolls as a whole when its window is short. The search in Mail and the month in the Calendar fit a narrow window.
- On a phone, all the folders of Mail and all the pages of the Control Panel show. Where such a row scrolls, an arrow says that there is more.
- The last choice above Videos, **Your channel**, is no longer cut off on a phone, on the desktop and on the ordinary pages.

## 2.24.1

Corrections, from a review of 2.24.0. There is nothing to set.

- **Mail: sending from an older window no longer throws away a newer draft.** When a letter was changed in another window or on another computer, Send stops and asks. If you send the older one, the newer one stays in Drafts with its files. The same letter cannot be sent twice from two windows without being asked. What is written while a letter is on its way out to the Internet is kept too. This is for ordinary Mail and for the desktop.
- **Calendar: an event more than 400 days ahead can have a reminder.** Before, it said that the event was over, and yet left it on the calendar. An event and its reminder are now saved together, or not at all.
- **Calendar: calling off every one, and calling off one, are kept apart.** An event that was called off altogether can be put back with one press, and dates that were called off by themselves stay off.
- **Calendar: changing an event from another time zone no longer moves it.** An event that repeats keeps the clock it was made by. When yours is another one, the page says so, and lets you choose. Dates that were called off stay off when only the words change, and you are asked before a new time brings them back.
- **Calendar: each date of an event that repeats has its own address.** Pressing next week's opens next week's, not the next one. Reminders by e-mail and on a phone go to the right date too.
- **Notes: typing in one window no longer undoes a color or a place chosen in another.**
- **Desktop: a wallpaper that takes long to load** no longer covers one that was chosen after it, and shows in every place that waits for it.

## 2.24.0

Themes for the desktop. There are eight now, beside Longline and High contrast.

- **Online 1996, Green Screen, Platinum, Neon Nights and Modern** are new. **Classic 95, Midnight and Amber Terminal** are finished. Each has its own wallpaper, windows, letters, pictures and sounds.
- The Control Panel shows each one with its wallpaper, a window in use and one behind it, before you choose. **Play a sample** lets you hear one. Nothing changes until **Apply**, and what you are writing stays as it is.
- **The wallpaper goes with the theme,** unless you chose another one. Somebody who has Midnight already keeps the wallpaper they had, and can choose **The theme's own**.
- **Sounds** can go with the theme, or stay Longline's own. People who already use Classic 95, Midnight or Amber hear the new ones until they change that. Sounds that are turned off stay off.
- With **Less movement** on, Neon Nights has no glow.
- Titles of windows that are not in use are easier to read in Longline.

## 2.23.0

Friends and messages on the desktop.

- **A message that cannot be sent is no longer lost.** It stays in the conversation with the reason, and with **Try again**, **Copy** and **Put in a letter**. It used to disappear if you had begun the next one. When the connection drops in the middle of sending, it says that the message may have arrived, and asks before sending it again. Nothing is sent again by itself.
- **Closing a message window keeps what you typed in it** until you sign off. Signing off or leaving the desktop with something unsent asks first.
- When somebody signs off, what you were writing to them can go into a letter with one press.
- **Reading back:** the list stays where you are when something new comes, and a button leads to the newest. A message counts as read when it has been in view.
- Each message shows its time, and a conversation that runs past midnight shows the date. Members who have saved their settings before keep the choice they had.
- **Notices** counts every unread message, so all the numbers on the desktop agree. Each notice can be cleared by itself, which leaves the messages unread, or marked as read.
- **Friends** has a box to find somebody. At the side of the screen it can be made wider or narrower, and folded away to a strip that shows how many are on.
- When the board starts again or your connection comes back, friends who were there all along are not announced as if they had just come.
- Away looks different from Available without its color.

## 2.22.0

- **Classic 95**, a new theme for the desktop: gray windows, navy titles and a plain teal background. A wallpaper that you chose stays as it is.
- The green theme that the desktop came with is now called **Longline**. It looks the same, it is still what everybody begins with, and nobody has to choose it again.
- On a phone with the largest text, the line at the bottom of Welcome is no longer squeezed.

## 2.21.0

The desktop, as your board's own.

- **Design the desktop.** The sysop can give it a name, a logo, a line for Welcome, a theme and wallpaper or a picture of their own, the shortcuts people begin with, and something to put in front, such as tonight's trivia. A small desktop beside it shows how it looks to a new member and to a guest before anything is saved. **Back to normal** undoes it all. Open it from the Console, under Modules, Desktop, or from Go on the desktop.
- **It never changes what a member chose.** New members and guests begin with the board's look. Members who were here before are asked once, in Welcome, whether they want it.
- **Seasons:** another look for some days of every year, which comes and goes by itself.
- **First steps** for new members, in Welcome: say hello, introduce yourself, choose a look. Each is ticked off when it is done, and it goes after a month or when they put it away.
- **The call** can be none, the classic one, or a modem of 2400, 14400, 33600 or 56000 baud, each with its own sound. Members choose for themselves in the Control Panel, under Signing on. The sysop can give it a telephone number, a picture, and a welcome text that prints at the speed of the modem. The wait is only for show. It comes once for each time somebody signs on, and no longer when the page is loaded again.
- **Signing off from the desktop** shows how long you were on, and how many letters, posts and lines in Chat you sent. It is counted in your browser, holds nothing you wrote, and is forgotten when you leave. It can be turned off.
- **Amber**, a new theme, and **Snow**, a new wallpaper.

## 2.20.0

The desktop on a phone, and windows that go where you want them.

- **A compact desktop for small screens.** One window fills the screen at a time. Home has your shortcuts, in your order and your theme, Open has the windows you have open, and Friends slides in from the side. A letter you are writing stays as it is while you look at something else. The phone's Back button goes back one step instead of leaving. The first time, a small screen asks whether you want it, and it can be changed under Go.
- **Layouts:** a set of windows, each in its place. Social, Reading and Gaming are there to start with. Save the windows you have open under a name, and open them again on any screen. A layout keeps places, never what is written in a window, and asks before it closes anything unfinished.
- **Left half and right half.** Drag a title to the left or right edge, or press the picture at the left of the title. The same menu keeps a window on top of the others.
- **Ctrl and `** go to the next window, with Shift to the one before.
- **Bring back every window**, and **Bring all into view**, under Windows.
- A window that comes back has the keyboard where it was.
- The desktop can open with the windows you had last time, or with a layout. See Signing on, in the Control Panel.
- **Close all** asks before it closes a window with something you have written and not sent.

## 2.19.0

A calendar for the board, and more to the desktop.

- **Calendar.** The sysop puts up trivia nights, game nights and anything else, once or repeating every day or every week, with a button that takes people straight there. Everybody sees the time by their own clock. Members can keep appointments of their own, which nobody else sees, the sysop included. It is on the ordinary pages, the desktop and the terminal, and guests can look at it. An event can be for one class or for the holders of a key.
- **Reminders**, from the moment something starts to a day before. Each comes once, also after connecting again. If you are away, it waits for you, or goes to your e-mail or phone if you asked for notices there. When an event is moved or called off, whoever asked to be reminded is told.
- **Welcome, on the desktop, has six parts:** what is new since your last visit, what is on today, games you have going (with "Your turn" first), friends who are on, word from the sysop, and news. Fold a part by its title. **Choose what shows here** hides parts and puts them in another order. New members get places to start.
- **Notepad and sticky notes, on the desktop.** They save themselves, and the board keeps them, so they are on every computer you use. Nobody else sees them in Longline. If the board cannot save, the note says so and keeps your words. If the same note was changed in two windows, you choose, or keep both.
- With bigger text, the Friends window no longer opens partly off the screen.
- For people who write modules: `playing(l)` says what a member has going, and the api is now 4.
- The copy of your data has your appointments, reminders, notes and drafts.

## 2.18.0

Mail, on the desktop and on the ordinary pages.

- **Drafts are kept on the board**, with their files, a moment after you stop typing. They are the same in every browser, and only the one who writes them can see them. Closing a letter or leaving the desktop asks nothing any more: it is in Drafts. When the board cannot save, the letter says so, with **Try again**. A letter that is not accepted stays in Drafts with its files, and sending it takes away only its own draft. Letters that a browser kept for an older version go to Drafts by themselves.
- **Trash.** Deleting a letter puts it there, with **Undo**, and **Put back** later. The trash is emptied of letters after 30 days. The sysop can choose another number under Modules, Mail, and 0 means no trash. It works in the terminal too, with T. Until a letter goes for good, it and its files still take up room.
- **Mail on the desktop has folders:** Inbox, Unread, Starred, Drafts, Sent and Trash, a pane to read in, and boxes to pick several letters at once. The arrow keys go from letter to letter, and Delete deletes.
- **Search** looks in the letters themselves, as well as names and subjects, in every folder but the trash.
- **Stars**, and **Mark as unread**.
- **Forward takes the files along.** It used to leave them behind without a word.
- The To box offers usernames on the desktop too, also after a comma.
- "Tell me when it is opened" tells once, even if the letter is marked as unread and opened again.
- The copy of your data has your drafts and what is in your trash.

## 2.17.0

Friends and messages on the desktop.

- **Friends can stay at a side** of the screen, left or right, and other windows share the room that is left. Friends can be put in groups of your own. Under each name is what they are doing, or why they are away. A menu beside each name has everything you can do.
- **Available, Away, Busy and Do not disturb**, at the top of Friends, with a few words if you like. Everybody sees it, on Telnet and SSH too, and it holds for all of a member's connections. While Do not disturb is on, nothing sounds, opens or shows in the corner, in the desktop and on the ordinary pages, and messages are counted for later. `/busy` joins `/away` and `/back` in Chat and in the terminal.
- **Unread messages are counted**, for each person and altogether. Message, on the toolbar, lists the conversations of this visit. A line shows where the new ones begin.
- **Mute** somebody and their messages are counted beside their name, and nothing else happens. They are not told.
- **Notices**, at the bottom right, keeps replies, mail, mentions and waiting messages until you have looked.
- **Tell me when they sign on**, for the friends you choose.
- Under Messages in the Control Panel: whether a message opens a window, whether it shows what it says before you open it, and whether each has its time.
- **Do not show what I am doing**, there and under Your account: other members see that you are online, and no more. Operators still see it. A quick message also gave away where its sender was when the sysop had turned that off for everybody. It does not now.
- A friend whose connection drops for a moment, or who opens the page again, no longer sounds as if they left and came back.
- Being away used to show only in Chat until something else changed. It shows everywhere at once.

## 2.16.0

The desktop can be made your own.

- **Control Panel**, on the desktop and under Go: themes (Classic, Midnight, High contrast, or Automatic, which follows the light or dark setting of the computer), three wallpapers, bigger text, less movement, loudness, a switch for each kind of sound, and what opens at the start. A look is tried in a small preview, and nothing changes until Apply. Everybody starts with Classic, as before.
- **Shortcuts:** pictures on the desktop that open a part of the board, one forum, one file library, a letter or a message to somebody. Drag them into order or into folders, rename them, or show them on the toolbar. The + in the title of a window puts that page on the desktop. Everything also works from the keyboard and by touch.
- **Keywords suggest** as you type: "ga" offers Games. When more than one place fits, nothing opens until you choose. `write`, `message` and `info` with a name, `forum` with a name, and `search` with words work too, and members can have keywords of their own.
- **Show desktop**, at the bottom, puts every window away and brings them back.
- What a member chooses is kept with the account, so it is the same in every browser, and goes when the account does. What a guest changes lasts until they leave. Where windows were, and opening the desktop at sign-in, are still kept in each browser.

## 2.15.0

- **Desktop comes with the board.** It shows the board in windows, like an online service of the 1990s, with a dial-up screen, friends, instant messages, keywords and fullscreen. It is in the main menu, and the sysop can turn it off under Modules. A board that added it as a module goes over to this one by itself, and keeps everybody's friends and the settings.
- A private message could reach the wrong member. Written to Mary, and beginning with "Ann", it went to Mary Ann if she was on. Desktop now says who is meant apart from the words. In Chat, choosing a name writes `/w Mary: `, and a colon after a name ends it, in the terminal too.
- These were wrong in the Desktop module, 1.0 to 1.2, and are right in the one that comes with the board: an unfinished letter could be lost without a question, and is now also kept in the browser until it is sent or thrown away; New mail could look empty when fifty newer letters had been read; a slow answer could show one folder's letters under another's name; and windows could be left out of reach on a smaller screen. What a member chooses for the desktop is no longer shared with others who use the same browser.

## 2.14.11

Seven faults that another AI model, GPT-6.3 Astra, found by reading the program. Each was confirmed, and has a test now.

- `longline restore` could put a backup in place while the board was running, if the board's control socket was missing. The board and `restore` now share a lock on the data folder, and `restore` changes nothing unless it has it. The system lets go of the lock when a program ends, even in a crash. Two boards can no longer run on one folder either.
- A new thread could look already read, if the newest thread before it had been removed. Post and thread numbers are no longer used twice.
- Internet mail that could not be sent kept hold of its files, so trying again failed. They are given back. When a mail server takes a whole letter and then says nothing, the board says that it may have arrived.
- Deleting your own copy of a letter you had sent to yourself also took it out of Sent. The two are separate now.
- New posts could be missed when 2,000 other threads were newer.
- After the last reply in a thread was removed, the thread went on showing its author and time. Threads that are wrong already are put right.
- A letter to an Internet address counted as two in the statistics.
- The project is on GitHub, at github.com/longlinebbs/longline, with pictures on its front page.
- `docs/INSTALL.md` says what SyncTERM needs to connect over SSH.

## 2.14.10

- Guests can come in over Telnet and SSH: type `GUEST` at the username prompt. They may do what guests in a browser may, and no more. Under Your account they can open an account and keep what they won. It follows the same setting, **People may log in as a guest**.

## 2.14.9

- When a browser or network blocks the live connection (a WebSocket), the board says so after signing in. Before, the page stayed on the sign-in screen, or blank, with no reason given.
- The board's name can be up to 40 characters, and cannot be empty. Before, a very long one filled the side of the page and covered the menu. One that is already too long is cut off after three lines there.

## 2.14.8

- A backup is named for the server's own date. Before, it used the date in UTC, so a backup made on a Chicago evening was named for the next day.

## 2.14.7

- At the end of an install or `longline update`, the installer names the board by its own web address, such as `https://longlinebbs.tech`, and the SSH and Telnet lines by its name. Before, without `--domain`, as when `longline update` runs it, it showed `http://localhost:8023` and the server's own hostname.

## 2.14.6

- Backups include door games kept in `/var/lib/longline/dos` (DOS) and `/var/lib/longline/doors` (Linux), with the players and scores they keep there, and a restore puts them back. The Checkup says when a door keeps its files somewhere backups leave out.
- `docs/INSTALL.md` says to give each board its own folder for backups somewhere else.

## 2.14.5

- Backups are named for the board, such as `longline-bbs-board-2026-12-21.tar.gz` for a board called Longline BBS, so backups of two boards are told apart. Old backups named `longline-board-…` are still counted when the oldest are cleared out.
- `longline backup` with nothing after it puts the backup in `/var/backups/longline`, where the installer keeps them.
- The installer gives the board's rclone settings back to the board's account. Running rclone with `sudo` on those settings can leave them owned by root, and then every backup to Google Drive failed with "permission denied". `docs/INSTALL.md` now fetches a backup back with the board's own account, so it does not happen.

## 2.14.4

- In the terminal, a submenu is left out of the menu when nothing in it is open to the member, as the browser already did. Before, with Information or every game turned off, Information, Games and Doors still showed, and opened onto nothing.
- `docs/INSTALL.md` says how to fetch a backup back from Google Drive or another server and restore it, and how to make the Google client ID that Google Drive now needs.

## 2.14.3

- The Welcome screen shows before sign-in, in the terminal and the browser, even when the Information module is turned off. Before, turning Information off hid it, while Console, Screens still showed it as in use.

## 2.14.2

- `docs/SYSOP.md` walks through Trade Wars 2002 as a DOS door, step by step, with the node settings that worked on a test board and what its messages mean.
- Saving a door with no command is refused, and so is a DOS door whose folder is not on the server. Before, such a door opened and closed again with nothing to say why.

## 2.14.1

- A DOS door that ends without a word to the member, which is how most say they are set up wrongly, now shows what it put on its own screen, such as "FOSSIL driver not found". The member sees it, and so does the Console's log. Before, the member saw only "Press a key".
- DOSBox-X is told not to ask which folder to work in, as some versions do, and gets a home folder of its own for each visit.
- The Doors page in the Console no longer says that no menu item opens it. Each door has its own item, under Doors.
- `docs/SYSOP.md` says how to set a DOS door up in a DOSBox-X window on your own computer, without sudo, which cannot open windows on a Chromebook.

## 2.14.0

- **Games and Doors are two menus.** Games keeps G. Doors is a menu of its own, under O. A board that had Games and doors gets the new menu the first time it starts, with its doors moved into it.
- **A door is on the menu by itself.** Add one under Modules, Doors, turn it on, and it appears under Doors, in the terminal and in the browser. Turned off, it is hidden; deleted, it leaves the menu. One you move stays where you put it.
- **DOS doors.** Choose DOS as the kind of program, and the board runs each visit in DOSBox-X, with no window. The door's COM1 is a cable to the board, and its drop files are on drive D:, naming COM1. Install it with `sudo apt install dosbox-x`; the Checkup says if a DOS door is on without it. A new setting under Modules, Doors sets their speed. `docs/SYSOP.md` walks through setting one up, FOSSIL drivers included.
- **Scores from doors.** Give a door the file it writes its scores in, and the board reads it: a line that names a member and has a number counts. The door can then have a bounty, like any other game.
- The Command of a door can have several lines.
- For module writers: `scoreboards()` lets one module offer several games for bounties. See `docs/MODULES.md`.

## 2.13.0

Safer to run, and livelier when it is quiet.

- **Backups somewhere else.** `sudo longline offsite user@host:/folder` sends every backup, the nightly one included, to another server over SSH, with a key the board makes for itself. `sudo longline offsite remote:folder` sends them to Google Drive, Dropbox, S3 or anything else rclone reaches. It tests with a small file first. The Checkup says when the last one arrived, or why it did not. See `docs/INSTALL.md`, Backups.
- **`longline restore FILE`** puts a backup back. It stops the board, puts the backup in place and starts it again, and keeps the board as it was in a folder beside it. It refuses a file that is not a Longline backup, and one from a newer version.
- **`longline update`** installs the newest version from www.longlinebbs.tech, after checking its SHA-256 and backing up the database. `--check` only says whether there is one.
- **Alerts for the sysop.** The board e-mails the sysop, and their phone if notices are on, when it stopped unexpectedly, a backup failed or is old, the disk is nearly full, the Checkup finds something to fix, or the server has used 80% or 95% of its monthly data allowance. Each comes once a day at most. New settings: **E-mail the sysop when something is wrong** and **Monthly data allowance of this server, in GB**. The Traffic tab shows the data used this month.
- **Bounties for every game.** Any game that keeps a score can have a bounty: the casino counts chips, Drop Four wins, Undertow experience, and Far Ports what a captain is worth, as well as Trivia, Ashreach and Candlemark.
- **Something to do alone.** Drop Four has a computer player, at Easy, Medium or Hard. Its games change no rating. Trivia has a question of the day on the main menu page, the same for everybody, answered once, with a count of days in a row.
- **@mentions and a weekly letter.** `@Name` in a forum post or in chat calls that member in: the name stands out, and they hear of it on the board, on their phone, or by e-mail if they are away. Members can ask for a weekly letter of what is new: busy threads, files, videos, polls and bounties, on Monday mornings.
- **The co-sysop** reads standing notes you write for it under Modules, Co-sysop, each time it connects. It can list videos and tidy their titles, descriptions and tags, as it does for files.
- For module writers: any module with `scores()` can be chosen for a bounty, and a new `news(user, since)` puts a module in the weekly letter. See `docs/MODULES.md`.
- The `longline` command runs `update`, `restore` and `offsite` as root when you use sudo, because they install, stop the board or hand files over. The nightly backup service may use the network now, to send its copy.

## 2.12.8

- `docs/SYSOP.md` says how to leave a door, and how to end Star Trek. It said `help` lists the commands, but in Star Trek `?` does, and `help` calls a starbase.

## 2.12.7

- `docs/SYSOP.md` walks through adding a door, with the classic Star Trek game as the example, and how to play it.
- In the Console, the Short name column of doors and information pages shows the short name. It showed the title, which is not what a menu item needs.

## 2.12.6

- `docs/INSTALL.md` says how to stop and start the board, keep it stopped, and remove it completely for a fresh start.

## 2.12.5

- `longline check`, which the installer runs at the end, said "Co-sysop: Cannot read properties of undefined" and counted it as something to fix, while the co-sysop was connected. The board itself was fine.

## 2.12.4

- Libraries are called **File libraries** in the browser too, as in the terminal: on the menu, in the Console and on their pages. A menu item you renamed yourself keeps its name.
- The LIMITED class is "Out of credits, or on a short leash". It said "lead". A description you wrote yourself is left alone.
- The drawing tool's **Type** is called **Text**. T still chooses it.

## 2.12.3

- The co-sysop's page says where Claude keeps custom connectors now: open Plugins, press Add, and choose Add custom connector.
- When the board already has a sysop, the installer says who it is, and how to set a new password if you have forgotten it. Before, it said nothing, and did not ask for one.

## 2.12.2

- **A port another program already has no longer stops the board.** If SSH, Telnet or incoming mail cannot have its port, the board runs without it, and the Checkup says which port and what to do. Before, it stopped and was started again every two seconds, for good. On a Chromebook, ChromeOS already uses port 2222.
- **The installer moves a port that another program has** to the next free one, and says so. On a Chromebook, SSH comes on at 2223.
- If the board's web port is taken, it waits 30 seconds for it, then stops and stays stopped, with a message in `journalctl -u longline` that says why.

## 2.12.1

- **The co-sysop can talk in chat.** It has to come into a public channel to read it, and everybody there sees it in the list, marked as an AI. It hears what is said from then on, never whispers or channels that members opened, and it leaves after ten quiet minutes. A new setting says whether it may talk by itself, asks before each line, or stays out of chat.
- **It can play Drop Four and Far Ports**, by the same rules as everybody. It is in no ranking and wins no prizes, and a game of Drop Four against it changes nobody's rating. Far Ports has to be 1.3.2 or newer. A setting turns playing off.
- For people who write modules: `api.assistant()` says which account belongs to the AI assistant. The module api is now number 3.

## 2.12.0

- **Co-sysop**, a new module: Claude, or another AI assistant, can help you run the board. You talk to it in Claude; it works here under a username of its own. It starts turned off. Turn it on under Modules, Co-sysop, and follow the steps on its page. `docs/SYSOP.md` says what it can and cannot do.
- For each of eight kinds of work you choose: it asks you first, it does it by itself, or it may not at all. Everything starts as "Ask me first". What it asks is on the Console's Online tab and on its own page, and most of what it does can be put back.
- It is never shown passwords, private mail between members, or anybody's e-mail or network address. It cannot change its own permissions, or anything about keys, classes, doors or e-mail, and it cannot act against you or an operator.
- While it is connected, the privacy page tells members so.
- A `.well-known` address the board does not have now answers "Not found" rather than the front page.

## 2.11.7

- A setting under Modules, Videos: **Let members add videos**. It is on, as it has been. When it is off, only operators can add them, and videos that are already there stay.
- **File descriptions are shown in full over Telnet and SSH**, under each file's name. They were cut off after 32 letters. So are the descriptions of libraries and forums.
- Other lists in the terminal use the width of the window, and a title that still does not fit ends in dots.
- The Checkup says what time the server's clock shows, and in which time zone. Dates in the terminal follow that clock. `docs/SYSOP.md` says how to change it.

## 2.11.6

- The log says which version of a module was replaced: "Module Far Ports 1.3 replaced Far Ports 1.2".
- A module's own button under its settings, in the Console, works whether the module gives the name of its call in full or not. It stands apart from Save settings, and the box it opens ends with OK, not Send.
- `longline module check` finds a button that calls nothing. `docs/MODULES.md` says how to write one.

## 2.11.5

- **Search engines can read the front page.** They were let in, but not to the files that draw the page, so they saw a blank one. The page now also says what the board is in its own words: its name and the line under it, from the Console's Settings. Everything members write stays out of search engines, as before.
- A link to the board shared in a chat or on another site shows the board's name, its line and its picture.
- Somebody whose browser has JavaScript turned off sees what the board is, as well as that it needs JavaScript.

## 2.11.4

- **Block**, on the Console's Online tab, blocks the whole connection of somebody with an IPv6 address, such as 2001:db8:1:2::/64. It used to block the one address, and devices change the second half of those every day or so, so the block wore off by itself. Addresses like 203.0.113.7 are blocked as before.

## 2.11.3

- `longline module remove --forget` says "This cannot be undone", as the rest of the board does.

## 2.11.2

- **One account to an e-mail address, unless the sysop says otherwise.** Let several accounts use the same e-mail address, under Modules, E-mail and notices, is now off to begin with. That includes boards where nobody has saved that setting. Accounts that share an address already keep it.
- `longline module remove` explains first and then asks a short question, so the answer no longer lands at the far side of the window.

## 2.11.1

- **No more flashes between games.** Going from Trivia, the casino, Candlemark or Ashreach to another page showed the old game for a moment with its styling gone: a large black half circle, from Trivia's dial. Opening one could flash in the same way. The styling now stays until the next page is in place, and is there before a game opens.
- For people who write modules: `style: 'client.css'` in `index.js` does this for yours. It makes the module api number 2. Modules written for number 1 work as before.

## 2.11.0

- **Modules come and go while the board runs.** `longline module add` puts a new module, or a newer version of one, on the running board at once, and `longline module remove` takes one off. Nobody is disconnected, and no restart is needed. Anybody who has the module open goes back to the menu, or sees its page load again. If the new version does not work, the old one stays.
- A change to one module no longer reloads the page of somebody who is somewhere else on the board, which could lose what they were typing.

## 2.10.3

- **Console, Modules, Information** lists the board's drawings among the other pages: the main menu, the submenus and every part of the board. **Change** opens the same box for all of them, with the title, the kind, the text, the drawing tool and the key to read. The list of their own that came with 2.10.2 is gone.
- The page shown when a part of the board opens can be written as text as well as drawn, and can be kept for those who hold a key.

## 2.10.2

- Console, Modules, Information listed every ANSI screen on the board, under the pages.

## 2.10.1

- The drawing in chat says how many people are in chat, not how many are online. Any drawing can, with the new variable `{in_chat}`.

## 2.10.0

- **Console, Members, Change** shows the member's e-mail address, and whether they have confirmed it, and where they are from. The sysop can change where they are from; the address is for the member to change. The search box above the list finds members by e-mail address too.
- The privacy page and Your account say that the sysop can see the address. They said that nobody else could.
- **Add a member** in the Console answered "Give it a name", although it had added them. It works now.
- The box for a new password says why the current one cannot be shown.

## 2.9.9

- A setting under Modules, E-mail and notices: **Let several accounts use the same e-mail address**. It is on, as it has been. When it is off, an address that one account has confirmed cannot be used for another, and whoever tries is told so at once.

## 2.9.8

- **The Console's Log says what became of each letter with a code or a password link**: handed to the mail service, with what the service answered, or not sent, and why. Addresses are shortened there.
- Whoever waits for a code is told, on the page and in the terminal, when it has been sent, and when it could not be.
- Four codes a day may go to one address, so that nobody can fill a stranger's inbox. After that, the board opened accounts without sending a code and without a word. It now says so. An address that somebody on the board has confirmed may get twenty a day.

## 2.9.7

- The checkup, the log and the privacy page speak of logging in as a guest, as the button does. They still said "look around as a guest".

## 2.9.6

- The letter with a 6-digit code says what the code is for: to confirm the e-mail address on the member's account. So do the places on the board that ask for it.

## 2.9.5

- **Uploading a file** to a library, a letter or a post shows its name and size on one line, with a bar, the percentage and the time left under them. The name used to be squeezed into a column one letter wide.
- The bar stays, full, when the file has uploaded, so the box no longer jumps. A press outside the box for adding to a library does not close it.
- Press **Add to library** before the file has uploaded, and its progress stays on the library's page until it is in. You can go elsewhere on the board meanwhile, and are told when it is done.
- The × beside a file, and Cancel, stop an upload that is still going.

## 2.9.4

- Opening an account over Telnet, SSH or the terminal asks for an e-mail address, as the web page does. It can be left blank. Whoever gives one is asked for the 6-digit code that was sent to it, or can press Enter and confirm it later under Your account. The question is only asked when the board can send e-mail.

## 2.9.3

- Drawings at the top of a page keep up while it is open. The one in chat could go on saying how many people were online when you opened it.
- A very long word, such as a web address, starts beside the name of whoever said it instead of on a row of its own, in the browser and in the terminal.

## 2.9.2

- In the terminal's chat, what you say no longer has a blank line above it. Pressing Enter on an empty line leaves nothing behind, and a message long enough to fill several rows is shown once instead of leaving part of what you typed. The same goes when somebody speaks while you are typing one.

## 2.9.1

- **Chat starts empty.** Someone who opens a channel sees only what is said while they are there, not what was left from earlier visits. Opening the page again, or losing the connection for a moment, keeps the conversation. What was said is erased from the board within about two hours of everyone leaving. To show earlier messages as before, tick **Show people what was said before they came in**, under Modules, Chat.
- The privacy page says how long chat is kept, according to that setting.
- The Console's Online tab could say somebody had been on for -1 minutes, when their computer's clock was a little behind the server's.

## 2.9.0

- **Tools for making modules.** `longline module new` makes a small working module to start from. `longline module try` runs it on a practice board, and again each time you save a change, with your real board left alone. `longline module check` finds mistakes and says which line they are on.
- **Adding and removing modules.** `longline module add` takes a folder, a `.tar.gz`, a `.zip` or a `.js` file, checks it, puts it on the board and offers to restart. A module that fails the check is not added. `longline module remove` takes one off, and `--forget` deletes what it saved as well.
- **The module api has a number**, now 1. A module can say which one it was made for, and the Console, the checkup and the log warn when the board does not suit it. Modules without a number work as before.
- The Console and the log give the file and line when a module stops with an error as it loads.
- The module guide starts with these commands, and says which parts of the api are promised to stay.

## 2.8.2

- The bar at the top of a guest's pages now says "You are logged in as Guest" and the number.

## 2.8.1

- Opening an account over Telnet, SSH or the terminal says at once when a username is taken, and asks for another. It used to say so only after the password, the questions and the rules. A password that is too short, or that does not match the second time, is asked for again straight away too.
- The guest button on the sign-in page now reads **Login as guest**.
- The download is called `longline-<version>.tar.gz`.

## 2.8.0

- **Screens.** The terminal's main menu, each submenu and every module open with a drawing. The board comes with one for each, and the sysop changes them under Console, Screens: draw one, import a .ANS file, choose where it shows, or put the original back. Drawings for modules also stand at the top of their page in the browser; the main menu's is for terminals only.
- **Variables.** The drawing tool has a Variable tool that lists everything a drawing can fill in, such as the visitor's name, their unread mail, who is online and the date, with what each says right now. Each keeps the places you give it, so nothing beside it moves. Pages take the same variables, with a button to pick one.
- Filling an area with the drawing tool keeps the words in it, and colours the paper behind them.
- A drawing can be put on any screen from the gallery, with Use it on the board.

## 2.7.1

- Restarting the board no longer writes a false error about an e-mail link to the log.

## 2.7.0

- **ANSI art.** A drawing tool in the browser, for members and for the sysop's own pages: draw with squares, letters or colours, type, fill, copy, flip, make big block letters, undo. It opens and saves .ANS files. Members share drawings in a gallery that terminal users can look through as well. **ANSI art** is added to the menu.
- **Video channels.** Everyone who adds videos has a channel with a title, a picture and a description. Following one brings news of its new videos, on phones and by e-mail too.
- **Playlists**, for everyone or only for yourself, that play through by themselves.
- **Subtitles** in any number of languages, from .SRT and .VTT files, typed in by hand, or taken from inside the uploaded file. Everything that is said can also be read beside the video.
- **Security:** over Telnet to a program that uses the old DOS letters, and to no other, a member could hide screen commands in a post by way of the letter ←. They could have scrambled another caller's screen. Those letters are now sent as plain likenesses.
- The terminal in the browser shows ►, ◄, ∟ and ⌂, which used to appear as question marks.

## 2.6.1

- Signing in as another member in a second tab no longer leaves the first tab looking signed in as before. Uploads from it failed with "That file did not finish uploading", and downloads were made in the other member's name. The first tab now stops and says who the browser is signed in as.

## 2.6.0

- **Forgot your password?** A member can have a link sent to them and choose a new password without the sysop. It needs a mail service, such as Gmail, filled in under Modules, E-mail and notices, and it helps members who have added their address and confirmed it with a code. Giving an address is optional.
- **Notices.** Under Your account, a member can let a phone or computer tell them about replies and mail while the board is closed. Members with an e-mail address also get one letter when somebody writes while they are away, and no more until they have visited again.
- **Follow** a thread to hear about replies, or stop hearing about one you have written in.
- **SSH.** The same screens as Telnet, with encryption, at port 2222. On for a new board. For one you already have, run `install.sh --ssh` once.
- **.ANS files.** The page editor in the Console reads them, and shows how any ANSI page will look before you save.
- A member whose password is changed is told by e-mail, if they have given an address. So is the old address when a new one takes its place.
- The board can be added to a phone's home screen under its own name.
- The privacy note that comes with the board mentions e-mail and notices. If you have rewritten yours, read it again.
- Over Telnet, an ANSI line exactly as wide as the screen no longer leaves an empty line after it.

## 2.5.1

- The welcome screen of a new board greets people by the board's name.
- Over Telnet, and in the browser's terminal, a colour in an ANSI page lasts until the next one, as it does on the sign-in page. It used to end with the line, which turned parts of the welcome screen white.

## 2.5.0

- **Telnet is on for a new board**, at port 2323, wherever the board's pages can be reached. It has no encryption. `install.sh --no-telnet` leaves it off. An upgrade does not change a board that has it off; `install.sh --telnet` turns it on.
- With Docker, the new `compose.yaml` publishes port 2323. Remove that line to keep it closed.
- The bulletin says how to connect over Telnet while it is on, and leaves it out while it is off. `{telnet}` does the same on any page.
- Telnet answers IPv6 as well as IPv4.
- Two boards on one machine no longer clash over the Telnet port, unless you asked for that port.

## 2.4.0

- **Guests.** One click on the sign-in page lets people look around with no name or password: read the forums, watch videos and play the games. Guests cannot post, chat, vote, upload or download. They can open an account at any point and keep what they have won. It is on where anyone may join straight away, and off everywhere else. The setting is under Settings.
- **Bounties.** A new module: the sysop names a game (Trivia, Ashreach or Candlemark), a prize and a last day, and whoever earns the most by then is paid automatically. Bounties show on the main menu page.
- **First posts.** Checkup notices when the forums are nearly empty and offers first threads and a poll, ready to change and post under the sysop's own name.
- Undertow now needs the CHAT key for SAY and SHOUT, as the other games do, and founding a gang in Ashreach needs it too.

## 2.3.17

- The Console no longer offers to delete the account you are signed in with. The board refused anyway, except for a request written by hand, and now refuses that too.

## 2.3.16

- Selecting text in a pop-up and letting go of the mouse outside it no longer closes it. A click outside does not close one you have typed in either, so nothing is lost by accident.
- The page editor is wider, and long lines of text wrap.

## 2.3.15

- Contact on the sign-in page shows the e-mail address, with a button to copy it. Some mail programs open without filling it in.

## 2.3.14

- The setting "How to reach you" is now "Your contact e-mail or web address", and sits near the top of Settings.
- Checkup names the setting it means, and links to it.

## 2.3.13

- The sign-in page and the top of the menu say how many people are online, in words. The eight squares and the panel of names are gone. Names are under Who is online.
- Somebody signed in from two windows counts as one person.

## 2.3.12

- The Log in the Console keeps itself up to date while it is open. It used to show only what had happened before you opened it.
- The Log also records sign-outs, uploads, new videos and comments, forum posts and reports. The Privacy page says so.

## 2.3.11

- Clearer wording in `CREDITS.md`.

## 2.3.10

- `CREDITS.md` tells how Longline BBS was made, what it was modelled on, and who to thank.

## 2.3.9

- The front page says "Nobody is online right now".

## 2.3.8

- Sound effects in the games start on. Anyone who has turned them off keeps them off.

## 2.3.7

- Pressing Enter in a pop-up box now does what the main button says. It used to act like Cancel, so turning on two-step sign-in, sending a quick message and changing things in the Console could seem to do nothing.
- Two-step sign-in shows a QR code to scan, and keeps the window open if a code is mistyped. New keys have the usual 32 letters.
- The board says it has started only once it is really taking connections, and no longer says so when the port is already in use.

## 2.3.6

- If the sysop is made with `longline setup` while the board runs, the sign-in page shows at once. It used to go on asking for the setup code until a restart.
- Running `install.sh` again after stopping at the sysop question asks it again.
- The password question says that nothing shows as you type, and Ctrl+C there stops cleanly.

## 2.3.5

- Any password of at least 8 characters is accepted. The board no longer judges how easy it is to guess.

## 2.3.4

- Wherever a password is made, it is typed twice and the two must match: setting up, joining, changing your own, setting a member's in the Console, and `longline setup` and `passwd`.

## 2.3.3

- Choosing a password: the message says what is wrong with it, goes away when you type again, and no longer turns down good ones that use few letters. In a terminal, `longline setup` asks again instead of stopping.

## 2.3.2

- The bulletin on boards made before 2.2 no longer tells people to use Telnet, which is off unless the sysop turns it on. Three other messages that assumed it was on are mended too.

## 2.3.1

- A new board is called Longline BBS until you name it, and the sample board is Longline BBS Demo.

## 2.3.0

- Plainer wording. The telephone words are gone: Sign out instead of Hang up, members instead of callers, username instead of handle, online instead of on line. Nothing works differently, and the keys in the menu are the same. Menu items and pages you have reworded yourself are left alone.

## 2.2.1

- The sample board is called Longline Demo, and says on its sign-in page that its members are made up.

## 2.2.0

A version made to be put on a public server and passed on to others.

**Please read before upgrading**

- **Telnet is off** unless you turn it on. Boards installed as a service keep the setting in `/etc/longline.conf`.
- **The board answers only its own machine** unless told otherwise. If you start it by hand and other people use it, add `--http 0.0.0.0:8023`, or better, put HTTPS in front.
- **Smaller limits**, for boards that never changed them: attachments 25 MB, library files 250 MB, videos 512 MB each and 2 GB for each member, other files 1 GB for each member. Files already there stay. The limits are in the Console.
- The log is kept for 90 days, not 180.

**New**

- `sudo ./install.sh --domain bbs.example.org` sets up the service, HTTPS and nightly backups in one go. `--uninstall` takes the program off again and leaves the board.
- `longline check`, and Checkup in the Console, say whether the board is ready for strangers.
- House rules and a privacy note that people can read before they join, and a contact link.
- A question for new members, which also works as an invitation code.
- Report a person or a piece of mail. Operators can suspend. The sysop can block addresses, and delete a spammer together with everything they posted.
- Members can download what the board keeps about them, and close their account.
- Files stop being taken before the disk is full.

**Mended**

- If the newest account was deleted, the next person to join could inherit its posts, chips and characters.
- Usernames that look like another member's, or like an operator's, are refused. So are the passwords everybody guesses first.
- Guessing one member's password from many addresses at once is now slowed. A whole IPv6 network counts as one address.
- People on someone's ignore list could still send them mail.

## 2.1

- Ashreach, a large MUD in pictures and text.
- The names of the people who are on, in one panel under the board's name.
- Teleconference is now Chat, and Dice is now Craps.

## 2.0

- Everything except the Console is a module with its own settings.

## 1.x

- The board, the casino, the video library, trivia, Candlemark, and the fullscreen terminal.
