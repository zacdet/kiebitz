# Contributing

Everybody is welcome to help. If you have found a mistake or have an idea, open an issue. If you have made an example for the board, an exercise or some code, open a pull request. Before anything that takes more than a day, ask in an issue, so that nobody does it for nothing. Whatever you contribute comes under the [licence](LICENSE) of everything else in here.

Write in English or German, whichever you like. Most tickets are in German, and [GLOSSARY.md](GLOSSARY.md) has the words they use in both languages. The code uses the same words.

## Setting up

Install and start the app as in the [README](README.md#start). `BROWSER=none pnpm dev` only starts the server. The checks in real browsers need two of them, once per machine: `pnpm exec playwright install chromium webkit`.

## Checks

<!-- In alphabetical order, so that two branches rarely add a line at the same place. -->

- `pnpm check`: types and style (`pnpm format` corrects the style)
- `pnpm e2e`: the whole app in Chromium and WebKit
- `pnpm mac:check`: the Mac app: progress, crashes, the chess engine, connections to the outside, memory (only on a Mac)
- `pnpm size`: the app starts with at most 150 kB of JavaScript, packed with gzip
- `pnpm test`: the rules of the app, all puzzles, the screenshots it can read, the sources and the texts

A part is often enough while you work: `pnpm test demos` or `pnpm e2e demo --project=chromium`. GitHub runs all of them for every pull request, except those that need a Mac, and also the tests of [the calibration](content/calibration/README.md) in Python, as far as they do without its data. [AGENTS.md](AGENTS.md) says how long each of them takes and what has gone wrong with them before. It is for AI tools, but the traps are the same for everybody.

GitHub does without a Mac, so the output of `pnpm mac:check` belongs in every pull request that changes `mac/`, `src/image/`, `src/progress/` or the chess engine. It takes about 40 minutes. You can go on working meanwhile: nobody sees or hears the app, and it gets a data folder of its own, so your progress stays as it is. Only what keeps the Mac busy, such as a build, can make it fail: the measurements at the end, and the check of the chess engine, because [the app does not wait long for a reply](docs/adr/0008-the-engine-counts-positions-not-seconds.md).

The browser tests have [a font of their own](scripts/test-font.ts), so every text is as wide on your computer as on GitHub. It is one of the widest: what fits there fits with other fonts as well. `e2e/every-page.spec.ts` visits all pages in both languages, in small windows and with large letters. [A new page](#a-new-page) is in it by itself. Only its tab has to be added there, and whatever follows after a slash, as in `#practice/mistakes`.

`e2e/board-width.spec.ts` knows how wide the board was in ten windows before the app got its tabs, on every kind of page that has one. It must not get any smaller than that, nor than it has been since then. Whoever makes it larger writes down in the test how wide it is now.

A new rule needs a check that fails without it. Break the rule once on purpose and see for yourself.

Where `pnpm test` covers the code, `pnpm proof` does that for you: it puts small faults into the files that you have changed, one at a time, and shows those that no test notices. Some of these are harmless, all others need a test. Your files stay as they are. [`scripts/proof.ts`](scripts/proof.ts) says how to name other files or faults of your own.

If a page in the pictures of the README looks different now, `pnpm images` takes all of them again, with progress that is made up and a game from Lichess.

## What is where

<!-- In alphabetical order, so that two branches rarely add a line at the same place. -->

- `content/`: the puzzles, the demos and the names of openings
- `docs/adr/`: decisions, and why they were made
- `docs/example-games.json`: [real games](#why-a-move-was-wrong) that you can read in, to see what the app says about a blunder
- `e2e/`: the checks in real browsers
- `mac/`: the window around the app on a Mac
- `scripts/`: what chooses the puzzles, gets the names of openings, asks the engine, has the opponents play each other, teaches the recogniser, puts the website together and tests the tests
- `src/analysis/`: the analysis board: who is better, the best moves, the list of moves and setting up a position
- `src/blunder/`: whether a move in a game is a blunder, and what it leads to
- `src/board/`: the board: moves, putting pieces anywhere, arrows and circles, stepping back and forth
- `src/engine/`: the chess engine. Nothing else in the app knows that it is Stockfish, except the rule that makes opponents weaker
- `src/exercise/`: one puzzle, one blunder or one demo on the board, and where the next puzzle comes from
- `src/frame/`: what stands around every page: the tabs, the way back and what the page is called
- `src/game/`: a game against an opponent: how it goes on, what the opponent plays and how strong it is, how the game stops after a blunder and how it ends. Also who suits the player, the list of all games, and reading in those that were played elsewhere
- `src/home/`: the start page and what is next
- `src/i18n/`: the texts, in every language. Those of a demo stand next to its moves. Also which language the app speaks
- `src/image/`: reading a position from a screenshot
- `src/offline/`: how the website works without the internet
- `src/openings/`: what the opening of a game is called
- `src/parts/`: [what all pages have in common](#what-a-page-is-made-of): buttons, boxes and rows, and the board with its text
- `src/practice/`: the exercises and “Your mistakes”
- `src/profile/`: the profile, and a page for every opening on it
- `src/progress/`: what is kept, and saving it as a file
- `src/rating/`: the rating, the Elo against the computer, and their ranges
- `src/review/`: looking back at a game: its curve, its phases, how accurate both sides were, and the player’s blunders
- `src/session/`: rounds: the placement test, mixed rounds and what they have in common
- `src/sources/`: the page that names everything the app is made of
- `src/why/`: why a solution works, why a move was wrong and what it costs

Nearly all rules of the app are in files that end in `.ts`, most of them with a test next to it. Files that end in `.svelte` show what these say.

## A new exercise

An exercise is a name for one or more themes of the puzzles. “Attack on the queenside” is not among them yet, although there are puzzles for it. This is how it would come in:

1. Add it to the list in `src/practice/exercises.ts`, below `defence`:

   ```ts
   { key: 'queensideAttack', area: 'tactics', themes: ['queensideAttack'] },
   ```

   Results and addresses contain the key, so it must never change. From now on `pnpm check` fails and says what is missing. Run it again after every step.

2. Give it a name in `src/i18n/en/practice.ts`, and a German one in `src/i18n/de/practice.ts`:

   ```ts
   queensideAttack: 'Attack on the queenside',
   ```

   ```ts
   queensideAttack: 'Angriff am Damenflügel',
   ```

3. Give it [an example on the board](#a-new-example-on-the-board).

4. Say in `content/exercises.test.ts` which puzzles are to be in it:

   ```ts
   queensideAttack: has(/^queensideAttack$/),
   ```

   Now `pnpm check` passes, but `pnpm test exercises` does not yet: it wants to know that there is one more. The beginning of the same file says how many exercises there are in tactics and how many in all, and the README names that number as well.

Then `pnpm test exercises` passes, if at least 50 puzzles belong to it. If there are too few, `pnpm puzzles` [chooses more](#puzzles). The rest comes by itself: the list, the rounds, what is next, and that it works without the internet.

## A new example on the board

Every exercise has one example: a position, a few moves, arrows and very few words. The code calls it a demo. `pnpm check` fails as long as an exercise has none. This one belongs to the exercise above and goes into `content/demos/tactics.ts`:

```ts
queensideAttack: {
  fen: '2kr3r/pp1nqppp/2p1p3/8/5B2/5Q2/PPP1BPPP/3R2K1 w - - 0 1',
  source: 'classic',
  steps: [
    {
      marks: 'f4b8',
      text: {
        de: 'Dein Läufer lässt den König nicht mehr heraus.',
        en: 'Your bishop does not let the king out any more.',
      },
    },
    {
      move: 'f3c6',
      marks: 'c6c8',
      text: {
        de: 'Deine Dame reißt die Mauer auf: Schach!',
        en: 'Your queen breaks up the wall: check!',
      },
    },
    {
      move: 'b7c6',
      marks: 'e2a6',
      text: {
        de: 'Der Bauer muss nehmen. Jetzt ist der Weg frei.',
        en: 'The pawn has to take. Now the way is open.',
      },
    },
    {
      move: 'e2a6',
      marks: 'a6c8 f4b8',
      text: {
        de: 'Matt! Deine Läufer decken jedes Feld.',
        en: 'Checkmate! Your bishops cover every way out.',
      },
    },
  ],
  question: {
    de: 'Frag dich: Welcher Bauer schützt den König?',
    en: 'Ask yourself: which pawn protects the enemy king?',
  },
},
```

`src/exercise/demo.ts` explains every part of it. A good example keeps to these rules:

- It has three to seven steps and then a question. The first step says what stands out in the position. Then come the move, the reply and what the move has brought. The question helps with every puzzle of the exercise.
- The player has White and moves first.
- A step has at most 12 words and names no squares. Arrows and circles show what is meant.
- The position is made up, or it comes from the first moves of a well-known opening or a pattern that is so old that it belongs to everyone. `source` says which. Nothing comes from a book, a course or a video.

`pnpm test demos` counts the steps and the words and plays the moves. It fails, for example, if a move is against the rules or a step has 13 words. Whether a move is a good one, only an engine can tell, such as that of the [analysis board of Lichess](https://lichess.org/analysis). Then have a look: start the app and put `#practice/queensideAttack` at the end of the address. The example comes by itself as long as you have no result in the exercise, and later with the button “Example”.

A better example for an exercise that is already there takes the place of the old one. “Development and initiative” could do with one: two of three puzzles in there are about the initiative, but the example only shows development.

## A new page

Everything stands on a page that belongs to one of the five [tabs](GLOSSARY.md#getting-around). This is how the page “Sources” has got there:

1. Every folder lists its pages in its `pages.ts`, each with its address, and `src/App.svelte` takes them from there. Of all of them, it only knows the two that the app may begin with:

   ```ts
   '#sources': { tab: 'profile', page: Sources },
   ```

2. At its beginning, the page says what it is called and where the arrow at the top leads:

   ```svelte
   <PageName name={t.sources} back="profile" />
   ```

   The name is the heading of the page and the title of its document. Where nobody needs to see it, `isHidden` leaves it to screen readers. The arrow leads to the first page of a tab, to any other address, or one step back on the same page. A page without `back` has no arrow. If a part of the page has another name, such as a game that has begun, it brings a `PageName` of its own, and as long as that is there, it counts. `src/frame/PageName.svelte` has the details.

3. It is put together from [the parts](#what-a-page-is-made-of) that all pages have in common. If it has no board, a `div` with the class `column` goes around all of it, so that it is as wide as the others. If it has to load something first, `src/exercise/Loaded.svelte` says so if that fails, with a button to try it again.

4. `e2e/every-page.spec.ts` lists the tab that every page belongs to, and `e2e/tabs.spec.ts` its name and where the arrow leads.

The rest goes for it by itself: the size of its letters, the edges of the window and the colours come from `src/app.css` and `src/App.svelte`. Enter clicks on its main button, a double click never reaches the page after it, and every page begins at its top. `e2e/every-page.spec.ts` finds it in `pages.ts` and checks all that is said [below](#what-a-page-is-made-of) about text, fingers and buttons, in both languages, by day and by night, in small windows and with large letters. Only what there is to see after something has happened has to be added there.

At the top and, in a narrow window, at the bottom, the bar and the tabs take some of the height. `src/app.css` says how much: `--taken` is both together. Whatever stays in its place while the page scrolls, or is as high as the window, has to leave them that. Where the body scrolls instead of the window, as in `src/game/LongList.svelte`, it needs a `scroll-padding` of its own, or the keyboard leads to lines behind the bar.

### What a page is made of

The parts are in `src/parts/`, and each of them says at its top what it is for. `src/app.css` has their colours. `e2e/pages/parts.html` shows them in every state, and `e2e/parts.spec.ts` checks them there. Two are not on it: `e2e/board-width.spec.ts` checks `BoardAndText` on the pages that use it, and `BoardAndList` has a page of its own, `e2e/pages/board-and-list.html`, with `e2e/board-and-list.spec.ts`.

- `BoardAndList`: a board, what always stays in sight, and a list that scrolls on its own. See below when to take it.
- `BoardAndText`: a board, and its text below or beside it, whichever leaves more room to the board. `below` reserves the height for the text, so no message ever makes the board smaller.
- `Box`: a box around what belongs together, with a name above it and a sentence below. `BoxRow` is one row in it. It may lead somewhere, answer a question, do something like a button, have a second line and show in colour how many of something wait there. With `ofTerms`, the box holds names and their numbers instead, as after [a round](src/session/Outcome.svelte).
- `Choice`: a few things side by side, of which one is chosen.
- `GreyButton`: any other button. Like a row, it can stay chosen.
- `MainButton`: the one thing to do next. It is the only button in colour, and a page has at most one of them in sight. Only before a game there are two, and Enter does nothing.

A list that may have thousands of rows is no `Box`: [`src/game/LongList.svelte`](src/game/LongList.svelte) looks like one, but it has to be a child of `main` itself, with nothing around it. Otherwise the Mac app needs up to 70 MB more. Whatever stands above it has a `column` of its own.

A page with a board takes one of these two:

- **`BoardAndText`** if what stands next to the board is short, and one knows how long it can get: a message, a reason, a few buttons. The board gets all the rest of the window, and the text goes wherever that makes the board larger. The start page does it that way, and so do [every exercise](src/exercise/Stage.svelte), also while it loads and as an example, and [a game](src/game/GameBoard.svelte).
- **`BoardAndList`** if something next to the board can become as long as it likes, such as the moves of a game. In a window of 360 x 640 pixels or more, the page never scrolls, only the list does. The tools stand below the board and the list at its right. A wide window has both at the right, a high one has them side by side below the board, and a narrow one below each other. A bar can stand at the edge of the board. Whatever has to stay in sight belongs to the tools, and they must not get so high that nothing is left for the list: below the board, both share 224 pixels, and 196 on a phone. Where there is more than fits even so, as beside a picture to compare, `isLong` lets a narrow window scroll after all, and the board stays in sight. And where the list has too much in it for a finger in a narrow column, `isWide` puts it below the tools.

Enter does the same as a click on the main button. It does nothing if

- somebody holds the key down, also on the button itself, or another one with it,
- it is pressed several times in a row, and the first time has already led to another page, whatever it did there,
- a link, a button or a field is chosen with the keyboard, because then the key belongs to that,
- a question is open, such as which piece a pawn becomes, unless something else hides it,
- the button is disabled or hidden, or something lies on it, or there are two of them.

A click with the mouse on a tab, or on a button or a checkbox of a page, does not choose it. Only in a long list it does, because keys such as End reach that from something inside it. `src/parts/main-button.ts` has all of this, so a page has nothing to do for it.

Text has a contrast of at least 4.5 to 1, by day and by night, and at least 11 pixels. Whatever a finger can touch has at least 44 pixels in both directions. `e2e/every-page.spec.ts` checks that, and the button in colour, on every page.

## How it works

### A game and all that comes of it

These are the folders that a game goes through, and where to begin reading in each of them. The sections below say more.

- **The game:** `src/game/game.ts` works out everything from a list of entries that never change. `playing.ts` says whose turn it is and lets the opponent move, and `opponents.ts` how each of the eight chooses. [More](#playing-against-the-computer)
- **The blunder check:** After every move of the player, `src/blunder/check.ts` decides whether it was a blunder, and `src/game/halting.ts` what the board shows if the game stops there. Why it was wrong comes from `src/why/game.ts`. [More](#stopping-at-blunders)
- **The review:** `src/review/reviewing.ts` has the engine look at what it has not seen yet, and `review.ts` makes the curve, the phases and the numbers of it. [More](#looking-back-at-a-game)
- **Games from elsewhere:** `src/game/game-file.ts` finds them in a file and `pgn.ts` reads them. After that, they are games like all others. [More](#reading-in-games)
- **The picture:** `src/image/find-board.ts` finds the board on a screenshot, `net.ts` reads its squares and `decide.ts` says what is not certain. Its position goes to the analysis board in `src/analysis/`. [More](#reading-a-screenshot)

Whoever needs the chess engine asks `src/engine/`, and every game is kept by `src/progress/`. `e2e/everything.spec.ts` takes one way through all of it, without the internet.

### Getting around

The same five tabs are on every page, and each leads to its first page. A game that is not over goes on there, and so does the placement test. A round that has begun does not: what you have solved counts, but the next one begins anew. Whoever clicks on the tab of a page that is its first one already stays there, and nothing is lost: neither a game that has just ended nor a position on the [analysis board](#analysis-board) with all its moves.

On every other page, an arrow leads one level up, such as from an exercise to “Practise”, and says so to screen readers. A double click on it is still one step. Only from a game does it depend on where you have come from: “Your games”, the file that you are reading in or an opening.

### Rounds and rating

When you open the app for the first time, it asks how well you play and then gives you the placement test: 20 puzzles from tactics, calculation and endgame in turn, which adapt to you. Your self-assessment only decides how hard the first ones are. Even if it is wrong by 600 points, the range after the test holds in at least 9 of 10 cases and reaches at most 200 points to either side on average. `pnpm test` checks that with thousands of simulated players. You can leave the test at any time and go on later, or skip it and take it later from the page for practice. `src/session/placement.ts` describes it and says when the app offers it.

A mixed round has ten puzzles and does not name their themes beforehand. Eight come from tactics, calculation and endgame in turn, two are on strategy. Below a rating of 1200 and above 1800, too few puzzles on strategy would suit you, so all ten come from the other three. The puzzles are chosen so that you solve about six of ten.

Your rating is the strength that makes your last 200 results the most likely. It comes with a range that holds in 19 of 20 cases. The easiest puzzles have a rating of 400, so if yours is lower than that, the app says no more than “below 400”. Only the first attempt at a puzzle counts, and only in the test and in mixed rounds. Strategy has a scale of its own and does not change the rating.

`src/session/RoundEnd.svelte` is the outcome of a round. It says how many puzzles you have solved and where you can go from there, and shows what else the kind of round has to tell: your rating after the test and a mixed round, or how things stand with an exercise or your mistakes. In the test, the way to skip it has a place of its own at the bottom of the page, which the board leaves free, so nothing ever covers or moves it.

Nothing of this is stored. `src/rating/rating.ts` calculates it from [the list of results](docs/adr/0003-progress-is-a-list-of-results.md), and the same list always leads to the same numbers. `src/session/round.ts` says which puzzle comes next. That depends only on the results so far, the puzzles there are, the id of the round and, in the test, your self-assessment. `src/session/Flow.svelte` plays any round that is described this way.

### Profile

The profile shows your rating and how many puzzles you have solved, the way the rating has come so far, five boxes for every area that has puzzles, and [your openings](#openings). Next to the rating is [your Elo against the computer](#elo-against-the-computer), as soon as one of your games counts. At the very bottom, a box leads to everything about the app itself: [the language](#language), the page that saves and reads in [your progress](#progress), and the sources. It is there for everybody, also while the app is still reading or if it cannot read anything. The rating stands on a rank of the board, from 600 to 2200. If its range reaches beyond that, the numbers in the squares move along, but never below 0. Three filled boxes are your own average, and each one more or less stands for 100 points. The less is known about an area, the closer it stays to the average.

At first the boxes are pale. When an area seems to differ from the others, the page says that you are probably weaker or stronger there, and only when chance has become an unlikely reason, it calls that a weakness or a strength. If later results no longer support a word, the page goes back a step. Tactics, calculation and endgame are compared with each other, once there are 20 results in each of them. Strategy has a scale of its own, so the app never calls it a weakness or a strength. If strategy is empty because your rating is below 1200 or above 1800, the page says so.

Results, games and the names of openings arrive one after the other, and nothing on the page moves then. As long as something is missing, the last box waits below the window. If somebody is already there, the page scrolls along with whatever comes above it, as `src/profile/steady.ts` does it. An Elo that takes more than a second has its place from then on.

`src/profile/bars.ts` holds the rule. Its limits are set with simulated players, 2,000 for every case, and the tests look at the words after every round until there are 200 results in each area. A player who is equally strong everywhere ever gets a verdict in at most 10 % of all cases. An area that is 200 points behind becomes a weakness in at least 95 %, and one that is 100 points behind in at least 55 %.

### Openings

Puzzles say nothing about how you open a game, so the profile lists the openings you have played instead. Those with White and those with Black are apart, the five most frequent of each come first, and the last row shows the others. For each of them you see how many games there were, how they have ended, and how you stood on average when the opening was over. That comes in the words of the analysis board, such as “slightly better”, and with the same limits. The list never says that an opening is a strength or a weakness of yours, and with fewer than five games it says that they tell little. A click on an opening shows the position from which on it has its name, and its games. From there, a click leads to the [review](#looking-back-at-a-game) of a game, which names the opening above the moves.

Every game counts that is over and has begun with the usual position. How you stood is only known if the engine has looked at the position in which the middlegame begins, and if the game has got there. Otherwise, only the result of the game counts.

What a position is called does not depend on the moves that have led there. So `src/openings/openings.ts` takes the last position of a game that has a name. An opening on the list includes all of its variations: a “Sicilian Defense: Najdorf Variation” is a Sicilian Defense. The review names the variation as well.

To find out how a game has begun takes all of its entries. So the app remembers that together with [its blunders](#your-mistakes): the first moves, and how you stood after the opening. As long as it has not looked through all of your games, the numbers are too small, and the profile says so above them. It does the same if some of them cannot be read. The name is not among it, because that may change with [the collection](#names-of-openings), and the start page would have to load all of them. They only come with the profile and the review. `src/profile/naming.ts` finds those of your games, with a short rest after every 50 of them, and `src/profile/own-openings.ts` puts the list together.

### Practice

A round has ten puzzles of one exercise, and you can stop at any time. They get as hard as suits you at this very exercise. The puzzles on strategy hardly go below 1200 or above 1800, so the list says if they are hard or easy for you. Practice never changes your rating, because the name of an exercise gives half of the solution away.

“Single puzzle” under “Practise” gives puzzles outside of rounds, from easy to hard. What you miss there does not come again, because they are for everybody and many may be far too hard for you.

### Your mistakes

Whatever you miss in a round comes again after three days, until you solve it. So does every blunder from your games, even if the game has stopped there and you have found something better at once. Every position is on the list only once. No more than 50 are due at the same time, the latest ones, and the others follow as soon as you have solved some. A round begins with the blunders and goes on with the puzzles, from easy to hard.

At a blunder, the board shows the position before it, and one move is enough. It is solved if your first move is good enough: `src/blunder/check.ts` allows it to be worse than the best one by 4 of 100 winning chances, after a million positions before and after it, for a player as strong as you were when the game began. After any other move you see the reply and search on, as at a puzzle. At the end, the board shows the best move, with the reason if that is certain. `src/exercise/instead.ts` asks the engine for all of this. If the engine does not start, your move does not count, and you can have the solution shown.

An attempt at a blunder is no result, but [an entry of the game](docs/adr/0009-games-are-kept-beside-the-results.md). So it changes neither your rating nor a standing or the profile. `src/practice/mistakes.ts` works out the list from the results and the games, and the same ones always lead to the same list.

Which blunders a game has follows from its entries, so that belongs neither to your progress nor into a file with it. But to find out takes all entries of the game, and nobody can wait for hundreds of games whenever the start page opens. So `src/game/past-blunders.ts` looks through every game only once, and `src/progress/known-blunders.ts` remembers in `localStorage` what it has found there. When something is added to the game, or the app has another version, it looks again. It also does so after a week, because what it remembers may be wrong: a browser that crashes can lose what was written there last, and on a Mac somebody can [put another file](#progress) in the place of the games. If something in the game could not be read or written, what it finds there only counts until the app ends. The page waits for ten games at most. If there are more, such as after you have read in a file, they follow in the background, with a short rest after each. Until then, the page counts only those that it knows.

Only games that are over count here. As long as one goes on, the list would tell you where to take something back. Nor does a move that the engine has not looked at so far. It does so when you [look back at the game](#looking-back-at-a-game).

### What is next

The start page names one round or one game and says in a sentence why it is next. While the placement test is due, that is the test. After practice it is a mixed round, and after the test or a mixed round it is practice. Rounds that you have chosen yourself count as well. The board beside it is a picture: the first step of the example that the exercise has, and the starting position for everything else.

After every three rounds without a game, it is a game: the one that you have not finished yet, or another one against the opponent who [suits you](#elo-against-the-computer). Whoever plays another round instead gets the usual suggestions, and after three more rounds it is a game again. As long as you have neither finished the test nor begun any game, it is always a round. To [read in a game](#reading-in-games) does not count as playing one.

Every second practice is “Your mistakes”, as soon as five of them are due, from rounds and from games together. Otherwise it is an exercise from tactics, calculation or endgame, whichever looks weakest, and within the area the one with the fewest attempts. There are three exceptions:

- As long as one of the three has fewer than six results, chance would decide which one looks weakest, so it is tactics.
- Once there are enough results, every third exercise is on strategy, at a rating from 1200 to 1800. It has a scale of its own, so it can never look weakest.
- If your last two exercises from the three were both from the area that would be next, and you have solved two more puzzles than expected, usually 14 of 20, another area has a turn. You are probably better by then than your rating says, which takes a while to follow.

An exercise on the opening never comes up by itself. The sentence claims no more than the profile does: as long as its boxes are pale, an area “may be” your weakest, after that it “probably” is, and only a weakness is called one.

`src/home/suggestion.ts` holds the rule, and `src/home/next-game.ts` the part about games. All they need is the results, the games, the time and the puzzles there are, and nothing is stored or left to chance. If no game is next and the last round was no practice, they also need [what the games say](#your-mistakes) about your blunders. They ask for that last, because it takes longest. `pnpm test` checks them with fixed lists of results and games, and plays 40 rounds, and the games between them, with each of four simulated players who do what they say.

### Why a solution works

After a puzzle the app says what the solution brings and marks on the board why it works: a fork, a pin, a skewer and so on. `src/why/` works that out from the position and the moves; only whether a puzzle ends in a clear advantage or in equality comes from its themes. It names a motif only where a rule proves it, and otherwise just the theme of the puzzle, because [a wrong reason does more harm than none](docs/adr/0005-a-reason-needs-proof-on-the-board.md). On strategy there is nothing to prove, so there it only ever names the theme. An exercise names one of its own themes before any other, unless that is only the material, as in pawn endgames.

### What a wrong move costs

After a wrong move the board plays the best reply, and the app says what the move costs: it leads to mate, it costs material, your position gets worse, or you have just missed a chance. Then the board goes back, and [you search on](#searching-on). `src/why/aftermath.ts` says when it is which, and how far the board plays on. On strategy the board goes back at once, because nobody can say for sure what a quiet move loses.

The reply comes from [Stockfish](https://stockfishchess.org), in the small version of [Stockfish.js](https://github.com/nmrugg/stockfish.js) that runs in every browser. It is only loaded when something needs it, such as the first wrong move, and its search stops when you go on to the next puzzle. Each search looks at [the same number of positions everywhere](docs/adr/0008-the-engine-counts-positions-not-seconds.md), so the same move gets the same reply on every device. If it takes too long or does not work at all, the board goes back without the reply.

### Searching on

After a wrong move the solution does not come by itself. You search on for as long as you like, and every other wrong move gets its reply as well. Three buttons are there from the first wrong move on:

- “Your move” shows your last wrong move and the reply to it once more, also when you know the solution already.
- “Hint” marks the piece that has to move.
- “Show solution” plays the solution, from the position that you have reached.

When a blunder comes again, “Your move” is there even if you have found something better at once: it shows what you played in the game. “Hint” and “Show solution” are there as well if the engine does not start, because then nobody can tell which moves are wrong.

Nothing else gives the solution away, not even stepping forward through the moves. How it goes on after the reply may lead to a move that you have yet to find, so the board stops before that. Only in the placement test does the solution still follow the reply by itself.

The first wrong move settles the result: the puzzle is not solved. That is kept at once, and whatever you do afterwards changes nothing about it. `src/exercise/attempt.ts` says what the board shows at every step and what you can do there. `src/exercise/solving.ts` adds the time: how long the board waits before it goes on, and what it asks the engine.

### Why a move was wrong

A wrong move loses something, or it misses something, and often it does both. The app says each of them where it belongs, in one sentence that never changes while you read it.

What the move loses stands next to the reply. The board shows it there, so it gives nothing away. `src/why/lost.ts` holds the rules for three sentences: the mate was already a threat, a piece falls that was already under threat, or the piece that has just moved gets taken on its new square. Something was a threat if the opponent could have done the same without your move, and if the better move would have stopped it. The sentence only stands if the piece is most of what the move loses, and a mate within eight moves weighs as much as a queen. If that is not certain, nothing stands there, apart from a mate: that the opponent gives mate, the board has just shown.

In a game, the app also says with which motif the opponent wins something: a fork, a skewer, a pin, a discovered attack or a passed pawn. `src/why/their-motifs.ts` holds these rules, and they only count where none of the three sentences above stands. The motif has to begin with the reply and to pay off with the opponent’s next move at the latest. What falls has to be worth more than a single pawn, and it has to be most of what the move loses. If the opponent could have taken it before the reply as well, the app says nothing, even if only a check has kept them from it. With a skewer, the piece in front must not be able to cover the one behind it, wherever it goes. Whether any of this was already a threat, the app does not say. If the opponent can give mate within five moves, it does not speak of a motif either. The board proves the sentences about motifs: red arrows show which of your pieces the opponent attacks, or where their pawn runs, and a blue circle marks what falls or what the sentence is about. They belong to the reason and are kept with it. The engine looks twice, and the second look may find another reply. The board shows the one from the first look, so the arrows come from there as well. A reason without them still has its sentence.

If the opponent gives mate within five moves, and only your move has made that possible, the app says in a game how: the piece that has moved held off the mate before, it now takes the escape square from your king, or it stands in the way. Or your king has walked into the mate, unless that is mate at once, because then the board shows it. `src/why/allowed-mate.ts` holds these rules. The line of the engine has to end in mate, and the opponent has to give check with every move. If they could already have given mate within five moves without your move, no matter how it begins, the app does not say any of this. The board looks for such a mate with a check in every move. One with a quiet move would take it a second or more, so once both looks of the engine have led to such a sentence, the engine looks once more: at a million positions from the one before your move, but with the opponent to move. If it does not answer, the app says nothing. A review does not keep what comes of this look, because that position was never in the game, so it asks again the next time. Only if you were in check, nobody can tell, because you had to do something about that.

Then it looks whether the piece really is to blame. It held off the mate if the same reply would have led to mate before your move, had the piece not been there, or if the last position would be no mate with it back on its old square. But if your king could have gone where the piece stands now, that is to blame as well, and the app says nothing. It takes the escape square or stands in the way if your king had a way out in that position without it, and only that way. `src/why/mate-search.ts` tries a fixed number of moves for all of that. If they are not enough, the app says nothing. No arrows go with these sentences.

Your move can also leave another piece behind, or a pawn: the piece that has moved covered it, or it stood between it and what takes it now. In a game, the app says which of the two it was, wherever nothing else stands next to the reply. If both are true, it says that the piece stood in front, because until then the reply was not possible at all. `src/why/cover.ts` holds these rules. The reply itself has to take what falls, and the board has to prove that your move is to blame: with your piece on its old square, no capture there would have won anything, whatever takes first, and with that piece taken off the board, one would have. If it falls after the best move as well, or if you were in check, the app says nothing. Castling counts as a move of the king, so it does not say what the rook has covered. No arrows go with these sentences either.

A single pawn is too little for the three sentences at the start. So in a game, the app says as a kind of its own that a pawn was already under threat, by the same rule, but from a loss of one pawn on. Sometimes a piece falls there and only a pawn is missing in the end, and then the sentence names the piece. Wherever a sentence is about a pawn, no more than that may be at stake: nothing bigger falls later on, the best move wins no more than a pawn and loses none, and the engine does not say that the move costs five pawns or more. `lostPawn` and `isAboutPawn` in `src/why/lost.ts` hold these rules, and `unlessMoreThanAPawn` in `src/why/game.ts` the last one.

What you have missed would give the solution away. So the app only says it once the better move is there, whether you have found it or had the solution shown. The sentence is about your last wrong move in this position, and marks on the board go with it: a mate, taking back, or a piece or a new queen that you could have won. `src/why/reason.ts` holds the rules. They look at the solution first, and then at what the engine finds after the wrong move. Whoever attacks the same pieces with the wrong move, or wins about as much, has missed nothing, so there the sentence does not stand. If no such sentence is certain, the app says so, unless it could tell what the move loses. That does not come up again here: next to the better move, it would sound as if that one were to blame.

The engine looks twice, the second time at twice as many positions, and a sentence has to stand both times. Only a mate needs no second look, because the moves prove it to the end. If it takes a moment to tell what the move loses, the board waits at the reply, and the app says that it is still checking the reason. What you have missed, it checks while you search. Whoever wants the solution or finds the better move before that waits as well. Whoever steps on by hand does not wait at all, and reads the sentence as soon as it is certain. Nobody waits for longer than five seconds. After that the board goes on, and what the move loses only comes up in “Your move”. What you have missed is not certain then, so there are [fewer reasons on a slow device](docs/adr/0008-the-engine-counts-positions-not-seconds.md). In the placement test nobody waits, and the app says nothing about what the move loses. When a game stops at a blunder, or its review plays through one, the board waits next to the reply just as long. If the reason comes later, its sentence still appears there.

Then the solution goes on, and the app says [why it works](#why-a-solution-works). A motif that was already there before the better move does not come up again, because it belongs to the reason. If that was not certain, the theme stands there instead.

`src/why/game.ts` does the same for a move in a game, with the kinds that have [passed their test there](#how-often-the-reasons-are-right). There is no solution there, so the best line that the engine finds takes its place. If that one loses about as much, the move is not to blame for it. Even a mate has to come up in both looks. Whoever has had the first look already, to find out whether the move was a blunder, can bring it along. It needs no page and no puzzle, and everything it says can be kept as JSON.

When a blunder comes again, all of this holds as well, with the reasons for games. But any good move will do there, so what you have missed only stands next to the best one. If nothing about that is certain, what the blunder has lost stands in the same place, with “In the game” before it: whoever finds something better at once has not seen the reply. The same words then stand before “You did not take back”, because here they may have just done so.

[`docs/example-games.json`](docs/example-games.json) has real games from Lichess (CC0), each with a blunder of which the app knows why it was wrong. “Read in a file” on the page with your progress takes it, and then “Your games” has them. Better do that in a private window, because nothing takes them out again. `src/game/example-games.test-support.ts` says which move it is and what the app has to say about it. Whoever adds a game there writes the file with `pnpm test example-games -u`.

### How often the reasons are right

No kind of reason comes into the app before it has passed a test: of 60 sentences drawn by chance, at least 54 have to be right. Each kind is tested by itself, and once at puzzles and once in games, because it can be right at one and wrong at the other. The motifs of the opponent were tested together as one kind, because most of them are too rare to be tested alone. A trapped piece was among them, one that the reply attacks and that each of its moves would lose as well. Of all those that came up, 9 of 10 had to be right by themselves, but only 15 of 17 were. `src/why/kinds.ts` lists the kinds that have passed, and where a rule finds another one, the app passes over it. The four sentences about what has made a mate possible count as one kind as well, and so do those about a piece that no longer covers another one or stands in front of it. A pawn that was already under threat is a kind of its own. All four of these kinds have only been tested in games, so the app does not speak of them at puzzles.

`pnpm why:sample --seed 21` draws wrong moves by chance and writes down what the app says about each of them. With `--games 2026-10` it draws blunders from the games of that month instead, from the [open database of Lichess](https://database.lichess.org/#standard_games), which is in the public domain (CC0). A month has about 30 GB, and the command only downloads the first 64 MB. It takes moves that cost at least 15 of 100 winning chances, in games with at least three minutes for each player, equally from players below 1200, from 1200 to 1799 and from 1800 on.

Thousands of blunders take the engine hours. With `--evaluations` and the name of a file, everything that it finds goes in there at once, and nobody asks it for the same again. So the command can stop at any time and go on later, and once everything is there, it counts thousands of blunders within a minute or two. Run it before and after a change to the rules, and it shows for how many there is a reason: for every kind, next to the reply and at the solution, for every group of players, and once more only where the app itself would halt, going by its [long look](#stopping-at-blunders). With another version of the engine, it asks again.

No puzzle and no game can tell how good the rules are twice: once somebody has looked at it to make them better, it says nothing any more. `scripts/why-used.txt` names all of those, and the command adds the ones it draws.

This is how to test a kind again, or a new one:

1. Put it into `src/why/kinds.ts` for the time being, and settle the rules, the sentence and the seed. Write down which commit that is, before anybody judges.
2. Draw until there are 60 sentences of this kind, and take the first 60. At puzzles, 5,000 wrong moves have to be enough for that. In games, it may take all blunders that the command finds in one month, a little more than 10,000. If those are too few, at most 5,000 from another month come on top, before anybody judges. If there are still no 60, the kind is too rare to tell.
3. Have them judged by somebody who does not know the rules, with lines from at least eight million positions for each move. An agent has to start in a folder outside of any Git repository. Otherwise Claude Code tells it the name of the branch and the titles of the last commits, which give the rules away, sometimes only after a summary in the middle of the work. A sentence is right if nothing in it is wrong and if it names what matters most, or something that matters about as much. Next to the reply that is the most important of what the move loses, and at the solution also what it misses.
4. Before anybody counts, `pnpm why:judges` with the logs of all judges says who has seen the branch or commits, and ends with 1 if there is anyone. What such a judge says does not count, and a new one judges the same sentences.
5. Do not change a verdict afterwards, and do not leave a case out. With fewer than 54 the kind goes out of the list again.

To add a case that the rules must get right, write the puzzle and the wrong move into `src/why/cases.json`, have `pnpm why:cases` ask the engine about it, and write the sentence into the test by hand. The browser plays the first 46 of them with the real engine, so new ones belong at the end.

### Analysis board

You move for both sides, and for every position the app says who is better and shows the three best moves. A click on one of them plays how it can go on. Only the first move of that is reliable, and from the second one on the app says so. Until the board is back, the bar and the list stay with this move, whatever the engine finds in the meantime. However many moves there are, only their list scrolls. “Other position” is always in sight: you can set one up, open a screenshot or start over. Where there is no room for a box beside the board, those three are small buttons next to the steps, and `src/analysis/room.ts` says where that is. `src/analysis/study.ts` says what the board shows and what a click, a key or a move of your own changes about it.

Whoever comes from the [review of a game](#looking-back-at-a-game) has all of its moves there, the same position and their own side at the bottom. Another move than the one of the game takes nothing away from it. Your own moves have a line below them, and “Back to the game” brings back all of its moves, at the place where yours begin. If the review is just playing through a blunder, what it has shown by then stands there like moves of your own. The arrow at the top leads back to where you have left the review.

Who is better goes by the winning chances, which the bar next to the board shows as well. They come from the score of the engine by [the formula of Lichess](https://lichess.org/page/accuracy). A pawn more counts for a lot in an even position and for little when one side is a queen up. From 55 of 100 on a side is slightly better, from 65 on it is better, and from 75 on it is winning. `src/analysis/wording.ts` has these limits, and `src/engine/chance.ts` the formula. The app sees for itself when the game is over: by checkmate, by stalemate or because there are too few pieces.

The engine looks at every position twice: at 100,000 positions for an answer at once, and then at three million for one that lasts, for all three moves together. What it was in the middle of when it stopped does not count, because one of the moves may not have had its turn yet. After that it rests until the next move. In a whole game, that makes 250 million, and WebKit would need too much memory for so many. So after every 20 million the engine [starts anew](docs/adr/0008-the-engine-counts-positions-not-seconds.md), nearly always while the first answer is already there. The second one then takes about two and a half seconds longer. `src/engine/anew.ts` has this rule, for the review as well. And when nobody has asked for anything else five seconds after an answer, the engine is unloaded until the next move, because it would take 70 MB meanwhile. `src/analysis/cases.json` holds five positions with what it finds there, and what it finds after ten times as long. Its best move may be worse than the best one of the long search by 2 of 100 winning chances at most. In these five it is 0.2.

It is the same engine as for [wrong moves](#what-a-wrong-move-costs), and there is only one. What somebody waits for comes first: a search in the background makes way for it and begins anew after that, so it still finds [the same](docs/adr/0008-the-engine-counts-positions-not-seconds.md). `src/engine/index.ts` has both kinds.

You can also set up a position: put pieces onto the board, move them anywhere, take them away and say whose turn it is. While you do, it may be one that can never come up in a game. Then the app says why, in one sentence that stands there at once, and draws circles around what is wrong. `src/analysis/flaw.ts` finds out both. The engine never hears of such a position. Whether somebody can still castle, no board shows. So the app asks, but only where king and rook stand as at first, and unless you say so, nobody can. It does not ask about taking in passing. `SetUp.svelte` takes any pieces and a side to move, if one is known, and returns a position that the app has checked. That one opens like any other, at an address of its own. The pieces and that question have none, but each has a place in the history, which `steps.ts` looks after. So the browser leads back from the question to the pieces, and from there to the position that was there before, and the arrow at the top does the same. There is no other button for it. The tab “Analyse” leads straight there. The board stays exactly where it is on the analysis board, and only what is beside it changes.

An address can bring a position along: `#analysis/` and then its FEN, with a `_` instead of every space. `src/analysis/address.ts` writes and reads it. With one that cannot come up in a game, the board begins like a game. Or it names a game that is kept on this device, and how many of its half-moves are on the board, such as `#analysis/game/`, the id of the game and then `/21`. `src/game/place.ts` writes and reads that one, and the same for the review. So the game is still there after a reload, but moves of your own are not. The page only loads its code when somebody opens it.

### Reading a screenshot

On the analysis board you can paste a screenshot, drop it there or open it as a file. The app puts the pieces that it finds onto the board and shows your picture beside it, or on a phone below everything else, where the board and the question stay in sight while you scroll. Where it is not certain, or where the picture ends or something covers the board, a square has a “?”, and the position is only done once somebody has confirmed or changed every one of them. If there are three of them or more, if a king is missing, or if there is more of a piece than at the beginning of a game, the app does not seem to know these pieces. Then it asks about the whole board as well. The picture does not tell whose turn it is, so the app asks, unless one side is in check. If the other side sits at the bottom than the app thinks, “Turn around” turns the position itself and not only the view. If the app finds no board on the picture, it asks for a frame around it, and if there are several, it asks which one it is. The way back leads there again, in case it was the wrong one. Whoever would rather set up the position by hand still has the picture beside the board. All of this happens on the device, and the picture is not kept.

`src/image/` does the reading, in two workers, one after the other. The first one opens the file and finds the board, and the second one reads it. Each ends as soon as it is done, so the app never needs the memory for both at once. `open.ts` gets the points out of the file. A browser would unpack all of it at once, and of a picture of a very large screen, WebKit would take more memory than all the rest of the app. So the app reads PNG files itself, line by line, and nearly every screenshot is one. The browser only opens what `png.ts` does not know. If there are more points than on a screen of 2560 × 1600, several of them become one. `find-board.ts` looks for the 49 points at which four squares meet, because hardly anything else on a screen looks like them. `net.ts` is a small net that looks at every square by itself and then at all 64 together. That is how it copes with pieces that it has never seen: eight of them that look the same are probably pawns. `decide.ts` adds what every player knows, such as that each side has one king, and says which squares are not certain, and whether the whole board looks strange. `hidden.ts` finds those that one cannot see, because the net would call them empty. `view.ts` finds out who sits at the bottom, by the letters and digits along the edge and by where pawns and kings stand. It is made for boards on a screen, not for printed ones or photos.

### Playing against the computer

The opponent who [suits you](#elo-against-the-computer) is already chosen, but you can take any other. You say which colour you want, and then you play a whole game, either normally or with [stops at your blunders](#stopping-at-blunders). Apart from those, the app says neither who is better nor what to play while it goes on. You can take back your last move at any time, even after the end, and with it whatever the opponent has played since. Every move is kept at once. So you can look at another page meanwhile, or quit the app and go on another day. A game that is over stays on its page until you begin another one or have practised again. The board only comes when the game begins. Before that, your latest five games stand on the page. There is one game at a time: whoever wants a new one after a restart has to abandon the old one first. If a file brings several that are not over yet, they wait one after the other. “Your games” lists all of them, also those that were abandoned, and there you can step through each of them again.

A game is [a list of entries that never change](docs/adr/0009-games-are-kept-beside-the-results.md): its beginning, every move, what was taken back, what the engine has found, every halt with what you asked for there, its end, and what you have tried when a blunder came again. Each but the first one names the one before it, and does not count if that one is missing. A later version of the app can also tell by it when a game went on in two places at once. `src/game/game.ts` works out everything else from them. An entry of a kind that it does not know changes nothing. `src/game/table.ts` has every entry kept as soon as it is there, finds the game that was not over yet when the app starts, and follows what happens to it in another window. The list does without the moves: `src/game/summary.ts` says who has played, how it has ended and what has helped the player. `game.ts` sees on the board when a game is over, without asking the engine: by checkmate, by stalemate, because there are too few pieces, when the same position is there for the third time, or after 50 moves without a capture or a pawn move.

All eight opponents are the same engine. What sets them apart is how they choose from what it finds. `src/game/opponents.ts` has the rules, and a lot that belongs to the game decides about everything that is left to chance:

- **1 to 4** draw from all moves. The more a move loses, the rarer it is, and the weaker the opponent, the less a loss matters. They look no further than the reply to their move. When something of theirs has just been taken, they look twenty times as closely, so even 1 takes back most of the time if that wins a piece.
- **5 to 7** draw from the four best moves, and the stronger ones look further ahead. The rule is the one with which Stockfish makes itself weaker. But Stockfish draws by the clock, and then nobody could check what an opponent does. So the app draws itself, by the lot.
- **8** plays the best move that the engine finds in a million positions.

In the first eight half-moves, 5 to 8 draw from all moves that are at most 0.3 pawns worse than the best one, or every game would begin the same way. With the same lot, the same opponent always plays the same after the same moves. The engine gets to know all of them, because the position alone does not tell that it was there before.

`src/game/playing.ts` lets the opponent move as soon as it is its turn, but never before you have had time to see your own move. `src/game/cases.json` holds a whole game against every opponent with either colour, and two that are longer, all of them with certain lots. The checks in real browsers play them, except for the longer one against 8. That one is for `pnpm mac:check`.

### How strong the opponents are

The opponents have played 9,200 test games. `src/game/test-games.json` says how each of these ended: 1,000 between any two neighbours, half of them with either colour, and 200 between 7 and 8, because 8 takes its time. 1 has also played against a program that thinks no further than its next move, and 4 and 5 against an opponent that plays by the rule of the lowest `Skill Level` of Stockfish.

All of these games together give every opponent a number, on a scale on which 400 points more mean ten times as many points in a game. That `Skill Level` counts as 1320, as its developers say, and the others are counted from there. If they are wrong about it, all eight are wrong by the same amount. `src/game/strengths.json` has the numbers. Whoever changes an opponent has to [measure again](#changing-the-opponents).

### Elo against the computer

Your games say how strong you are against the computer. Your Elo is the strength with which they were the most likely to go the way they did, against opponents [as strong as these](#how-strong-the-opponents-are). It is calculated like [your rating](#rounds-and-rating), with half a point for a draw, but neither of the two goes into the other: for many people, they are hundreds of points apart. So it does not start from the rating either, but from 1000, and before the first game almost anything is possible.

Not every game counts. It has to be over, without having been abandoned, and somebody has to have measured how strong its opponent is in this version. You must not have taken back a move, looked at the solution after a stop, or played something else there. Whoever stays with the blunder or plays it once more has had no help, not even with a hint. A game whose date lies in the future was played while the clock was wrong. It does not count until then, or it would always be one of the latest. The list of games says next to each of them whether it counts, and if not, why. `src/rating/elo.ts` holds these rules.

Only the latest 50 of them count, and next to the ones before, the list says so. Players change, and with more games it would seem to be more certain than the strength of the opponents is. It comes with a range that holds in 19 of 20 cases. `pnpm test rating` checks that with 2,000 simulated players from 600 to 2200, who play against whomever the app gives them. After 5 games the range is 800 points wide on average, after 20 it is 350, and after 50 it is 210. Above the strongest opponent nobody has measured anything, so the app only says “above 3240” there. The easiest one is at −44, which would not tell anybody anything, so it says “below 100” from there on.

The opponent who suits you is the one closest to your Elo, because against them you come closest to half of the points. As long as no game counts, the app has to guess. People reach about 240 points more at puzzles than in games, so it takes that off your rating and gives you the strongest opponent who is not above that. Without a rating it is 1. `src/game/suitable.ts` holds that rule.

### Stopping at blunders

A game that you begin with “Stop at blunders” does not go on right after a blunder. The board shows the opponent’s reply and what your move costs, and one sentence below that says [why it was wrong](#why-a-move-was-wrong), that you have missed something, or that the reason is not certain. If the app is still looking for the reason, the board waits for it next to the reply, but not for longer than five seconds. Then it goes back to the position before your move. There you play something else, whatever you like, or you stay with your move. “Hint” marks the piece that has to move, and “Show solution” shows the best move, which you can then go on with. All of this has its place from the beginning of the game, so no button moves when the game stops. `src/game/halting.ts` says what the board shows at every step, and `src/game/playing.ts` when the game goes on.

`src/blunder/check.ts` decides what a blunder is. It needs neither a page nor the engine, only what the engine has found before and after the move, and how strong the player is. That is their [Elo](#elo-against-the-computer) or, as long as they have none, their rating. A game that has begun stays with what it was then. The better both sides are, the more surely the same advantage wins, so `src/blunder/chance.ts` has five curves for the winning chances instead of the one on the analysis board. A move is a blunder if one of these is true:

- The opponent can force mate after it, and could not before.
- It gives away a piece: as soon as the board is quiet after the reply, there are at least three pawns less than before the move, and the winning chances have fallen by at least 5 of 100. So a good sacrifice is none.
- The winning chances fall by at least 15 of 100, compared with the best move. So it is also one to miss a clear win.
- It ends the game in a draw, such as by stalemate or because the same position is there for the third time, although the analysis board would have said that you were winning.

The first choice of the engine never is one, nor the only move there is, nor any move in a game that is decided: with winning chances above 90 or below 10 of 100, before and after it.

The engine looks at 100,000 positions before and after every move. If a move seems to be a blunder, or to cost 8 of 100 or more, it looks again at a million, and only that counts. Most of this does not take any of your time, because it looks at the position before your move while you think. If it is not clear after five seconds, the game goes on without stopping. Once it has stopped, the reason may take longer than that, because you can go on whenever you like. A game that you play normally gets the same looks, but the app keeps to itself what comes of them until you [look back at it](#looking-back-at-a-game). All of it goes into the entries of the game. `src/game/blunders.ts` says which moves were blunders after that, also those that you have replaced since. They come again under [“Your mistakes”](#your-mistakes).

`src/blunder/cases.json` holds moves from real games, half of them blunders. Somebody has decided about each of them by hand, with what the engine finds after ten times as long. `pnpm blunder:cases` asks the engine again what it finds in the app. The browser checks ten of them with the real engine. `src/blunder/good-cases.json` does the same for what is good enough when a blunder comes again: its moves cost just less than 4 of 100, or just more, and the browser checks three of them.

`pnpm blunder:sample --seed 72 --games 2026-11` tells how often the check is right in moves that nobody has chosen. It draws them by chance from the games of a month, equally from the same three groups of players as [for the reasons](#how-often-the-reasons-are-right), checks them the way the app does, and has the engine look again at ten times as many positions. That takes hours, because it goes on until there are 300 moves, 60 halts and 40 moves that cost at least 30 of 100. For no more than one halt in ten, the move may turn out to cost less than 10, and of those that cost at least 30, no more than one in 20 may go without a halt. In December 2026 it took 2,100 moves: 10 of 123 halts turned out to cost less than 10, and none of the 43 moves that cost at least 30 went without one. That makes about two halts in a game. Here, too, no game tells anything twice, so settle the rules before you draw, and take a new seed after you have changed them. `scripts/blunder-used.txt` names the games that somebody has seen already.

### Looking back at a game

As soon as a game is over, “Review” leads to everything that the app has to say about it, and “Your games” leads there as well, however old a game is. A curve shows your winning chances after every move. For the curve as for the accuracy, a lead of more than ten pawns counts like ten, and so does a mate that is still to come. Lines in the curve show where the middlegame and the endgame begin. A click on the curve or on a move in the list takes the board there, and the arrow keys go from move to move. A table says how accurate both sides were, in the whole game and in every phase, and counts their inaccuracies, mistakes and blunders. After that come your blunders, also those that you have taken back. A click on one of them plays through the same as [when a game stops there](#stopping-at-blunders): the reply, what your move costs, why it was wrong and what was better. If you have played normally, this is the first time that you see any of it, unless a blunder has [come again](#your-mistakes) before that.

The message, the steps and the curve stay beside or below the board, and nothing that the page says ever moves them. Only what is in the list scrolls. Where that is high enough, the moves have a list of their own next to the blunders, so that whoever reads about a blunder sees its move as well. On a phone, the curve stands at the top of the list and “Analyse” beside the steps, because otherwise nothing would be left for the list. `src/review/GameReview.svelte` has all of that, and it keeps the chosen blunder and the move on the board in sight, in a window of another size as well.

There are two yardsticks, and the page says so. The table goes by the rules of Lichess, which are as strict with everybody. So you can compare your numbers with those of other games. The list goes by the [blunder check](#stopping-at-blunders), and so by how strong you were when the game began.

“Analyse” takes the whole game along to the [analysis board](#analysis-board), at the move that you are looking at.

`src/review/review.ts` works out all of that from what the engine has found. The rules are those of Lichess, but the code is our own, because that of its website is under the AGPL. Nobody may copy from it. Only the rule for the phases comes from elsewhere: `src/review/phases.ts` is a translation from scalachess, which is under the MIT licence. `src/review/curve.ts` says where the line goes, seen from either side. It needs no page, so a script can draw the curve as well.

`src/review/cases.json` holds 30 games from the [open database of Lichess](https://database.lichess.org/#standard_games), which is in the public domain (CC0). They were drawn by lot from games that somebody had analysed there, and nothing in the file says who has played them. With what the engine of Lichess has found in them, `pnpm test review` wants the same counters and phases as Lichess names, and an accuracy that only differs because Lichess rounds it. `pnpm review:cases` asks Lichess again. Do not compare anything with the signs `?!`, `?` and `??` in the files that one can download there: they follow an older rule than its website.

What the engine has found during the game is there already. It finds the rest while you look at the review: 100,000 positions wherever it has not looked yet, so that the curve is complete soon, then a million before and after every move that seems to cost 8 of 100 or more. After that, no number changes any more. At last, it finds out why your blunders were wrong. As soon as you leave the review, it stops, so no game ever has to wait for it. Whatever it has found by then goes into the entries of the game, all of it together in as few entries as possible, and the next time it is there at once, all but [whether a mate was a threat already](#why-a-move-was-wrong). `src/review/reviewing.ts` does all of this. So that it never takes too much memory, it has the engine [start anew](docs/adr/0008-the-engine-counts-positions-not-seconds.md) now and then, with a rest of a second and a half before that and of a second after it, and unloads it at the end. The list of games unloads it as well.

`pnpm mac:check` measures it with a game of 40 moves for each side that nobody has looked at so far. On a fast Mac, the curve is complete after 14 seconds, the numbers are final after 50, and all reasons are there after 57. How long that takes depends on how many moves look wrong: here, there are 30 positions that need a longer look. All of it makes the file with your progress 20 kB larger.

### Reading in games

“Play” and “Your games” lead to a page that reads in games from Lichess and Chess.com. It says where to get a file with them there (PGN), and shows who has played each game in it, when and with what result. You open one and say which side you were. From then on it is one of your games, with [a review](#looking-back-at-a-game) like any other, with [its opening](#openings) on your profile, and with blunders that come again under [“Your mistakes”](#your-mistakes), three days after you have opened it. Of all the others, nothing is kept: a review of a thousand games would take hours, and every file with your progress would grow by all of them. Once you have opened a game, the app knows what you call yourself there, and chooses your side in the next one. That name stays on your device, and in the files that you save.

`src/game/game-file.ts` goes through the file only once, with [rests](#progress), and just remembers where each game begins. So it does not matter how many thousands there are. When the list gets near a game, it only takes its text apart. It tries out the moves once you want to open the game: to do so for a thousand of them would leave 200 MB behind for the browser to clear away. `src/game/pgn.ts` does both, and passes over comments, variations, the time on the clock and whatever an engine has found. chessops knows the rules, but it takes the text apart itself, because chessops would leave out a damaged move without a word. A game may begin with a position of its own. If a game begins with an impossible position, if the end is missing, or if it is a chess variant, the list says so, and if a move is against the rules, you hear that when you want to open it. All others can still be opened. A game that goes on although nobody can win any more ends there, as on the board of the app.

Instead of an opponent, the beginning of such a game says where it comes from: the names, the date and the website. That is all that sets it apart from others, and `src/game/entry.ts` has both kinds. It does not count for [your Elo](#elo-against-the-computer), because the players there are on another scale. What the app takes for a blunder goes by how strong you are when you first open it.

However often you open a game, it is there only once, also if you do so on two devices and then bring them together: [its id follows from the game](docs/adr/0010-the-id-of-a-game-from-a-file-follows-from-the-game.md). `src/game/read-in.ts` computes it. All entries that come from the file are the same everywhere. Only the beginning is not, and so it comes after them, when you say which side you were. If you say another time that you were the other side, that is what counts from then on.

### Progress

What you solve and play stays on your device: on the website in the browser, in two databases called `freibauer` and `freibauer.games`, and in the Mac app in `~/Library/Application Support/Freibauer/`, in `progress.jsonl` and `games.jsonl`, two [files that only grow](docs/adr/0006-on-the-mac-progress-is-a-file-that-only-grows.md). The browser and the app do not see each other. If you want to put another file in that place, such as an older copy, quit the app first. “Back up or read in your progress”, at the bottom of the profile, leads to a page that saves all of it as one file and reads such files in, also those from another device. What the device has no room for any more is in that file as well, as long as the app is open. Every result and every entry of a game counts once, however often you read it in.

`src/progress/index.ts` says where progress is kept. Any other place has to pass the checks in `src/progress/storage.checks.ts` as well.

Results, entries of games and the files that players save each have a version of their own. `src/progress/file.ts` says which file has which. Files with progress lie on devices that nobody can reach any more, so every version that was ever there can still be read. A new kind of entry needs no new version, because older versions of the app keep what they do not know and pass over it. Nor does a new reason at a halt: the app keeps one that it does not know as well, and says that the reason is not certain. Where a halt has kept no reason, the game may have gone on before there was one, so the review and “Your mistakes” have the engine look for it. But only the kinds that halts have always named count there, and `src/why/kinds.ts` has a list of them. So what an older version was not sure about stays so, whatever the app learns later.

[A game takes up much more room than a result.](docs/adr/0009-games-are-kept-beside-the-results.md) So no page may read all of them at once. Only saving a file, reading one in and [the search for blunders](#your-mistakes) go through all games, piece by piece. `src/progress/games.ts` gives a page the entries of certain games, a summary of every game that does without the moves, or all attempts at blunders. In the Mac app, a page only gets the lines it asks for. So when it reads in a file with progress, the halts of a game and the attempts at its blunders get a line of their own, because not every page needs them. And a file that somebody saves or reads in goes piece by piece, with a short rest after every megabyte. Of “Your games”, only the lines near the window are there, and so it is with the games of an opening and with those of a file from elsewhere. Where such a list makes the page longer than the window and there is a mouse, `src/game/LongList.svelte` also has the page scroll within the window. Otherwise, WebKit would keep much more of it drawn than anybody sees.

### Language

As long as you have not chosen a language, the app speaks that of the browser or of the system, or English if it does not know that one. It keeps nothing about this and asks again whenever the page loads.

You choose the language at the bottom of the profile, and it stays on the device. `src/i18n/language.svelte.ts` keeps it in `localStorage`, under `freibauer.language`, on the website and in the Mac app alike. The page gets it from there at once, so even the first thing that it shows is in this language. But it is no [progress](#progress): no file with progress contains it, and reading one in does not change it. The menu and the dialogs of the Mac app always speak the language of the system.

## Puzzles

Most come from the [puzzle database of Lichess](https://database.lichess.org/#puzzles), which is in the public domain (CC0). `pnpm puzzles` chooses about 30,000 of them and writes them to `content/puzzles/`. For that it needs the whole database, 311 MB, which it downloads to `~/.cache/freibauer/` unless it is there already. The same database always gives the same choice.

They lie in [small packs by area and rating](docs/adr/0007-puzzles-come-in-small-packs-and-stay.md), and the app fetches only those in which the next puzzle may be. Progress names puzzles by their ids, so a puzzle that was in the app once stays there. `shipped.txt` lists them all, and `pnpm test` fails if one is missing.

The puzzles on strategy come from [a collection by neilgd](https://github.com/neilgd/chess-position-analysis-results) (MIT). Strong players have chosen them, named their themes and graded them in four steps. `pnpm strategy` downloads the collection and writes `content/strategy/strategy.json`.

## Names of openings

They come from [the collection of Lichess](https://github.com/lichess-org/chess-openings), and the German ones from [its translations](https://huggingface.co/datasets/Lichess/chess-openings-translations). Both are in the public domain (CC0). `pnpm openings` gets them in one fixed version, which `scripts/opening-names.ts` names, and writes `content/openings/openings.json`: 3,865 positions with their names, and what parts of these are called in German. The same version always gives the same file.

There are 165 German names, and the file has 157 of them. The others belong to no opening of the collection. The two do not always spell a name the same way in English, so `scripts/german-openings.ts` says where such a German name belongs. Whatever has none keeps the English one, such as “Queen's Pawn Game”.

## Changing the opponents

`src/game/opponents.ts` has the settings of all eight, from the weakest to the strongest, and the rules by which they choose.

1. Change them, and raise `OPPONENTS_VERSION`. Every game says which version it was played against, so the strengths of the older ones stay.
2. `pnpm opponents:measure --games 10` shows whether you are on the right track. Every pairing plays ten games with each colour then, which takes half an hour on a busy Mac. They never count, because you have chosen the settings by them.
3. `pnpm opponents:measure` plays the test games. All of them took six and a half hours on a busy Mac, and should take about half of that on a quiet one. You can stop at any time, and the next time it goes on from there. After a small change, it plays only those again in which somebody plays differently now. At the end it writes down who has won and how strong everybody is. What it says then belongs in the pull request.
4. `pnpm game:cases` plays the games for the browser tests again.
5. `pnpm test` compares all of that with the opponents of today. It wants every opponent to get at least 70 % of the points against the next weaker one, and the program that thinks no further than its next move to get at least 60 % against 1. Everybody has to take back most of the time where that wins a piece, and may give away the queen within ten moves in a quarter of the games at most. How long they think, `pnpm mac:check --project=measures --no-deps` shows: at most 1.5 seconds on average.

## Measuring again, and adding a case

Some numbers in here only hold as long as nobody changes the rules behind them. This is how to get each of them again, and where a case goes that the app has to get right from now on.

| What                                                                | How to measure it                                      | Where a case goes                                                                               |
| ------------------------------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| [How strong the opponents are](#changing-the-opponents)             | `pnpm opponents:measure`                               | The browser plays the games in `src/game/cases.json` again. `pnpm game:cases` finds their moves |
| [How often a halt is right](#stopping-at-blunders)                  | `pnpm blunder:sample --seed … --games …`               | `src/blunder/cases.json`, then `pnpm blunder:cases`                                             |
| [How often the reasons are right](#how-often-the-reasons-are-right) | `pnpm why:sample --seed …`, for games with `--games …` | `src/why/cases.json`, at the end, then `pnpm why:cases`                                         |
| [Whether the review counts like Lichess](#looking-back-at-a-game)   | `pnpm test review`                                     | `src/review/cases.json`, then `pnpm review:cases`                                               |
| [How good the best moves are](#analysis-board)                      | `pnpm analysis:cases`, then `pnpm test analysis`       | `src/analysis/cases.json`, then the same two                                                    |
| [How many screenshots come out right](#teaching-the-recogniser)     | `pnpm test image`                                      | `pnpm screenshots` draws them, and needs another seed and new pieces for new ones               |

A case is one entry in such a file, and those that are there already show its form. Write down only what nobody can work out: for a blunder the id of the game, its moves, how strong the player was, what it is an example of and whether the game has to stop there, and for the review only the id of the game on Lichess. The command adds what the engine finds, or what Lichess says, and `pnpm test` shows whether the app agrees. For a reason, you also write down what the move costs, and [the sentence goes into the test](#how-often-the-reasons-are-right).

## A new version of the engine

`scripts/engine-file.ts` changes one file of Stockfish.js a little and says why. `src/why/cases.json` holds wrong moves for which it is known what the app has to say, and what the engine finds there. `src/analysis/cases.json` holds positions for the analysis board, `src/blunder/cases.json` and `good-cases.json` moves in games, and `src/game/cases.json` games against every opponent.

1. Set the version in `package.json`, and the date of the change in `scripts/engine-file.ts`. `src/sources/sources.ts` has the link to the source code and the name of the net.
2. `pnpm why:cases`, `pnpm analysis:cases`, `pnpm blunder:cases` and `pnpm game:cases` ask the new version about them, and `pnpm test` shows whether the app still says the same. What it says on the analysis board stands in `e2e/analysis.spec.ts`.
3. If it finds other moves than before, measure again how often the app is right: `pnpm why:measure` draws wrong moves by chance, asks the engine the way the app does, and has it look again at ten times as many positions wherever the app speaks of mate or material. It takes about 25 minutes for 300 moves.
4. The opponents play differently with it as well, so [measure them again](#changing-the-opponents).

## Teaching the recogniser

What the net for screenshots has learned is in `src/image/recogniser.bin`. There are others that read a board, but they have also learned from pieces that may not be used freely, and this app is free with everything in it. Ours has only seen free ones. The page of sources names all of them, and `pnpm test` fails if one is missing there.

`pnpm recogniser` teaches it from the beginning. It draws the pieces of many sets, the signs along the edge in many fonts and positions out of games, and puts them together to boards that never come twice: other colours, marked squares, arrows, edges that are cut off. For that it needs Python with `numpy` and `torch`, such as `PYTHON=~/venv/bin/python pnpm recogniser`, about an hour and 2 GB of memory on a Mac with an M5. A new set of pieces goes into `scripts/screenshots/piece-sets.ts`.

`pnpm test image` reads the pictures in `src/image/screenshots/` and counts how many of them come out right. `pnpm screenshots` has drawn them, in two halves. The first one is for trying things out. The second one was drawn when the net and all limits were finished, and some of its pieces nobody had tried before. So only that half says how good the app is with a program that nobody has thought of. If you change anything because of a picture in there, that is over. Then draw another one, with another seed and with pieces that are new again. This has happened once: the net took the black rooks of one set for white ones and the queens of another for pawns, so by now it has learned from both.

## Mac app

`pnpm mac:install ~/Desktop` puts the app into another folder than “Applications”. It is built with Swift 6 from Apple's Command Line Tools, for the kind of processor your Mac has: an app from a Mac with Apple silicon does not run on one with Intel.

Everything is inside the app, so it needs neither a server nor the internet. Its window shows the same pages as the website. `mac/Freibauer/` only adds what a page cannot do: the window, the menu, the dialogs for files and the files with your progress. `src/progress/mac-shell.ts` describes what the page asks for, so another shell could take its place.

The window has no title bar of its own. The bar with the tabs takes its place, and the page draws it, up to the edge of the window. This is how the two work together:

- **What the page finds out:** `App.swift` puts `data-window` on the root element, which never has it on the website. It is empty as long as the window is the one in front, and otherwise says `behind`, `full` for full screen, or both. The styles in `src/app.css` and `src/frame/Bar.svelte` go by it: they leave room for the three buttons of the window, make the bar as high as the system expects it and the tabs paler. For the app, `mac/build.ts` also changes the condition `(width < 35rem)` wherever the styles have it, and in `src/parts/narrow.ts`, where the code asks for it, so that the tabs go to the bottom below 600 points and not only below 560.
- **What the page says:** `src/frame/describe.ts` tells the app, whenever something changes, what the page is called, which tab it belongs to, what the player can do right now, and where the buttons in the bar are. `Description` in `src/progress/mac-shell.ts` has all of it.
- **Clicks:** `TitleBar.swift` lies in front of the bar. Where a button is, it lets the click through to the page. Everywhere else, it moves the window, and a double click does what the settings of the system say. So whatever you put into the bar has to be a link or a button, or a click on it only moves the window.

A command in the menu clicks on a button of the page. It is grey as long as nobody sees this button, the button is `disabled` or `aria-disabled`, a dialog is open or the window is in the Dock. So you never have to tell the menu about anything. If you rebuild a button, keep its `data-command`. Only the commands that open the page for a file have no button, because they are always there: `src/frame/describe.ts` says where they lead. For a new command:

1. Add its name to `Command` in `src/progress/mac-shell.ts`.
2. Give the button this name as `data-command`, or `IconButton` as `command`.
3. Add an entry in both languages to `mac/Freibauer/Menu.swift`, with `command(…)`.
4. Add the entry to `ownEntries` in `mac/check/app.ts`, and to a test in `mac/check/window.spec.ts` that chooses it.

It is meant to stay small: at most 150 MB of memory at rest and 250 MB while somebody plays, and 100 MB more once the chess engine has started, which happens with the first wrong move, on the analysis board, when a game begins or when you look back at one. `mac/check/measures.spec.ts` has the exact limits, also for a larger window.

If something goes wrong in the window, Safari shows its console in the menu “Develop”.

## Website

The website works without the internet. On the first visit the browser saves everything that belongs to the app, and as soon as all of it is there, the start page says “Ready offline”. It takes only a few files at a time, so whoever starts at once does not have to wait for all of them. Nobody has to keep a list for that: `scripts/service-worker.ts` takes every file the build has. A new version is loaded in the background and is there on the next visit. A page that is open stays as it is, so nobody is thrown out of a puzzle. Should such a page need puzzles that are gone by then, for example because the browser saves nothing, “Try again” loads the new version.

This is the work of `sw.js`, which stays with everyone who has been on the website. Browsers look for a newer one at the same address. So that address must never change, and a mistake in there is repaired by publishing a correct one. Only one kind of mistake keeps the correction out: a script that leaves requests without any answer.

If the website is ever to do without `sw.js`, the file still has to stay online for good, as a script that takes itself away: it calls `skipWaiting()` when it is installed, and then deletes what was saved and calls `registration.unregister()`. Without the first, an open window goes on showing the old version. And if the file were gone, everyone who has not been back in time would keep the old version for good.

`pnpm dev` does without it. To try it out, run `pnpm build` and `pnpm exec vite preview --port 4180`. The browser then keeps the app at that address too, so choose a port no other project needs.

### Old browsers

Of all the JavaScript that the app needs, `Map.groupBy` came to browsers last. In a browser without it, `public/old-browser.js` shows a sentence from `index.html` instead of the app. That sentence and the README name the versions in which everything also looks right: `:has()` came to Firefox two versions later. If you use something that is newer still, change the versions in both places, and if the app cannot do without it, let that file ask for it. For the Mac app, `mac/build.ts` says which macOS it needs.

### Deployment

The workflow `deploy.yml` publishes every merge into `main` on GitHub Pages once all checks have passed. It can also be started by hand. Only its job `deploy` puts anything online, so a green job `build` alone does not mean that the website is up to date. On pull requests, and as long as this repository is private, `deploy` is skipped.

`version.json` on the website names the commit that is online. The app never saves it. After a deployment, browsers may go on showing the last one for up to ten minutes. The end of the page of sources says which version somebody is using.
