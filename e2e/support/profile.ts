import { measuredAreas } from '../../src/exercise/puzzle';
import type { Area, Result } from '../../src/progress/result';
import { randomNumbers, solves, suitableRating } from '../../src/rating/simulated-player';

/** Puzzles say nothing about the opening. */
type Assessed = Exclude<Area, 'opening'>;

/**
 * What is kept of a player after the test and so many mixed rounds. How strong the player is in
 * each area is known, and chance is the same every time.
 */
export function progressAfter(
  rounds: number,
  strengths: Record<Assessed, number>,
  seed: number,
): Result[] {
  const random = randomNumbers(seed);
  const results: Result[] = [];
  let measured = 0;
  for (let round = 0; round <= rounds; round++) {
    const isTest = round === 0;
    for (let place = 0; place < (isTest ? 20 : 10); place++) {
      // Only a mixed round has places for strategy, and there are two of them.
      const isStrategy = !isTest && place >= 8;
      const area: Assessed = isStrategy ? 'strategy' : measuredAreas[measured++ % 3]!;
      const id = `${round}-${place}`;
      const rating = Math.round(suitableRating(strengths[area], random));
      const puzzle = { id, rating, deviation: 80, area };
      results.push({
        version: 1,
        id,
        device: 'another one',
        time: Date.UTC(2026, 0, 1 + round, 12, place),
        kind: isTest ? 'test' : 'mixed',
        round: `${round}`,
        puzzle,
        solved: solves(strengths[area], puzzle, random),
        duration: 20_000,
      });
    }
  }
  return results;
}
