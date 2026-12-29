import { makeFen } from 'chessops/fen';
import { blunderOf, type Blunder } from '../blunder/blunder';
import { examine, type Known } from '../blunder/examine';
import { NODES } from '../engine/engine';
import type { WhyBlunder } from '../why/game';
import type { Beginning, Entry, RecordedEntry } from './entry';
import { knownIn } from './evaluation';
import { Game } from './game';

/** A blunder from a game that is kept, with all that it takes to look for a better move later. */
export interface PastBlunder extends Blunder, WhyBlunder {
  /** The id of the game. */
  game: string;
  /** When the player has made the move, in milliseconds since 1970. */
  time: number;
  /** Whom they were playing against. */
  opponent: Beginning['opponent'];
  /** How strong they were by then. It says which other moves are good enough. */
  strength: number;
  /** What the engine has found in the game. */
  known: Known;
}

/**
 * All blunders of the player, with why they were wrong if the game has stopped there. Nobody has to
 * keep them, because they come from the moves, the evaluations and the strength at the beginning.
 * Those that the player has taken back are among them, also if they have found something better.
 */
export const blundersIn = (entries: readonly Entry[]): (Blunder & WhyBlunder)[] =>
  found(entries, knownIn(entries)).map(({ blunder }) => blunder);

/** The same for a game that is kept. There are none if this version cannot read its beginning. */
export function pastBlundersIn(entries: readonly RecordedEntry[]): PastBlunder[] {
  const [beginning] = entries;
  if (beginning?.kind !== 'beginning') return [];
  // Without a long look, there is no blunder. To see that takes a fraction of the time.
  if (!entries.some((entry) => entry.kind === 'evaluation' && entry.nodes === NODES)) return [];
  const known = knownIn(entries);
  const { opponent, strength } = beginning;
  return found(entries, known).map(({ blunder, at }) => {
    const { game, time } = entries[at]!;
    return { ...blunder, game, time, opponent, strength, known };
  });
}

/** The position before a blunder, as a FEN. */
export const positionBefore = ({ better }: Pick<Blunder, 'better'>): string =>
  makeFen(better.position.toSetup());

/** The blunders, and which of the entries each of them is. */
function found(
  entries: readonly Entry[],
  known: Known,
): { blunder: Blunder & WhyBlunder; at: number }[] {
  const { beginning, own } = Game.of(entries);
  return own.flatMap(({ line, at, halt }) => {
    const examined = examine(line, beginning.strength, known);
    if ('ask' in examined || !examined.checked.isBlunder) return [];
    const { lost, missed } = halt ?? {};
    const blunder = blunderOf(line, examined.look, known);
    return [{ blunder: { ...blunder, ...(lost && { lost }), ...(missed && { missed }) }, at }];
  });
}
