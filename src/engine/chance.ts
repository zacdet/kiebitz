import type { Score } from './engine';

/**
 * The winning chances of the side to move, from 0 to 100, the way Lichess calculates them:
 * https://lichess.org/page/accuracy
 */
export function chance(score: Score): number {
  if ('mate' in score) return score.mate > 0 ? 100 : 0;
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * score.cp)) - 1);
}
