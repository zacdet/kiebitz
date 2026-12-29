import { expect, test } from 'vitest';
import { whosePressure } from './whose';

test('says how often a side is beyond the band while it is losing, winning or neither', () => {
  const games = [
    // The position at the start does not count, and neither does one that nobody knows anything about.
    {
      chances: [10, 50, 10, 10, 90, undefined],
      pressure: { white: [9, 9, 9, 0, 9, 9], black: [9, 0, 9, 0, 0, 9] },
    },
    // As high as the band is still within it.
    { chances: [50, 50, 60], pressure: { white: [0, 5, 0], black: [0, 0, 9] } },
  ];
  expect(whosePressure(games, 5)).toEqual({
    // White twice at 10, once beyond the band, and Black once at 90, but not beyond it.
    losing: 1 / 3,
    // Three times both of them: White and Black are beyond it once each.
    open: 2 / 6,
    // Black twice while White is at 10, once beyond it, and White once at 90, also beyond it.
    winning: 2 / 3,
  });
});

test('whoever is in the lowest quarter is losing', () => {
  const at = (chances: number) =>
    whosePressure([{ chances: [50, chances], pressure: { white: [0, 9], black: [0, 0] } }], 5);
  expect(at(24)).toMatchObject({ losing: 1, winning: 0 });
  expect(at(76)).toMatchObject({ losing: 0, winning: 1 });
  expect(at(26)).toMatchObject({ open: 1 / 2 });
  expect(at(74)).toMatchObject({ open: 1 / 2 });
});
