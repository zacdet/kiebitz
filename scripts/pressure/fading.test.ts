import { expect, test } from 'vitest';
import { fading } from './fading';

test('a single threat rises to less than a third and fades with every further move of the same side', () => {
  // White threatens something with the first move, and nobody threatens anything after that.
  const { white, black } = rounded([undefined, 10, 0, 0, 0, 0]);
  expect(white).toEqual([0, 3, 3, 2.1, 2.1, 1.47]);
  expect(black).toEqual([0, 0, 0, 0, 0, 0]);
});

test('whoever goes on pressing gets nearly to the full height', () => {
  expect(rounded([undefined, 10, 0, 10, 0, 10, 0, 10, 0, 10]).white.at(-1)).toBe(8.32);
});

test('where both sides press, neither of them takes anything from the other', () => {
  const { white, black } = rounded([undefined, 10, 10, 10, 10]);
  expect(white).toEqual([0, 3, 3, 5.1, 5.1]);
  expect(black).toEqual([0, 0, 3, 3, 5.1]);
});

test('where nobody can tell how hard a move presses, everything stands', () => {
  expect(rounded([undefined, 10, 0, undefined, 0, 0]).white).toEqual([0, 3, 3, 3, 3, 2.1]);
});

function rounded(strengths: (number | undefined)[]) {
  const { white, black } = fading(strengths);
  const round = (values: readonly number[]) => values.map((value) => Number(value.toFixed(2)));
  return { white: round(white), black: round(black) };
}
