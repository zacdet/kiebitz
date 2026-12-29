import { blunderOf, type Blunder } from '../blunder/blunder';
import { examine, type Known } from '../blunder/examine';
import type { WhyBlunder } from '../why/game';
import type { Entry } from './entry';
import { knownIn } from './evaluation';
import { Game } from './game';

/**
 * All blunders of the player, with why they were wrong if the game has stopped there. Nobody has to
 * keep them, because they come from the moves, the evaluations and the strength at the beginning.
 * Those that the player has taken back are among them, also if they have found something better.
 */
export const blundersIn = (entries: readonly Entry[]): (Blunder & WhyBlunder)[] =>
  blundersOf(Game.of(entries), knownIn(entries));

/** The same for some moves of the player, after everything that is known about the game by now. */
export function blundersOf(
  { beginning, own }: Pick<Game, 'beginning' | 'own'>,
  known: Known,
): (Blunder & WhyBlunder)[] {
  return own.flatMap(({ line, halt }) => {
    const examined = examine(line, beginning.strength, known);
    if ('ask' in examined || !examined.checked.isBlunder) return [];
    const { lost, missed } = halt ?? {};
    const blunder = blunderOf(line, examined.look, known);
    return [{ ...blunder, ...(lost && { lost }), ...(missed && { missed }) }];
  });
}
