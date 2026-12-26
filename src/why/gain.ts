import { SquareSet } from 'chessops/squareSet';
import type { Color } from 'chessops/types';
import type { Line } from '../board/line';
import { balance, enough, exchange } from './material';

/** What a solution brings. How much material it is, the app does not say. */
export type Gain = 'mate' | 'newQueen' | 'material' | 'advantage';

/** What the rest of a line brings to a side, from the point on the board to its end. */
export function gain(line: Line, side: Color): Gain {
  const { position } = line.last();
  if (position.isCheckmate() && position.turn !== side) return 'mate';
  if (hasNewQueen(line, side)) return 'newQueen';
  // Taking back what the opponent has just taken is no gain.
  const start = line.position.turn === side ? line : line.forward();
  const before = Math.max(...[start, start.back()].map((at) => balance(at.position, side)));
  return settled(line.last(), side) - before >= enough ? 'material' : 'advantage';
}

/** The balance at a point in a line, once both sides have finished taking on the last square. */
function settled({ position, lastMove }: Line, side: Color): number {
  const rest = lastMove ? exchange(position, lastMove.to) : 0;
  return balance(position, side) + (position.turn === side ? rest : -rest);
}

/** Whether a pawn of a side becomes a queen and is still on the board at the end. */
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
