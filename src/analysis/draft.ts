import { Board } from 'chessops/board';
import { Chess } from 'chessops/chess';
import { emptySetup } from 'chessops/setup';
import { SquareSet } from 'chessops/squareSet';
import { rotate180, transformBoard } from 'chessops/transform';
import { COLORS, type Color, type Piece, type Square } from 'chessops/types';
import { flawOf, onlyOneInCheck, type Flaw, type Setting } from './flaw';

const atFirst = Board.default();

/**
 * A position that somebody is setting up. It may be one that can never come up in a game. It never
 * changes; every step makes a new one.
 */
export class Draft implements Setting {
  private constructor(
    readonly board: Board,
    /** Who is to move, if somebody has said so. */
    private readonly said: Color | undefined,
    /** The rooks with which a side can still castle. Nobody can unless somebody has said so. */
    readonly castling = SquareSet.empty(),
    /** The squares that a picture has left open and nobody has looked at yet. */
    readonly doubts = SquareSet.empty(),
  ) {}

  static of({ board, turn, doubts }: Setting & { doubts?: SquareSet }): Draft {
    return new Draft(board.clone(), turn, SquareSet.empty(), doubts);
  }

  /** As at the start of every game. */
  static start(): Draft {
    return new Draft(atFirst, 'white');
  }

  /** Who is to move. As long as nobody has said it, only a check can tell. */
  get turn(): Color | undefined {
    return this.said ?? onlyOneInCheck(this.board);
  }

  /** Puts a piece onto a square. Whatever stood there is gone. */
  put(piece: Piece, square: Square): Draft {
    const board = this.board.clone();
    board.set(square, piece);
    return this.with({ board }).confirm(square);
  }

  /** Puts the piece from one square onto another. It is no move of a game, so nothing else happens. */
  move(from: Square, to: Square): Draft {
    const piece = this.board.get(from);
    return piece ? this.remove(from).put(piece, to) : this;
  }

  remove(square: Square): Draft {
    const board = this.board.clone();
    board.take(square);
    return this.with({ board }).confirm(square);
  }

  /** Takes all the pieces away. Whatever comes then is another position. */
  clear(): Draft {
    return new Draft(Board.empty(), this.said);
  }

  /** Somebody says that a square is right as it is. */
  confirm(square: Square): Draft {
    return this.with({ doubts: this.doubts.without(square) });
  }

  /** Sees all of it from the other side: every piece goes to the opposite square. */
  turnAround(): Draft {
    const board = transformBoard(this.board, rotate180);
    // The rooks stand somewhere else now, so nobody has said anything about them.
    return new Draft(board, this.said, SquareSet.empty(), rotate180(this.doubts));
  }

  withTurn(turn: Color): Draft {
    return this.with({ said: turn });
  }

  /** Somebody says that a side can castle with this rook, or takes that back. */
  toggleCastling(rook: Square): Draft {
    return this.with({ castling: this.castling.toggle(rook) });
  }

  private with(
    changes: Partial<Record<'castling' | 'doubts', SquareSet>> & { board?: Board; said?: Color },
  ) {
    const { board, said, castling, doubts } = { ...this, ...changes };
    return new Draft(board, said, castling, doubts);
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

  /** The position that comes out of it, unless something is wrong with it or still open. */
  position(): Chess | undefined {
    if (this.flaw || this.doubts.nonEmpty()) return undefined;
    return Chess.fromSetup({
      ...emptySetup(),
      board: this.board,
      turn: this.turn!,
      castlingRights: this.castling.intersect(this.castlingRooks),
    }).unwrap();
  }
}
