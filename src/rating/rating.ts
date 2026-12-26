import { measuredAreas } from '../exercise/puzzle';
import type { Area, NewResult } from '../progress/result';

/** A strength at puzzles, as far as it is known. */
export interface Estimate {
  /** The most likely strength. It solves half of the puzzles with this rating. */
  rating: number;
  /** The standard error of the rating. */
  error: number;
  /** How many results it comes from. */
  count: number;
}

/**
 * What is known about a player: the rating, which is the strength in tactics, calculation and
 * endgame together, and the strength in each area. Strategy has a scale of its own and is no part
 * of the rating. Puzzles say nothing about the opening.
 */
export type Assessment = Record<'overall' | (typeof measuredAreas)[number] | 'strategy', Estimate>;

/** How many results an estimate comes from at most. Players change, so older ones do not count. */
const LATEST = 200;

/** Before the first result, almost any strength is possible. */
const unknown = { rating: 1500, error: 500 };

/** A puzzle that is this much harder than the player is strong gives odds of 1 to e. */
const SCALE = 400 / Math.log(10);

/**
 * The true rating of a puzzle is not known, so chances are averaged over three points of its error,
 * in standard deviations. With these weights, that is as good as averaging over all of them.
 */
const errors = [
  { at: 0, weight: 2 / 3 },
  { at: Math.sqrt(3), weight: 1 / 6 },
  { at: -Math.sqrt(3), weight: 1 / 6 },
];

/**
 * The strength for which these results are the most likely. `start` is what is known without them:
 * the most likely strength and its standard error.
 */
export function estimate(results: readonly NewResult[], start = unknown): Estimate {
  let { rating } = start;
  let sharpness = 0;
  // Newton's method. It takes about five steps; the limit is there for absurd numbers from a file.
  for (let i = 0; i < 50; i++) {
    // How the logarithm of the likelihood goes up at this strength, and how that slope goes down.
    const least = 1 / start.error ** 2;
    let slope = (start.rating - rating) * least;
    sharpness = least;
    for (const { puzzle, solved } of results) {
      const sign = (solved ? 1 : -1) / SCALE;
      let [chance, first, second] = [0, 0, 0];
      for (const { at, weight } of errors) {
        const p = 1 / (1 + Math.exp(sign * (puzzle.rating + at * puzzle.deviation - rating)));
        chance += weight * p;
        first += weight * sign * p * (1 - p);
        second += weight * sign ** 2 * p * (1 - p) * (1 - 2 * p);
      }
      // Too unlikely to be a number. It says nothing about the strengths near by.
      if (chance === 0) continue;
      slope += first / chance;
      sharpness += (first / chance) ** 2 - second / chance;
    }
    // Results never make a strength less certain, only absurd numbers would.
    sharpness = Math.max(sharpness, least);
    const step = slope / sharpness;
    if (Math.abs(step) < 0.01) break;
    // Far away from the peak, the step it suggests can be much too long.
    rating += Math.max(-SCALE, Math.min(SCALE, step));
  }
  return { rating, error: 1 / Math.sqrt(sharpness), count: results.length };
}

/** How far the range reaches on either side of the rating. It holds in 19 of 20 cases. */
export const range = ({ error }: Estimate) => 1.96 * error;

/** What these results say about the player. They have to be in the order in which they happened. */
export function assess(results: readonly NewResult[]): Assessment {
  const counting = countingOf(results);
  const latest = (...areas: Area[]) =>
    estimate(counting.filter(({ puzzle }) => areas.includes(puzzle.area)).slice(-LATEST));
  return {
    overall: latest(...measuredAreas),
    tactics: latest('tactics'),
    calculation: latest('calculation'),
    endgame: latest('endgame'),
    strategy: latest('strategy'),
  };
}

/** The first attempt at every puzzle, if it was in the test or in a mixed round. */
function countingOf(results: readonly NewResult[]): NewResult[] {
  const seen = new Set<string>();
  return results.filter(({ kind, puzzle }) => {
    if (seen.has(puzzle.id)) return false;
    seen.add(puzzle.id);
    return kind === 'test' || kind === 'mixed';
  });
}
