# The id of a game from a file follows from the game

A game from Lichess or Chess.com that somebody opens becomes one of their games, as [entries that never change](0009-games-are-kept-beside-the-results.md). Whoever opens it again, or opens it on another device and then merges the two, wants to have it only once. So its id is not drawn at random as for a game that is played here. It is computed from who has played the game, how it begins, its moves and its result. The ids of the entries that come from the file follow from that and from their place, and so does what each of them says about the one before it.

## Considered options

- **The link or the number that the website gives the game:** short, but not every file has one, and the same game may come in a file with it and in another one without.
- **Everything that the file says:** the same website writes a game in several ways, with or without the time on the clock, comments and what an engine has found. Nor does anybody promise that all of these files give the same date.
- **With the side of the player:** whoever was wrong about it at first would have the game twice.
- **Looking for the same game whenever one comes in:** it would have to happen on every device again, also when a file is read in with the progress of another one, and older versions would not do it.

## Consequences

How the id is computed can never change, or every game that somebody opens again would be there twice. A test holds one of them. That goes for the moves as well, which are written as for a game that is played here. Of how the game has ended, only the result is part of it, the way it stands in every file.

If the same two people have played the same moves with the same result twice, that is one game here. It hardly ever happens in a game that anybody wants to look at again.

Two devices may disagree about when somebody has opened the game, which side they were, and how strong they are. Of two entries with the same id, only one stays, and on each device it would be another one. So whatever is not the same everywhere is in an entry of its own, with an id that is drawn as usual: the beginning, which only comes after the end here. What comes from the file stands before it and is the same on every device, down to the times, which are just counted from 0. The first of these entries says nothing but that the game was played elsewhere. Versions that cannot read such games pass over it, as they do over the beginning.

What the entries from the file say can never change either. If a later version wrote anything else into one of them, such as that somebody had no time left, or how long they have thought about a move, devices that know the game already would keep the old entry, and others would have the new one, both with the same id for good. So whatever a later version knows in addition gets an entry of its own.

Whoever was wrong about their side opens the game again, and that adds another beginning. So does another device. The last one says which side the player was. Of all those for this side, the first one counts, with its strength and its time. Otherwise the app would find new blunders in old moves whenever a player has got better, and a blunder that they have solved would come again as soon as they open the game on another device.

The moves count as if the player had made them right before they opened the game, not when it was played. A blunder comes again three days after its move, and with the time of the game, hundreds of them would be due at once. When it was played is written in the beginning as well.
