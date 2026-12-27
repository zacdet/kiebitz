// For tests: players whose true strength is known.
import type { Puzzle } from '../exercise/puzzle';

/** Numbers from 0 to 1 that look random, but are the same every time (mulberry32). */
export function randomNumbers(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** A random number from the normal distribution. */
export const normal = (random: () => number) =>
  Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

/**
 * The rating of a puzzle as the app would choose it for a player of this strength: so easy that 6
 * out of 10 attempts are successful, and never quite the same.
 */
export const suitableRating = (strength: number, random: () => number) =>
  strength - 70 + 50 * (random() - 0.5);

/**
 * Whether a player of this strength solves a puzzle. Chance decides that, and also how far the
 * rating of the puzzle is off, which neither the player nor the app knows.
 */
export function solves(
  strength: number,
  { rating, deviation }: Pick<Puzzle, 'rating' | 'deviation'>,
  random: () => number,
): boolean {
  const trueRating = rating + deviation * normal(random);
  return random() < 1 / (1 + 10 ** ((trueRating - strength) / 400));
}
