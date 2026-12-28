import { Board } from 'chessops/board';
import { Chess } from 'chessops/chess';
import { emptySetup } from 'chessops/setup';
import { SquareSet } from 'chessops/squareSet';
import { rotate180, transformBoard } from 'chessops/transform';
import { COLORS, type Color, type Piece, type Square } from 'chessops/types';
import type { Reading } from '../image';
import { flawOf, onlyOneInCheck, type Flaw, type Setting } from './flaw';

const atFirst = Board.default();

/** What the recogniser leaves open. Somebody has to look at it before the position counts. */
export type Open = Pick<Extract<Reading, { kind: 'board' }>, 'unsure' | 'isViewSure' | 'isUnusual'>;

/** One of these things: who sits at the bottom, what stands on a square, or the board as a whole. */
export type Doubt = 'view' | Square | 'all';

const noDoubt = { unsure: SquareSet.empty(), isViewSure: true, isUnusual: false };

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
    /** What nobody has looked at yet */
    private readonly open = noDoubt,
  ) {}

  /** If it comes from a picture, the recogniser may have left something open. */
  static of({ board, turn }: Setting, read?: Open): Draft {
    if (!read) return new Draft(board.clone(), turn);
    const { isViewSure, isUnusual } = read;
    const unsure = read.unsure.reduce((all, square) => all.with(square), SquareSet.empty());
    return new Draft(board.clone(), turn, SquareSet.empty(), { unsure, isViewSure, isUnusual });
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

  /** The squares that nobody has confirmed or changed yet. */
  get unsure(): SquareSet {
    return this.open.unsure;
  }

  /**
   * What somebody has to look at next. One square comes after the other, as one reads them on the
   * screen, and the board as a whole comes last.
   */
  doubt(bottom: Color): Doubt | undefined {
    if (!this.open.isViewSure) return 'view';
    const fromUpperLeft = bottom === 'white' ? 56 : 7;
    const [next] = [...this.unsure].map((square) => square ^ fromUpperLeft).sort((a, b) => a - b);
    if (next !== undefined) return next ^ fromUpperLeft;
    return this.open.isUnusual ? 'all' : undefined;
  }

  /** Somebody says that this is right as it is. */
  confirm(doubt: Doubt): Draft {
    const open = { ...this.open };
    if (doubt === 'view') open.isViewSure = true;
    else if (doubt === 'all') open.isUnusual = false;
    else open.unsure = open.unsure.without(doubt);
    return this.with({ open });
  }

  /** The other side sits at the bottom after all: every piece goes to the opposite square. */
  turnAround(): Draft {
    const board = transformBoard(this.board, rotate180);
    const open = { ...this.open, unsure: rotate180(this.unsure), isViewSure: true };
    // The rooks stand somewhere else now, so nobody has said anything about them.
    return new Draft(board, this.said, SquareSet.empty(), open);
  }

  withTurn(turn: Color): Draft {
    return this.with({ said: turn });
  }

  /** Somebody says that a side can castle with this rook, or takes that back. */
  toggleCastling(rook: Square): Draft {
    return this.with({ castling: this.castling.toggle(rook) });
  }

  private with(changes: {
    board?: Board;
    said?: Color;
    castling?: SquareSet;
    open?: typeof noDoubt;
  }) {
    const { board, said, castling, open } = { ...this, ...changes };
    return new Draft(board, said, castling, open);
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
    if (this.flaw || this.doubt('white') !== undefined) return undefined;
    return Chess.fromSetup({
      ...emptySetup(),
      board: this.board,
      turn: this.turn!,
      castlingRights: this.castling.intersect(this.castlingRooks),
    }).unwrap();
  }
}
