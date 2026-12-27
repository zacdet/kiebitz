import { measuredAreas } from '../../src/exercise/puzzle';
import type { Area, Result } from '../../src/progress/result';
import { randomNumbers, solves } from '../../src/rating/simulated-player';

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
    // The test has 20 puzzles that measure and 4 on strategy, and every round 8 and 2.
    const [measuring, all] = round === 0 ? [20, 24] : [8, 10];
    for (let place = 0; place < all; place++) {
      const area: Assessed = place < measuring ? measuredAreas[measured++ % 3]! : 'strategy';
      const id = `${round}-${place}`;
      const rating = Math.round(strengths[area] - 95 + 50 * random());
      const puzzle = { id, rating, deviation: 80, area };
      results.push({
        version: 1,
        id,
        device: 'another one',
        time: Date.UTC(2026, 0, 1 + round, 12, place),
        kind: round === 0 ? 'test' : 'mixed',
        round: `${round}`,
        puzzle,
        solved: solves(strengths[area], puzzle, random),
        duration: 20_000,
      });
    }
  }
  return results;
}
