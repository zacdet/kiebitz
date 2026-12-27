import { range, type Estimate } from './rating';

/** A scale for ratings is as long as a rank of the board, with 200 points for each square. */
export const SQUARE = 200;
const LENGTH = 8 * SQUARE;

/** Where it begins for almost everybody. */
const USUAL = 600;

/**
 * Where the scale for a player with this rating begins, and whether the whole range is on it. For
 * very strong and very weak players, it moves by as few squares as possible. After the first few
 * results, the range may be too long for any scale, and then it stays where it usually is.
 */
export function scaleFor(estimate: Estimate): { start: number; fits: boolean } {
  const lowest = estimate.rating - range(estimate);
  const highest = estimate.rating + range(estimate);
  const start =
    highest > USUAL + LENGTH
      ? Math.ceil(highest / SQUARE) * SQUARE - LENGTH
      : Math.min(USUAL, Math.floor(lowest / SQUARE) * SQUARE);
  const fits = lowest >= start && highest <= start + LENGTH;
  return { start: fits ? start : USUAL, fits };
}

/**
 * Where a rating is on the scale that begins at `start`, in percent of its length. Whoever is off
 * the scale stands at its end.
 */
export const placeOn = (start: number, rating: number): number =>
  Math.max(0, Math.min(100, ((rating - start) / LENGTH) * 100));
