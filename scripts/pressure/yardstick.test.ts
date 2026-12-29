import { describe, expect, test } from 'vitest';
import type { Pressure } from './fading';
import { bandOf, judge, shareOf } from './yardstick';

test('in ordinary games, both sides are within the band for five of six half-moves', () => {
  const games = [
    { white: [0, 1, 1, 2], black: [0, 0, 3, 3] },
    { white: [0, 9, 8, 7], black: [0, 4, 5, 6] },
  ];
  // Of 1, 1, 2, 0, 3, 3, 9, 8, 7, 4, 5 and 6, ten are no higher than 7.
  expect(bandOf(games)).toBe(7);
  // The position before the first move is no half-move.
  expect(bandOf([{ white: [9, 1, 1, 1], black: [9, 1, 1, 2] }])).toBe(1);
  // Three of four would be too few.
  expect(bandOf([{ white: [0, 1, 2], black: [0, 3, 4] }])).toBe(4);
});

/** From the first half-move on: a side is beyond a band of 2 where it has a `+`. */
const pressure = (white: string, black = ''): Pressure => {
  const heights = (signs: string) => [0, ...[...signs].map((sign) => (sign === '+' ? 3 : 2))];
  return { white: heights(white), black: heights(black.padEnd(white.length, '.')) };
};

describe('pressure is to be seen', () => {
  const isMet = (white: string, from = 1, to = white.length) =>
    judge(pressure(white), 2, { side: 'white', from, to }).isMet;

  test('where a side is beyond the band half of the time', () => {
    expect(isMet('+++++.....')).toBe(true);
    expect(isMet('++++......')).toBe(false);
  });

  test('whatever the other side does in the meantime', () => {
    const both = pressure('+++...', '++++++');
    expect(judge(both, 2, { side: 'white', from: 1, to: 6 }).isMet).toBe(true);
    expect(judge(pressure('......', '++++++'), 2, { side: 'white', from: 1, to: 6 }).isMet).toBe(
      false,
    );
  });

  test('only within the half-moves that matter', () => {
    expect(isMet('...+++...', 4, 6)).toBe(true);
    expect(isMet('+++...+++', 4, 6)).toBe(false);
  });

  test('in a quiet game, on neither side', () => {
    const isQuiet = (white: string, black: string) =>
      judge(pressure(white, black), 2, 'quiet').isMet;
    expect(isQuiet('........+', '.........')).toBe(true);
    expect(isQuiet('.........', '+........')).toBe(true);
    expect(isQuiet('........+', '+........')).toBe(false);
  });

  test('and says how often each side is beyond the band', () => {
    expect(judge(pressure('++..', '..+.'), 2, 'quiet').beyond).toEqual({ white: 0.5, black: 0.25 });
  });
});

describe('says how much of ordinary games is like that anyway', () => {
  test('of whole games, where hardly anything is to be seen', () => {
    expect(shareOf([pressure('.........'), pressure('+++......')], 2, 'quiet')).toBe(0.5);
  });

  test('of everything in them that is as long, where one side has to press', () => {
    // Two half-moves each: `..`, `.+`, `+.` and `..` in the first game, and `..` in the other one.
    const games = [pressure('..+..', '.....'), pressure('..', '.+')];
    expect(shareOf(games, 2, { side: 'white', from: 11, to: 12 })).toBe(2 / 5);
    expect(shareOf(games, 2, { side: 'black', from: 11, to: 12 })).toBe(1 / 5);
  });
});
