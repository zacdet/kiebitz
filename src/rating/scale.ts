import { range, type Estimate } from './rating';

/** A scale for ratings is as long as a rank of the board, with 200 points for each square. */
export const SQUARE = 200;
const LENGTH = 8 * SQUARE;

/** Where it begins for almost everybody. */
const USUAL = 600;

/** The two ends of the range. */
const ends = (estimate: Estimate) => ({
  weakest: estimate.rating - range(estimate),
  strongest: estimate.rating + range(estimate),
});

/**
 * Where the scale for a player with this rating begins, and whether the whole range is on it. If
 * the range reaches beyond the usual scale, the scale moves by as few squares as possible. When
 * next to nothing is known, the range may be too long for that, and the scale stays where it is.
 */
export function scaleFor(estimate: Estimate): { start: number; fits: boolean } {
  const { weakest, strongest } = ends(estimate);
  const start =
    strongest > USUAL + LENGTH
      ? Math.ceil(strongest / SQUARE) * SQUARE - LENGTH
      : Math.min(USUAL, Math.floor(weakest / SQUARE) * SQUARE);
  const fits = weakest >= start && strongest <= start + LENGTH;
  return { start: fits ? start : USUAL, fits };
}

/**
 * Where a rating and the two ends of its range are on the scale that begins at `start`, in percent
 * of its length. What is off the scale stands at its end.
 */
export function placesOn(start: number, estimate: Estimate) {
  const place = (rating: number) => Math.max(0, Math.min(100, ((rating - start) / LENGTH) * 100));
  const { weakest, strongest } = ends(estimate);
  return { weakest: place(weakest), likely: place(estimate.rating), strongest: place(strongest) };
}
