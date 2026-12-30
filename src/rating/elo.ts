import { strengthOf, type Strength } from '../game/strength';
import type { Help, Summary } from '../game/summary';
import { mostLikely, type Likely } from './rating';

/** An Elo against the computer, as far as it is known. */
export interface Elo extends Strength {
  /** How many games it comes from. */
  count: number;
}

/**
 * Before the first game that counts, almost any Elo is possible. It does not start from the rating:
 * for many people, the two are hundreds of points apart.
 */
const nothingKnown: Likely = { strength: 1000, error: 500 };

/**
 * How many games an Elo comes from at most. Players change, and many games would also make it look
 * more certain than the strength of the opponents is.
 */
export const LATEST = 50;

/**
 * The Elo against the computer, from these games with the latest first: the strength for which it is
 * the most likely that they went the way they did. A draw is half a point.
 */
export function eloOf(games: readonly Summary[], now = Date.now()): Elo {
  const reasons = whyNotCounted(games, now);
  const counted = games.filter((_, i) => !reasons[i]);
  const trials = counted.map(({ beginning: { opponent, player }, end }) => {
    const { elo, error } = strengthOf(opponent!)!;
    const { winner } = end!;
    return { strength: elo, error, points: !winner ? 0.5 : winner === player ? 1 : 0 };
  });
  const { strength, error } = mostLikely(trials, nothingKnown);
  return { elo: strength, error, count: counted.length };
}

/** Why a game does not count for the Elo. */
export type WhyNot =
  /** It was played elsewhere. Whatever Elo the players have there, it is on another scale. */
  | 'readIn'
  /** Nobody knows how strong the opponent is. */
  | 'opponent'
  | Help
  | 'abandoned'
  | 'goesOn'
  /** Its date lies in the future, because the clock was wrong. */
  | 'future'
  /** It did count, but by now there are enough others. */
  | 'old';

/** For each of these games, with the latest first: why it does not count. Nothing, if it does. */
export function whyNotCounted(games: readonly Summary[], now = Date.now()): (WhyNot | undefined)[] {
  let count = 0;
  return games.map((game) => flawOf(game, now) ?? (count++ < LATEST ? undefined : 'old'));
}

/** Why a game does not count, whatever others there are. Nothing, if it may count. */
function flawOf({ beginning, end, help, time }: Summary, now: number): WhyNot | undefined {
  if (!beginning.opponent) return 'readIn';
  if (!strengthOf(beginning.opponent)) return 'opponent';
  if (help) return help;
  if (end?.by === 'abandoned') return 'abandoned';
  // Until that day, it would always be one of the latest.
  if (time > now) return 'future';
  return end ? undefined : 'goesOn';
}
