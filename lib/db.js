// SQLite storage. One file, WAL mode, prepared statements cached.
import { DatabaseSync } from 'node:sqlite';
import { chmodSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { EMAIL_NOTE, PRIVACY } from './texts.js';

let db;
export let dataDir = '';
const cache = new Map();

// A board that a newer version has worked on is left as it is. This one does not know what was added, and could spoil it.
function refuseNewer(file) {
  if (!existsSync(file)) return; const d = new DatabaseSync(file); let v; try { d.exec('PRAGMA busy_timeout=4000'); v = d.prepare('PRAGMA user_version').get().user_version; } finally { d.close(); }
  if (v > MIGRATIONS.length) throw Object.assign(new Error(`This board was last used with a newer version of Longline BBS, so this version leaves it alone. Install the newer version again: sudo longline update. Or put back a backup from before the update: longline restore FILE`), { newer: true });
}
export function open(dir) {
  dataDir = path.resolve(dir);
  mkdirSync(path.join(dataDir, 'files'), { recursive: true, mode: 0o750 });
  mkdirSync(path.join(dataDir, 'tmp'), { recursive: true, mode: 0o750 });
  const file = path.join(dataDir, 'board.db'); refuseNewer(file);
  db = new DatabaseSync(file);
  try { chmodSync(file, 0o640); } catch { /* not the owner */ }
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000;');
  migrate();
}
// As it is, whatever version it belongs to: nothing is brought up to date. For a copy of it before an update, or before going back.
export function openAsIs(dir) { dataDir = path.resolve(dir); mkdirSync(path.join(dataDir, 'tmp'), { recursive: true, mode: 0o750 }); db = new DatabaseSync(path.join(dataDir, 'board.db')); db.exec('PRAGMA busy_timeout=4000'); }
export function close() { cache.clear(); db?.close(); db = null; }
export const exec = sql => db.exec(sql);
const q = sql => { let s = cache.get(sql); if (!s) cache.set(sql, s = db.prepare(sql)); return s; };
export const all = (sql, ...p) => q(sql).all(...p);
export const get = (sql, ...p) => q(sql).get(...p);
export const run = (sql, ...p) => q(sql).run(...p);
// The number for a new row in one of these tables: one that nothing has had before, also not something that is gone. SQLite by itself gives the number of the last row again once that row is deleted, and then an old link, or yesterday's newspaper, would lead to something else.
const ONCE = new Set(['files', 'videos', 'songs', 'art', 'polls', 'bounties', 'mail', 'playlists', 'song_lists', 'video_comments', 'song_comments']);
export const numbered = t => ONCE.has(t), fresh = t => Number(get(`SELECT MAX(COALESCE((SELECT MAX(id) FROM ${t}),0), COALESCE((SELECT id FROM tops WHERE name=?),0))+1 n`, t).n);
let depth = 0;
export function tx(fn) {
  if (depth) return fn();
  db.exec('BEGIN IMMEDIATE'); depth = 1;
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
  finally { depth = 0; }
}

// Each entry runs once, in order. Append new ones; never edit an old one.
const MIGRATIONS = [`
CREATE TABLE config(k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE classes(name TEXT PRIMARY KEY COLLATE NOCASE, descr TEXT DEFAULT '', keys TEXT DEFAULT '', rate INTEGER DEFAULT 0,
  daily_min INTEGER DEFAULT 0, fallback TEXT DEFAULT '');
CREATE TABLE users(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, pass TEXT NOT NULL, class TEXT NOT NULL,
  class_until INTEGER DEFAULT 0, keys TEXT DEFAULT '', credits INTEGER DEFAULT 0, status TEXT DEFAULT 'active',
  created INTEGER, last_call INTEGER DEFAULT 0, calls INTEGER DEFAULT 0, minutes INTEGER DEFAULT 0, day TEXT DEFAULT '', day_min INTEGER DEFAULT 0,
  profile TEXT DEFAULT '{}', settings TEXT DEFAULT '{}', totp TEXT DEFAULT '', bulletin_seen INTEGER DEFAULT 0);
CREATE TABLE sessions(hash TEXT PRIMARY KEY, uid INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, created INTEGER, expires INTEGER, ip TEXT, ua TEXT);
CREATE TABLE channels(id INTEGER PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE, topic TEXT DEFAULT '', lock TEXT DEFAULT '', mod_lock TEXT DEFAULT '', sort INTEGER DEFAULT 0);
CREATE TABLE chatlog(id INTEGER PRIMARY KEY, ch TEXT, kind TEXT, uid INTEGER, who TEXT, text TEXT, at INTEGER);
CREATE INDEX chatlog_ch ON chatlog(ch COLLATE NOCASE, id);
CREATE TABLE mail(id INTEGER PRIMARY KEY, batch TEXT, from_id INTEGER, from_name TEXT, to_id INTEGER, to_name TEXT, subject TEXT, body TEXT,
  at INTEGER, read_at INTEGER DEFAULT 0, receipt INTEGER DEFAULT 0, del_from INTEGER DEFAULT 0, del_to INTEGER DEFAULT 0, reply_to INTEGER DEFAULT 0);
CREATE INDEX mail_to ON mail(to_id, del_to, id); CREATE INDEX mail_from ON mail(from_id, del_from, id); CREATE INDEX mail_batch ON mail(batch);
CREATE TABLE forums(id INTEGER PRIMARY KEY, grp TEXT DEFAULT '', name TEXT NOT NULL, descr TEXT DEFAULT '', read_lock TEXT DEFAULT '', write_lock TEXT DEFAULT '',
  mod_lock TEXT DEFAULT '', sort INTEGER DEFAULT 0);
CREATE TABLE threads(id INTEGER PRIMARY KEY, forum INTEGER NOT NULL REFERENCES forums(id) ON DELETE CASCADE, subject TEXT, uid INTEGER, who TEXT, at INTEGER,
  last_at INTEGER, last_who TEXT, last_post INTEGER DEFAULT 0, posts INTEGER DEFAULT 0, pinned INTEGER DEFAULT 0, locked INTEGER DEFAULT 0);
CREATE INDEX threads_forum ON threads(forum, pinned DESC, last_post DESC);
CREATE TABLE posts(id INTEGER PRIMARY KEY, thread INTEGER NOT NULL REFERENCES threads(id) ON DELETE CASCADE, forum INTEGER, uid INTEGER, who TEXT, body TEXT,
  at INTEGER, edited INTEGER DEFAULT 0, deleted INTEGER DEFAULT 0);
CREATE INDEX posts_thread ON posts(thread, id); CREATE INDEX posts_forum ON posts(forum, id);
CREATE VIRTUAL TABLE post_fts USING fts5(subject, body, who);
CREATE TABLE read_thread(uid INTEGER, thread INTEGER, upto INTEGER, PRIMARY KEY(uid, thread)) WITHOUT ROWID;
CREATE TABLE read_forum(uid INTEGER, forum INTEGER, upto INTEGER, PRIMARY KEY(uid, forum)) WITHOUT ROWID;
CREATE TABLE reports(id INTEGER PRIMARY KEY, post INTEGER, uid INTEGER, who TEXT, reason TEXT, at INTEGER, done INTEGER DEFAULT 0);
CREATE TABLE uploads(id INTEGER PRIMARY KEY, uid INTEGER, name TEXT, size INTEGER, sha TEXT, path TEXT, at INTEGER, kind TEXT DEFAULT '', ref TEXT DEFAULT '');
CREATE INDEX uploads_ref ON uploads(kind, ref);
CREATE TABLE libs(id INTEGER PRIMARY KEY, name TEXT NOT NULL, descr TEXT DEFAULT '', read_lock TEXT DEFAULT '', write_lock TEXT DEFAULT '', mod_lock TEXT DEFAULT '',
  approve INTEGER DEFAULT 1, reward INTEGER DEFAULT 0, sort INTEGER DEFAULT 0);
CREATE TABLE files(id INTEGER PRIMARY KEY, lib INTEGER NOT NULL REFERENCES libs(id) ON DELETE CASCADE, upload INTEGER, name TEXT, descr TEXT DEFAULT '', size INTEGER, sha TEXT,
  uid INTEGER, who TEXT, at INTEGER, downloads INTEGER DEFAULT 0, cost INTEGER DEFAULT 0, approved INTEGER DEFAULT 0);
CREATE INDEX files_lib ON files(lib, approved, at);
CREATE VIRTUAL TABLE file_fts USING fts5(name, descr, who);
CREATE TABLE paid(uid INTEGER, file INTEGER, at INTEGER, PRIMARY KEY(uid, file)) WITHOUT ROWID;
CREATE TABLE polls(id INTEGER PRIMARY KEY, title TEXT, descr TEXT DEFAULT '', questions TEXT DEFAULT '[]', lock TEXT DEFAULT '', open INTEGER DEFAULT 1,
  show_results INTEGER DEFAULT 1, at INTEGER);
CREATE TABLE ballots(poll INTEGER NOT NULL REFERENCES polls(id) ON DELETE CASCADE, uid INTEGER, answers TEXT, at INTEGER, PRIMARY KEY(poll, uid));
CREATE TABLE pages(slug TEXT PRIMARY KEY, title TEXT, kind TEXT DEFAULT 'text', body TEXT DEFAULT '', lock TEXT DEFAULT '', at INTEGER);
CREATE TABLE menu(id INTEGER PRIMARY KEY, parent INTEGER DEFAULT 0, hotkey TEXT, label TEXT, descr TEXT DEFAULT '', target TEXT, lock TEXT DEFAULT '', sort INTEGER DEFAULT 0);
CREATE TABLE doors(id TEXT PRIMARY KEY, name TEXT, command TEXT, cwd TEXT DEFAULT '', charset TEXT DEFAULT 'cp437', lock TEXT DEFAULT '', minutes INTEGER DEFAULT 60, enabled INTEGER DEFAULT 1);
CREATE TABLE modules(id TEXT PRIMARY KEY, enabled INTEGER DEFAULT 1, lock TEXT DEFAULT '');
CREATE TABLE moddata(module TEXT, k TEXT, v TEXT, PRIMARY KEY(module, k)) WITHOUT ROWID;
CREATE TABLE audit(id INTEGER PRIMARY KEY, at INTEGER, who TEXT, what TEXT);
CREATE TABLE stats(hour INTEGER PRIMARY KEY, calls INTEGER DEFAULT 0, peak INTEGER DEFAULT 0, posts INTEGER DEFAULT 0, mail INTEGER DEFAULT 0, chat INTEGER DEFAULT 0,
  downloads INTEGER DEFAULT 0, uploads INTEGER DEFAULT 0, minutes INTEGER DEFAULT 0);
`, `
CREATE TABLE videos(id INTEGER PRIMARY KEY, title TEXT, descr TEXT DEFAULT '', tags TEXT DEFAULT '', uid INTEGER, who TEXT, at INTEGER, dur REAL DEFAULT 0, w INTEGER DEFAULT 0, h INTEGER DEFAULT 0,
  size INTEGER DEFAULT 0, type TEXT DEFAULT 'mov', status TEXT DEFAULT 'queued', approved INTEGER DEFAULT 0, views INTEGER DEFAULT 0, thumb INTEGER DEFAULT 0, note TEXT DEFAULT '');
CREATE INDEX videos_at ON videos(status, approved, at); CREATE INDEX videos_uid ON videos(uid);
CREATE VIRTUAL TABLE video_fts USING fts5(title, descr, who, tags);
CREATE TABLE video_likes(video INTEGER, uid INTEGER, PRIMARY KEY(video, uid)) WITHOUT ROWID;
CREATE TABLE video_seen(uid INTEGER, video INTEGER, pos REAL DEFAULT 0, counted INTEGER DEFAULT 0, PRIMARY KEY(uid, video)) WITHOUT ROWID;
CREATE INDEX video_seen_v ON video_seen(video);
CREATE TABLE video_comments(id INTEGER PRIMARY KEY, video INTEGER, uid INTEGER, who TEXT, body TEXT, at INTEGER); CREATE INDEX video_comments_v ON video_comments(video, id);
CREATE TABLE video_reports(id INTEGER PRIMARY KEY, video INTEGER, uid INTEGER, who TEXT, reason TEXT, at INTEGER);
INSERT INTO menu(parent,hotkey,label,descr,target,sort) SELECT 0,'V','Videos','Watch and share','videos',4 WHERE EXISTS(SELECT 1 FROM menu) AND NOT EXISTS(SELECT 1 FROM menu WHERE parent=0 AND hotkey='V' COLLATE NOCASE);
`, `
CREATE TABLE modconf(module TEXT, k TEXT, v TEXT, PRIMARY KEY(module, k)) WITHOUT ROWID;
INSERT INTO modconf SELECT 'chat', 'history', CAST(MAX(10, MIN(5000, CAST(v AS INTEGER))) AS TEXT) FROM config WHERE k='chat_history';
INSERT INTO modconf SELECT 'chat', 'actions', json_quote(v) FROM config WHERE k='actions';
INSERT INTO modconf SELECT 'mail', 'domain', json_quote(v) FROM config WHERE k='mail_domain';
INSERT INTO modconf SELECT 'mail', 'relay', json_quote(v) FROM config WHERE k='smtp_relay';
INSERT INTO modconf SELECT 'pages', 'login', json_quote(v) FROM config WHERE k='login_page';
INSERT INTO modconf SELECT 'pages', 'bulletin', json_quote(v) FROM config WHERE k='bulletin_page';
INSERT INTO modconf SELECT m.id, 'max_mb', CAST(MAX(1, CAST(v AS INTEGER)) AS TEXT) FROM config, (SELECT 'mail' id UNION SELECT 'forums' UNION SELECT 'libs') m WHERE k='max_upload_mb';
INSERT INTO modconf SELECT 'videos', 'max_mb', CAST(MAX(1, CAST(v AS INTEGER)) AS TEXT) FROM config WHERE k='max_video_mb';
INSERT INTO modconf SELECT 'videos', 'quota_mb', CAST(CAST(v AS INTEGER) AS TEXT) FROM config WHERE k='video_quota_mb';
INSERT INTO modconf SELECT 'videos', 'approve', CASE WHEN CAST(v AS INTEGER)=0 THEN 'false' ELSE 'true' END FROM config WHERE k='video_approve';
INSERT OR REPLACE INTO modules(id,enabled,lock) SELECT 'videos', 1, v FROM config WHERE k='video_lock' AND v<>'';
DELETE FROM config WHERE k IN ('chat_history','actions','mail_domain','smtp_relay','login_page','bulletin_page','max_upload_mb','max_video_mb','video_quota_mb','video_approve','video_lock');
UPDATE menu SET target='module:'||target WHERE target IN ('chat','mail','forums','libs','videos','polls','registry','who','search','account');
`, `
UPDATE menu SET hotkey='H' WHERE target='module:chat' AND label='Teleconference' AND hotkey='T' COLLATE NOCASE AND NOT EXISTS(SELECT 1 FROM menu o WHERE o.parent=menu.parent AND o.hotkey='H' COLLATE NOCASE);
UPDATE menu SET label='Chat' WHERE target='module:chat' AND label='Teleconference';
UPDATE menu SET descr='Bingo, slots, poker, craps and more' WHERE target='module:casino' AND descr='Bingo, slots, poker, dice and more';
UPDATE pages SET body=replace(replace(body, 'If you talk in teleconference from one', 'If you chat from one'), 'saying hello in teleconference,', 'saying hello in chat,') WHERE slug='bulletin';
`, `
CREATE TABLE complaints(id INTEGER PRIMARY KEY, uid INTEGER, who TEXT, about INTEGER, about_name TEXT, place TEXT, quote TEXT, reason TEXT, at INTEGER);
INSERT INTO pages(slug,title,kind,body,at) SELECT 'privacy', 'Privacy', 'text', '${PRIVACY.replaceAll("'", "''")}', 0 WHERE EXISTS(SELECT 1 FROM menu) AND NOT EXISTS(SELECT 1 FROM pages WHERE slug='privacy');
INSERT INTO menu(parent,hotkey,label,descr,target,sort) SELECT m.parent, 'P', 'Privacy', 'What the board keeps about you', 'page:privacy', 4 FROM menu m WHERE m.target='page:rules' AND NOT EXISTS(SELECT 1 FROM menu o WHERE o.parent=m.parent AND o.hotkey='P' COLLATE NOCASE) LIMIT 1;
`, `
UPDATE menu SET descr='Talk with whoever is here' WHERE target='module:chat' AND descr='Talk with whoever is on';
UPDATE menu SET descr='Look up other members' WHERE target='module:registry' AND descr='Look up other callers';
UPDATE menu SET label='Who is online' WHERE target='module:who' AND label='Who is on';
UPDATE menu SET descr='Everyone who is here right now' WHERE target='module:who' AND descr='Every line, right now';
UPDATE menu SET descr='Posts, files and members' WHERE target='module:search' AND descr='Posts, files and callers';
UPDATE menu SET descr='Four in a row against another member' WHERE target='module:dropfour' AND descr='Four in a row against another caller';
UPDATE menu SET descr='Leave a note for the next visitor' WHERE target='module:wall' AND descr='Leave a line for the next caller';
UPDATE menu SET descr='A live quiz for everyone who is here' WHERE target='module:trivia' AND descr='A live quiz for everyone who is on';
UPDATE pages SET body=replace(body, 'Pick up a line. Somebody is usually here.', 'Come on in. Somebody is usually here.') WHERE slug='welcome';
UPDATE pages SET body=replace(body, 'Your handle, your password', 'Your username, your password') WHERE slug='privacy';
UPDATE pages SET body=replace(body, 'and when you have called.', 'and when you have visited.') WHERE slug='privacy';
UPDATE pages SET body=replace(body, 'Other callers cannot see it.', 'Other members cannot see it.') WHERE slug='privacy';
UPDATE pages SET body=replace(body, 'are there for other callers to read. Each channel keeps its last {chat_lines} lines.', 'are there for other members to read. Each channel keeps its last {chat_lines} messages.') WHERE slug='privacy';
UPDATE pages SET body=replace(body, 'videos, chat lines and games.', 'videos, chat messages and games.') WHERE slug='privacy';
UPDATE classes SET descr='Helps pay for the board' WHERE descr='Helps pay the phone bill';
UPDATE libs SET descr='Shared by members' WHERE descr='Shared by callers';
`, `
UPDATE pages SET body=replace(body, 'in this browser, and over Telnet from anything that can show 80 columns.', 'in these pages, and in the terminal, for people who like their boards 80 columns wide.') WHERE slug='bulletin';
`, `
UPDATE pages SET body=replace(body, 'It helps the sysop stop abuse. Other members cannot see it.', 'It helps the sysop stop abuse. Other members cannot see it. The same log notes what people add to the board, such as files, videos and posts.') WHERE slug='privacy' AND body NOT LIKE '%The same log notes%';
`, `
CREATE TABLE bounties(id INTEGER PRIMARY KEY, title TEXT, note TEXT DEFAULT '', game TEXT, prize INTEGER DEFAULT 0, ends INTEGER, at INTEGER, started INTEGER DEFAULT 0, done INTEGER DEFAULT 0, winner TEXT DEFAULT '', score INTEGER DEFAULT 0);
CREATE TABLE bounty_marks(bounty INTEGER REFERENCES bounties(id) ON DELETE CASCADE, uid INTEGER, base INTEGER, best INTEGER DEFAULT 0, at INTEGER DEFAULT 0, PRIMARY KEY(bounty, uid)) WITHOUT ROWID;
UPDATE pages SET body=replace(body, 'Cookies. One, to keep you signed in.', 'Guests. Somebody looking around as a guest gets a made-up name. It is forgotten, with any games they played, when they sign out or a day after they leave.' || char(10) || char(10) || 'Cookies. One, to keep you signed in.') WHERE slug='privacy' AND body NOT LIKE '%Guests. Somebody%';
`, `
UPDATE pages SET body=replace(body, 'for people who like their boards 80 columns wide.', 'for people who like their boards 80 columns wide.{telnet}') WHERE slug='bulletin' AND body NOT LIKE '%{telnet}%';
`, `
CREATE TABLE emails(uid INTEGER PRIMARY KEY, addr TEXT DEFAULT '', at INTEGER DEFAULT 0, want TEXT DEFAULT '', code TEXT DEFAULT '', code_at INTEGER DEFAULT 0, tries INTEGER DEFAULT 0, digest INTEGER DEFAULT 1, sent INTEGER DEFAULT 0, off TEXT);
CREATE INDEX emails_addr ON emails(addr COLLATE NOCASE);
CREATE TABLE tickets(hash TEXT PRIMARY KEY, uid INTEGER, addr TEXT, expires INTEGER) WITHOUT ROWID;
CREATE TABLE pushes(id INTEGER PRIMARY KEY, uid INTEGER, session TEXT, endpoint TEXT UNIQUE, p256dh TEXT, auth TEXT, label TEXT, at INTEGER, fails INTEGER DEFAULT 0);
CREATE INDEX pushes_uid ON pushes(uid);
CREATE TABLE waiting(uid INTEGER, kind TEXT, ref INTEGER, post INTEGER DEFAULT 0, names TEXT, n INTEGER DEFAULT 1, subject TEXT, at INTEGER, pushed INTEGER DEFAULT 0, PRIMARY KEY(uid, kind, ref)) WITHOUT ROWID;
CREATE TABLE thread_follow(uid INTEGER, thread INTEGER, want INTEGER, PRIMARY KEY(uid, thread)) WITHOUT ROWID;
UPDATE pages SET body=replace(body, 'What you post. Forum posts,', '${EMAIL_NOTE.replaceAll("'", "''")}' || char(10) || char(10) || 'What you post. Forum posts,') WHERE slug='privacy' AND body NOT LIKE '%Your e-mail address%';
UPDATE pages SET body=replace(body, 'and it sends nothing to anybody else.', 'and it sends nothing to anybody else, apart from the e-mail and notices you ask for.') WHERE slug='privacy';
`, `
CREATE TABLE art(id INTEGER PRIMARY KEY, uid INTEGER, who TEXT, title TEXT, body TEXT, cols INTEGER, rows INTEGER, shared INTEGER DEFAULT 0, at INTEGER, made INTEGER);
CREATE INDEX art_uid ON art(uid); CREATE INDEX art_at ON art(shared, at);
CREATE TABLE art_reports(id INTEGER PRIMARY KEY, art INTEGER, uid INTEGER, who TEXT, reason TEXT, at INTEGER);
INSERT INTO menu(parent,hotkey,label,descr,target,sort) SELECT 0, k, 'ANSI art', 'Draw, and see what others drew', 'module:art', 5 FROM (SELECT 'D' k, 1 n UNION SELECT 'N', 2 UNION SELECT 'B', 3 UNION SELECT '2', 4) WHERE EXISTS(SELECT 1 FROM menu) AND k NOT IN (SELECT UPPER(hotkey) FROM menu WHERE parent=0) ORDER BY n LIMIT 1;
CREATE TABLE video_channels(uid INTEGER PRIMARY KEY, name TEXT DEFAULT '', descr TEXT DEFAULT '', pic INTEGER DEFAULT 0);
CREATE TABLE video_follows(uid INTEGER, channel INTEGER, at INTEGER, PRIMARY KEY(uid, channel)) WITHOUT ROWID;
CREATE INDEX video_follows_c ON video_follows(channel);
CREATE TABLE playlists(id INTEGER PRIMARY KEY, uid INTEGER, who TEXT, title TEXT, descr TEXT DEFAULT '', open INTEGER DEFAULT 1, at INTEGER);
CREATE INDEX playlists_uid ON playlists(uid);
CREATE TABLE playlist_videos(list INTEGER, video INTEGER, sort INTEGER, PRIMARY KEY(list, video)) WITHOUT ROWID;
CREATE INDEX playlist_videos_v ON playlist_videos(video);
CREATE TABLE subtitles(id INTEGER PRIMARY KEY, video INTEGER, uid INTEGER, lang TEXT, vtt TEXT, at INTEGER, UNIQUE(video, lang));
UPDATE pages SET body=replace(body, 'Forum posts, files, videos, comments and chat are', 'Forum posts, files, videos, drawings you share, comments and chat are') WHERE slug='privacy';
UPDATE pages SET body=replace(body, 'registry entry, videos, chat messages and games.', 'registry entry, videos, drawings, chat messages and games.') WHERE slug='privacy';
`, `
CREATE TABLE screens(id TEXT PRIMARY KEY, body TEXT, place TEXT, list INTEGER, at INTEGER);
`, `
UPDATE pages SET body=replace(body, 'Each channel keeps its last {chat_lines} messages.', '{chat_kept}') WHERE slug='privacy';
`, `
UPDATE pages SET body=replace(body, 'Somebody looking around as a guest gets', 'Somebody who logs in as a guest gets') WHERE slug='privacy';
`, `
UPDATE pages SET body=replace(body, 'Other members never see it. Letters go through', 'The sysop can see it, and other members cannot. Letters go through') WHERE slug='privacy';
`, `
ALTER TABLE screens ADD COLUMN title TEXT;
ALTER TABLE screens ADD COLUMN style TEXT;
ALTER TABLE screens ADD COLUMN lock TEXT;
`, `
UPDATE menu SET label='File libraries' WHERE label='Libraries' AND target='module:libs';
UPDATE classes SET descr='Out of credits, or on a short leash' WHERE descr='Out of credits, or on a short lead';
`, `
ALTER TABLE emails ADD COLUMN weekly INTEGER DEFAULT 0;
ALTER TABLE emails ADD COLUMN weekly_at INTEGER DEFAULT 0;
`, `
ALTER TABLE doors ADD COLUMN runs TEXT DEFAULT 'Linux';
ALTER TABLE doors ADD COLUMN scores TEXT DEFAULT '';
ALTER TABLE doors ADD COLUMN score_unit TEXT DEFAULT '';
UPDATE menu SET label='Games' WHERE target='menu' AND label='Games and doors';
`, `
CREATE TABLE tops(name TEXT PRIMARY KEY, id INTEGER) WITHOUT ROWID;
INSERT INTO tops VALUES('posts', MAX((SELECT COALESCE(MAX(id),0) FROM posts), (SELECT COALESCE(MAX(upto),0) FROM read_thread), (SELECT COALESCE(MAX(upto),0) FROM read_forum)));
INSERT INTO tops VALUES('threads', MAX((SELECT COALESCE(MAX(id),0) FROM threads), (SELECT COALESCE(MAX(thread),0) FROM read_thread), (SELECT COALESCE(MAX(thread),0) FROM thread_follow)));
CREATE TRIGGER post_gone AFTER DELETE ON posts BEGIN UPDATE tops SET id=MAX(id, OLD.id) WHERE name='posts'; END;
CREATE TRIGGER thread_gone AFTER DELETE ON threads BEGIN UPDATE tops SET id=MAX(id, OLD.id) WHERE name='threads'; END;
UPDATE threads SET (last_at,last_who,last_post)=(SELECT at,who,id FROM posts WHERE thread=threads.id AND deleted=0 ORDER BY id DESC LIMIT 1) WHERE last_post IN (SELECT id FROM posts WHERE deleted=1) AND EXISTS (SELECT 1 FROM posts WHERE thread=threads.id AND deleted=0);
CREATE INDEX threads_recent ON threads(last_post DESC);
`, `
ALTER TABLE mail ADD COLUMN star_to INTEGER DEFAULT 0;
ALTER TABLE mail ADD COLUMN star_from INTEGER DEFAULT 0;
ALTER TABLE mail ADD COLUMN gone_to INTEGER DEFAULT 0;
ALTER TABLE mail ADD COLUMN gone_from INTEGER DEFAULT 0;
CREATE TABLE drafts(id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, who TEXT DEFAULT '', subject TEXT DEFAULT '', body TEXT DEFAULT '', reply_to INTEGER DEFAULT 0, files TEXT DEFAULT '[]', at INTEGER, made INTEGER);
CREATE INDEX drafts_uid ON drafts(uid, at);
`, `
CREATE TABLE events(id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER DEFAULT 0, title TEXT, note TEXT DEFAULT '', at INTEGER, ends INTEGER, dest TEXT DEFAULT '', repeat TEXT DEFAULT '', lock TEXT DEFAULT '', tz TEXT DEFAULT 'UTC', skips TEXT DEFAULT '[]', cancelled INTEGER DEFAULT 0, who TEXT DEFAULT '', made INTEGER);
CREATE INDEX events_at ON events(uid, at);
CREATE TABLE event_reminders(uid INTEGER, event INTEGER, before INTEGER DEFAULT 10, told INTEGER DEFAULT 0, pushed INTEGER DEFAULT 0, PRIMARY KEY(uid, event)) WITHOUT ROWID;
CREATE INDEX event_reminders_e ON event_reminders(event);
CREATE TABLE notes(id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, body TEXT DEFAULT '', color TEXT DEFAULT 'yellow', pin INTEGER DEFAULT 0, shut INTEGER DEFAULT 0, at INTEGER, made INTEGER);
CREATE INDEX notes_uid ON notes(uid, at);
`, `
ALTER TABLE videos ADD COLUMN hidden INTEGER DEFAULT 0;
`, `
CREATE TABLE songs(id INTEGER PRIMARY KEY, title TEXT, artist TEXT DEFAULT '', album TEXT DEFAULT '', track INTEGER DEFAULT 0, descr TEXT DEFAULT '', lyrics TEXT DEFAULT '', tags TEXT DEFAULT '', rights TEXT DEFAULT 'own', say TEXT DEFAULT '', uid INTEGER, who TEXT, at INTEGER, dur REAL DEFAULT 0, size INTEGER DEFAULT 0, type TEXT, status TEXT, approved INTEGER DEFAULT 0, hidden INTEGER DEFAULT 0, plays INTEGER DEFAULT 0, pic INTEGER DEFAULT 0, wave TEXT DEFAULT '', note TEXT DEFAULT '');
CREATE INDEX songs_at ON songs(status, approved, at); CREATE INDEX songs_uid ON songs(uid);
CREATE VIRTUAL TABLE song_fts USING fts5(title, artist, album, descr, who, tags);
CREATE TABLE song_likes(song INTEGER, uid INTEGER, at INTEGER, PRIMARY KEY(song, uid)) WITHOUT ROWID;
CREATE INDEX song_likes_u ON song_likes(uid, at);
CREATE TABLE song_heard(uid INTEGER, song INTEGER, at INTEGER, PRIMARY KEY(uid, song)) WITHOUT ROWID;
CREATE INDEX song_heard_s ON song_heard(song);
CREATE TABLE song_comments(id INTEGER PRIMARY KEY, song INTEGER, uid INTEGER, who TEXT, body TEXT, at INTEGER); CREATE INDEX song_comments_s ON song_comments(song, id);
CREATE TABLE song_reports(id INTEGER PRIMARY KEY, song INTEGER, uid INTEGER, who TEXT, reason TEXT, at INTEGER);
CREATE TABLE music_pages(uid INTEGER PRIMARY KEY, name TEXT DEFAULT '', descr TEXT DEFAULT '', pic INTEGER DEFAULT 0);
CREATE TABLE music_follows(uid INTEGER, page INTEGER, at INTEGER, PRIMARY KEY(uid, page)) WITHOUT ROWID;
CREATE INDEX music_follows_p ON music_follows(page);
CREATE TABLE song_lists(id INTEGER PRIMARY KEY, uid INTEGER, who TEXT, title TEXT, descr TEXT DEFAULT '', open INTEGER DEFAULT 1, at INTEGER);
CREATE INDEX song_lists_uid ON song_lists(uid);
CREATE TABLE song_list_songs(list INTEGER, song INTEGER, sort INTEGER, PRIMARY KEY(list, song)) WITHOUT ROWID;
CREATE INDEX song_list_songs_s ON song_list_songs(song);
INSERT INTO menu(parent,hotkey,label,descr,target,sort) SELECT 0, k, 'Music', 'Listen and share', 'module:music', COALESCE((SELECT sort FROM menu WHERE target='module:videos' AND parent=0), 4) FROM (SELECT 'O' k, 1 n UNION SELECT 'Y', 2 UNION SELECT 'K', 3 UNION SELECT '2', 4 UNION SELECT '3', 5 UNION SELECT '4', 6) WHERE EXISTS(SELECT 1 FROM menu) AND k NOT IN (SELECT UPPER(hotkey) FROM menu WHERE parent=0) ORDER BY n LIMIT 1;
UPDATE pages SET body=replace(body, 'Forum posts, files, videos, drawings you share,', 'Forum posts, files, videos, music, drawings you share,') WHERE slug='privacy';
UPDATE pages SET body=replace(body, 'registry entry, videos, drawings,', 'registry entry, videos, music, drawings,') WHERE slug='privacy';
UPDATE pages SET body=replace(body, 'such as files, videos and posts.', 'such as files, videos, music and posts.') WHERE slug='privacy';
`, `
INSERT INTO tops VALUES('files', COALESCE((SELECT MAX(id) FROM files),0) + CASE WHEN EXISTS(SELECT 1 FROM users) THEN 100 ELSE 0 END);
CREATE TRIGGER files_gone AFTER DELETE ON files BEGIN UPDATE tops SET id=MAX(id, OLD.id) WHERE name='files'; END;
INSERT INTO tops VALUES('videos', COALESCE((SELECT MAX(id) FROM videos),0) + CASE WHEN EXISTS(SELECT 1 FROM users) THEN 100 ELSE 0 END);
CREATE TRIGGER videos_gone AFTER DELETE ON videos BEGIN UPDATE tops SET id=MAX(id, OLD.id) WHERE name='videos'; END;
INSERT INTO tops VALUES('songs', COALESCE((SELECT MAX(id) FROM songs),0) + CASE WHEN EXISTS(SELECT 1 FROM users) THEN 100 ELSE 0 END);
CREATE TRIGGER songs_gone AFTER DELETE ON songs BEGIN UPDATE tops SET id=MAX(id, OLD.id) WHERE name='songs'; END;
INSERT INTO tops VALUES('art', COALESCE((SELECT MAX(id) FROM art),0) + CASE WHEN EXISTS(SELECT 1 FROM users) THEN 100 ELSE 0 END);
CREATE TRIGGER art_gone AFTER DELETE ON art BEGIN UPDATE tops SET id=MAX(id, OLD.id) WHERE name='art'; END;
INSERT INTO tops VALUES('polls', COALESCE((SELECT MAX(id) FROM polls),0) + CASE WHEN EXISTS(SELECT 1 FROM users) THEN 100 ELSE 0 END);
CREATE TRIGGER polls_gone AFTER DELETE ON polls BEGIN UPDATE tops SET id=MAX(id, OLD.id) WHERE name='polls'; END;
INSERT INTO tops VALUES('bounties', COALESCE((SELECT MAX(id) FROM bounties),0) + CASE WHEN EXISTS(SELECT 1 FROM users) THEN 100 ELSE 0 END);
CREATE TRIGGER bounties_gone AFTER DELETE ON bounties BEGIN UPDATE tops SET id=MAX(id, OLD.id) WHERE name='bounties'; END;
INSERT INTO tops VALUES('mail', COALESCE((SELECT MAX(id) FROM mail),0) + CASE WHEN EXISTS(SELECT 1 FROM users) THEN 100 ELSE 0 END);
CREATE TRIGGER mail_gone AFTER DELETE ON mail BEGIN UPDATE tops SET id=MAX(id, OLD.id) WHERE name='mail'; END;
INSERT INTO tops VALUES('playlists', COALESCE((SELECT MAX(id) FROM playlists),0) + CASE WHEN EXISTS(SELECT 1 FROM users) THEN 100 ELSE 0 END);
CREATE TRIGGER playlists_gone AFTER DELETE ON playlists BEGIN UPDATE tops SET id=MAX(id, OLD.id) WHERE name='playlists'; END;
INSERT INTO tops VALUES('song_lists', COALESCE((SELECT MAX(id) FROM song_lists),0) + CASE WHEN EXISTS(SELECT 1 FROM users) THEN 100 ELSE 0 END);
CREATE TRIGGER song_lists_gone AFTER DELETE ON song_lists BEGIN UPDATE tops SET id=MAX(id, OLD.id) WHERE name='song_lists'; END;
INSERT INTO tops VALUES('video_comments', COALESCE((SELECT MAX(id) FROM video_comments),0) + CASE WHEN EXISTS(SELECT 1 FROM users) THEN 100 ELSE 0 END);
CREATE TRIGGER video_comments_gone AFTER DELETE ON video_comments BEGIN UPDATE tops SET id=MAX(id, OLD.id) WHERE name='video_comments'; END;
INSERT INTO tops VALUES('song_comments', COALESCE((SELECT MAX(id) FROM song_comments),0) + CASE WHEN EXISTS(SELECT 1 FROM users) THEN 100 ELSE 0 END);
CREATE TRIGGER song_comments_gone AFTER DELETE ON song_comments BEGIN UPDATE tops SET id=MAX(id, OLD.id) WHERE name='song_comments'; END;
`, // A number is never used twice. A board that was in use skips a hundred, because what had the last numbers may be gone, and something may still point to it.
// Polls that close by themselves, posts that are not finished, and how far each member has read in a chat channel.
`ALTER TABLE polls ADD COLUMN closes INTEGER DEFAULT 0;
CREATE TABLE post_drafts(id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, forum INTEGER DEFAULT 0, thread INTEGER DEFAULT 0, subject TEXT DEFAULT '', body TEXT DEFAULT '', files TEXT DEFAULT '[]', at INTEGER);
CREATE INDEX post_drafts_uid ON post_drafts(uid, at);
CREATE TABLE chat_seen(uid INTEGER, ch TEXT COLLATE NOCASE, at INTEGER, PRIMARY KEY(uid, ch)) WITHOUT ROWID;
`,
// A file that is a newer version of another, and a line in Chat that answers another.
`ALTER TABLE files ADD COLUMN replaces INTEGER DEFAULT 0;
CREATE INDEX files_replaces ON files(replaces) WHERE replaces>0;
ALTER TABLE chatlog ADD COLUMN re INTEGER DEFAULT 0;
`,
// Other boards to visit, and where credits came from and went.
`CREATE TABLE boards(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, host TEXT, port INTEGER DEFAULT 23, descr TEXT DEFAULT '', charset TEXT DEFAULT 'cp437', lock TEXT DEFAULT '', sort INTEGER DEFAULT 0, enabled INTEGER DEFAULT 1, visits INTEGER DEFAULT 0, answered INTEGER DEFAULT 0, failed INTEGER DEFAULT 0);
CREATE TABLE ledger(id INTEGER PRIMARY KEY, uid INTEGER NOT NULL, at INTEGER, n INTEGER, why TEXT, by TEXT DEFAULT '');
CREATE INDEX ledger_uid ON ledger(uid, id);
CREATE INDEX audit_who ON audit(who, id);
`,
// Who did what in the log is kept by the number of the account, since a username can change hands. An older entry gets a number only where it is certain whose it is: the
// log still shows this account being opened under the name it has now, and the entry is no older than that. The rest stay as they are, with a name and no number.
// And which posts somebody has read ahead of others that they have not seen, as after a link into the middle of a thread.
`ALTER TABLE audit ADD COLUMN uid INTEGER DEFAULT 0;
UPDATE audit SET uid=COALESCE((SELECT u.id FROM users u WHERE u.name=audit.who COLLATE NOCASE AND audit.at>=u.created AND EXISTS(SELECT 1 FROM audit o WHERE o.who=u.name AND o.what LIKE 'Account opened%' AND ABS(o.at-u.created)<60000)),0) WHERE who NOT IN ('-','E-mail');
DROP INDEX audit_who;
CREATE INDEX audit_uid ON audit(uid, id);
CREATE TABLE read_ahead(uid INTEGER, thread INTEGER, a INTEGER, b INTEGER, PRIMARY KEY(uid, thread, a)) WITHOUT ROWID;
`,
// The privacy page says what the sysop can see. A page that was rewritten, and no longer has these words, stays as it is.
`UPDATE pages SET body=replace(body, ' It also notes which other boards somebody visits from here, and never what they do there. The sysop can ask to see your screen to help you. That happens only if you say yes.', '') WHERE slug='privacy';
UPDATE pages SET body=replace(body, 'The same log notes what people add to the board, such as files, videos, music and posts.', 'The same log notes what people add to the board, such as files, videos, music and posts. It also notes which other boards somebody visits from here, and never what they do there. {screen_help}') WHERE slug='privacy' AND body NOT LIKE '%{screen_help}%';
`,
// Forums that are shared with other boards on a message network. `conf` is the number that the forum has there. Every post that came in or went out, or waits to, has a line
// here with the number that all the boards know it by. It stays when the post is gone, so that a message which comes a second time is known.
`ALTER TABLE forums ADD COLUMN conf INTEGER DEFAULT 0;
CREATE TABLE netmsgs(id INTEGER PRIMARY KEY, mid TEXT NOT NULL UNIQUE, conf INTEGER, post INTEGER, state TEXT, ref TEXT DEFAULT '', who_to TEXT DEFAULT '', at INTEGER);
CREATE INDEX netmsgs_post ON netmsgs(post); CREATE INDEX netmsgs_wait ON netmsgs(id) WHERE state='wait';
`,
// The same for FidoNet, where a forum has a name instead of a number, and a message can be in more than one.
`ALTER TABLE forums ADD COLUMN echo TEXT DEFAULT '';
CREATE TABLE ftnmsgs(id INTEGER PRIMARY KEY, mid TEXT NOT NULL, area TEXT, post INTEGER, state TEXT, ref TEXT DEFAULT '', who_to TEXT DEFAULT '', at INTEGER, UNIQUE(mid, area));
CREATE INDEX ftnmsgs_post ON ftnmsgs(post); CREATE INDEX ftnmsgs_wait ON ftnmsgs(id) WHERE state='wait'; CREATE INDEX ftnmsgs_old ON ftnmsgs(area) WHERE state='old';
`,
// A board can be on several networks of that kind. `ftn` and `net` say which: the module that looks after it. The same message can come by two of them.
`ALTER TABLE forums ADD COLUMN ftn TEXT DEFAULT 'ftnet';
DROP INDEX ftnmsgs_post; DROP INDEX ftnmsgs_wait; DROP INDEX ftnmsgs_old; ALTER TABLE ftnmsgs RENAME TO ftnmsgs_1;
CREATE TABLE ftnmsgs(id INTEGER PRIMARY KEY, mid TEXT NOT NULL, area TEXT, post INTEGER, state TEXT, ref TEXT DEFAULT '', who_to TEXT DEFAULT '', at INTEGER, net TEXT NOT NULL DEFAULT 'ftnet', UNIQUE(mid, area, net));
INSERT INTO ftnmsgs(id,mid,area,post,state,ref,who_to,at) SELECT id,mid,area,post,state,ref,who_to,at FROM ftnmsgs_1; DROP TABLE ftnmsgs_1;
CREATE INDEX ftnmsgs_post ON ftnmsgs(post); CREATE INDEX ftnmsgs_wait ON ftnmsgs(id) WHERE state='wait'; CREATE INDEX ftnmsgs_old ON ftnmsgs(area) WHERE state='old';
`,
// A post with a drawing in it from another board: the same lines as in its body, with the colors.
`ALTER TABLE posts ADD COLUMN art TEXT DEFAULT '';
`];

export const schemaVersion = () => MIGRATIONS.length; // a backup from a newer board has more
function migrate() {
  let v = db.prepare('PRAGMA user_version').get().user_version;
  for (; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN');
    try { db.exec(MIGRATIONS[v]); db.exec(`PRAGMA user_version=${v + 1}`); db.exec('COMMIT'); }
    catch (e) { db.exec('ROLLBACK'); throw e; }
  }
}

// Turn what a caller typed into a safe FTS5 query.
export const ftsQuery = s => String(s ?? '').match(/[\p{L}\p{N}_]+/gu)?.slice(0, 8).map(w => `"${w}"*`).join(' ') || '';
