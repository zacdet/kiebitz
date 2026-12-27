import { expect, test } from 'vitest';
import { range } from './rating';
import { scaleFor } from './scale';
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
  ['a very weak one', known(300), 0],
  ['a range from 380 to 620', known(500, 120 / 1.96), 200],
])('the scale begins at 600 and moves only if the range is not on it: %s', (_, rating, start) => {
  expect(scaleFor(rating)).toEqual({ start, fits: true });
});

test.each([
  ['nothing is known', { rating: 1500, error: 500, count: 0 }],
  // It is shorter than the scale, but not from one of the squares on.
  ['a range from 510 to 2090', known(1300, 790 / 1.96)],
])('it stays at 600 if the range is too long for it: %s', (_, rating) => {
  expect(scaleFor(rating)).toEqual({ start: 600, fits: false });
});

test('it moves by whole squares, and by as few as possible', () => {
  const random = randomNumbers(9);
  // From 600, one square to the right, one to the left, two to the right and so on
  const starts = Array.from({ length: 61 }, (_, i) => 600 + (i % 2 ? 100 * (i + 1) : -100 * i));
  for (let i = 0; i < 5000; i++) {
    const rating = known(3500 * random(), 500 * random());
    const [lowest, highest] = [rating.rating - range(rating), rating.rating + range(rating)];
    const first = starts.find((start) => start <= lowest && highest <= start + 1600);
    const expected = { start: first ?? 600, fits: first !== undefined };
    expect(scaleFor(rating), `from ${lowest} to ${highest}`).toEqual(expected);
  }
});
