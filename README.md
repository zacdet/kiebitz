# Freibauer

A chess trainer. So far it finds out in a short test how strong you are, plays mixed rounds with you that keep your rating up to date, and tells you which parts of your game are weaker or stronger than the rest. It lets you practise one theme at a time, and brings back what you have missed. The start page always names the one round to do next, and says why. It also gives you puzzles to solve, from easy to hard, shows why their solutions work, what follows a wrong move and why it was wrong, counts what you have solved, and has a board to try things out on.

## Start

You need [Node](https://nodejs.org) 26 (or 24) and [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm dev
```

This opens the app in your browser. `BROWSER=none pnpm dev` only starts the server.

## Puzzles

Most come from the [puzzle database of Lichess](https://database.lichess.org/#puzzles), which is in the public domain (CC0). `pnpm puzzles` chooses about 30,000 of them and writes them to `content/puzzles/`. For that it needs the whole database, 311 MB, which it downloads to `~/.cache/freibauer/` unless it is there already. The same database always gives the same choice.

They lie in [small packs by area and rating](docs/adr/0007-puzzles-come-in-small-packs-and-stay.md), and the app fetches only those in which the next puzzle may be. Progress names puzzles by their ids, so a puzzle that was in the app once stays there. `shipped.txt` lists them all, and `pnpm test` fails if one is missing.

The puzzles on strategy come from [a collection by neilgd](https://github.com/neilgd/chess-position-analysis-results) (MIT). Strong players have chosen them, named their themes and graded them in four steps. `pnpm strategy` downloads the collection and writes `content/strategy/strategy.json`.

## Rounds and rating

When you open the app for the first time, it asks how well you play and then gives you the placement test: 20 puzzles from tactics, calculation and endgame in turn, which adapt to you. Your self-assessment only decides how hard the first ones are. Even if it is wrong by 600 points, the range after the test holds in at least 9 of 10 cases and reaches at most 200 points to either side on average. `pnpm test` checks that with thousands of simulated players. You can leave the test at any time and go on later, or skip it and take it later from the page for practice. `src/session/placement.ts` describes it and says when the app offers it.

A mixed round has ten puzzles and does not name their themes beforehand. Eight come from tactics, calculation and endgame in turn, two are on strategy. Below a rating of 1200 and above 1800, too few puzzles on strategy would suit you, so all ten come from the other three. The puzzles are chosen so that you solve about six of ten.

Your rating is the strength that makes your last 200 results the most likely. It comes with a range that holds in 19 of 20 cases. The easiest puzzles have a rating of 400, so if yours is lower than that, the app says no more than “below 400”. Only the first attempt at a puzzle counts, and only in the test and in mixed rounds. Strategy has a scale of its own and does not change the rating.

Nothing of this is stored. `src/rating/rating.ts` calculates it from the list of results, and the same list always leads to the same numbers. `src/session/round.ts` says which puzzle comes next. That depends only on the results so far, the puzzles there are, the id of the round and, in the test, your self-assessment. `src/session/Flow.svelte` plays any round that is described this way.

## Profile

The profile shows your rating, the way it has come so far, and five boxes for every area of the game. The rating stands on a rank of the board, from 600 to 2200. If its range reaches beyond that, the numbers in the squares move along, but never below 0. Three filled boxes are your own average, and each one more or less stands for 100 points. The less is known about an area, the closer it stays to the average.

At first the boxes are pale. When an area seems to differ from the others, the page says that you are probably weaker or stronger there, and only when chance has become an unlikely reason, it calls that a weakness or a strength. If later results no longer support a word, the page goes back a step. Tactics, calculation and endgame are compared with each other, once there are 20 results in each of them. Strategy has a scale of its own, and the opening will need games, so the app never calls these two a weakness or a strength. If strategy is empty because your rating is below 1200 or above 1800, the page says so.

`src/profile/bars.ts` holds the rule. Its limits are set with simulated players, 2,000 for every case, and the tests look at the words after every round until there are 200 results in each area. A player who is equally strong everywhere ever gets a verdict in at most 10 % of all cases. An area that is 200 points behind becomes a weakness in at least 95 %, and one that is 100 points behind in at least 55 %.

## Practice

There are 23 exercises in five areas. `src/practice/exercises.ts` says which puzzles belong to each. A round has ten of them, and you can stop at any time. They get as hard as suits you at this very exercise. The puzzles on strategy hardly go below 1200 or above 1800, so the list says if they are hard or easy for you. Practice never changes your rating, because the name of an exercise gives half of the solution away.

Before the first puzzle, the board shows what the exercise is about: a position, a few moves, arrows and few words. This demo comes by itself as long as you have no result in the exercise, and also when you ask for it during a puzzle. `content/demos/` has one for each exercise, with its words in every language. `pnpm test` plays their moves and counts their words. Whether a move is a good one, only an engine can tell, so check every new demo with one.

Whatever you miss in a round comes again after three days under “Your mistakes”, until you solve it. That list keeps the latest 50 and begins with the easiest. What you miss outside of rounds does not count, because those puzzles are for everybody and many may be far too hard for you.

## What is next

The start page names one round and says in a sentence why it is next. While the placement test is due, that is the test. After practice it is a mixed round, and after the test or a mixed round it is practice. Rounds that you have chosen yourself count as well.

Every second practice is “Your mistakes”, as soon as five of them are due. Otherwise it is an exercise from tactics, calculation or endgame, whichever looks weakest, and within the area the one with the fewest attempts. There are three exceptions:

- As long as one of the three has fewer than six results, chance would decide which one looks weakest, so it is tactics.
- Once there are enough results, every third exercise is on strategy, at a rating from 1200 to 1800. It has a scale of its own, so it can never look weakest.
- If your last two exercises from the three were both from the area that would be next, and you have solved two more puzzles than expected, usually 14 of 20, another area has a turn. You are probably better by then than your rating says, which takes a while to follow.

An exercise on the opening never comes up by itself. The sentence claims no more than the profile does: as long as its boxes are pale, an area “may be” your weakest, after that it “probably” is, and only a weakness is called one.

`src/home/suggestion.ts` holds the rule. It needs the results, the time and the puzzles there are, and nothing is stored or left to chance. `pnpm test` checks it with fixed lists of results, and plays 40 rounds with each of four simulated players who do what it says.

## Why a solution works

After a puzzle the app says what the solution brings and marks on the board why it works: a fork, a pin, a skewer and so on. `src/why/` works that out from the position and the moves; only whether a puzzle ends in a clear advantage or in equality comes from its themes. It names a motif only where a rule proves it, and otherwise just the theme of the puzzle, because [a wrong reason does more harm than none](docs/adr/0005-a-reason-needs-proof-on-the-board.md). On strategy there is nothing to prove, so there it only ever names the theme. An exercise names one of its own themes before any other, unless that is only the material, as in pawn endgames.

## What a wrong move costs

After a wrong move the board plays the best reply, and the app says what the move costs: it leads to mate, it costs material, your position gets worse, or you have just missed a chance. Then the board goes back and shows [the better move](#why-a-move-was-wrong). `src/why/aftermath.ts` says when it is which, and how far the board plays on. On strategy there is only the solution, because nobody can say for sure what a quiet move loses.

The reply comes from [Stockfish](https://stockfishchess.org), in the small version of [Stockfish.js](https://github.com/nmrugg/stockfish.js) that runs in every browser. It starts with the first wrong move and stops when you go on. Each search looks at [the same number of positions everywhere](docs/adr/0008-the-engine-counts-positions-not-seconds.md), so the same move gets the same reply on every device. If it takes too long or does not work at all, the solution comes without the reply.

In the app, only `src/engine/` knows Stockfish. `scripts/engine-file.ts` changes one of its files a little and says why. `src/why/cases.json` holds wrong moves for which it is known what the app has to say, and what the engine finds there. After a new version of the engine, `pnpm why:cases` asks it again, and `pnpm test` shows whether the app still says the same.

`pnpm why:measure` shows how often the app is right. It draws wrong moves by chance, asks the engine the way the app does, and has it look again at ten times as many positions wherever the app speaks of mate or material. It takes about 25 minutes for 300 moves.

## Why a move was wrong

After the reply the board goes back to the position before the wrong move and shows the better one. There the app says in one sentence what you have missed, and marks it on the board: a mate, taking back, or a piece or a new queen that you could have won. `src/why/reason.ts` holds the rules. They look at the solution first, and then at what the engine finds after the wrong move. Whoever attacks the same pieces with the wrong move, or wins about as much, has missed nothing, so there the sentence does not stand. The engine looks twice, the second time at twice as many positions, and the sentence has to stand both times. Otherwise the app says that the reason is not certain, also if the engine takes too long. Only a mate needs no engine, because the solution itself proves it.

What the wrong move loses is not among the reasons. The board shows that with the reply, and the app says what it costs. Only a mate is worth saying twice: if the opponent gives mate after the wrong move and no reason is certain, the app says that instead.

Then the solution goes on, and the app says [why it works](#why-a-solution-works). A motif that was already there before the better move does not come up again, because it belongs to the reason. If that was not certain, the theme stands there instead.

`pnpm why:sample --seed 21` draws wrong moves by chance and writes down what the app says about each of them. That is how to find out whether the sentences are right. No puzzle can tell that twice: once somebody has looked at it to make the rules better, it says nothing about how good they are. `scripts/why-used.txt` names all of those, and the command adds the ones it draws.

## Progress

What you solve stays on your device: on the website in the browser, in a database called `freibauer`, and in the Mac app in `~/Library/Application Support/Freibauer/progress.jsonl`, [a file that only grows](docs/adr/0006-on-the-mac-progress-is-a-file-that-only-grows.md). The two do not see each other. If you want to put another file in that place, such as an older copy, quit the app first. The page behind the numbers on the profile saves progress as a file and reads such files in, also those from another device. Every result counts once, however often you read it in.

`src/progress/index.ts` says where progress is kept. Any other place has to pass the checks in `src/progress/storage.checks.ts` as well.

## Website

The website works without the internet. On the first visit the browser saves everything that belongs to the app, and as soon as all of it is there, the start page says “Ready offline”. It takes only a few files at a time, so whoever starts at once does not have to wait for all of them. Nobody has to keep a list for that: `scripts/service-worker.ts` takes every file the build has. A new version is loaded in the background and is there on the next visit. A page that is open stays as it is, so nobody is thrown out of a puzzle. Should such a page need puzzles that are gone by then, for example because the browser saves nothing, “Try again” loads the new version.

This is the work of `sw.js`, which stays with everyone who has been on the website. Browsers look for a newer one at the same address. So that address must never change, and a mistake in there is repaired by publishing a correct one. Only one kind of mistake keeps the correction out: a script that leaves requests without any answer.

If the website is ever to do without `sw.js`, the file still has to stay online for good, as a script that takes itself away: it calls `skipWaiting()` when it is installed, and then deletes what was saved and calls `registration.unregister()`. Without the first, an open window goes on showing the old version. And if the file were gone, everyone who has not been back in time would keep the old version for good.

`pnpm dev` does without it. To try it out, run `pnpm build` and `pnpm exec vite preview --port 4180`. The browser then keeps the app at that address too, so choose a port no other project needs.

### Deployment

The workflow `deploy.yml` publishes every merge into `main` on GitHub Pages once all checks have passed. It can also be started by hand. Only its job `deploy` puts anything online, so a green job `build` alone does not mean that the website is up to date. On pull requests, and as long as this repository is private, `deploy` is skipped.

`version.json` on the website names the commit that is online. The app never saves it. After a deployment, browsers may go on showing the last one for up to ten minutes. Which version somebody is using stands at the end of the page of sources.

## Mac app

```sh
pnpm mac:install
```

This builds the app and puts it into the folder “Applications”, or into another one: `pnpm mac:install ~/Desktop`. Building it takes Apple's Command Line Tools with Swift 6 (`xcode-select --install`), but not Xcode. The app runs on macOS 14.4 or newer. For a new version, quit the app and run the command again. Your progress stays.

Everything is inside the app, so it needs neither a server nor the internet. Its window shows the same pages as the website. `mac/Freibauer/` only adds what a page cannot do: the window, the menu, the dialogs for files and the file with your progress. `src/progress/mac-shell.ts` describes what the page asks for, so another shell could take its place.

If something goes wrong in the window, Safari shows its console in the menu “Develop”.

## Checks

| Command          | What it checks                                                                                                                                                   |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check`     | types and style (`pnpm format` corrects the style)                                                                                                               |
| `pnpm test`      | what is next, rounds, exercises, demos, rating, profile and progress, why solutions work, why moves are wrong and what they cost, all puzzles, sources and texts |
| `pnpm e2e`       | the whole app in Chromium and WebKit                                                                                                                             |
| `pnpm size`      | the app starts with at most 150 kB of JavaScript, packed with gzip                                                                                               |
| `pnpm mac:check` | the Mac app: progress, crashes, the chess engine, connections to the outside, memory (only on a Mac)                                                             |

The last three need browsers, once per machine: `pnpm exec playwright install chromium webkit`.

`pnpm mac:check` takes about ten minutes. You can go on working meanwhile: nobody sees or hears the app, and it gets a data folder of its own, so your progress stays as it is. Only what keeps the Mac busy, such as a build, can make the measurements at the end fail. The checks on GitHub do without a Mac, so the output of this one belongs into every pull request that changes `mac/`, `src/progress/` or the chess engine.
