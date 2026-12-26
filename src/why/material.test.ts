import type { Color, SquareName } from 'chessops/types';
import { parseSquare } from 'chessops/util';
import { expect, test } from 'vitest';
import { exchange, kept } from './material';
import { position } from './play.test-support';

test.each<[string, string, SquareName, number]>([
  ['a rook without cover', '4k3/8/8/3r4/8/8/6B1/4K3 w - - 0 1', 'd5', 5],
  ['a rook with cover, for a bishop', '4k3/8/4p3/3r4/8/8/6B1/4K3 w - - 0 1', 'd5', 5 - 3],
  ['a knight with cover: better leave it', '4k3/8/4p3/3n4/8/8/3R4/4K3 w - - 0 1', 'd5', 0],
  ['the second rook helps', '3r2k1/8/8/3n4/8/8/3R4/3R2K1 w - - 0 1', 'd5', 3 - 5 + 5],
  ['the cover is pinned', '4k3/4n3/8/3r4/8/8/6B1/4RK2 w - - 0 1', 'd5', 5],
  ['the king must not take back', '8/8/3k4/3n4/8/8/3R4/3R2K1 w - - 0 1', 'd5', 3],
  ['a pawn takes and becomes a queen', '3r2k1/4P3/8/8/8/8/8/4K3 w - - 0 1', 'd8', 5 + 8],
  ['that queen is taken', 'r2r2k1/4P3/8/8/8/8/8/4K3 w - - 0 1', 'd8', 5 + 8 - 9],
  ['nothing there', '4k3/8/8/8/8/8/6B1/4K3 w - - 0 1', 'd5', 0],
  ['a piece of one’s own', '4k3/8/8/3R4/8/8/6B1/4K3 w - - 0 1', 'd5', 0],
])('what taking on a square wins: %s', (_, fen, square, won) => {
  expect(exchange(position(fen), parseSquare(square))).toBe(won);
});

test.each<[string, string, SquareName, Color, number]>([
  ['a pawn takes the rook', '4k3/8/4p3/3R4/8/8/8/4K3 b - - 0 1', 'd5', 'white', 0 - 1],
  ['better not take it', '4k3/8/8/1r1R4/8/1B6/8/4K3 b - - 0 1', 'd5', 'white', 5 + 3 - 5],
  ['what it can win there itself', '4k3/8/8/3r4/8/8/6B1/4K3 w - - 0 1', 'd5', 'white', 3 - 5],
])('what a side keeps, whatever happens on a square: %s', (_, fen, square, side, balance) => {
  expect(kept(position(fen), side, parseSquare(square))).toBe(balance);
});
