import { makeFen } from 'chessops/fen';
import { blunderOf, type Blunder } from '../blunder/blunder';
import { examine, type Known } from '../blunder/examine';
import type { Line } from '../board/line';
import { NODES } from '../engine/engine';
import type { WhyBlunder } from '../why/game';
import { beginningOf, type Beginning, type Entry, type RecordedEntry } from './entry';
import { knownIn, writtenIn } from './evaluation';
import { Game } from './game';

/** A blunder in one of the games that are kept. No other one has the same game and the same time. */
export interface FoundBlunder {
  /** The id of the game. */
  game: string;
  /**
   * When the player has made the move, in milliseconds since 1970. In a game that was played elsewhere,
   * it counts as if they had made all of them, one after the other, right before they first opened it
   * as this side. Like this, every attempt in the same game comes later, even if the clock was wrong.
   */
  time: number;
  /** The position before it, as a FEN. */
  position: string;
}

/** A blunder with why it was wrong, if the game has stopped there and has found that out. */
export interface BlunderInGame extends Blunder, WhyBlunder {
  /** Whether it has stopped there. What it has said then counts, also that nothing was certain. */
  hasStopped?: boolean;
}

/** The same with all that it takes to look for a better move later. */
export interface PastBlunder extends FoundBlunder, BlunderInGame {
  /** How the game began: against whom, and how strong the player was by then. */
  beginning: Beginning;
  /** What the engine has found in the game. */
  known: Known;
}

/**
 * All blunders of the player, with why they were wrong if the game has stopped there. Nobody has to
 * keep them, because they come from the moves, the evaluations and the strength at the beginning.
 * Those that the player has taken back are among them, also if they have found something better.
 */
export const blundersIn = (entries: readonly Entry[]): BlunderInGame[] =>
  blundersOf(Game.of(entries), knownIn(entries));

/** The same for a game that is kept. There are none if this version cannot read its beginning. */
export function pastBlundersIn(entries: readonly RecordedEntry[], played?: Game): PastBlunder[] {
  const beginning = beginningOf(entries);
  if (!beginning) return [];
  // Without a long look, there is no blunder. To see that takes a fraction of the time.
  if (!entries.some((entry) => entry.kind === 'evaluation' && entry.nodes === NODES)) return [];
  const { own } = played ?? Game.of(entries);
  // Most games have hardly any. To check everything that the engine has found in one of them takes
  // more memory than all the rest, so only what looks like a blunder is worth that.
  const written = writtenIn(entries);
  const suspects = own.filter(({ line }) => isBlunder(line, beginning.strength, written));
  if (suspects.length === 0) return [];
  const known = knownIn(entries);
  // In a file, all moves stand before the end, and nothing else can ever come in between.
  const end = entries.findIndex(({ kind }) => kind === 'end');
  return suspects.flatMap((move) => {
    const [blunder] = blundersOf({ beginning, own: [move] }, known);
    if (!blunder) return [];
    const { game, time } = entries[move.at]!;
    const position = makeFen(blunder.better.position.toSetup());
    const madeAt = beginning.source ? beginning.time - (end - move.at) : time;
    return [{ ...blunder, game, time: madeAt, position, beginning, known }];
  });
}

function isBlunder(move: Line, strength: number, known: Known): boolean {
  const examined = examine(move, strength, known);
  return 'checked' in examined && examined.checked.isBlunder;
}

/** The same for some moves of the player, after everything that is known about the game by now. */
export function blundersOf(
  { beginning, own }: Pick<Game, 'beginning' | 'own'>,
  known: Known,
): BlunderInGame[] {
  return own.flatMap(({ line, halt }) => {
    const examined = examine(line, beginning.strength, known);
    if ('ask' in examined || !examined.checked.isBlunder) return [];
    const blunder = blunderOf(line, examined.look, known);
    if (!halt) return [blunder];
    const { lost, missed } = halt;
    return [{ ...blunder, hasStopped: true, ...(lost && { lost }), ...(missed && { missed }) }];
  });
}
