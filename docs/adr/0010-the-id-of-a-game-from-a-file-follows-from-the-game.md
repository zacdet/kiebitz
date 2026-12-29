# The id of a game from a file follows from the game

A game from Lichess or Chess.com that somebody opens becomes one of their games, as [entries that never change](0009-games-are-kept-beside-the-results.md). Whoever opens it again, or opens it on another device and then merges the two, wants to have it only once. So its id is not drawn at random as for a game that is played here. It is computed from who has played the game, how it begins, its moves and its result. The ids of its entries follow from that and from their place, and so does what each of them says about the one before it.

## Considered options

- **The link or the number that the website gives the game:** short, but not every file has one, and the same game may come in a file with it and in another one without.
- **Everything that the file says:** the same website writes a game in several ways, with or without the time on the clock, comments and what an engine has found. Nor does anybody promise that all of these files give the same date.
- **With the side of the player:** whoever was wrong about it at first would have the game twice.
- **Looking for the same game whenever one comes in:** it would have to happen on every device again, also when a file is read in with the progress of another one, and older versions would not do it.

## Consequences

How the id is computed can never change, or every game that somebody opens again would be there twice. A test holds one of them. That goes for the moves as well, which are written as for a game that is played here.

If the same two people have played the same moves with the same result twice, that is one game here. It hardly ever happens in a game that anybody wants to look at again.

The time of the entries is not when somebody has played the game, but when they have opened it. A blunder comes again three days after its move, and with the time of the game, hundreds of them would be due at once. When the game was played is written in its beginning.

The two devices may disagree about the time, about how strong the player is, and about their side. Of two entries with the same id, the one that is there first stays, as always. For the side that is not enough: somebody may have chosen the wrong one, and the right one has to win on both devices. So whoever chooses the other side adds another beginning, which comes after everything that is there. The last one counts.
