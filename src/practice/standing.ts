import type { Recorded } from '../progress/progress';
import { isFor, type ExerciseKey } from './exercises';

/** How a player is doing in an exercise. */
export interface Standing {
  /** How many attempts there were. A puzzle that came twice counts twice. */
  tried: number;
  /** How many of them the player solved. */
  solved: number;
  /** Whether the latest were solved, 20 at most. The last one is at the end. */
  latest: boolean[];
  /** When that was, in milliseconds since 1970. */
  last: number | undefined;
}

const LATEST = 20;

/** Only what was given for this exercise counts. The results have to be in order. */
export function standing(key: ExerciseKey, results: readonly Recorded[]): Standing {
  const mine = results.filter(isFor(key));
  return {
    tried: mine.length,
    solved: mine.filter(({ solved }) => solved).length,
    latest: mine.slice(-LATEST).map(({ solved }) => solved),
    last: mine.at(-1)?.time,
  };
}
