import { castlingSide, type Chess } from 'chessops/chess';
import type { NormalMove } from 'chessops/types';
import { kingCastlesTo, makeUci } from 'chessops/util';

/** A move the way chess programs write it, such as e2e4 or a7a8q. Castling is a move of the king. */
export function writeMove(position: Chess, move: NormalMove): string {
  const side = castlingSide(position, move);
  return makeUci(side ? { ...move, to: kingCastlesTo(position.turn, side) } : move);
}
