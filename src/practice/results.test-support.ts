// For tests: results with a time.
import type { Recorded } from '../progress/progress';
import type { Occasion } from '../progress/result';

export const DAY = 24 * 60 * 60 * 1000;

/** Any point in time. */
export const START = Date.UTC(2026, 0, 1, 20);

/** What a player did with a puzzle, some days after the start. */
export function attempt(
  id: string,
  solved: boolean,
  days: number,
  { occasion = { kind: 'mixed', round: 'a' } as Occasion, rating = 1500 } = {},
): Recorded {
  return {
    ...occasion,
    version: 1,
    id: `${id} after ${days} days`,
    time: START + days * DAY,
    puzzle: { id, rating, deviation: 80, area: 'tactics' },
    solved,
    duration: 5000,
  };
}
