import type { Chess } from 'chessops/chess';
import { opposite } from 'chessops/util';

/** The position if whoever has just moved could move again. */
export function movedAgain(position: Chess): Chess {
  const again = position.clone();
  again.turn = opposite(position.turn);
  // Only the other side could have taken a pawn in passing.
  again.epSquare = undefined;
  return again;
}
