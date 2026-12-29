import { equalsIgnoreMoves } from 'chessops/chess';
import { opposite } from 'chessops/util';
import { ending } from '../analysis/wording';
import { once, type Line } from '../board/line';
import type { End } from './entry';

/** How the position on the board ends the game, if it does. Nobody has to ask the engine for that. */
export const endOnBoard = once((line): End | undefined => {
  const { position } = line;
  const by =
    ending(position) ??
    (comesUpForTheThirdTime(line) ? 'repetition' : undefined) ??
    // It counts the moves of both sides.
    (position.halfmoves >= 100 ? 'fiftyMoves' : undefined);
  if (!by) return undefined;
  return { kind: 'end', by, ...(by === 'checkmate' && { winner: opposite(position.turn) }) };
});

/** Who could castle, or take a pawn in passing, has to be the same as well. */
function comesUpForTheThirdTime(line: Line): boolean {
  // Both sides have to move away and back twice, without any capture or move of a pawn.
  if (line.position.halfmoves < 8) return false;
  const all = Array.from({ length: line.ply + 1 }, (_, ply) => line.at(ply).position);
  return all.filter((one) => equalsIgnoreMoves(one, line.position)).length >= 3;
}
