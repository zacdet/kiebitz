import type { Color } from 'chessops/types';
import { idFrom } from '../progress/id';
import type { Entry, Source } from './entry';
import type { ReadableGame } from './pgn';
import type { Summary } from './summary';

/**
 * The id of a game from a file, which is the same on every device. The same players, moves and
 * result make the same game. The date is no part of it, because not every file has to give the same.
 * Nor is how the game has ended, because that follows from the rest.
 *
 * This can never change, and neither can what `entriesFrom` says before the beginning, because the ids
 * of those entries follow from it. What a later version knows in addition gets an entry of its own.
 */
export const idOf = ({ source, start, moves, result }: ReadableGame): string =>
  idFrom(JSON.stringify([source.white, source.black, start, moves, result]));

/** What is kept of a game from a file, for somebody who has played this side and is that strong. */
export const entriesFrom = (
  { source, start, moves, end }: ReadableGame,
  player: Color,
  strength: number,
): Entry[] => [
  { kind: 'elsewhere' },
  ...moves.map((move): Entry => ({ kind: 'move', move, duration: 0 })),
  { kind: 'end', ...end },
  { kind: 'beginning', player, source, start, strength: Math.round(strength) },
];

/** What the player calls themselves elsewhere, as far as they have read in a game before. */
export const namesIn = (games: readonly Summary[]): ReadonlySet<string> =>
  new Set(games.flatMap(({ beginning: { source, player } }) => source?.[player] ?? []));

/** Which side the player was, if exactly one of the two has a name of theirs. */
export function sideOf({ white, black }: Source, names: ReadonlySet<string>): Color | undefined {
  const isWhite = names.has(white!);
  return isWhite === names.has(black!) ? undefined : isWhite ? 'white' : 'black';
}
