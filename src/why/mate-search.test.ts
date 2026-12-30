import { describe, expect, test } from 'vitest';
import { MateSearch } from './mate-search';
import { position } from './play.test-support';

const canMate = (fen: string, moves: number) => new MateSearch(1000).canMate(position(fen), moves);
const isMated = (fen: string, moves: number) => new MateSearch(1000).isMated(position(fen), moves);

test.each<[how: string, fen: string, moves: number]>([
  ['on the back rank', '6k1/5ppp/8/8/8/8/8/K2R4 w - - 0 1', 1],
  ['on the back rank, with a rook in between', '6k1/4rppp/8/8/8/8/3R4/K2R4 w - - 0 1', 2],
  ['with a pawn that becomes a queen', '7k/P7/6K1/8/8/8/8/8 w - - 0 1', 1],
  ['with a pawn that becomes a knight', '4k3/8/8/8/7p/7P/5pPK/6NR b - - 0 1', 1],
  ['with a bishop that gets out of the way of the rook', '6rk/6p1/8/8/7B/8/8/K6R w - - 0 1', 1],
  // The rook alone would leave g2 to the king.
  ['by castling', '4R3/8/8/8/8/5k1P/7P/4K2R w K - 0 1', 1],
  // Both pawns leave the row in which the rook stands.
  ['by taking a pawn in passing', '8/6K1/8/R2pP2k/R7/8/8/8 w - d6 0 1', 1],
])('it finds a mate %s', (_, fen, moves) => {
  expect(canMate(fen, moves)).toBe(true);
  expect(canMate(fen, moves - 1), 'not sooner').toBe(false);
});

test('it only looks for checks', () => {
  // Kg6 and then Ra8 is mate, but the king gives no check.
  expect(canMate('7k/8/5K2/8/8/8/8/R7 w - - 0 1', 2)).toBe(false);
  expect(canMate('7k/8/6K1/8/8/8/8/R7 w - - 0 1', 1)).toBe(true);
});

describe('whoever is to move', () => {
  test('is mated already', () => {
    expect(isMated('R5k1/5ppp/8/8/8/8/8/K7 b - - 0 1', 0)).toBe(true);
  });

  test('is not mated without a move and without a check', () => {
    expect(isMated('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', 5)).toBe(false);
  });

  test('is not mated if one of the answers helps', () => {
    // The rook goes in between, and only the other one can take it.
    expect(isMated('3R2k1/4rppp/8/8/8/8/3R4/K7 b - - 0 1', 1)).toBe(true);
    expect(isMated('3R2k1/4rpp1/8/8/8/8/3R4/K7 b - - 0 1', 1)).toBe(false);
  });
});

test('it stops after so many moves, for all questions together', () => {
  const start = position('6k1/4rppp/8/8/8/8/3R4/K2R4 w - - 0 1');
  const search = new MateSearch(100);
  expect(search.canMate(start, 2)).toBe(true);
  expect(search.hasGivenUp).toBe(false);
  for (let i = 0; i < 10; i++) search.canMate(start, 2);
  expect(search.hasGivenUp).toBe(true);
  expect(search.canMate(start, 2)).toBe(false);
});
