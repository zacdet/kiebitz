/**
 * What still looks as it did before the app got its tabs. One page after the other gets its new look,
 * and whoever gives it to one of them takes that line away, until there is none left. Where an address
 * has more than one thing to see, each of them has a line, and "…" is whatever follows the slash.
 *
 * Until then, a few things do not count for it. In a narrow window, the tabs at the bottom may take
 * some room from its board, see `e2e/board-width.spec.ts`.
 */
export const oldLook: ReadonlySet<string> = new Set([
  // In alphabetical order, so that two branches rarely change neighbouring lines.
  '#analysis',
  '#analysis, a picture',
  '#analysis, setting up',
  '#games',
  '#games/…, a game',
  '#games/…, a review',
  '#mixed, the outcome',
  '#play, a game',
  '#play, before a game',
  '#practice/…, the outcome',
  '#practice/mistakes, nothing due',
  '#practice/mistakes, the outcome',
  '#profile',
  '#profile/…, an opening',
  '#progress',
  '#read-in',
  '#sources',
  // The puzzle itself has the new look, but not yet what stands around it.
  '#test, a puzzle',
  '#test, the outcome',
  '#test, the question',
]);
