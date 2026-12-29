import { attacks, kingAttacks } from 'chessops/attacks';
import type { Board } from 'chessops/board';
import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { SquareSet } from 'chessops/squareSet';
import { COLORS, ROLES, type Color, type Role } from 'chessops/types';
import { opposite } from 'chessops/util';

/** Pieces on a board and who is to move, whether that can come up in a game or not. */
export interface Setting {
  board: Board;
  /** Unknown as long as nobody has said it. */
  turn?: Color | undefined;
}

/** Why a position cannot come up in a game. */
export interface Flaw {
  kind: 'pawnOnEdge' | 'severalKings' | 'tooMany' | 'kingsTouch' | 'inCheck' | 'noKing' | 'noTurn';
  /** Whose pieces it is about, unless it is about those of both. */
  side?: Color;
  /** Where one can see it. What is missing cannot be seen anywhere. */
  squares: SquareSet;
}

/**
 * What is wrong with a position, if anything is. What stands wrong comes before what is missing, so
 * that whoever puts one piece after the other onto an empty board hears of a mistake at once.
 */
export function flawOf({ board, turn }: Setting): Flaw | undefined {
  const pawns = board.pawn.intersect(SquareSet.backranks());
  if (pawns.nonEmpty()) return { kind: 'pawnOnEdge', squares: pawns };
  for (const side of COLORS) {
    const kings = board.pieces(side, 'king');
    if (kings.moreThanOne()) return { kind: 'severalKings', side, squares: kings };
    const surplus = surplusOf(board, side);
    if (surplus) return { kind: 'tooMany', side, squares: surplus };
  }
  const [white, black] = COLORS.map((side) => board.kingOf(side));
  // Whoever is to move, the other one would be in check.
  if (white !== undefined && black !== undefined && kingAttacks(white).has(black)) {
    return { kind: 'kingsTouch', squares: board.king };
  }
  if (turn && isInCheck(board, opposite(turn))) {
    const side = opposite(turn);
    return { kind: 'inCheck', side, squares: board.pieces(side, 'king') };
  }
  const side = COLORS.find((color) => board.pieces(color, 'king').isEmpty());
  if (side) return { kind: 'noKing', side, squares: SquareSet.empty() };
  return turn ? undefined : { kind: 'noTurn', squares: SquareSet.empty() };
}

/**
 * The position that somebody has written down as a FEN, if it can come up in a game. The engine must
 * never get to see any other.
 */
export const possiblePosition = (fen: string): Chess | undefined =>
  parseFen(fen)
    .chain((setup) => Chess.fromSetup(setup))
    .unwrap(
      (position) => (flawOf(position) ? undefined : position),
      () => undefined,
    );

/** What a side begins a game with. */
const AT_FIRST = { king: 1, queen: 1, rook: 2, bishop: 2, knight: 2, pawn: 8 };

/** If a side has more pieces than it can have in a game, those of which it has more than at first. */
function surplusOf(board: Board, side: Color): SquareSet | undefined {
  const count = (role: Role) => board.pieces(side, role).size();
  const more = ROLES.filter((role) => count(role) > AT_FIRST[role]);
  // Whatever a side did not begin with was one of its pawns.
  const promoted = more
    .filter((role) => role !== 'pawn')
    .reduce((sum, role) => sum + count(role) - AT_FIRST[role], 0);
  if (count('pawn') + promoted <= AT_FIRST.pawn) return undefined;
  return more.reduce((squares, role) => squares.union(board.pieces(side, role)), SquareSet.empty());
}

/** The side that has to do something about a check, unless both would have to or none. */
export function onlyOneInCheck(board: Board): Color | undefined {
  const sides = COLORS.filter((side) => isInCheck(board, side));
  return sides.length === 1 ? sides[0] : undefined;
}

/** Whether the other side could take its king. */
function isInCheck(board: Board, side: Color): boolean {
  const king = board.kingOf(side);
  if (king === undefined) return false;
  return [...board[opposite(side)]].some((from) =>
    attacks(board.get(from)!, from, board.occupied).has(king),
  );
}
