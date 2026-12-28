import { expect, test } from 'vitest';
import type { Score } from './engine';
import { chance } from './chance';

// Worked out by hand from the formula that Lichess names.
test.each<[Score, number]>([
  [{ cp: 0 }, 50],
  [{ cp: 100 }, 59.1],
  [{ cp: -100 }, 40.9],
  [{ cp: 300 }, 75.1],
  [{ mate: 5 }, 100],
  [{ mate: -1 }, 0],
])('%o makes %d points', (score, points) => {
  expect(chance(score)).toBeCloseTo(points, 1);
});
