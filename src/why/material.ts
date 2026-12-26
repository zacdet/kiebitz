import type { Chess } from 'chessops/chess';
import { ROLES, type Color, type Role, type Square } from 'chessops/types';
import { opposite, squareRank } from 'chessops/util';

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
export const enough = 2;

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

/**
 * How much the side to move wins, in pawns, if it takes the piece on a square and both sides go on
 * taking there as long as it pays. Only legal moves count, so a pinned piece does not take back.
 */
export function exchange(position: Chess, square: Square): number {
  if (!position.board[opposite(position.turn)].has(square)) return 0;
  const from = cheapestTaker(position, square);
  return from === undefined ? 0 : Math.max(0, take(position, from, square));
}

/** The same if a certain piece takes first, which may also lose something. */
export function take(position: Chess, from: Square, to: Square): number {
  const side = position.turn;
  const next = position.clone();
  const promotes = position.board.pawn.has(from) && [0, 7].includes(squareRank(to));
  next.play({ from, to, promotion: promotes ? 'queen' : undefined });
  return balance(next, side) - balance(position, side) - exchange(next, to);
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
