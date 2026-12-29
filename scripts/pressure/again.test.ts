import { makeFen } from 'chessops/fen';
import { expect, test } from 'vitest';
import { movedAgain } from './again';
import { readMoves } from './games';

test('the same side can move again, and nobody can take a pawn in passing then', () => {
  const { position } = readMoves('1. e4 a6 2. e5 d5').last();
  const fen = (turn: string) => `rnbqkbnr/1pp1pppp/p7/3pP3/8/8/PPPP1PPP/RNBQKBNR ${turn} 0 3`;
  expect(makeFen(position.toSetup())).toBe(fen('w KQkq d6'));
  expect(makeFen(movedAgain(position).toSetup())).toBe(fen('b KQkq -'));
});
