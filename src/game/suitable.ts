import type { NewResult } from '../progress/result';
import { eloOf } from '../rating/elo';
import { assess } from '../rating/rating';
import { strengths } from './strength';
import type { Summary } from './summary';

/** What fits a player in their next game. */
export interface Suitable {
  /** The number of the opponent, from 1 on. */
  opponent: number;
  /** How strong the player is. What a blunder is depends on that. */
  strength: number;
}

/**
 * People reach a higher number at puzzles than in games. This is by how much, see `selfAssessments`
 * in `src/session/placement.ts`. It is a rough guess, and one game that counts is worth more.
 */
const HIGHER_AT_PUZZLES = 240;

/**
 * Against whom a player comes closest to half of the points, from their results and games. Without
 * an Elo, it is somebody who is rather too easy, and without a rating as well, the easiest one.
 */
export function suitableFor(
  results: readonly NewResult[],
  games: readonly Summary[],
  now = Date.now(),
): Suitable {
  const { elo, count } = eloOf(games, now);
  if (count > 0) {
    const distances = strengths.map((one) => Math.abs(one.elo - elo));
    // If two of them are equally close, it is the easier one.
    return { opponent: distances.indexOf(Math.min(...distances)) + 1, strength: elo };
  }
  const { overall } = assess(results);
  const inGames = overall.count > 0 ? overall.rating - HIGHER_AT_PUZZLES : -Infinity;
  const easier = strengths.filter((one) => one.elo <= inGames).length;
  return { opponent: Math.max(easier, 1), strength: overall.rating };
}
