# Building areas for Ashreach

Ashreach reads its whole world from a text file, `modules/ashreach/ashreach.wld`. An upgrade replaces that file, so put your own work in a file of its own.

1. Make a folder called `ashreach` inside your board's data folder. On the usual setup that is `~/longline/data/ashreach`.
2. Put your file there, for example `myarea.wld`. The one in `modules/ashreach/myarea.wld` is a small area that works, and a good thing to copy.
3. In the Console, open Modules, Ashreach and add the file's name under **Your own areas**, one name a line.
4. Restart the board.

If something in a file is wrong, the board's log says which line, and the rest of the world still opens. `SYSOP` inside the game lists the problems too. `SYSOP GOTO 3000` takes you to a room, and `SYSOP FIND word` lists numbers.

Areas written for Ashreach 1.6 on Worldgroup work here unchanged.

## Numbers

Use these, so your work never collides with the world that comes with the board:

| Thing | Numbers |
| --- | --- |
| Areas | 20 to 59 |
| Rooms | 3000 to 6000 |
| Items | 1500 to 1999 |
| Monsters | 300 to 699 |
| Texts | 1000 to 3999 |
| Flags | 200 to 255 |

Do not renumber rooms or items once people play, because their characters refer to the numbers.

## Lines

Each line is one thing, with its fields separated by `|`. Lines starting with `;` are notes. Define a thing before a line that uses it. Use plain ASCII, at most 880 characters a line.

```
A|number|name|lowest level|highest level                             an area
D|number|text                         a description. ~ starts a new paragraph
R|number|area|name|flags|text|exits                                  a room
L|room|exits                          more exits for a room already defined
I|number|name|type|slot|kind|weight|cost|level|low-high|speed|armor|soak|
  callings|flags|spell|charges|mods|text|limit                       an item
M|number|name|verb|level|hits|armor|soak|accuracy|low-high|blows|experience|
  coins|flags|spell|percent|resists|fears|text|item:chance,...       a monster
P|room|monster|count|seconds          where it lives, and how soon it returns
H|room|percent|item,item,...          a shop, up to 30 items
Q|begin flag|done flag|name|hint      a line in the journal
Z|area|text,text,...                  up to six passing sights and sounds
```

### Rooms

- **Flags:** `S` safe, `D` dark, `T` trainer, `H` temple, `B` bank, `I` inn, `O` outdoors, `Q` bounty board, `X` no recall, `W` outlaw town.
- **Text** may be two numbers, `1000+1001`, shown one after the other.
- **Exits** look like `n:3001,e:3002/door60,d:3003/lock1500/hidden`. After the room number you may add any of these, each with a `/`:

| Add | Meaning |
| --- | --- |
| `door60` | A door. 60 is the strength needed to bash it |
| `lock1500` | A lock. Item 1500 is the key |
| `pick50` | A lock without a key |
| `level8` | Least level |
| `item1500` | Must be carried |
| `flag200` | A flag is needed |
| `trap20` | Does 20 damage |
| `hidden` | Needs `SEARCH` |
| `good`, `evil` | Closed to outlaws, or only for them |

### Items

- **Type:** 0 goods, 1 weapon, 2 armor, 3 light, 4 potion, 5 scroll, 6 key, 7 wand, 9 quest.
- **Slot:** 0 weapon, 1 shield, 2 light, 3 head, 4 neck, 5 body, 6 arms, 7 hands, 8 waist, 9 legs, 10 feet, 11 back, 12 wrist, 13 ring, 15 charm.
- **Kind:** for weapons 1 dagger, 2 sword, 4 axe, 8 mace, 16 staff, 32 spear, 64 bow. For armor 0 cloth, 1 leather, 2 chain, 3 plate.
- **Callings:** 0 for all.
- **Flags:** `2` two hands, `D` cannot drop, `S` cannot sell, `P` casts its spell in battle, `G` only the good, `E` only outlaws.
- **Cost** is in copper. 100 is 1 silver and 10000 is 1 gold.
- **Mods:** up to four, like `str+3,acc-2`. The names are str int wil agi hea chm acc ac dr hp mana sc crit stealth dodge regen mregen light dmg mr thief bs speed.
- **Limit:** how many may exist in the whole realm. 0 means no limit.

### Monsters

- **Flags:** `A` attacks on sight, `R` roams, `H` helps its kind, `B` boss, `U` undead, `N` cannot be fought, `F` hunts those who run, `P` a name, so no "the", `G` guard, `C` runs away, `V` hidden, `E` evil, `L` honest folk.
- **Resists and fears:** 1 fire, 2 frost, 3 storm, 4 light, 5 shadow, 6 venom, 7 earth.
- **Chance** is out of 1000, for up to four items.

A fair monster of level L has about 10 + 7L + L*L/2 hits, 18 + 2L armor and 10 + 1.6L accuracy, and does about 1.5 + 0.7L damage in a round.

## Things that happen

```
X|room|words/more words|needs|deeds|text        a member types the words here
T|monster|topic/topic|needs|deeds|text          greeting is "hello", gifts "give"
K|monster||needs|deeds|text                     it is slain
E|room||needs|deeds|text                        a member walks in
```

- **Needs:** `item:n` `flag:n` `level:n` `coins:n` `magic:n` `space` `pet` `class:n` (1 Warrior to 15 Witch) `good` `evil`. A `!` in front means not.
- **Deeds:** `give:n` `take:n` `coins:n` `exp:n` `flag:n` `unflag:n` `spawn:n` `heal` `learn:n` `dmg:n` `open:north` `tele:n` `home` `pet:monster:seconds` `karma:n` (below 0 is a good deed, above 0 a crime) `atone`.

The first line whose words and needs both match is the one that happens.

## Pictures

You draw nothing. The browser paints each creature and item from its name, so a "frost wolf" is a pale wolf. It paints each room from its flags and its name:

| Room | Looks like |
| --- | --- |
| Safe and outdoors, or called a street, square, gate or yard | A town |
| Safe otherwise | Indoors. Words like inn, chapel, smith, bank, tailor, library and hall pick the furniture |
| Dark | A mine. Crypt, tomb or grave gives a barrow, cellar a cellar, and sewer or drain a sewer |
| wood, forest, tree or grove | Trees |
| marsh, bog, fen or swamp | Marsh |
| beach, shore, sea or coast | Shore |
| mountain, peak, cliff or snow | Mountains |
| Outdoors, with none of those words | Fields |
| Anything else | A stone hall |

If a picture is not what you had in mind, a plainer word in the name usually settles it.
