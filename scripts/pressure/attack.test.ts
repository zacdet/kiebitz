import { expect, test } from 'vitest';
import { position } from '../../src/why/play.test-support';
import { attackIn, attacksIn } from './attack';
import { readMoves } from './games';

/** Whoever has just moved is the side that is not to move here. */
const attack = (fen: string) => attackIn(position(fen));

test('counts every piece that reaches a square next to the king, once for each square', () => {
  // The queen on h5 reaches f7 and h7, and so does the knight on g5.
  expect(attack('6k1/5ppp/8/6NQ/8/8/8/6K1 b - - 0 1')).toEqual({
    squares: 4,
    pieces: 0,
    check: 0,
  });
});

test('does not count a king that comes near the other one', () => {
  expect(attack('6k1/8/6K1/8/8/8/8/8 b - - 0 1').squares).toBe(0);
});

test('counts the pieces that could be taken with a gain of two pawns or more', () => {
  // The knight on d5 attacks the queen on c7 and the rook on f6, which are both covered, but worth
  // more. It also attacks the pawn on b4, which nobody covers. But a pawn is not enough.
  expect(attack('2r3k1/2q3p1/5r2/3N4/1p6/8/8/6K1 b - - 0 1').pieces).toBe(2);
  // The knight on c6 is covered, so the bishop on b5 would only be exchanged for it. Nobody covers the
  // one on h4, which the other bishop attacks.
  expect(attack('6k1/3p4/2n5/1B6/7n/8/8/4B1K1 b - - 0 1').pieces).toBe(1);
});

test('counts a check, and what is attacked at the same time', () => {
  // The knight on e7 gives check and attacks the rook on c8.
  expect(attack('2r3k1/4N3/8/8/8/8/8/6K1 b - - 0 1')).toEqual({ squares: 0, pieces: 1, check: 1 });
});

test('does not count a covered piece only because it is check, and nobody could take back at once', () => {
  // One bishop gives check from b5, the other one attacks the knight on f6.
  const pieces = (row: string) => attack(`4k3/${row}/5n2/1B4B1/8/8/8/6K1 b - - 0 1`).pieces;
  expect(pieces('6p1')).toBe(0);
  expect(pieces('8')).toBe(1);
});

test('works for Black in the same way', () => {
  expect(attack('6k1/8/8/8/6nq/8/5PPP/6K1 w - - 0 1')).toEqual({ squares: 4, pieces: 0, check: 0 });
});

test('says how hard every move of a game attacks', () => {
  // The queen reaches f7, then the bishop does as well. At the end the queen stands there and reaches
  // three squares next to the king, the bishop still covers f7, and it is a check.
  const game = readMoves('1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#');
  expect(attacksIn(game)).toEqual([undefined, 0, 0, 1, 0, 2, 3, 10]);
});
