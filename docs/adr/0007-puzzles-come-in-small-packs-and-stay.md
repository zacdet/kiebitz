# Puzzles come in small packs by area and rating, and stay

The app brings about 33,000 puzzles along. Those from Lichess lie in 61 packs, each with about 400 to 700 puzzles of one area. Most packs cover 100 points of rating. The first and the last one of an area cover up to 370, because few puzzles are that easy or that hard. The puzzles on strategy have a single pack.

A round fetches only the packs in which its next puzzle may be, and not all 1.7 MB. The first puzzle usually waits for one pack: 20 to 40 kB, or 74 kB on strategy. Where all areas are searched, it waits for one pack of each, 60 to 90 kB together. Which puzzle comes next never depends on what was fetched before.

Results name puzzles by their ids, and what a player has missed comes again days later. So a puzzle that was in the app once stays there. Each folder has a list of all ids that were ever in it, the scripts refuse to leave one of them out, and a test fails if one is missing.

## Considered options

- **One pack for each exercise:** a puzzle can belong to several exercises, so it would lie in several packs, or one exercise would need the packs of others. A mixed round looks for an area and a rating and would have to fetch the packs of many exercises for a single puzzle.
- **One pack for everything:** simple, but every round would wait for all of it before its first puzzle.

## Consequences

An exercise searches the packs of its area and leaves out what does not belong to it. If nothing there comes close to the strength of the player, it also searches packs that are further away, and those of other areas. A new choice from a newer database keeps every old puzzle, even one that players have come to dislike, so the supply only ever grows.
