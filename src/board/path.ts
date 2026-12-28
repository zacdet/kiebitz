import { castlingSide } from 'chessops/chess';
import type { Color, Square } from 'chessops/types';
import { kingCastlesTo } from 'chessops/util';
import type { Line } from './line';
import type { Mark } from './marks';

/** From where to where the last move went. Castling is stored as the king going onto the rook. */
export function path(line: Line): { from: Square; to: Square } {
  const { position } = line.back();
  const { from, to } = line.lastMove!;
  const side = castlingSide(position, line.lastMove!);
  return { from, to: side ? kingCastlesTo(position.turn, side) : to };
}

/** An arrow for the move that comes next in the line, if any does. */
export function nextMove(line: Line, player: Color): Mark[] {
  const next = line.forward();
  if (next === line) return [];
  const theirs = line.position.turn !== player;
  return [{ kind: 'arrow', ...path(next), ...(theirs && { theirs }) }];
}
