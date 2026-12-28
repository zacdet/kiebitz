import { Board } from 'chessops/board';
import { Chess } from 'chessops/chess';
import { emptySetup } from 'chessops/setup';
import { SquareSet } from 'chessops/squareSet';
import { COLORS, type Color, type Piece, type Square } from 'chessops/types';
import { flawOf, type Flaw, type Setting } from './flaw';

const atFirst = Board.default();

/**
 * A position that somebody is setting up. It may be one that can never come up in a game. It never
 * changes; every step makes a new one.
 */
export class Draft implements Setting {
  private constructor(
    readonly board: Board,
    readonly turn: Color | undefined,
  ) {}

  static of({ board, turn }: Setting): Draft {
    return new Draft(board.clone(), turn);
  }

  /** As at the start of every game. */
  static start(): Draft {
    return new Draft(atFirst, 'white');
  }

  /** Puts a piece onto a square. Whatever stood there is gone. */
  put(piece: Piece, square: Square): Draft {
    const board = this.board.clone();
    board.set(square, piece);
    return new Draft(board, this.turn);
  }

  /** Puts the piece from one square onto another. It is no move of a game, so nothing else happens. */
  move(from: Square, to: Square): Draft {
    const piece = this.board.get(from);
    return piece ? this.remove(from).put(piece, to) : this;
  }

  remove(square: Square): Draft {
    const board = this.board.clone();
    board.take(square);
    return new Draft(board, this.turn);
  }

  /** Takes all the pieces away. */
  clear(): Draft {
    return new Draft(Board.empty(), this.turn);
  }

  withTurn(turn: Color): Draft {
    return new Draft(this.board, turn);
  }

  /** Why it cannot come up in a game. */
  get flaw(): Flaw | undefined {
    return flawOf(this);
  }

  /**
   * The rooks that may still be able to castle: they and their king stand where they began. Whether
   * one of them has moved in between, the board does not show.
   */
  get castlingRooks(): SquareSet {
    const home = (color: Color, role: 'king' | 'rook') =>
      this.board.pieces(color, role).intersect(atFirst.pieces(color, role));
    return COLORS.filter((color) => home(color, 'king').nonEmpty()).reduce(
      (rooks, color) => rooks.union(home(color, 'rook')),
      SquareSet.empty(),
    );
  }

  /** The position, if it has no flaw. With these rooks, a side can still castle. */
  position(castling: SquareSet): Chess {
    return Chess.fromSetup({
      ...emptySetup(),
      board: this.board,
      turn: this.turn!,
      castlingRights: castling.intersect(this.castlingRooks),
    }).unwrap();
  }
}
