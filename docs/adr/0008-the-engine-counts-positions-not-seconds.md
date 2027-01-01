# The engine counts positions, not seconds

What follows a wrong move, what the analysis board shows and what an opponent plays comes from the small version of Stockfish.js, which has a single thread. Every search looks at a fixed number of positions and starts with an empty memory: one million after a wrong move, two million to make sure of a reason, on the analysis board 100,000 and then three million for its three best moves together, at most 250,000 for a move of an opponent, or one million if it is the strongest one, and 100,000 to see whether a move in a game was a blunder, or one million if it looks like one. The review of a game looks at the moves of both sides in the same way. So the same wrong move gets the same reply and the same cost on every device and as often as you try, and a position the same best moves. Nor does it depend on the device how strong an opponent is. With a limit in seconds, a phone would say something else than a computer, and a busy computer something else than an idle one. Nobody could check whether what the app says is right.

## Considered options

- **Several threads:** faster, but no two searches are the same then. Browsers also allow it only with special headers, and GitHub Pages does not send them.
- **The large version:** stronger than anybody needs for a single reply, but almost 100 MB to load instead of 2.
- **Working everything out beforehand:** about 30,000 puzzles have far too many wrong moves for that.

## Consequences

The slower the device, the longer it takes: after a wrong move about one or two seconds on a computer. After five seconds the app goes on without the reply. Then it does not wait again until the engine has been in time once more. A search for which the engine has to be loaded first does not count for that.

The analysis board has no such limit, because nothing comes after it. There the short search says something almost at once, and that stays until the long one is over.

Whether a reason is certain, the engine finds out while the player searches on. Whoever wants the solution earlier waits for that, again for five seconds at most. In the placement test, where the solution comes by itself, the board does not wait for it. The reply and the cost come out the same on every device, but whether a reason is certain in time depends on the speed: a slow device says that the reason is not certain where a faster one names it. Only a missed mate needs no search and is always named.

After five seconds a game goes on as well, even if it is not clear by then whether the last move was a blunder. So on a slow device, a game may not stop where it would on a faster one. Once the device has had the time, the same moves were blunders on both. Once a game has stopped, the board waits next to the reply until the reason is certain, again for five seconds at most. A review does the same. Neither of them waits if the engine needed longer than that for a million positions the last time that somebody waited for it, be it here or at a puzzle. The player can go on at any time. A reason that comes later still appears, because nobody has to wait for it.

When a blunder comes again later, only the engine can tell whether another move is good enough. There the app waits as long as it takes, because the move has to count for the same on every device. If the engine does not work, the move does not count at all.

There is one engine for everything, and it does one search at a time. What somebody waits for comes first: a search in the background stops for it and later begins anew. So what that finds does not depend on whether anything came in between.

Nor does it depend on when the engine was started. That helps the review of a game and the analysis board, which have it search for longer than anything else in the app does. After a while, WebKit translates the largest part of the engine a second time, and that takes a lot of memory for a moment. So the review unloads the engine before it begins and after every 20 million positions, and loads it anew. For a moment, that takes a lot of memory as well, so there is a rest of a second and a half before it and of a second after it. At the end the review unloads the engine once more, and all of its memory is free again. The list of games does the same, because it takes a lot itself if there are many of them. On the analysis board, where somebody may go through a whole game, the engine starts anew after 20 million positions as well. There somebody waits for it, but nearly always the short search has said something by then. If somebody goes on looking at the same position for five seconds after the last answer, the engine is unloaded as well, until they look at another one.

One million positions are enough to say what a wrong move costs, but not how it has to go on. So only the first move is called the reply. Everything after it is shown as one way it can go on. We drew 300 wrong moves by chance, only from puzzles that had no part in making the rules, and looked again at ten times as many positions: mate still followed in 13 of 13 cases, and material was still lost in 78 of 83. `pnpm why:measure` does the same with a new sample.

Another version of the engine finds other moves. After an update, the known cases have to be asked again (`pnpm why:cases`, `pnpm analysis:cases`, `pnpm blunder:cases` and `pnpm game:cases`), and the opponents have to be measured again (`pnpm opponents:measure`).
