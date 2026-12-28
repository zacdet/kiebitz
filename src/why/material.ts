import type { Chess } from 'chessops/chess';
import { ROLES, type Color, type Role, type Square } from 'chessops/types';
import { opposite } from 'chessops/util';
import type { Line } from '../board/line';
import { play } from './steps';

/** What the pieces are worth, in pawns. A king never falls. */
export const worth: Record<Role, number> = {
  pawn: 1,
  knight: 3,
  bishop: 3,
  rook: 5,
  queen: 9,
  king: 0,
};

/** From here on material counts, in pawns: the app does not call a single pawn a gain. */
export const ENOUGH = 2;

/** What the piece on a square is worth. */
export function value({ board }: Chess, square: Square): number {
  return worth[board.getRole(square)!];
}

/** How much more a side has on the board than the other, in pawns. */
export function balance({ board }: Chess, side: Color): number {
  return ROLES.reduce((sum, role) => {
    const own = board.pieces(side, role).size();
    return sum + worth[role] * (own - board.pieces(opposite(side), role).size());
  }, 0);
}

/** The balance that a side keeps, whatever the other one can still win on a square. */
export function kept(position: Chess, side: Color, square: Square): number {
  const lost = position.turn === side ? 0 : exchange(position, square);
  return balance(position, side) - lost;
}

/** What the player wins in a line from here to its end, in pawns. */
export function won(line: Line): number {
  const player = line.position.turn;
  const { position, lastMove } = line.last();
  return kept(position, player, lastMove!.to) - balance(line.position, player);
}

/**
 * How much the side to move wins, in pawns, if it takes the piece on a square and both sides go on
 * taking there as long as it pays. Only legal moves count, so a pinned piece does not take back.
 */
export function exchange(position: Chess, square: Square): number {
  if (!position.board[opposite(position.turn)].has(square)) return 0;
  const from = cheapestTaker(position, square);
  return from === undefined ? 0 : Math.max(0, exchangeFrom(position, from, square));
}

/** The same if a certain piece takes first, which may also lose something. */
export function exchangeFrom(position: Chess, from: Square, square: Square): number {
  const { side, after } = play(position, from, square);
  return kept(after, side, square) - balance(position, side);
}

/** Where the cheapest piece stands that can take on a square. */
function cheapestTaker(position: Chess, square: Square): Square | undefined {
  const { board, turn } = position;
  const attackers = position.kingAttackers(square, turn, board.occupied);
  if (attackers.isEmpty()) return undefined;
  const context = position.ctx();
  for (const role of ROLES) {
    for (const from of attackers.intersect(board[role])) {
      if (position.dests(from, context).has(square)) return from;
    }
  }
  return undefined;
}
