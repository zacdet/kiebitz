import { expect, test } from 'vitest';
import { randomNumbers, solves } from './simulated-player';

// Another program has worked these shares out, with the average over all errors of the puzzle.
test.each([
  ['as hard as the player is strong', 1500, 80, 0.5],
  ['400 points harder', 1900, 0, 0.0909],
  ['400 points harder, but that is not certain', 1900, 300, 0.1731],
])('a player of 1500 solves a puzzle this often: %s', (_, rating, deviation, share) => {
  const random = randomNumbers(1);
  const tries = 100_000;
  let solved = 0;
  for (let i = 0; i < tries; i++) if (solves(1500, { rating, deviation }, random)) solved++;
  expect(Math.abs(solved / tries - share)).toBeLessThan(0.005);
});
