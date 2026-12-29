import { opposite } from 'chessops/util';
import type { Line } from '../../src/board/line';
import { forSide } from '../../src/engine/chance';
import { foundIn } from '../../src/review/cases.test-support';
import { review, type Review } from '../../src/review/review';

/**
 * What the engine has found after every half-move of a game, for White, as in `src/review/cases.json`.
 * Both of it with as many positions, or one would see more than the other.
 */
export interface Asked {
  /** In the game as it was played. */
  played: string;
  /**
   * If whoever has just moved could move again. Nothing if that was a check, or if they would have no
   * move or nothing left to win with.
   */
  again: string;
}

/**
 * Draft A: what every half-move of a game threatens, for whoever has made it. That is how much better
 * their winning chances would be if they could move again. After a check nobody can tell, because the
 * other side has to do something about it first.
 */
export function threatsIn(game: Line, { played, again }: Asked): (number | undefined)[] {
  const [now, then] = [played, again].map((found) => reviewOf(game, found).chances);
  return game.steps().map(({ position, ply }) => {
    if (!ply || position.isCheck()) return undefined;
    const side = opposite(position.turn);
    const [before, after] = [now![ply], then![ply]];
    if (before === undefined || after === undefined) return undefined;
    return Math.max(0, forSide(side, after) - forSide(side, before));
  });
}

/**
 * The same as if nobody could tell what a move threatens whose piece is taken back at once. Otherwise
 * every exchange counts as a threat to take twice. Draft A is judged with them, because that is what it
 * says, and this only tells how much they matter.
 */
export function withoutTrades(
  game: Line,
  strengths: readonly (number | undefined)[],
): (number | undefined)[] {
  const steps = game.steps();
  const pieces = steps.map(({ position }) => position.board.occupied.size());
  /** The square where a move has taken something, also if that was in passing. */
  const taken = steps.map(({ lastMove }, ply) =>
    ply && pieces[ply]! < pieces[ply - 1]! ? lastMove!.to : undefined,
  );
  return strengths.map((strength, ply) =>
    taken[ply] !== undefined && taken[ply] === taken[ply + 1] ? undefined : strength,
  );
}

/** The review of a game, as far as it only depends on how good every position is. */
export const reviewOf = (game: Line, found: string): Pick<Review, 'chances' | 'phases'> =>
  review(game, foundIn({ found, firstChoices: [], moves: '' }));
