import { Chess } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { COLORS, type Role } from 'chessops/types';

/** Where the analysis board begins with this position. */
export const addressOf = (position: Chess): string =>
  `#analysis/${makeFen(position.toSetup()).replaceAll(' ', '_')}`;

/**
 * The position in such an address, which is what comes after its first slash. chessops reads `_`
 * like a space. If there is none, or none that can come up in a game, it is the one that every game
 * begins with.
 */
export const positionAt = (part = ''): Chess =>
  parseFen(part)
    .chain((setup) => Chess.fromSetup(setup))
    .unwrap(
      (position) => (hasPossiblePieces(position) ? position : Chess.default()),
      () => Chess.default(),
    );

/**
 * Whether no side has more pieces than it can have in a game: whatever it did not begin with was one
 * of its eight pawns. The engine does not look at any other position.
 */
const hasPossiblePieces = ({ board }: Chess): boolean =>
  COLORS.every((color) => {
    const beyond = (count: number, role: Role) =>
      Math.max(0, board.pieces(color, role).size() - count);
    const promoted =
      beyond(1, 'queen') + beyond(2, 'rook') + beyond(2, 'bishop') + beyond(2, 'knight');
    return beyond(0, 'pawn') + promoted <= 8;
  });
