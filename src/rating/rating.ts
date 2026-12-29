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
export type Profile = Record<'overall' | (typeof measuredAreas)[number] | 'strategy', Estimate>;

/** How many results an estimate comes from at most. Players change, so older ones do not count. */
const LATEST = 200;

/** A strength and how well it is known. */
export type Known = Pick<Estimate, 'rating' | 'error'>;

/** Before the first result, that is hardly anything: almost any strength is possible. */
const nothingKnown: Known = { rating: 1500, error: 500 };

/** How far the areas of one player may lie apart, as a standard deviation. */
const APART = 150;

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

/** How strong a player, a puzzle or an opponent is, as far as it is known. */
export interface Likely {
  /** The most likely strength. */
  strength: number;
  /** The standard error of it. */
  error: number;
}

/** A puzzle or an opponent of this strength, and how it went. */
export interface Trial extends Likely {
  /** 1 for a success and 0 for none. A draw is half of each. */
  points: number;
}

/** The strength for which these results are the most likely, after what was known before them. */
export function estimate(results: readonly NewResult[], start: Known = nothingKnown): Estimate {
  const trials = results.map(({ puzzle, solved }) => ({
    strength: puzzle.rating,
    error: puzzle.deviation,
    points: solved ? 1 : 0,
  }));
  const { strength, error } = mostLikely(trials, { strength: start.rating, error: start.error });
  return { rating: strength, error, count: results.length };
}

/**
 * The strength for which it is the most likely that all of this went the way it did. Ratings and the
 * Elo against the computer are worked out alike, but neither goes into the other.
 */
export function mostLikely(trials: readonly Trial[], start: Likely): Likely {
  let { strength } = start;
  let sharpness = 0;
  // Newton's method. It takes about five steps; the limit is there for absurd numbers from a file.
  for (let i = 0; i < 50; i++) {
    // How the logarithm of the likelihood goes up at this strength, and how that slope goes down.
    const least = 1 / start.error ** 2;
    let slope = (start.strength - strength) * least;
    sharpness = least;
    for (const trial of trials) {
      for (const sign of [1, -1]) {
        const share = sign > 0 ? trial.points : 1 - trial.points;
        if (share === 0) continue;
        let [chance, first, second] = [0, 0, 0];
        for (const { at, weight } of errors) {
          const harder = trial.strength + at * trial.error - strength;
          const p = 1 / (1 + Math.exp((sign / SCALE) * harder));
          chance += weight * p;
          first += weight * (sign / SCALE) * p * (1 - p);
          second += weight * (sign / SCALE) ** 2 * p * (1 - p) * (1 - 2 * p);
        }
        // Too unlikely to be a number. It says nothing about the strengths near by.
        if (chance === 0) continue;
        slope += share * (first / chance);
        sharpness += share * ((first / chance) ** 2 - second / chance);
      }
    }
    // Results never make a strength less certain, only absurd numbers would.
    sharpness = Math.max(sharpness, least);
    const step = slope / sharpness;
    if (Math.abs(step) < 0.01) break;
    // Far away from the peak, the step it suggests can be much too long.
    strength += Math.max(-SCALE, Math.min(SCALE, step));
  }
  return { strength, error: 1 / Math.sqrt(sharpness) };
}

/** How far the range reaches on either side of the strength. It holds in 19 of 20 cases. */
export const range = ({ error }: Pick<Likely, 'error'>) => 1.96 * error;

/** The rating of the easiest puzzles. They cannot tell apart players who are weaker than that. */
export const LOWEST = 400;

/** Whether a rating is too low to be worth a number. The one that would be shown decides. */
export const isTooLow = ({ rating }: Estimate): boolean => Math.round(rating) < LOWEST;

/** Whether the player gets to see a number: something is known, and it is not too low. */
export const hasNumber = (estimate: Estimate): boolean => estimate.count > 0 && !isTooLow(estimate);

/** What these results say about the player. They have to be in the order in which they happened. */
export function assess(results: readonly NewResult[]): Profile {
  const counting = countingOf(results);
  return {
    overall: estimate(latest(counting, ...measuredAreas)),
    tactics: estimate(latest(counting, 'tactics')),
    calculation: estimate(latest(counting, 'calculation')),
    endgame: estimate(latest(counting, 'endgame')),
    strategy: estimate(latest(counting, 'strategy')),
  };
}

/**
 * The rating after every round that had a part in it, in the order in which these were over. The
 * last one is the rating of today.
 */
export function trailOf(results: readonly NewResult[]): Estimate[] {
  const counting = inAreas(countingOf(results), ...measuredAreas);
  const ratings: Estimate[] = [];
  const over = new Set<string>();
  // Backwards, the first result of a round to come up is its last one.
  for (let end = counting.length; end > 0; end--) {
    const { round } = counting[end - 1]!;
    if (over.has(round)) continue;
    over.add(round);
    ratings.push(estimate(counting.slice(Math.max(0, end - LATEST), end)));
  }
  return ratings.reverse();
}

/**
 * The strength in an area for choosing puzzles, which has to be about right from the first one on.
 * That is why it starts from the rating of the player, and that from `start`: what players say
 * about themselves, for example. Strategy has a scale of its own and starts from nothing.
 */
export function strengthIn(
  area: Area,
  results: readonly NewResult[],
  start: Known = nothingKnown,
): Estimate {
  const counting = countingOf(results);
  if (area === 'strategy') return estimate(latest(counting, area));
  const { rating } = estimate(latest(counting, ...measuredAreas), start);
  return estimate(latest(counting, area), { rating, error: APART });
}

/** The results that count: the first attempt at every puzzle, if it was given to measure. */
function countingOf(results: readonly NewResult[]): Measuring[] {
  const seen = new Set<string>();
  return results.filter((result): result is Measuring => {
    if (seen.has(result.puzzle.id)) return false;
    seen.add(result.puzzle.id);
    return measures(result);
  });
}

type Measuring = Extract<NewResult, { kind: 'test' | 'mixed' }>;

/** Only the test and mixed rounds measure. An exercise names the theme, which is half the solution. */
export const measures = (result: NewResult): result is Measuring =>
  result.kind === 'test' || result.kind === 'mixed';

const latest = (results: readonly NewResult[], ...areas: Area[]) =>
  inAreas(results, ...areas).slice(-LATEST);

const inAreas = <R extends NewResult>(results: readonly R[], ...areas: Area[]) =>
  results.filter(({ puzzle }) => areas.includes(puzzle.area));
