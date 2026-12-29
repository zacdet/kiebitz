import { expect, test } from 'vitest';
import { puzzles } from '../../content/packs.test-support';
import { measuredAreas } from '../exercise/puzzle';
import { supplyOf } from '../exercise/supply.test-support';
import type { NewResult, Occasion } from '../progress/result';
import { randomNumbers } from '../rating/simulated-player';
import { isTestDue, placementTest, testSoFar } from './placement';
import {
  fullSupply,
  ids,
  nextPuzzle,
  play,
  playBefore,
  resultOf,
  upTo,
} from './play.test-support';
import { following } from './round';

test('the test has 20 puzzles: tactics, calculation and endgame take turns', async () => {
  const results = await play(placementTest('a'), upTo(1500));
  expect(results.map(({ puzzle }) => puzzle.area)).toEqual(
    Array.from({ length: 20 }, (_, i) => measuredAreas[i % 3]),
  );
  expect(new Set(ids(results)).size, 'no puzzle comes twice').toBe(20);
});

test.each([1, 2, 5, 10])(
  'they still take turns if the clock was ahead for the first %i puzzles',
  async (ahead) => {
    const first = (await play(placementTest('a'), upTo(1500))).slice(0, ahead);
    const results = [...first, ...(await playBefore(first, placementTest('a')))];
    expect(results.map(({ puzzle }) => puzzle.area)).toEqual(
      Array.from({ length: 20 }, (_, i) => measuredAreas[i % 3]),
    );
  },
);

test.each([
  ['is at 900 by their own account', 830, 900],
  ['is at 2100 by their own account', 2030, 2100],
  ['does not know how strong they are', 1130, undefined],
])('whoever %s begins with a puzzle of about %i', async (_, rating, own) => {
  // So it is 70 points easier, which players of that strength solve in 6 of 10 cases.
  const first = await Promise.all(
    Array.from({ length: 20 }, (_, i) => placementTest(`${i}`, own).next([], fullSupply)),
  );
  for (const puzzle of first) expect(Math.abs(puzzle!.rating - rating)).toBeLessThan(60);
});

test('a test that was interrupted goes on with the same puzzle', async () => {
  const results = await play(placementTest('a', 900), upTo(1200));
  for (let done = 1; done < 20; done++) {
    // As if the app had started again: it has only got the results, and no pack.
    const soFar = results.slice(0, done);
    const next = await following(testSoFar(soFar)!.round, soFar, supplyOf(puzzles));
    expect(next).toMatchObject({ place: done + 1, puzzle: { id: results[done]!.puzzle.id } });
  }
});

test('a test that goes on in two windows still has 20 puzzles', async () => {
  for (let seed = 0; seed < 20; seed++) {
    const random = randomNumbers(seed);
    const round = placementTest(`${seed}`);
    const results: NewResult[] = [];
    const next = () => nextPuzzle(round, results, fullSupply);
    // Each has its own board. An answer in one of them does not change that of the other.
    const boards = [await next(), await next()];
    while (boards.some((puzzle) => puzzle)) {
      const here = random() < 0.5 ? 0 : 1;
      const puzzle = boards[here];
      if (!puzzle) continue;
      results.push(resultOf(round, puzzle, random() < 0.6));
      boards[here] = await next();
    }
    expect(testSoFar(results)).toMatchObject({ done: 20, isOver: true });
  }
});

let made = 0;
/** This many results of a round, or of puzzles that were solved freely. */
const some = (count: number, occasion: Occasion): NewResult[] =>
  Array.from({ length: count }, () => ({
    ...occasion,
    puzzle: { id: `${made++}`, rating: 1500, deviation: 80, area: 'tactics' },
    solved: true,
    duration: 5000,
  }));
const free: Occasion = { kind: 'free' };
const theTest: Occasion = { kind: 'test', round: 'a' };
/** From another device */
const other: Occasion = { kind: 'test', round: 'd' };
const mixed: Occasion = { kind: 'mixed', round: 'b' };
const exercise: Occasion = { kind: 'exercise', round: 'c', exercise: 'zugzwang' };

test.each<[string, boolean, NewResult[]]>([
  ['nothing has been solved yet', true, []],
  ['puzzles were only solved freely', true, some(30, free)],
  ['the test was interrupted', true, some(19, theTest)],
  ['puzzles were solved freely since', true, [...some(5, theTest), ...some(3, free)]],
  ['the test is over', false, some(20, theTest)],
  ['two devices went on with it, which makes 25 puzzles', false, some(25, theTest)],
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
  [
    'another one that is over comes from another device',
    false,
    [...some(20, theTest), ...some(1, other)],
  ],
])('whether the test comes first, if %s: %s', (_, due, results) => {
  expect(isTestDue(results)).toBe(due);
});

// There may be several, from several devices.
test.each<[string, string, number, NewResult[]]>([
  ['the one that was begun later', 'd', 5, [...some(4, theTest), ...some(5, other)]],
  [
    'the one that went on later',
    'a',
    7,
    [...some(4, theTest), ...some(5, other), ...some(3, theTest)],
  ],
  [
    'the one that is over, though another came later,',
    'a',
    20,
    [...some(20, theTest), ...some(5, other)],
  ],
  [
    'the one that is over, though another came before,',
    'a',
    20,
    [...some(5, other), ...some(20, theTest)],
  ],
  [
    'the one that is over, with 25 puzzles from two devices,',
    'a',
    25,
    [...some(25, theTest), ...some(5, other)],
  ],
])('of several tests, %s counts: %s', (_, id, done, results) => {
  expect(testSoFar(results)).toMatchObject({ done, isOver: done >= 20 });
  expect(testSoFar(results)!.round.occasion.round).toBe(id);
});
