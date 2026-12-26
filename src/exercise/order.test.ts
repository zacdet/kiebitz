import { expect, test } from 'vitest';
import { fromEasyToHard } from './order';

const puzzles = [650, 700, 799, 800, 900, 1010].map((rating) => ({ rating }));

test('climbs from easy to hard, then starts over with other puzzles', () => {
  const order = fromEasyToHard(puzzles);
  const steps = order.map(({ rating }) => Math.floor(rating / 200) * 200);
  expect(steps).toEqual([600, 800, 1000, 600, 800, 600]);
  expect(new Set(order), 'every puzzle once').toEqual(new Set(puzzles));
  expect(order).toHaveLength(puzzles.length);
});

test('chance decides which puzzle of a step comes first', () => {
  const first = Array.from({ length: 100 }, () => fromEasyToHard(puzzles)[0]!.rating);
  expect(new Set(first)).toEqual(new Set([650, 700, 799]));
});
