import { Chess } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { flawOf } from './flaw';

/** Where the analysis board begins with this position. */
export const addressOf = (position: Chess): string =>
  `#analysis/${makeFen(position.toSetup()).replaceAll(' ', '_')}`;

/**
 * The position in such an address, which is what comes after its first slash. chessops reads `_`
 * like a space. If there is none, or none that can come up in a game, it is the one that every game
 * begins with: the engine does not look at any other position.
 */
export const positionAt = (part = ''): Chess =>
  parseFen(part)
    .chain((setup) => Chess.fromSetup(setup))
    .unwrap(
      (position) => (flawOf(position) ? Chess.default() : position),
      () => Chess.default(),
    );
