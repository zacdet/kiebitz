import { expect, test } from 'vitest';
import type { Score } from '../engine/engine';
import { chanceFor } from './chance';

// Worked out apart from the app, from the formula of Lichess with the steepness for each strength.
test.each([
  [400, 63.2],
  [1199, 63.2],
  [1200, 67.3],
  [1499, 67.3],
  [1500, 69.2],
  [1799, 69.2],
  [1800, 71.7],
  [2099, 71.7],
  [2100, 74.6],
  [2600, 74.6],
])('three pawns more give a player of %d %d points', (strength, points) => {
  expect(chanceFor({ cp: 300 }, strength)).toBeCloseTo(points, 1);
});

test.each<[Score, number]>([
  [{ cp: 0 }, 50],
  [{ cp: -300 }, 32.7],
  [{ cp: 1000 }, 91.7],
  [{ mate: 9 }, 100],
  [{ mate: -9 }, 0],
])('for a player of 1300, %o makes %d points', (score, points) => {
  expect(chanceFor(score, 1300)).toBeCloseTo(points, 1);
});
