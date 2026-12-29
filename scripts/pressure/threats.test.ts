import { expect, test } from 'vitest';
import { readMoves } from './games';
import { threatsIn, withoutTrades } from './threats';

/** In whole points, for every half-move of this game. Both sides are equal at 0 hundredths of a pawn. */
const threats = (moves: string, played: string, again: string) =>
  threatsIn(readMoves(moves), { played, again }).map((gain) => gain && Math.round(gain));

test('says what whoever has just moved would win with another move, in winning chances', () => {
  // At 300 hundredths of a pawn, the winning chances are 75 of 100, and at -300 they are 25.
  expect(threats('1. e4 e5 2. Nf3', '0 0 0', '300 -300 0')).toEqual([undefined, 25, 25, 0]);
});

test('takes off what they have already', () => {
  expect(threats('1. e4 e5', '300 300', '1000 0')).toEqual([undefined, 22, 25]);
});

test('counts ten pawns and a mate as the most that anybody can have', () => {
  expect(threats('1. e4 e5', '1000 #-5', '#1 -2000')).toEqual([undefined, 0, 0]);
});

test('never counts it against a side that it would rather not move again', () => {
  expect(threats('1. e4 e5', '300 -300', '0 0')).toEqual([undefined, 0, 0]);
});

test('says nothing about a check or a mate, because nobody can move again after that', () => {
  const [, , , , , , , mate] = threats(
    '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#',
    '0 0 0 0 0 0 ?',
    '0 0 0 0 0 0 ?',
  );
  expect(mate).toBeUndefined();
  expect(threats('1. e4 d5 2. Bb5+', '0 0 0', '0 0 ?')[3]).toBeUndefined();
});

test('says nothing where the engine has found nothing', () => {
  expect(threats('1. e4 e5', '0 0', '? 0')).toEqual([undefined, undefined, 0]);
});

test('can leave out every move whose piece is taken back at once', () => {
  // Black takes back on d5 and on c6.
  const game = readMoves('1. e4 d5 2. exd5 Qxd5 3. Nf3 Nc6 4. Bb5 a6 5. Bxc6+ bxc6 6. O-O');
  const strengths = [undefined, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  expect(withoutTrades(game, strengths)).toEqual([
    undefined,
    1,
    2,
    undefined,
    4,
    5,
    6,
    7,
    8,
    undefined,
    10,
    11,
  ]);
  // Here the queen takes back the pawn that has taken in passing.
  const passing = readMoves('1. e4 a6 2. e5 d5 3. exd6 Qxd6 4. d4');
  expect(withoutTrades(passing, [undefined, 1, 2, 3, 4, 5, 6, 7])).toEqual([
    undefined,
    1,
    2,
    3,
    4,
    undefined,
    6,
    7,
  ]);
});
