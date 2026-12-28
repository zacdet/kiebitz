# For AI agents

Start with [CONTRIBUTING.md](CONTRIBUTING.md): the checks, the folders and how everything works. [GLOSSARY.md](GLOSSARY.md) has the words that the code and the tickets use, and [docs/adr/](docs/adr/) the decisions behind it all. In here is only what none of them tells.

If you run into a trap that is not in here yet, add it in the same pull request. Every entry is one line, and they are in alphabetical order, so that two branches rarely add theirs at the same place.

## How long the checks take

These are the times on a fast Mac and on GitHub, in December 2026.

- `pnpm check`: 7 seconds, on GitHub 12
- `pnpm e2e`: on GitHub up to 10 minutes in Chromium and 15 in WebKit, side by side. Leave the whole run to GitHub. Before you push, run only the files that your change could break, such as `pnpm e2e demo --project=webkit`
- `pnpm mac:check`: 14 minutes, 11 of them for the measurements at the end, which need a quiet Mac. `pnpm mac:check --project=measures --no-deps` repeats only those
- `pnpm size`: 10 seconds
- `pnpm test`: 30 seconds, on GitHub two minutes

## Traps

- **Board in a grid:** The board centres itself with `margin: auto`. As a direct child of a grid or a flexbox it shrinks to nothing, and the console says “Expected length, "NaN"”. Put a `div` around it.
- **Browsers side by side:** WebKit on a Mac copes with only a few windows at once, so `pnpm e2e` opens two. When two checkouts run it at the same time, tests still fail at their first click with “waiting for element to be visible, enabled and stable”, although nothing is wrong. So have one run at a time on every machine, and repeat such a failure alone before you look for a mistake.
- **Clock in browser tests:** `page.clock.install()` lets the time run on. If a test is to show that something waits, stop the clock first with `page.clock.pauseAt(…)`.
- **Clock that stands still in browser tests:** Pieces do not move either, so the board is “between squares” until you let the clock run for half a second.
- **Commit during a run:** `e2e/offline.spec.ts` compares the build with the latest commit. If you commit while `pnpm e2e` is running, it fails.
- **Editing tests during a run:** After every failure, Playwright reads the test files again. If you change one while `pnpm e2e` is running, it reports an error that belongs to no test.
- **Fonts on GitHub:** Letters are about a tenth wider there than on a Mac, so a line that just fits here breaks there. `wideLetters` in `e2e/support/window.ts` shows that on a Mac as well.
- **Forced colours:** The browser puts a ground of its own behind all letters then. Where you choose both colours yourself, the letters may disappear on it. `forced-color-adjust: none` keeps it away.
- **Installed app:** On a Mac, somebody may be playing in the installed app right now. Leave it and [its progress](CONTRIBUTING.md#progress) alone, also for a test.
- **Linked `node_modules`:** Never link them to those of another checkout. pnpm would then change the original, and Playwright calls pnpm too. `pnpm install --frozen-lockfile --prefer-offline` takes a second.
- **Many moves in one browser test:** On GitHub, WebKit takes up to 0.7 seconds for a move on a large board, and a test has 15 in all. From about 15 moves on, use a small screen, as `e2e/demo.spec.ts` does.
- **Mouse in a low window:** Playwright scrolls to a button before it clicks, and then everything seems to have moved. Where a test compares places, use `dispatchEvent('click')`.
- **Mouse on a button:** After a click the mouse stays there, so a browser test only sees the colours that a button has under the mouse. On a phone there are none of those. Take it away first with `page.mouse.move(0, 0)`.
- **Moving too early in a browser test:** The opponent takes 0.6 seconds for a move. Until then the board ignores yours, so wait for the position with `board.shows(…)`.
- **Names in upper and lower case:** `./counter.svelte` stands for `counter.svelte.ts`. With a `Counter.svelte` next to it, a Mac takes that one and the build fails, while GitHub finds the right one. Give the component another name, such as `RoundCounter.svelte`.
- **Preview left open:** There can be only one `vite preview` for each checkout. While yours is open, `pnpm e2e` and `pnpm size` stop with “Found another Vite preview process”. `pnpm dev` is not in their way.
- **Real engine in browser tests:** On the analysis board it looks at three million positions, which takes up to 18 seconds on GitHub. Where it does not matter what it finds, take `replaceEngine` from `e2e/support/engine.ts`.
- **Scroll bar in WebKit:** When the start page becomes higher than the window, `e2e/appearance.spec.ts` reports a wrong brightness on GitHub. WebKit paints a grey dot there. The colours are right, the page is too high.
- **Service worker in browser tests:** `page.route` never sees the requests that it answers. Where one is running, use `replacePacks` from `e2e/support/packs.ts` instead of `servePacks`.
- **Size of the board:** When it changes, the squares follow at once, but the pieces only when the browser draws the next picture. At the start of a run, that takes WebKit half a second. A test that measures in between finds the pieces beside their squares, although nobody ever sees them there.
- **Tab key in browser tests:** In WebKit on a Mac, only `Alt+Tab` reaches the buttons. On GitHub it is `Tab`, as in Chromium. `e2e/search.spec.ts` shows how to choose.
- **Values from `src/` in browser tests:** Playwright loads those files without Vite. If one of them does what only Vite understands, such as taking a single value out of a JSON file, not one browser test begins. `pnpm exec playwright test --list` shows it within seconds, because it loads them all.
- **Waiting for something that goes away:** “Solved” is there for a second, the position after a move for 0.6 seconds. On a busy machine a test misses both. Wait for something that stays.
- **Window size in the Mac check:** A click that comes right before `app.move(…)` gets lost. Give the window its size first.
