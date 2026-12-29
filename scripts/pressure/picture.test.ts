import { expect, test } from 'vitest';
import type { Review } from '../../src/review/review';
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
const picture = (draft: Partial<Draft> = {}, phases: Review['phases'] = {}) => {
  const pressure = { white: [0, 1, 1, 4, 4], black: [0, 0, 2, 2, 1] };
  return draw(example, { chances: [50, 60, 50, 80, 90], phases }, [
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

test('what goes beyond the band is dark, on both sides', () => {
  const middle = lines()[1]![0]![1]!;
  // The band goes to 1 of 4, and that is 15 of 60.
  const bands = all(picture(), /d="M128 [\d.]+H780V([\d.]+)H128Z" fill/g).map(Number);
  expect(bands).toEqual([middle - 15, middle + 15]);
  const dark = [...picture().matchAll(/<clipPath id="\w+"><path d="M128 (\S+)H780V(\S+)H128Z"/g)];
  expect(dark.map(([, from, to]) => [Number(from), Number(to)])).toEqual([
    [middle - 15, middle - 60],
    [middle + 15, middle + 60],
  ]);
});

test('has a mark where a line stands, and says why, but only there', () => {
  const marks = (text: string) => all(text, /<text x="([\d.]+)"[^>]*>\+</g);
  expect(marks(picture())).toEqual([]);
  expect(picture()).not.toContain('Schach');
  // After the second half-move and after the third.
  expect(marks(picture({ stands: [2, 3] }))).toEqual(['617', '454']);
  expect(picture({ stands: [3] })).toContain('Schach');
});

test('names the phases of the game, unless one is too short for that', () => {
  expect(picture({}, { middlegame: 2 })).toMatch(/Eröffnung[^]*Mittelspiel/);
  const long = { chances: Array(41).fill(50), phases: { middlegame: 10, endgame: 38 } };
  expect(draw(example, long, [])).toMatch(/Eröffnung[^]*Mittelspiel/);
  expect(draw(example, long, [])).not.toContain('Endspiel');
});

test('breaks a long text into lines and leaves nothing out', () => {
  const words = Array.from({ length: 60 }, (_, i) => `Wort${i}`);
  const picture = draw(
    { ...example, expected: words.join(' ') },
    { chances: [50], phases: {} },
    [],
  );
  const texts = all(picture, />(Wort[^<]*)</g).map((line) => line!);
  expect(texts.join(' ')).toBe(words.join(' '));
  // With a wide font, more than that would stick out.
  expect(Math.max(...texts.map(({ length }) => length))).toBeLessThanOrEqual(97);
  expect(texts.length).toBeGreaterThan(3);
});
