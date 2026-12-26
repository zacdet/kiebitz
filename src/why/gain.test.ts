import type { Color } from 'chessops/types';
import { expect, test } from 'vitest';
import { Line } from '../board/line';
import { gain } from './gain';
import { play, position } from './play.test-support';

/** Puzzles from Lichess, with what one sees when playing them through by hand. */
test.each<[string, string, string, Color, string]>([
  ['mate', '7r/1pRk1pb1/pP1P4/P2Pp1p1/4P1q1/4Q3/6Br/R5K1 b - - 2 32', 'd7d6 e3c5', 'white', 'mate'],
  [
    'the queen for a rook',
    '5rk1/1p3ppp/pq3b2/8/8/1P1Q1N2/P4PPP/3R2K1 w - - 2 27',
    'd3d6 f8d8 d6d8 f6d8',
    'black',
    'material',
  ],
  [
    'the bishop on the last square has cover, so it costs the rook',
    '4rnk1/1p3pp1/p1qr1p2/7p/8/P1P1B2P/1PQ2PP1/R3R1K1 w - - 2 23',
    'e3d4 e8e1 a1e1 d6d4',
    'black',
    'advantage',
  ],
  [
    'only the rook that the opponent has just taken',
    '2rr1k2/2R2ppp/p1pP4/1p6/8/5P2/P4PKP/3R4 w - - 4 27',
    'c7c8 d8c8 d6d7 c8d8',
    'black',
    'advantage',
  ],
  [
    'only a pawn',
    '8/8/2k3p1/p1p1P2p/2K2P1P/P7/8/8 w - - 0 42',
    'e5e6 c6d6 e6e7 d6e7',
    'black',
    'advantage',
  ],
  [
    'a queen',
    '8/8/4P3/p2k4/1p1pn3/1P3KB1/P7/8 b - - 0 45',
    'e4g3 e6e7 g3e4 e7e8q',
    'white',
    'newQueen',
  ],
  [
    'a queen, but the opponent gets one too',
    '8/8/4pp2/pk4p1/6P1/1PPK4/6P1/8 w - - 0 34',
    'c3c4 b5b4 d3d4 b4b3 c4c5 a5a4 c5c6 a4a3 c6c7 a3a2 c7c8q a2a1q',
    'black',
    'newQueen',
  ],
  [
    'a queen that has moved on',
    'R7/P4pkp/1r4p1/2b1p3/8/5P1P/5PK1/8 b - - 0 33',
    'b6b7 a8g8 g7g8 a7a8q g8g7 a8b7',
    'white',
    'newQueen',
  ],
  [
    'the new queen is taken at once, but a rook falls for it',
    '8/1NP1k3/4p3/1r3pp1/8/7P/3K1PP1/8 b - - 0 33',
    'e7d7 c7c8q d7c8 b7d6 c8c7 d6b5',
    'white',
    'material',
  ],
])('what a solution brings: %s', (_, fen, moves, side, expected) => {
  expect(gain(play(fen, moves).first(), side)).toBe(expected);
});

test.each<[string, string, string, string]>([
  ['a rook instead of a queen', '8/2P1k3/8/8/8/8/4K3/8 w - - 0 1', 'c7c8r', 'material'],
  [
    'the new queen can be taken, for a rook',
    'r5k1/4P3/8/8/8/8/8/4R1K1 w - - 0 1',
    'e7e8q',
    'material',
  ],
  ['the new queen can be taken', 'r5k1/4P3/8/8/8/8/8/6K1 w - - 0 1', 'e7e8q', 'advantage'],
])('the player can also begin: %s', (_, fen, moves, expected) => {
  expect(gain(play(fen, moves).first(), 'white')).toBe(expected);
});

test('the rest of a solution counts from the opponent’s last move on', () => {
  // https://lichess.org/training/0000D: the opponent takes a rook, the player takes the queen.
  const winsQueen = play(
    '5rk1/1p3ppp/pq3b2/8/8/1P1Q1N2/P4PPP/3R2K1 w - - 2 27',
    'd3d6 f8d8 d6d8 f6d8',
  );
  expect(gain(winsQueen.back(), 'black')).toBe('material');

  // https://lichess.org/training/gayoX: both sides take a rook, then nothing more.
  const trade = play('2rr1k2/2R2ppp/p1pP4/1p6/8/5P2/P4PKP/3R4 w - - 4 27', 'c7c8 d8c8 d6d7 c8d8');
  expect(gain(trade.first().forward(), 'black')).toBe('advantage');
  expect(gain(trade, 'black'), 'nothing comes after the last move').toBe('advantage');
  expect(gain(Line.from(position('8/8/4k3/8/8/3QK3/8/8 b - - 0 1')), 'white')).toBe('advantage');
});

test('what one side gets is no gain for the other', () => {
  const mate = play('7r/1pRk1pb1/pP1P4/P2Pp1p1/4P1q1/4Q3/6Br/R5K1 b - - 2 32', 'd7d6 e3c5');
  expect(gain(mate.first(), 'black')).not.toBe('mate');
  const queen = play('8/8/4P3/p2k4/1p1pn3/1P3KB1/P7/8 b - - 0 45', 'e4g3 e6e7 g3e4 e7e8q');
  expect(gain(queen.first(), 'black')).not.toBe('newQueen');
});
