# Puzzles come in small packs by area and rating, and stay

The app brings about 33,000 puzzles along. Those from Lichess lie in 61 packs, each with 400 to 700 puzzles of one area whose ratings lie within about 100 points. A round fetches only the packs in which its next puzzle may be, so the first puzzle waits for 20 to 40 kB and not for all 1.7 MB. Which puzzle comes next never depends on what was fetched before.

Results name puzzles by their ids, and what a player has missed comes again days later. So a puzzle that was in the app once stays there. Each folder has a list of all ids that were ever in it, the scripts refuse to leave one of them out, and a test fails if one is missing.

## Considered options

- **One pack for each exercise:** a puzzle can belong to several exercises, so it would lie in several packs, or one exercise would need the packs of others. A mixed round looks for an area and a rating and would have to fetch the packs of many exercises for a single puzzle.
- **One pack for everything:** simple, but every round would wait for all of it before its first puzzle.

## Consequences

An exercise searches the packs of its area and leaves out what does not belong to it. For a rare theme it may need packs from further away. A new choice from a newer database keeps every old puzzle, even one that players have come to dislike, so the supply only ever grows.
