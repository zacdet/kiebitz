// For tests: many players who take the placement test.
import { expect, test } from 'vitest';
import { range } from '../rating/rating';
import { randomNumbers, solves } from '../rating/simulated-player';
import { placementTest } from './placement';
import { play } from './play.test-support';
import { outcomeOf } from './played';

const PLAYERS = 2000;

/**
 * Checks what players of this strength get to see after the test, whatever they have said about
 * themselves. Every strength has a file of its own, because files run at the same time.
 */
export function checkPlayersOf(strength: number): void {
  test.each([
    ['do not know how strong they are', undefined],
    ['put themselves 600 points too low', strength - 600],
    ['put themselves 600 points too high', strength + 600],
  ])(
    `the test finds out how strong players of ${strength} are if they %s`,
    // It takes some seconds, but the computer may be busy with something else.
    { timeout: 120_000 },
    async (_, selfAssessment) => {
      let [within, width] = [0, 0];
      for (let seed = 0; seed < PLAYERS; seed++) {
        const random = randomNumbers(seed);
        const round = placementTest(`${seed}`, selfAssessment);
        const results = await play(round, (puzzle) => solves(strength, puzzle, random));
        const { overall } = outcomeOf(round.occasion.round, results)!.after;
        // Players only get to see whole numbers.
        const reach = Math.round(range(overall));
        if (Math.abs(Math.round(overall.rating) - strength) <= reach) within++;
        width += reach;
      }
      expect(within / PLAYERS).toBeGreaterThanOrEqual(0.9);
      expect(width / PLAYERS).toBeLessThanOrEqual(200);
    },
  );
}
