import { attacks } from 'chessops/attacks';
import { castlingSide, type Chess } from 'chessops/chess';
import { SquareSet } from 'chessops/squareSet';
import type { Color, NormalMove, Role, Square } from 'chessops/types';
import { opposite, squareRank } from 'chessops/util';
import type { Line } from '../board/line';

/** One move, with the positions around it. */
export interface Step {
  /** Who moves. */
  side: Color;
  from: Square;
  /** In castling, where the rook stood. */
  to: Square;
  promotion?: Role;
  castles: boolean;
  /** Where the piece stood that this move takes. */
  taken?: Square;
  before: Chess;
  after: Chess;
  /** How many moves are on the board after it, if it belongs to the line. */
  ply?: number;
}

/** The moves that follow the point on the board. */
export function steps(line: Line): Step[] {
  const next = line.forward();
  if (next === line) return [];
  const { position, lastMove, ply } = next;
  return [{ ...step(line.position, lastMove!, position), ply }, ...steps(next)];
}

function step(before: Chess, move: NormalMove, after: Chess): Step {
  const other = opposite(before.turn);
  return {
    side: before.turn,
    ...move,
    castles: castlingSide(before, move) !== undefined,
    taken: before.board[other].diff(after.board[other]).first(),
    before,
    after,
  };
}

/**
 * Every legal move, or only those that take something, except en passant. A pawn on the last rank
 * becomes a queen.
 */
export function choices(position: Chess, which: 'all' | 'captures' = 'all'): Step[] {
  const { board, turn } = position;
  const context = position.ctx();
  return [...board[turn]].flatMap((from) => {
    const dests = position.dests(from, context);
    const wanted = which === 'all' ? dests : dests.intersect(board[opposite(turn)]);
    return [...wanted].map((to) => play(position, from, to));
  });
}

/** Whether this is a pawn that gets to the last rank. */
export const promotes = ({ board }: Chess, from: Square, to: Square): boolean =>
  board.pawn.has(from) && [0, 7].includes(squareRank(to));

/** A move, whether it is legal or not. A pawn on the last rank becomes a queen, or what is given. */
export function play(position: Chess, from: Square, to: Square, becomes: Role = 'queen'): Step {
  const promotion = promotes(position, from, to) ? becomes : undefined;
  const move: NormalMove = { from, to, promotion };
  const after = position.clone();
  after.play(move);
  return step(position, move, after);
}

/**
 * The position before the last move, but as if the player had left that one out: the opponent is to
 * move. Whoever was in check had something else to do first.
 */
export function withoutMove(line: Line): Chess | undefined {
  const { position } = line.back();
  if (position.isCheck()) return undefined;
  const before = position.clone();
  before.turn = opposite(position.turn);
  before.epSquare = undefined;
  return before;
}

/** The squares that a piece attacks. */
export function reach({ board }: Chess, from: Square, occupied = board.occupied): SquareSet {
  const piece = board.get(from);
  return piece ? attacks(piece, from, occupied) : SquareSet.empty();
}
