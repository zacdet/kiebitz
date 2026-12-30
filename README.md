# Freibauer

A chess trainer that finds out where you stand, gives you the one round to do next, and shows you on the board why a move was wrong.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/next-dark.webp">
    <img src="docs/images/next-light.webp" width="270" alt="The start page suggests an exercise and says why">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/reason-dark.webp">
    <img src="docs/images/reason-light.webp" width="270" alt="After a wrong move, the board shows what was better: a fork of king and queen">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/profile-dark.webp">
    <img src="docs/images/profile-light.webp" width="270" alt="The profile shows a rating, how it has changed, and five boxes each for tactics, calculation, endgame and strategy">
  </picture>
</p>

- **Where you stand:** A test with 20 puzzles finds your rating, and your profile shows what you are better or worse at. Your games against the computer give you an Elo as well, and you see which openings you play and what comes of them.
- **What is next:** The start page names one round, or a game for a change, and says why.
- **Practice:** 23 exercises, each with a short example on the board, and about 33,000 puzzles.
- **Your mistakes:** After a wrong move you see the best reply and what your move costs, and then you search on. Once you have found what was better, or had it shown, the app says why, if it is sure of it. What you have missed in a round comes again three days later, and so does every blunder from your games.
- **Just for fun:** Single puzzles, from easy to hard, and a board to try things out on.
- **Games:** Play against the computer, with eight opponents from very easy to very strong. The app knows which one suits you, and you can take back whatever you like. If you want it to, the game stops when you blunder, shows you the reply and lets you look for something better. Go on another day, and look at old games again.
- **Review:** After a game, a curve shows where it has turned. You see how accurate you were in the opening, the middlegame and the endgame, and what each of your blunders cost. Games from Lichess and Chess.com get the same, if you read in a file with them.
- **Analysis board:** Move for both sides, take a game of yours along, set up any position or read one from a screenshot, and see who is better, what the best moves are and how it can go on.
- **Yours alone:** No account. Your progress stays on your device, and you can save it as a file.

It speaks English and German and works without the internet. _Freibauer_ is German for passed pawn.

## Start

Clone or download this repository. In its folder, with [Node](https://nodejs.org) 26 (or 24) and [pnpm](https://pnpm.io):

```sh
pnpm install
pnpm dev
```

The app opens in your browser.

## On your Mac

```sh
pnpm mac:install
```

This builds the Mac app and puts it into the folder “Applications”. It takes Apple's Command Line Tools (`xcode-select --install`), but not Xcode. For a new version, get the latest code (`git pull`, or download it again), quit the app and run the command again. Your progress stays.

If somebody else gave you the app, macOS blocks it at first: try to open it, then click “Open Anyway” in System Settings → Privacy & Security.

## What it needs

Safari 17.4, Chrome 117, Firefox 121 or anything newer. The Mac app needs macOS 14.4.

## Licence and sources

[GNU General Public License](LICENSE), version 3 or later. The puzzles come from [Lichess](https://database.lichess.org/#puzzles) and [neilgd](https://github.com/neilgd/chess-position-analysis-results), the board from [Lichess](https://github.com/lichess-org/chessground), and the replies to wrong moves, the best moves on the analysis board and the moves of your opponents from [Stockfish](https://stockfishchess.org). The page “Sources” in the app names everything, with all licences.

Want to help? [CONTRIBUTING.md](CONTRIBUTING.md) says how to add an example or an exercise, and how everything works.
