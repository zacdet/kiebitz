# Freibauer

A chess trainer. So far it is a board to try things out on.

## Start

You need [Node](https://nodejs.org) 26 (or 24) and [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm dev
```

This opens the app in your browser. `BROWSER=none pnpm dev` only starts the server.

## Checks

| Command      | What it checks                                                      |
| ------------ | ------------------------------------------------------------------- |
| `pnpm check` | types and style (`pnpm format` corrects the style)                  |
| `pnpm test`  | lines of moves, and that no text is missing in either language      |
| `pnpm e2e`   | the whole app in Chromium and WebKit                                |
| `pnpm size`  | the start page loads at most 150 kB of JavaScript, packed with gzip |

The last two need browsers, once per machine: `pnpm exec playwright install chromium webkit`.
