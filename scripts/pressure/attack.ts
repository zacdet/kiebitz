import { attacks, kingAttacks } from 'chessops/attacks';
import type { Chess } from 'chessops/chess';
import { opposite } from 'chessops/util';
import type { Line } from '../../src/board/line';
import { threatens } from '../../src/why/outcome';

/** What there is to count in a position about the attack of whoever has just moved. */
export interface Attack {
  /** The squares next to the other king that the pieces attack, once for every piece that does. */
  squares: number;
  /** The pieces of the other side that could be taken with a gain. A pawn is too little for that. */
  pieces: number;
  /** 1 if the other king is in check. */
  check: number;
}

/**
 * So much each of them counts. In 1,543 games from the databases of October and November 2026 at
 * Lichess, all three varied about as much then.
 */
export const WEIGHTS: Record<keyof Attack, number> = { squares: 1, pieces: 3, check: 6 };

/** Draft B: how hard every half-move of a game attacks, for whoever has made it. It needs no engine. */
export const attacksIn = (game: Line): (number | undefined)[] =>
  game.steps().map(({ position, ply }) => {
    if (!ply) return undefined;
    const { squares, pieces, check } = attackIn(position);
    return WEIGHTS.squares * squares + WEIGHTS.pieces * pieces + WEIGHTS.check * check;
  });

export function attackIn(position: Chess): Attack {
  const { board, turn } = position;
  const own = board[opposite(turn)];
  const near = kingAttacks(board.kingOf(turn)!);
  const reached = [...own.diff(board.king)].map((from) =>
    attacks(board.get(from)!, from, board.occupied).intersect(near).size(),
  );
  const taken = [...board[turn].diff(board.king)].filter((square) =>
    [...own].some((from) => threatens(position, from, square)),
  );
  return {
    squares: reached.reduce((sum, count) => sum + count, 0),
    pieces: taken.length,
    check: position.isCheck() ? 1 : 0,
  };
}
