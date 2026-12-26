# Freibauer

A chess trainer. So far it gives you puzzles to solve, from easy to hard, shows why their solutions work, counts what you have solved, and has a board to try things out on.

## Start

You need [Node](https://nodejs.org) 26 (or 24) and [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm dev
```

This opens the app in your browser. `BROWSER=none pnpm dev` only starts the server.

## Puzzles

They come from the [puzzle database of Lichess](https://database.lichess.org/#puzzles), which is in the public domain (CC0). `pnpm puzzles` chooses them and writes them to `content/puzzles/lichess.json`. For that it needs the whole database, 311 MB, which it downloads to `~/.cache/freibauer/` unless it is there already. The same database always gives the same choice.

## Why a solution works

After every puzzle the app says what the solution brings and marks on the board why it works: a fork, a pin, a skewer and so on. `src/why/` works that out from the position and the moves alone. It names a motif only where a rule proves it, and otherwise just the theme of the puzzle, because [a wrong reason does more harm than none](docs/adr/0005-a-reason-needs-proof-on-the-board.md).

## Progress

What you solve stays in your browser, in a database called `freibauer`. The page behind the numbers on the start page saves it as a file and reads such files in, also those from another device. Every result counts once, however often you read it in.

`src/progress/index.ts` says where progress is kept. Any other place has to pass the checks in `src/progress/storage.checks.ts` as well.

## Checks

| Command      | What it checks                                                                           |
| ------------ | ---------------------------------------------------------------------------------------- |
| `pnpm check` | types and style (`pnpm format` corrects the style)                                       |
| `pnpm test`  | the rules of puzzles and of progress, why solutions work, all puzzles, sources and texts |
| `pnpm e2e`   | the whole app in Chromium and WebKit                                                     |
| `pnpm size`  | the start page loads at most 150 kB of JavaScript, packed with gzip                      |

The last two need browsers, once per machine: `pnpm exec playwright install chromium webkit`.
