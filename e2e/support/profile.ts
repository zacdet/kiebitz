import type { Page } from '@playwright/test';
import { measuredAreas } from '../../src/exercise/puzzle';
import type { Result } from '../../src/progress/result';
import { randomNumbers, solves, suitableRating } from '../../src/rating/simulated-player';

/** How strong a player is in each area. Puzzles say nothing about the opening. */
type Strengths = Record<(typeof measuredAreas)[number], number> & {
  /** Without it there are no puzzles on strategy, as for a player whom these do not suit. */
  strategy?: number;
};

/**
 * What is kept of a player after the test and so many mixed rounds. Chance is the same every time.
 */
export function progressAfter(rounds: number, strengths: Strengths, seed: number): Result[] {
  const random = randomNumbers(seed);
  const results: Result[] = [];
  let measured = 0;
  for (let round = 0; round <= rounds; round++) {
    const isTest = round === 0;
    for (let place = 0; place < (isTest ? 20 : 10); place++) {
      // Only a mixed round has places for strategy, and there are two of them.
      const isStrategy = !isTest && place >= 8 && strengths.strategy !== undefined;
      const area: keyof Strengths = isStrategy ? 'strategy' : measuredAreas[measured++ % 3]!;
      const strength = strengths[area]!;
      const rating = Math.round(suitableRating(strength, random));
      const puzzle = { rating, deviation: 80, area };
      results.push(resultOf(round, place, puzzle, solves(strength, puzzle, random)));
    }
  }
  return results;
}

/** What is kept of a player who is weaker in calculation, after so many mixed rounds. */
export function playerAfter(rounds: number): Result[] {
  const strengths = { tactics: 1560, calculation: 1380, endgame: 1540, strategy: 1450 };
  return progressAfter(rounds, strengths, 281);
}

/**
 * What is kept of the test and the mixed rounds after it, given the ratings of their puzzles. A
 * minus says that the puzzle was not solved.
 */
export function progressOf(...rounds: number[][]): Result[] {
  let measured = 0;
  return rounds.flatMap((ratings, round) =>
    ratings.map((rating, place) => {
      const area = measuredAreas[measured++ % 3]!;
      const puzzle = { rating: Math.abs(rating), deviation: 80, area };
      return resultOf(round, place, puzzle, rating > 0);
    }),
  );
}

/** What is kept of one puzzle. The test is round 0. */
function resultOf(
  round: number,
  place: number,
  puzzle: Omit<Result['puzzle'], 'id'>,
  solved: boolean,
): Result {
  const id = `${round}-${place}`;
  return {
    version: 1,
    id,
    device: 'another one',
    time: Date.UTC(2026, 0, 1 + round, 12, place),
    kind: round === 0 ? 'test' : 'mixed',
    round: `${round}`,
    puzzle: { id, ...puzzle },
    solved,
    duration: 20_000,
  };
}

/**
 * Where the trail is on the screen: the points of its line from the first round to today, or the
 * corners of the green strip around it.
 */
export async function pointsOf(page: Page, shape: 'polyline' | 'polygon') {
  const trail = page.getByRole('img', { name: 'Start' });
  return await trail.locator(shape).evaluate((drawn: SVGPolylineElement | SVGPolygonElement) => {
    const onScreen = drawn.getScreenCTM()!;
    return [...drawn.points].map((point) => {
      const { x, y } = point.matrixTransform(onScreen);
      return { x, y };
    });
  });
}
