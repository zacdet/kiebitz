import { expect, test } from 'vitest';
import { attempt, DAY, START } from './results.test-support';
import { standing } from './standing';

const occasion = { kind: 'exercise', round: 'a', exercise: 'punish' } as const;

test('says how many were solved, how the latest went and when the last one was', () => {
  // The last one was missed, and two of them were the same puzzle.
  const results = [
    attempt('a', true, 0, { occasion }),
    attempt('b', true, 1, { occasion }),
    attempt('a', false, 2, { occasion }),
  ];
  expect(standing('punish', results)).toEqual({
    tried: 3,
    solved: 2,
    latest: [true, true, false],
    last: START + 2 * DAY,
  });
});

test('there is nothing to say about an exercise nobody has tried', () => {
  const nothing = { tried: 0, solved: 0, latest: [], last: undefined };
  expect(standing('punish', [])).toEqual(nothing);
  // Neither other exercises count, nor what belongs to its themes but was given for something else.
  const others = [
    attempt('a', true, 0, { occasion: { ...occasion, exercise: 'sacrifice' } }),
    attempt('b', true, 0, { occasion: { ...occasion, exercise: 'mistakes' } }),
    attempt('c', true, 0, { occasion: { kind: 'mixed', round: 'b' } }),
    attempt('d', true, 0, { occasion: { kind: 'free' } }),
  ];
  expect(standing('punish', others)).toEqual(nothing);
});

test('only the latest 20 are the latest', () => {
  const results = Array.from({ length: 30 }, (_, i) => attempt(`${i}`, i >= 12, i, { occasion }));
  const { tried, solved, latest } = standing('punish', results);
  expect({ tried, solved }).toEqual({ tried: 30, solved: 18 });
  // The first two of them were missed.
  expect(latest).toEqual([false, false, ...Array(18).fill(true)]);
});
