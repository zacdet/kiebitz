import type { Color } from 'chessops/types';
import { idFrom } from '../progress/id';
import type { BeginningElsewhere, Entry } from './entry';
import type { ReadableGame } from './pgn';

/**
 * The id of a game from a file, which is the same on every device. The same players, moves and
 * result make the same game. The date does not: one website may write it in several ways.
 */
export const idOf = ({ source, start, moves, end }: ReadableGame): string =>
  idFrom(JSON.stringify([source.white, source.black, start, moves, end.by, end.winner]));

/** What is kept of a game from a file, for somebody who has played this side and is that strong. */
export const entriesFrom = (
  { source, start, moves, end }: ReadableGame,
  player: Color,
  strength: number,
): [BeginningElsewhere, ...Entry[]] => [
  { kind: 'beginning', player, source, start, strength: Math.round(strength) },
  ...moves.map((move): Entry => ({ kind: 'move', move, duration: 0 })),
  { kind: 'end', ...end },
];
