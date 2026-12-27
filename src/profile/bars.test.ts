import { expect, test } from 'vitest';
import { measuredAreas } from '../exercise/puzzle';
import type { Estimate, Profile } from '../rating/rating';
import { barsOf, fromWeakest } from './bars';

const nothing: Estimate = { rating: 1500, error: 500, count: 0 };
const known = (rating: number): Estimate => ({ rating, error: 26, count: 200 });

/** What is known about somebody with these strengths in tactics, calculation and endgame. */
const profile = (
  [tactics, calculation, endgame]: Estimate[],
  strategy: Estimate = nothing,
): Profile => ({
  overall: nothing,
  tactics: tactics!,
  calculation: calculation!,
  endgame: endgame!,
  strategy,
});

const boxesOf = (profile: Profile) => {
  const { tactics, calculation, endgame } = barsOf(profile);
  return [tactics, calculation, endgame].map(({ boxes }) => boxes);
};

// That is how well a strength is known after about 20 and after 200 results in an area. What was
// measured counts for 32 % then, and later for 86 %. The rest is the average of the player.
test.each([
  ['all the same', [1500, 1500, 1500], [3, 3, 3], [3, 3, 3]],
  ['100 points apart', [1600, 1500, 1400], [3, 3, 3], [4, 3, 2]],
  // Between these two, the first box changes while little is known.
  ['140 points apart', [1640, 1500, 1360], [3, 3, 3], [4, 3, 2]],
  ['165 points apart', [1665, 1500, 1335], [4, 3, 2], [4, 3, 2]],
  ['200 points apart', [1700, 1500, 1300], [4, 3, 2], [5, 3, 1]],
  ['one behind by 150 points', [1000, 1000, 850], [3, 3, 3], [3, 3, 2]],
  ['one ahead by 150 points', [2000, 1850, 1850], [3, 3, 3], [4, 3, 3]],
  ['further apart than five boxes can show', [2600, 1500, 400], [5, 3, 1], [5, 3, 1]],
])('boxes for areas that are %s', (_, ratings, afterFew, afterMany) => {
  const few = ratings.map((rating) => ({ rating, error: 95, count: 20 }));
  expect(boxesOf(profile(few))).toEqual(afterFew);
  expect(boxesOf(profile(ratings.map(known)))).toEqual(afterMany);
});

test('an area without results has no boxes, and counts for nobody else', () => {
  expect(boxesOf(profile([known(2000), known(1800), nothing]))).toEqual([4, 2, 0]);
  expect(boxesOf(profile([nothing, known(900), nothing]))).toEqual([0, 3, 0]);
  expect(boxesOf(profile([nothing, nothing, nothing]))).toEqual([0, 0, 0]);
});

test('strategy has boxes as well, but they change nothing about the others', () => {
  const others = [known(1600), known(1500), known(1400)];
  for (const [rating, boxes] of [
    [1500, 3],
    [1380, 2],
    [1700, 5],
  ] as const) {
    const measured = profile(others, known(rating));
    expect(barsOf(measured).strategy.boxes, `${rating}`).toBe(boxes);
    expect(boxesOf(measured), `${rating}`).toEqual([4, 3, 2]);
  }
  expect(barsOf(profile(others)).strategy.boxes).toBe(0);
  // Where nothing else is known, there is nothing to compare it with.
  expect(barsOf(profile([nothing, nothing, nothing], known(2000))).strategy.boxes).toBe(3);
});

test('puzzles say nothing about the opening', () => {
  const all = profile([known(1600), known(1500), known(1400)], known(1500));
  expect(barsOf(all).opening).toEqual({ boxes: 0 });
});

/** The areas that have a word, and which. */
const wordsOf = (profile: Profile) => {
  const { tactics, calculation, endgame } = barsOf(profile);
  return { tactics: tactics.word, calculation: calculation.word, endgame: endgame.word };
};

const fairly = (rating: number): Estimate => ({ rating, error: 30, count: 100 });

// The difference to the average of the two others has a standard error of 37 points then, and the
// one to the better of them 42. So the words begin 74 and 111 points behind, and 64 and 98 ahead.
test.each<[string, number[], object]>([
  ['all the same', [1500, 1500, 1500], {}],
  ['one 70 points behind', [1500, 1500, 1430], {}],
  ['one 80 points behind', [1500, 1500, 1420], { endgame: 'probablyWeaker' }],
  ['one 105 points behind', [1500, 1500, 1395], { endgame: 'probablyWeaker' }],
  ['one 115 points behind', [1500, 1500, 1385], { endgame: 'weakness' }],
  // The other two only look good beside it. They are no better than each other.
  ['one 200 points behind', [1300, 1500, 1500], { tactics: 'weakness' }],
  ['one 60 points ahead', [1500, 1560, 1500], {}],
  ['one 70 points ahead', [1500, 1570, 1500], { calculation: 'probablyStronger' }],
  ['one 95 points ahead', [1500, 1595, 1500], { calculation: 'probablyStronger' }],
  ['one 100 points ahead', [1500, 1600, 1500], { calculation: 'strength' }],
  [
    'two equally weak ones',
    [1700, 1500, 1500],
    { tactics: 'strength', calculation: 'probablyWeaker', endgame: 'probablyWeaker' },
  ],
  ['three far apart', [1380, 1500, 1620], { tactics: 'weakness', endgame: 'strength' }],
])('words for %s', (_, ratings, words) => {
  expect(wordsOf(profile(ratings.map(fairly)))).toEqual(words);
});

test('there are no words before there are 20 results in each area', () => {
  const after = (count: number) =>
    wordsOf(profile([fairly(1900), fairly(1500), { rating: 1500, error: 95, count }]));
  // Nor are there any for the two others, however much is known about them.
  expect(after(19)).toEqual({});
  expect(after(20)).toEqual({
    tactics: 'strength',
    calculation: 'weakness',
    endgame: 'probablyWeaker',
  });
});

test('there are no words for strategy, whatever it is', () => {
  for (const rating of [600, 1500, 2400]) {
    const { strategy } = barsOf(profile([1500, 1500, 1500].map(known), known(rating)));
    expect(strategy.word, `${rating}`).toBeUndefined();
  }
});

test('the areas come from the one that looks weakest on, which is the furthest behind', () => {
  const inOrder = (...strengths: Estimate[]) => fromWeakest(profile(strengths));
  expect(inOrder(known(1500), known(1490), known(1510))).toEqual([
    'calculation',
    'tactics',
    'endgame',
  ]);
  // Few results are enough to look weak, but the more there are, the more they count.
  const unsure = (rating: number): Estimate => ({ rating, error: 200, count: 4 });
  expect(inOrder(unsure(1600), unsure(1700), unsure(1500))).toEqual([
    'endgame',
    'tactics',
    'calculation',
  ]);
  expect(inOrder(known(1500), known(1400), unsure(1390))).toEqual([
    'calculation',
    'endgame',
    'tactics',
  ]);
  // Nobody is behind, so they stay as they are.
  expect(inOrder(known(1500), known(1500), known(1500))).toEqual(measuredAreas);
  expect(inOrder(nothing, nothing, nothing)).toEqual(measuredAreas);
});
