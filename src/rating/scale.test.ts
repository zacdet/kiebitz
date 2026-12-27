import { expect, test } from 'vitest';
import { range } from './rating';
import { placesOn, scaleFor } from './scale';
import { randomNumbers } from './simulated-player';

/** A rating with this standard error. With 100, the range reaches 196 points to either side. */
const known = (rating: number, error = 100) => ({ rating, error, count: 100 });

test.each([
  ['a player like most others', known(1500), 600],
  ['a range right up to 2200', known(2004), 600],
  ['half a point more', known(2004.5), 800],
  ['a range right up to 2400', known(2204), 800],
  ['a range from 600 on', known(796), 600],
  ['half a point less', known(795.5), 400],
  ['a range from 400 on', known(596), 400],
  ['a very strong player', known(2800), 1400],
  ['a range from 380 to 620', known(500, 120 / 1.96), 200],
  ['a range from 0 on', known(500, 500 / 1.96), 0],
  ['a range from below 0 to 1000', known(450, 550 / 1.96), 0],
  ['a range from below 0 to 1600', known(700, 900 / 1.96), 0],
  // Without any number, the range is everything from 0 on.
  ['a rating of 400, from 350 on', known(399.5, 50 / 1.96), 200],
  ['a little less', known(399.4, 50 / 1.96), 0],
  ['a rating far below 0', known(-500), 0],
])('the scale begins at 600 and moves only if the range is not on it: %s', (_, estimate, start) => {
  expect(scaleFor(estimate)).toEqual({ start, fits: true });
});

test.each([
  ['nothing is known', { rating: 1500, error: 500, count: 0 }],
  // Only a scale that begins in the middle of a square would hold it.
  ['a range from 510 to 2090', known(1300, 790 / 1.96)],
])('it stays at 600 if the range is too long for it: %s', (_, estimate) => {
  expect(scaleFor(estimate)).toEqual({ start: 600, fits: false });
});

test('it moves by whole squares, and by as few as possible', () => {
  const random = randomNumbers(9);
  // From 600, one square to the right, one to the left, two to the right and so on
  const starts = Array.from({ length: 61 }, (_, i) => 600 + (i % 2 ? 100 * (i + 1) : -100 * i));
  for (let i = 0; i < 5000; i++) {
    const estimate = known(400 + 3100 * random(), 500 * random());
    const lowest = Math.max(0, estimate.rating - range(estimate));
    const highest = estimate.rating + range(estimate);
    const first = starts.find((start) => start <= lowest && highest <= start + 1600);
    const expected = { start: first ?? 600, fits: first !== undefined };
    expect(scaleFor(estimate), `from ${lowest} to ${highest}`).toEqual(expected);
  }
});

test('without a number, the range is everything from 0 to 400 at least', () => {
  // On a scale from 0, a quarter of its length is 400.
  expect(placesOn(0, known(-36))).toEqual({ weakest: 0, likely: 0, strongest: 25 });
  expect(placesOn(0, known(320, 80 / 1.96))).toEqual({ weakest: 0, likely: 20, strongest: 25 });
  expect(placesOn(0, known(320, 480 / 1.96))).toEqual({ weakest: 0, likely: 20, strongest: 50 });
});

test('what is off the scale stands at its end', () => {
  // The range reaches 400 points to either side.
  const from600 = (rating: number) => placesOn(600, known(rating, 400 / 1.96));
  expect(from600(1400)).toEqual({ weakest: 25, likely: 50, strongest: 75 });
  expect(from600(2000)).toEqual({ weakest: 62.5, likely: 87.5, strongest: 100 });
  expect(from600(400)).toEqual({ weakest: 0, likely: 0, strongest: 12.5 });
});
