import { makeSan } from 'chessops/san';
import { makeUci } from 'chessops/util';
import { describe, expect, test } from 'vitest';
import written from '../../src/review/cases.json';
import { examples, readMoves } from './games';

describe.each(examples)('$title', ({ moves, moments, condition }) => {
  const lines = readMoves(moves).steps();

  test('has all of its moments at the moves that they are about', () => {
    const played = moments.map(({ ply }) => {
      const { position, rest } = lines[ply - 1]!;
      return makeSan(position, rest[0]!);
    });
    expect(played).toEqual(moments.map(({ move }) => move));
  });

  test('has its condition within the game', () => {
    if (!condition || condition === 'quiet') return;
    expect(condition.from).toBeLessThan(condition.to);
    expect(lines[condition.to]).toBeDefined();
  });
});

test('a game that is also in the review has the same moves there', () => {
  const both = examples.flatMap(({ lichess, moves }) => {
    const one = written.find(({ game }) => game === lichess);
    return one ? [{ moves, there: one.moves }] : [];
  });
  expect(both).toHaveLength(1);
  for (const { moves, there } of both) {
    expect(readMoves(moves).rest.map(makeUci).join(' ')).toBe(there);
  }
});
