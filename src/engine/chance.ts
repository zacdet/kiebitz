import type { Color } from 'chessops/types';
import type { Score } from './engine';

/** How fast the winning chances rise with the score at Lichess, for each hundredth of a pawn. */
const LICHESS = 0.00368208;

/**
 * The winning chances of the side to move, from 0 to 100, the way Lichess calculates them:
 * https://lichess.org/page/accuracy
 */
export function chance(score: Score, steepness = LICHESS): number {
  if ('mate' in score) return score.mate > 0 ? 100 : 0;
  return 50 + 50 * (2 / (1 + Math.exp(-steepness * score.cp)) - 1);
}

/** What the winning chances of White are for this side, and what those of this side are for White. */
export const forSide = (side: Color, chances: number): number =>
  side === 'white' ? chances : 100 - chances;
