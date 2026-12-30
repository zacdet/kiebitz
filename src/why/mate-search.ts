import { attacks, between } from 'chessops/attacks';
import type { Chess } from 'chessops/chess';
import { SquareSet } from 'chessops/squareSet';
import type { Role, Square } from 'chessops/types';
import { opposite } from 'chessops/util';
import { play, promotes } from './steps';

/**
 * Looks on the board for a mate in which one side gives check with every move. It tries so many
 * moves of that side at most, for all questions together. More would hold up the app.
 */
export class MateSearch {
  private tried = 0;

  constructor(private readonly most: number) {}

  /** Whether it has stopped before it has seen everything. Then a “no” does not say much. */
  get hasGivenUp(): boolean {
    return this.tried > this.most;
  }

  /** Whether the side to move can give mate in so many moves at most. */
  canMate(position: Chess, moves: number): boolean {
    if (moves <= 0) return false;
    const canCheck = checksOf(position);
    for (const [from, to, becomes] of legal(position)) {
      if (++this.tried > this.most) return false;
      if (!canCheck(from, to, becomes)) continue;
      const { after } = play(position, from, to, becomes);
      if (after.isCheck() && this.isMated(after, moves - 1)) return true;
    }
    return false;
  }

  /** Whether the side to move is mated in so many moves of the other one, whatever it answers. */
  isMated(position: Chess, moves: number): boolean {
    let isStuck = true;
    for (const [from, to, becomes] of legal(position)) {
      if (!this.canMate(play(position, from, to, becomes).after, moves)) return false;
      isStuck = false;
    }
    return !isStuck || position.isCheck();
  }
}

type Move = [from: Square, to: Square, becomes?: Role];

/**
 * Every legal move, one after the other, so that nobody plays those that do not matter any more. A
 * pawn becomes a queen or a knight. A rook or a bishop would do nothing that a queen does not,
 * except that it may avoid a stalemate.
 */
function* legal(position: Chess): Generator<Move> {
  const context = position.ctx();
  for (const from of position.board[position.turn])
    for (const to of position.dests(from, context)) {
      yield [from, to];
      if (promotes(position, from, to)) yield [from, to, 'knight'];
    }
}

/** Tells quickly which moves cannot give check, so that nobody has to try them out. */
function checksOf(position: Chess): (...move: Move) => boolean {
  const { board, turn, epSquare } = position;
  const king = board.kingOf(opposite(turn))!;
  /** Whatever stands alone between a piece of its own side and the king. */
  let inBetween = SquareSet.empty();
  for (const by of board[turn].intersect(board.rooksAndQueens().union(board.bishopsAndQueens()))) {
    const way = between(by, king).intersect(board.occupied);
    if (way.singleSquare() !== undefined) inBetween = inBetween.union(way);
  }
  return (from, to, becomes = 'queen') => {
    const { role, color } = board.get(from)!;
    if (inBetween.has(from) || to === epSquare) return true;
    // Castling gives check with the rook.
    if (role === 'king') return board[turn].has(to);
    const piece = { role: promotes(position, from, to) ? becomes : role, color };
    return attacks(piece, to, board.occupied.without(from)).has(king);
  };
}
