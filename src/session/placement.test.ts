import { expect, test } from 'vitest';
import { puzzles } from '../../content/packs.test-support';
import { measuredAreas } from '../exercise/puzzle';
import { supplyOf } from '../exercise/supply.test-support';
import type { NewResult, Occasion } from '../progress/result';
import { isTestDue, lastTest, placementTest } from './placement';
import { fullSupply, ids, play, upTo } from './play.test-support';
import { following } from './round';

test('the test has 20 puzzles: tactics, calculation and endgame take turns', async () => {
  const results = await play(placementTest('a'), upTo(1500));
  expect(results.map(({ puzzle }) => puzzle.area)).toEqual(
    Array.from({ length: 20 }, (_, i) => measuredAreas[i % 3]),
  );
  expect(new Set(ids(results)).size, 'no puzzle comes twice').toBe(20);
});

test.each([
  [900, 830],
  [2100, 2030],
  // Whoever does not know begins in the middle.
  [undefined, 1430],
])(
  'whoever is at %s by their own account begins with a puzzle of about %i',
  async (own, rating) => {
    // So it is 70 points easier, which players of that strength solve in 6 of 10 cases.
    const first = await Promise.all(
      Array.from({ length: 20 }, (_, i) => placementTest(`${i}`, own).next([], fullSupply)),
    );
    for (const puzzle of first) expect(Math.abs(puzzle!.rating - rating)).toBeLessThan(60);
  },
);

test('a test that was interrupted goes on with the same puzzle', async () => {
  const results = await play(placementTest('a', 900), upTo(1200));
  for (let done = 1; done < 20; done++) {
    // As if the app had started again: it has only got the results, and no pack.
    const soFar = results.slice(0, done);
    const next = await following(lastTest(soFar)!.round, soFar, supplyOf(puzzles));
    expect(next?.place).toBe(done + 1);
    expect(next?.puzzle.id).toBe(results[done]!.puzzle.id);
  }
});

/** This many results of a round, or of puzzles that were solved freely. */
const some = (count: number, occasion: Occasion): NewResult[] =>
  Array.from({ length: count }, () => ({
    ...occasion,
    puzzle: { id: 'any', rating: 1500, deviation: 80, area: 'tactics' },
    solved: true,
    duration: 5000,
  }));
const free: Occasion = { kind: 'free' };
const theTest: Occasion = { kind: 'test', round: 'a' };
const mixed: Occasion = { kind: 'mixed', round: 'b' };
const exercise: Occasion = { kind: 'exercise', round: 'c', exercise: 'zugzwang' };

test.each<[string, boolean, NewResult[]]>([
  ['nothing has been solved yet', true, []],
  ['puzzles were only solved freely', true, some(30, free)],
  ['the test was interrupted', true, some(19, theTest)],
  ['puzzles were solved freely since', true, [...some(5, theTest), ...some(3, free)]],
  ['the test is over', false, some(20, theTest)],
  ['a mixed round came instead', false, some(1, mixed)],
  ['a mixed round came instead of the rest', false, [...some(5, theTest), ...some(1, mixed)]],
  ['an exercise came instead of the rest', false, [...some(5, theTest), ...some(1, exercise)]],
  [
    'the rest was begun later, and interrupted again',
    true,
    [...some(5, theTest), ...some(10, mixed), ...some(5, theTest)],
  ],
  [
    'the rest was done later',
    false,
    [...some(5, theTest), ...some(10, mixed), ...some(15, theTest)],
  ],
])('whether the test comes first, if %s: %s', (_, due, results) => {
  expect(isTestDue(results)).toBe(due);
});
