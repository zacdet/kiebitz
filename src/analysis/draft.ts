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
    /** The rooks with which a side can still castle. Nobody can unless somebody has said so. */
    readonly castling = SquareSet.empty(),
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
    return new Draft(board, this.turn, this.castling);
  }

  /** Puts the piece from one square onto another. It is no move of a game, so nothing else happens. */
  move(from: Square, to: Square): Draft {
    const piece = this.board.get(from);
    return piece ? this.remove(from).put(piece, to) : this;
  }

  remove(square: Square): Draft {
    const board = this.board.clone();
    board.take(square);
    return new Draft(board, this.turn, this.castling);
  }

  /** Takes all the pieces away. Whatever comes then is another position. */
  clear(): Draft {
    return new Draft(Board.empty(), this.turn);
  }

  withTurn(turn: Color): Draft {
    return new Draft(this.board, turn, this.castling);
  }

  /** Somebody says that a side can castle with this rook, or takes that back. */
  toggleCastling(rook: Square): Draft {
    return new Draft(this.board, this.turn, this.castling.toggle(rook));
  }

  /** Why it cannot come up in a game. */
  get flaw(): Flaw | undefined {
    return flawOf(this);
  }

  /**
   * The rooks about which somebody has to say that: they and their king stand where they began.
   * Whether one of them has moved in between, the board does not show.
   */
  get castlingRooks(): SquareSet {
    const home = (color: Color, role: 'king' | 'rook') =>
      this.board.pieces(color, role).intersect(atFirst.pieces(color, role));
    return COLORS.filter((color) => home(color, 'king').nonEmpty()).reduce(
      (rooks, color) => rooks.union(home(color, 'rook')),
      SquareSet.empty(),
    );
  }

  /** The position that comes out of it, unless something is wrong with it. */
  position(): Chess | undefined {
    if (this.flaw) return undefined;
    return Chess.fromSetup({
      ...emptySetup(),
      board: this.board,
      turn: this.turn!,
      castlingRights: this.castling.intersect(this.castlingRooks),
    }).unwrap();
  }
}
