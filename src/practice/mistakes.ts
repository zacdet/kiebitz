import type { Recorded } from '../progress/progress';

/** A puzzle that the player has missed and not solved since. */
export interface Mistake {
  puzzle: Recorded['puzzle'];
  /** When it was missed the last time, in milliseconds since 1970. */
  time: number;
}

/** How many mistakes the list keeps. */
const MOST = 50;

/** How long it takes until a puzzle comes again, in milliseconds. */
const PAUSE = 3 * 24 * 60 * 60 * 1000;

/**
 * The list "Your mistakes", with the latest at its end. It does not matter what a puzzle was given
 * for, neither when it was missed nor when it was solved. If there are too many, the oldest one is
 * gone for good. The results have to be in the order in which they happened.
 */
export function mistakes(results: readonly Recorded[]): Mistake[] {
  const list = new Map<string, Mistake>();
  for (const { puzzle, solved, time } of results) {
    // Whoever is on the list again goes to its end.
    list.delete(puzzle.id);
    if (solved) continue;
    list.set(puzzle.id, { puzzle, time });
    if (list.size > MOST) list.delete(list.keys().next().value!);
  }
  return [...list.values()];
}

/** The puzzles that are to be tried again by now, the easiest first. */
export function dueNow(list: readonly Mistake[], now: number): Mistake['puzzle'][] {
  return list
    .filter(({ time }) => time + PAUSE <= now)
    .map(({ puzzle }) => puzzle)
    .sort((a, b) => a.rating - b.rating);
}
