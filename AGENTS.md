# For AI agents

Start with [CONTRIBUTING.md](CONTRIBUTING.md): the checks, the folders and how everything works. [GLOSSARY.md](GLOSSARY.md) has the words that the code and the tickets use, and [docs/adr/](docs/adr/) the decisions behind it all. In here is only what none of them tells.

If you run into a trap that is not in here yet, add it in the same pull request. Every entry is one line, and they are in alphabetical order, so that two branches rarely add theirs at the same place.

## How long the checks take

These are the times on a fast Mac and on GitHub, in December 2026.

- `pnpm check`: 7 seconds, on GitHub 20
- `pnpm e2e`: on GitHub up to 15 minutes in Chromium, and between 6 and 13 for each half of WebKit, side by side. Leave the whole run to GitHub. Before you push, run only the files that your change could break, such as `pnpm e2e demo --project=webkit`
- `pnpm mac:check`: 17 minutes, 15 of them for the measurements at the end, which need a quiet Mac. `pnpm mac:check --project=measures --no-deps` repeats only those
- `pnpm proof`: between 2 and 5 minutes for 100 faults. After 5 it stops and says what is missing
- `pnpm size`: 10 seconds
- `pnpm test`: a minute, on GitHub six

## Traps

- **Board in a grid:** The board centres itself with `margin: auto`. As a direct child of a grid or a flexbox it shrinks to nothing, and the console says “Expected length, "NaN"”. Put a `div` around it.
- **Break of 90 seconds in the Mac check:** “wrong moves get reply and reason, even after a break of 90 seconds” sometimes fails with “the timers of the page are slowed down”, on `main` as well, although nothing is wrong with the app. It seems to depend on the other windows on the screen, see [#100](https://github.com/zacdet/kiebitz/issues/100).
- **Browsers side by side:** WebKit on a Mac copes with only a few windows at once, so `pnpm e2e` opens two. When two checkouts run it at the same time, tests still fail at their first click with “waiting for element to be visible, enabled and stable”, although nothing is wrong. So have one run at a time on every machine, and repeat such a failure alone before you look for a mistake.
- **Chessground plays chess:** It does so even with `movable.free`. A king takes its rook along until `autoCastle` is off. A pawn that somebody puts onto an empty square of another file may take one in passing, and nothing turns that off. So `src/board/FreeBoard.svelte` sets the pieces again after every change.
- **Chessground takes a press for a tap:** Once somebody has tapped a piece, the next press already moves it there, also when that press begins to drag another piece. With `movable.free`, this other one is gone then. So `src/board/FreeBoard.svelte` lets go of the first one before Chessground hears of the press.
- **Chessground tells you later:** It reports what somebody has done with `setTimeout`, and on a busy machine that takes 50 milliseconds and more. Whoever sets the pieces only then takes away the next one, which somebody is already dragging.
- **Clock in browser tests:** `page.clock.install()` lets the time run on. If a test is to show that something waits, stop the clock first with `page.clock.pauseAt(…)`.
- **Clock that stands still in browser tests:** Pieces do not move either, so the board is “between squares” until you let the clock run for half a second.
- **Copy without git:** In a copy of the project that is no git repository, the app does not know its commit. One test in `e2e/offline.spec.ts` and two in `e2e/sources.spec.ts` fail then, although nothing is wrong. `git init` and one commit are enough.
- **Databases in browser tests:** `indexedDB.databases()` leaves out one that the app is only just creating. On GitHub, WebKit takes long enough for that to matter. `indexedDB.open` waits for it instead, so `keepStorageBusy` in `e2e/support/progress.ts` opens each of them by its name.
- **Easy opponents in browser tests:** Opponents 1 to 4 may make any move, whatever `replaceEngine` lets the engine find. Where a test needs a certain one, take `sensible` from `e2e/support/game.ts`.
- **Editing tests during a run:** After every failure, Playwright reads the test files again. If you change one while `pnpm e2e` is running, it reports an error that belongs to no test.
- **Field for a file in the Mac app:** WebKit does not say which files the page wants, so `mac/Freibauer/App.swift` asks the first field for files that it finds there. With two of them on one page, its dialog may offer the wrong ones.
- **Files of the shell during the Mac check:** It builds the app first. If you change something in `mac/Freibauer/` meanwhile, it stops with “was modified during the build”.
- **Finger in browser tests:** Playwright can only tap. Dragging with a finger works in Chromium alone, as `dragWithFinger` in `e2e/set-up.spec.ts` does it. And over a piece on the board, a finger causes no `click`.
- **Folder of the Mac check:** When `pnpm mac:check` fails or you stop it, its folder `freibauer-check-…` stays in the temporary directory, with up to half a gigabyte. Delete yours once you have looked at it.
- **Font of the browser tests:** They have [one of their own](scripts/test-font.ts). What only goes wrong with the font of a Mac does not show there, and a test may pass although the rule against it is missing. The comma that began a line of the list was such a case. So `widthsWithCommaAhead` in `e2e/games.spec.ts` makes the text itself narrower, and then it shows with every font.
- **Forced colours:** The browser puts a ground of its own behind all letters then. Where you choose both colours yourself, the letters may disappear on it. `forced-color-adjust: none` keeps it away.
- **Full storage in browser tests:** Chromium goes on for half a minute with the room that it has found once. So a limit from `Storage.overrideQuotaForOrigin` has to be there before the app opens its database. `fillStorage` from `e2e/support/progress.ts` needs none, and works in WebKit as well.
- **Halfway through a move:** A piece glides for 0.2 seconds. After half of that, a pawn that goes two squares stands exactly on the one in between, and a browser test reads a position that never was. Look a little earlier.
- **Installed app:** On a Mac, somebody may be playing in the installed app right now. Leave it and [its progress](CONTRIBUTING.md#progress) alone, also for a test.
- **JSON file with the name of a module:** Vitest remembers from run to run where an import leads. Once `./strengths` was `strengths.json`, a new `strengths.ts` next to it is never found, and the test says “is not a function”. Give the module another name, as `src/game/strength.ts` has.
- **Linked `node_modules`:** Never link them to those of another checkout. pnpm would then change the original, and Playwright calls pnpm too. `pnpm install --frozen-lockfile --prefer-offline` takes a second.
- **Lists in the innermost loop:** `const [a, b] = […]` leaves a new list behind every time. In a loop over the points of a picture, that was 180 MB in WebKit. `Float32Array.from` with a function first makes such a list of all numbers as well. `jsc`, which is part of macOS in the folder of its JavaScriptCore framework, runs a script without a browser, and `MemoryFootprint()` says there how much memory it takes.
- **Lot of a game in tests:** The ids of its entries are drawn the same way. If every draw gives the same, all of them have the same id, and only the first one is kept, without any error. `drawWithNextClick` in `e2e/support/game.ts` fixes nothing but the lot.
- **Many moves in one browser test:** On GitHub, WebKit takes up to 0.7 seconds for a move on a large board, and a test has 15 in all. From about 15 moves on, use a small screen, as `e2e/demo.spec.ts` does.
- **Memory of a page:** WebKit clears away what nobody needs any more beside everything else, and it does not keep up with a page that goes through many megabytes without a rest, even in small pieces. Such a page takes up to 100 MB more, but not every time, so measure it more than once. To wait for the next piece of a file is too short a rest. `src/progress/rests.ts` takes a longer one after every megabyte.
- **Memory of a worker in the Mac check:** After the end of the worker, WebKit may take 0.7 seconds to give it back. A test that clicks at once finds more memory in use than any person ever would.
- **Messages to the Mac app:** In `pnpm mac:check`, a test can put a function of its own in the place of `window.webkit.messageHandlers.freibauer.postMessage`, for example to hold a message back. WebKit may forget about that as soon as nobody holds on to the object, and then everything works as before. So keep the object on `window`, as `slowDown` in `mac/check/progress.spec.ts` does.
- **Mouse in a low window:** Playwright scrolls to a button before it clicks, and then everything seems to have moved. Where a test compares places, use `dispatchEvent('click')`.
- **Mouse on a button:** After a click the mouse stays there, so a browser test only sees the colours that a button has under the mouse. On a phone there are none of those. Take it away first with `page.mouse.move(0, 0)`.
- **Moving too early in a browser test:** The opponent takes 0.6 seconds for a move. Until then the board ignores yours, so wait for the position with `board.shows(…)`.
- **Name of a test file:** `pnpm e2e halt` looks for the word in the whole path. If the folder of your checkout has it in its name as well, every test runs. `pnpm e2e e2e/halt.spec.ts` only runs that file.
- **Names in upper and lower case:** `./counter.svelte` stands for `counter.svelte.ts`. With a `Counter.svelte` next to it, a Mac takes that one and the build fails, while GitHub finds the right one. Give the component another name, such as `RoundCounter.svelte`.
- **Pasting and dropping in browser tests:** Playwright can do neither with a file. `hand` in `e2e/screenshot.spec.ts` gives the page the same events. A browser only lets go of a file where the page has cancelled `dragover` before, so a test has to look for that as well.
- **Pictures of the board:** The squares of the last move get their colour before the piece is there, and `board.shows(…)` does not wait for its last few pixels. Where a test compares two pictures, finish the move first with `page.clock.runFor(1000)`.
- **Preview left open:** There can be only one `vite preview` for each checkout. While yours is open, `pnpm e2e` and `pnpm size` stop with “Found another Vite preview process”. `pnpm dev` is not in their way.
- **Quitting the Mac app:** It gives the page three seconds, and three more after every request. If the page works or rests for longer without asking for anything, the app ends, and what it was reading in is lost. So on a Mac, `macApp.rest` lets the app itself answer every rest, not a timer.
- **Real engine in browser tests:** On the analysis board it looks at three million positions, which takes up to 18 seconds on GitHub, and opponent 8 at one million for every move. An `expect` gives up after five, so let it wait longer there, as with `board.patience` in `e2e/game.spec.ts`. Where it does not matter what it finds, take `replaceEngine` from `e2e/support/engine.ts`.
- **Scroll bar in WebKit:** When the start page becomes higher than the window, `e2e/appearance.spec.ts` reports a wrong brightness on GitHub. WebKit paints a grey dot there. The colours are right, the page is too high.
- **Service worker in browser tests:** `page.route` never sees the requests that it answers. Where one is running, use `replacePacks` from `e2e/support/packs.ts` instead of `servePacks`.
- **Settings of the system in browser tests:** After `page.emulateMedia`, WebKit tells an object that `matchMedia` has returned before only with the next frame, which took up to 0.4 seconds. A new `matchMedia` is right at once, as in `src/board/ground.ts`.
- **Size of the board:** When it changes, the squares follow at once, but the pieces only when the browser draws the next picture. At the start of a run, that takes WebKit half a second. A test that measures in between finds the pieces beside their squares, although nobody ever sees them there.
- **State in the history:** When `location.replace` changes only what comes after the `#`, WebKit keeps the `history.state` of the place before, and Chromium does not. So `src/analysis/SetUp.svelte` clears it first.
- **Tab key in browser tests:** In WebKit on a Mac, only `Alt+Tab` reaches the buttons. On GitHub it is `Tab`, as in Chromium. `e2e/search.spec.ts` shows how to choose.
- **Two steps back at once:** If a test calls `history.back()` before WebKit has got to the one of the app, only one of them counts. In Chromium both do. Let the app go first, as `goBack` in `e2e/set-up.spec.ts` does.
- **Values from `src/` in browser tests:** Playwright loads those files without Vite. If one of them does what only Vite understands, such as taking a single value out of a JSON file, not one browser test begins. `pnpm exec playwright test --list` shows it within seconds, because it loads them all.
- **Waiting for something that goes away:** “Solved” is there for a second, the position after a move for 0.6 seconds. On a busy machine a test misses both. Wait for something that stays.
- **Way back in browser tests:** When a page adds a place to the history without a click, such as in `popstate`, the button of the browser passes over where the page was before that. It may even lead out of the app. `page.goBack()` does not do that, and any `expect` counts as a click. `pressBack` in `e2e/support/window.ts` goes back as the button does, in Chromium alone.
- **Window size in the Mac check:** A click that comes right before `app.move(…)` gets lost. Give the window its size first.
