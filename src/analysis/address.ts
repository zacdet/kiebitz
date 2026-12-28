import { Chess } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { flawOf } from './flaw';

/** Where the analysis board begins with this position. */
export const addressOf = (position: Chess): string =>
  `#analysis/${makeFen(position.toSetup()).replaceAll(' ', '_')}`;

/**
 * The position in such an address, which is what comes after its first slash. chessops reads `_`
 * like a space. If there is none, it is the one that every game begins with. So it is if this one
 * cannot come up in a game, because the engine must never get to see that.
 */
export const positionAt = (part = ''): Chess =>
  parseFen(part)
    .chain((setup) => Chess.fromSetup(setup))
    .unwrap(
      (position) => (flawOf(position) ? Chess.default() : position),
      () => Chess.default(),
    );
