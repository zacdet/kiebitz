import { SquareSet } from 'chessops/squareSet';
import type { Color } from 'chessops/types';
import type { Line } from '../board/line';
import { balance, ENOUGH, exchange, kept } from './material';

/** What a solution brings. How much material it is, the app does not say. */
export type Gain = 'mate' | 'newQueen' | 'material' | 'advantage' | 'equality';

/** What the rest of a line brings to a side, from the point on the board to its end. */
export function gain(line: Line, side: Color): Exclude<Gain, 'equality'> {
  const { position, lastMove } = line.last();
  if (position.isCheckmate() && position.turn !== side) return 'mate';
  if (hasNewQueen(line, side)) return 'newQueen';
  if (!lastMove) return 'advantage';
  // Taking back what the opponent has just taken is no gain.
  const before = line.position.turn === side ? line.back() : line;
  const won = kept(position, side, lastMove.to) - balance(before.position, side);
  return won >= ENOUGH ? 'material' : 'advantage';
}

/**
 * Whether a pawn of a side becomes a queen that stays. If the line ends with a move of this queen,
 * nobody may win it on that square either.
 */
function hasNewQueen(line: Line, side: Color): boolean {
  let queens = SquareSet.empty();
  let at = line;
  for (let next = at.forward(); next !== at; next = at.forward()) {
    const { from, to, promotion } = next.lastMove!;
    const moves = queens.has(from);
    queens = queens.without(from).set(to, moves);
    if (promotion === 'queen' && at.position.turn === side) queens = queens.with(to);
    at = next;
  }
  const to = at.lastMove?.to;
  if (to !== undefined && exchange(at.position, to) > 0) queens = queens.without(to);
  return queens.nonEmpty();
}
