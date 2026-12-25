// The rules and the privacy note a new board starts with. The sysop edits both in the Console, under Modules, Information.
// {board_name}, {contact}, {log_days}, {chat_kept} and {telnet} are filled in when the page is shown.
export const RULES = `Be decent to each other.

Do not post what is not yours to share, anything illegal, or anyone's private details.

Do not advertise, flood or try to break things.

Keep one account, and keep its password to yourself.

You must be old enough to use a service like this where you live. In many places that is 13 or 16.

Press Report beside a name, a post or a video when something is wrong. The sysop settles arguments, and may remove posts or close accounts.`;

export const EMAIL_NOTE = `Your e-mail address, if you give one. It is there so you can choose a new password, and so the board can tell you when somebody writes to you while you are away. The sysop can see it, and other members cannot. Letters go through the mail service this board uses. If you turn on notices on a phone or computer, the maker of its browser passes them on, sealed so that it cannot read them.`;

export const PRIVACY = `This page says what {board_name} keeps about you, and for how long. It is the same software for everyone, and it sends nothing to anybody else, apart from the e-mail and notices you ask for.

Your account. Your username, your password as a scrambled code that cannot be turned back, what you choose to write in the registry, your settings, and when you have visited.

Your network address. It is kept with each sign-in for up to 30 days, and in the log for {log_days}. It helps the sysop stop abuse. Other members cannot see it. The same log notes what people add to the board, such as files, videos, music and posts. It also notes which other boards somebody visits from here, and never what they do there. The sysop can ask to see your screen to help you. That happens only if you say yes.

${EMAIL_NOTE}

What you post. Forum posts, files, videos, music, drawings you share, comments and chat are there for other members to read. {chat_kept} Whispers are never saved.

Private mail. Only you and the people you write to are shown it. It is not encrypted against the person who runs the machine. It goes when everyone on it has deleted it.

Games. Your characters, chips and scores.

Guests. Somebody who logs in as a guest gets a made-up name. It is forgotten, with any games they played, when they sign out or a day after they leave.

Cookies. One, to keep you signed in. There is no advertising and no tracking, and nothing is loaded from other sites.

Backups. Copies of the board may hold old information for a while after it is deleted here.

Leaving. Under Your account you can download what the board keeps about you, or close your account. Closing it deletes your mail, registry entry, videos, music, drawings, chat messages and games. Forum posts and library files stay, without your name, unless you remove them first.

Questions: {contact}`;
