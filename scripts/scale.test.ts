import { expect, test } from 'vitest';
import { strengthsFrom, type Encounter } from './scale';

/** What it says about everybody, in whole numbers. The first of them always has 1000. */
function strengths(...encounters: Encounter<string>[]): Record<string, [number, number]> {
  const all = strengthsFrom(encounters, { who: 'a', elo: 1000 });
  return Object.fromEntries(
    [...all].map(([who, { elo, error }]) => [who, [Math.round(elo), Math.round(error)]]),
  );
}

// All of these are worked out by hand. 400 points mean ten times as many points in a game, so 75 %,
// which is 3 to 1, are 400 times the logarithm of 3. The error is 173.7, which is 400 divided by the
// natural logarithm of 10, divided by the root of games times share times share of the other.

test('75 of 100 points are 191 points of Elo', () => {
  // 173.7 / √(100 × 0.75 × 0.25) = 40.1
  expect(strengths(['b', 'a', 75, 100])).toEqual({ a: [1000, 0], b: [1191, 40] });
  expect(strengths(['a', 'b', 75, 100])).toEqual({ a: [1000, 0], b: [809, 40] });
  // Nothing but the games counts, so four times as many are twice as certain.
  expect(strengths(['b', 'a', 300, 400])).toEqual({ a: [1000, 0], b: [1191, 20] });
});

test('from one to the next, the differences add up, and so do the squares of the errors', () => {
  // 95 % are 19 to 1, which are 511.5 points, and √(40.1² + 79.7²) = 89.2
  expect(strengths(['c', 'b', 95, 100], ['b', 'a', 75, 100])).toEqual({
    a: [1000, 0],
    b: [1191, 40],
    c: [1702, 89],
  });
});

test('whoever plays against two others is known better', () => {
  // Three who are equally strong: each error is 173.7 / √(100 × 0.5 × 0.5) × √(2/3)
  expect(strengths(['a', 'b', 50, 100], ['b', 'c', 50, 100], ['c', 'a', 50, 100])).toEqual({
    a: [1000, 0],
    b: [1000, 28],
    c: [1000, 28],
  });
});

test('if the games contradict each other, everybody gets the points that they really have', () => {
  // By 80 % of the points each time, c would have to be twice as far away from a as b is.
  const all = strengthsFrom(
    [['b', 'a', 80, 100] as const, ['c', 'b', 80, 100], ['c', 'a', 80, 100]],
    { who: 'a', elo: 0 },
  );
  const [b, c] = [all.get('b')!.elo, all.get('c')!.elo];
  // The one in the middle wins as many points as it loses, and a has 40 of 200 points.
  const share = (difference: number) => 1 / (1 + 10 ** (-difference / 400));
  expect(c).toBeCloseTo(2 * b);
  expect(100 * share(-b) + 100 * share(-c)).toBeCloseTo(40);
});

test('nobody is infinitely strong, so whoever wins every game gets half a point less', () => {
  // 9.5 to 0.5 are 19 to 1 again. 173.7 / √(10 × 0.95 × 0.05) = 252
  expect(strengths(['b', 'a', 10, 10])).toEqual({ a: [1000, 0], b: [1512, 252] });
  expect(strengths(['b', 'a', 0, 10])).toEqual({ a: [1000, 0], b: [488, 252] });
  // 999.5 to 0.5 are 1999 to 1. 173.7 / √(1000 × 0.9995 × 0.0005) = 246
  expect(strengths(['b', 'a', 1000, 1000])).toEqual({ a: [1000, 0], b: [2320, 246] });
});
