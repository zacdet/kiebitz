import type { Played } from '../game/past-blunders';
import { suitableFor } from '../game/suitable';
import { isUnfinished } from '../game/summary';
import type { Recorded } from '../progress/progress';
import { testSoFar } from '../session/placement';
import type { PlayedRound } from '../session/played';

/** A game, because the last few times it was a round. */
export interface NextGame {
  kind: 'game';
  opponent: number;
  /** It has begun already, and waits for the player. */
  goesOn: boolean;
}

/** After so many rounds without a game, one is next. */
const ROUNDS = 3;

/**
 * The game that is next, if one is. Whoever plays another round instead gets the usual suggestions,
 * until there were as many rounds once more. Without the whole test and without any game, it is
 * always a round. To read in a game from elsewhere does not count as playing one.
 */
export function nextGame(
  rounds: readonly PlayedRound<Recorded>[],
  results: readonly Recorded[],
  { games: all, attempts }: Played,
  now: number,
): NextGame | undefined {
  const games = all.filter(({ beginning }) => beginning.opponent);
  // What lies in the future was played while the clock was wrong. It must not count until then.
  const isPast = (time: number) => time <= now;
  const latest = Math.max(...games.map(({ latest }) => latest).filter(isPast));
  // One of nothing but blunders has left no results.
  const done = [
    ...rounds.map(({ round, results }) => ({ round, time: results.at(-1)!.time })),
    ...attempts,
  ].filter(({ time }) => isPast(time) && time > latest);
  const since = new Set(done.map(({ round }) => round)).size;
  if (since === 0 || since % ROUNDS > 0) return undefined;
  if (games.length === 0 && !testSoFar(results)?.isOver) return undefined;
  const unfinished = games.find(isUnfinished);
  return {
    kind: 'game',
    opponent: unfinished?.beginning.opponent?.number ?? suitableFor(results, games, now).opponent,
    goesOn: !!unfinished,
  };
}
