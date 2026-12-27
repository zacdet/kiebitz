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
 * The list "Your mistakes", with the latest at its end. Every round counts, whatever it was for. The
 * puzzles for free solving do not suit the player, and many are far too hard: what was missed there
 * would push out the rest. But wherever a puzzle is solved, it is gone. If there are too many, the
 * oldest one is gone for good. The results have to be in the order in which they happened.
 */
export function mistakes(results: readonly Recorded[]): Mistake[] {
  const list = new Map<string, Mistake>();
  for (const { kind, puzzle, solved, time } of results) {
    if (kind === 'free' && !solved) continue;
    // Whatever is missed again goes to the end.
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
