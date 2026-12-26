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

What you solve stays on your device: on the website in the browser, in a database called `freibauer`, and in the Mac app in `~/Library/Application Support/Freibauer/progress.jsonl`, [a file that only grows](docs/adr/0006-on-the-mac-progress-is-a-file-that-only-grows.md). The two do not see each other. The page behind the numbers on the start page saves progress as a file and reads such files in, also those from another device. Every result counts once, however often you read it in.

`src/progress/index.ts` says where progress is kept. Any other place has to pass the checks in `src/progress/storage.checks.ts` as well.

## Mac app

```sh
pnpm mac:install
```

This builds the app and puts it into the folder “Applications”, or into another one: `pnpm mac:install ~/Desktop`. It needs macOS 14 or newer and Apple's Command Line Tools (`xcode-select --install`), but not Xcode. For a new version, quit the app and run the command again. Your progress stays.

Everything is inside the app, so it needs neither a server nor the internet. Its window shows the same pages as the website. `mac/Freibauer/` only adds what a page cannot do: the window, the menu, the dialogs for files and the file with your progress. `src/progress/mac-shell.ts` describes what the page asks for, so another shell could take its place.

If something goes wrong in the window, Safari shows its console in the menu “Develop”.

## Checks

| Command          | What it checks                                                                           |
| ---------------- | ---------------------------------------------------------------------------------------- |
| `pnpm check`     | types and style (`pnpm format` corrects the style)                                       |
| `pnpm test`      | the rules of puzzles and of progress, why solutions work, all puzzles, sources and texts |
| `pnpm e2e`       | the whole app in Chromium and WebKit                                                     |
| `pnpm size`      | the start page loads at most 150 kB of JavaScript, packed with gzip                      |
| `pnpm mac:check` | the Mac app: progress, crashes, connections to the outside, memory (only on a Mac)       |

The last three need browsers, once per machine: `pnpm exec playwright install chromium webkit`.

`pnpm mac:check` takes about two minutes. You can go on working meanwhile: nobody sees or hears the app, and it gets a data folder of its own, so your progress stays as it is. The checks on GitHub do without a Mac, so the output of this one belongs into every pull request that changes `mac/` or `src/progress/`.
