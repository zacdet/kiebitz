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
  '#mixed, a puzzle',
  '#mixed, the outcome',
  '#play, a game',
  '#play, before a game',
  '#practice',
  '#practice/…, a demo',
  '#practice/…, a puzzle',
  '#practice/…, the outcome',
  '#practice/mistakes, a blunder',
  '#practice/mistakes, a puzzle',
  '#practice/mistakes, nothing due',
  '#practice/mistakes, the outcome',
  '#profile',
  '#profile/…, an opening',
  '#progress',
  '#puzzle',
  '#read-in',
  '#sources',
  '#start',
  '#test, a puzzle',
  '#test, the outcome',
  '#test, the question',
]);
