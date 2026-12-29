import { expect, test } from 'vitest';
import { opponents, OPPONENTS_VERSION } from './opponents';
import { strengths, strengthOf } from './strength';

test('everybody who can be chosen has a strength, and each one is stronger than the last', () => {
  const all = opponents.map((_, i) => strengthOf({ number: i + 1, version: OPPONENTS_VERSION })!);
  expect(all).toHaveLength(8);
  expect(all).toEqual(all.toSorted((a, b) => a.elo - b.elo));
  for (const { error } of all) expect(error).toBeGreaterThan(0);
  expect(strengths, 'this is what the app chooses from').toEqual(all);
});

test('of opponents who were never measured, nobody knows how strong they are', () => {
  // The first four, before there were any test games
  expect(strengthOf({ number: 1, version: 0 })).toBeUndefined();
  // From a newer version of the app
  expect(strengthOf({ number: 1, version: OPPONENTS_VERSION + 1 })).toBeUndefined();
  expect(strengthOf({ number: 9, version: OPPONENTS_VERSION })).toBeUndefined();
});
