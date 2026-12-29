import { expect, test } from 'vitest';
import type { Example } from './games';
import { draw, type Draft } from './picture';

const example: Example = {
  name: 'short',
  title: 'Kurze Partie',
  origin: 'Erfunden',
  expected: 'Weiß greift an.',
  moves: '',
  moments: [
    { ply: 1, move: 'e4', says: 'Weiß beginnt.' },
    { ply: 3, move: 'Qh5', says: 'Die Dame greift an.' },
  ],
};

/** A picture of a game with four half-moves. */
const picture = (draft: Partial<Draft> = {}) => {
  const pressure = { white: [0, 1, 1, 4, 4], black: [0, 0, 2, 2, 1] };
  return draw(example, { chances: [50, 60, 50, 80, 90], phases: {} }, [
    { heading: 'Entwurf', explained: '', pressure, band: 1, most: 4, ...draft },
  ]);
};

/** Everything that is found between the first pair of brackets, one after the other. */
const all = (text: string, pattern: RegExp) =>
  [...text.matchAll(pattern)].map(([, found]) => found);

/** The lines in a picture, each as the places that it goes through. */
const lines = () =>
  all(picture(), /d="M([^"]+)"[^>]*stroke-width="2"/g).map((line) =>
    line!.split('L').map((point) => point.split(' ').map(Number)),
  );

test('the moments are at the same place in the curve and in the lines', () => {
  // The game goes from 128 to 780, so a quarter of it is 163 wide.
  const marks = all(picture(), /d="M([\d.]+) [\d.]+V[\d.]+"[^>]*stroke-dasharray/g);
  expect(marks).toEqual(['291', '617', '291', '617']);
  const [curve, white, black] = lines().map((line) => line.map(([across]) => across));
  expect(curve).toEqual([128, 291, 454, 617, 780]);
  // A side only presses with its own moves. After the last one, its line goes on to the end.
  expect(white).toEqual([128, 291, 617, 780]);
  expect(black).toEqual([128, 454, 780]);
});

test('White presses upwards from the middle, Black downwards, and both on the same scale', () => {
  const [, white, black] = lines().map((line) => line.map(([, down]) => down!));
  const middle = white![0]!;
  // There are 60 from the middle to the edge, and that stands for 4.
  expect(white!.map((down) => middle - down)).toEqual([0, 15, 60, 60]);
  expect(black!.map((down) => down - middle)).toEqual([0, 30, 15]);
});

test('says when each moment is and what happens', () => {
  expect(picture()).toContain('>1. Zug: Weiß beginnt.<');
  expect(picture()).toContain('>2. Zug: Die Dame greift an.<');
});

test('says why a line stands, but only where it does', () => {
  expect(picture()).not.toContain('Schach');
  expect(picture({ stands: [3] })).toContain('Schach');
});
