# Games are kept beside the results, as entries that never change

We keep a game as a list of entries: its beginning, a move, an evaluation, a halt, its end. Like a [result](0003-progress-is-a-list-of-results.md), an entry has an id of its own and never changes. So games from two devices are merged by keeping every id once, and a game that was cut off goes on where it was. The entries are not results themselves, because a result belongs to a puzzle with a rating.

## Considered options

- **Games as another kind of result:** a single list, but the app takes a result without the rating of a puzzle for broken and then reads in nothing from that file. Everything that counts results would also have to leave games out.
- **A file of their own to save:** older versions could go on reading the results from every backup, but players would have to save and read in two files, and one of them gets forgotten.
- **One entry per game that is replaced after every move:** easier to read, but of two open windows the last one wins.
- **Only the blunders:** a small file, but no review later, and no better formula for old games.

## Consequences

Both are saved in one file. With games in it, that file has version 2. Versions of the app that do not know it say so and change nothing. Without games it stays at version 1. The results in it keep their own version either way.

In the browser, games have a database of their own. A new version of the old one would lock out windows in which an older app is still open. On the Mac they have [a file that only grows](0006-on-the-mac-progress-is-a-file-that-only-grows.md), next to the one with the results.

Every entry but the beginning also names the last one that its window knew of the game, by the first eight characters of its id. An entry only counts if that one is there and counts as well. Otherwise the board could show a position that never was: when a file breaks off while it is read in, and an older one follows, a game may have some of its later moves, but not that they were taken back.

If two entries name the same one, they come from two places that did not know of each other. Neither the time nor the device can tell that: the times look the same whether the second device knew of the first one or not, and two windows are one device. So far, when somebody goes on with a game in two places, the app mixes the moves of both. A later version can take them apart, but only if the entries have said so from the start. That is why they do, although it makes a game about 6 % larger. The number of entries that the window knew would be shorter, but nobody could tell to which of the two a later move belongs. The time of the last one would not do either, because two windows with a slow clock may give the same time.

An evaluation is an entry of its own, because it only comes after the move. The beginning of a game says for which strength the app decides what is a blunder. Otherwise old moves would turn into blunders whenever a player gets better. When a blunder comes again later, whatever the player tries there is an entry of its game as well, although that has been over for days. An entry of a kind that a version does not know stays where it is and does not count. A game takes up much more room than a result: 500 games of 40 moves, with an evaluation of each move by the player, are 61,000 entries and take 20.7 MB, in the file that a player saves as well as on the Mac. On its way to the page, the text is copied several times. Read at once, it would take the Mac app beyond its limit for memory as soon as somebody plays. So neither there nor on the website does a page get more of the games than it needs: on the Mac, it names what has to be in a line, and the shell hands out only those lines. A file that somebody saves comes together in pieces, and one that somebody reads in comes in a few entries at a time. For that, every entry has a line of its own in such a file, although it is still JSON. A game that comes out of it takes several lines on the Mac: first the moves and evaluations, which a list of all games can pass over, and at the end the rest. If that does not get there, the game has no beginning and does not count. What there is of it stays, also in the files that a player saves, until somebody reads in the same file again.
