# Freibauer

A chess trainer. So far it gives you puzzles to solve, from easy to hard, shows why their solutions work, and has a board to try things out on.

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

## Checks

| Command      | What it checks                                                                               |
| ------------ | -------------------------------------------------------------------------------------------- |
| `pnpm check` | types and style (`pnpm format` corrects the style)                                           |
| `pnpm test`  | the rules a puzzle follows, why its solution works, all puzzles, their sources and all texts |
| `pnpm e2e`   | the whole app in Chromium and WebKit                                                         |
| `pnpm size`  | the start page loads at most 150 kB of JavaScript, packed with gzip                          |

The last two need browsers, once per machine: `pnpm exec playwright install chromium webkit`.
