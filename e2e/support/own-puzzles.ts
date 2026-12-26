import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { Chess } from 'chessops/chess';
import { makeBoardFen, parseFen } from 'chessops/fen';
import { parseUci } from 'chessops/util';
import type { Pack } from '../../src/exercise/puzzle';
import { ScreenBoard } from './board';

const pack = join(import.meta.dirname, '../../content/puzzles/lichess.json');
const { puzzles } = JSON.parse(readFileSync(pack, 'utf8')) as Pack;

/** The buttons that ask what a pawn becomes, by the letter at the end of the move. */
export const promotions: Record<string, string> = {
  q: 'Queen',
  r: 'Rook',
  b: 'Bishop',
  n: 'Knight',
};

/** All positions of a puzzle after each of its moves. */
export function positionsOf({ fen, moves }: (typeof puzzles)[number]): string[] {
  const position = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
  return moves.split(' ').map((move) => {
    position.play(parseUci(move)!);
    return makeBoardFen(position.board);
  });
}

/** The app's own puzzles by the position in which the player's turn begins. */
export const ownPuzzles = new Map(puzzles.map((puzzle) => [positionsOf(puzzle)[0]!, puzzle]));

/** Solves the puzzle on the board, whichever of the app's own it is. */
export async function solveOwnPuzzle(page: Page): Promise<void> {
  const status = page.getByRole('status');
  const board = new ScreenBoard(page);
  await expect(status).toHaveText(/^Find the best move for (White|Black)$/);
  board.bottom = (await status.textContent())!.endsWith('White') ? 'white' : 'black';

  const puzzle = ownPuzzles.get(await board.showsOneOf([...ownPuzzles.keys()]))!;
  const positions = positionsOf(puzzle);
  // The first move is the opponent's, and then both sides move in turn.
  for (const [i, move] of puzzle.moves.split(' ').entries()) {
    if (i % 2 === 1) {
      await board.drag(move.slice(0, 2), move.slice(2, 4));
      const piece = promotions[move[4] ?? ''];
      if (piece) await page.getByRole('button', { name: piece }).click();
    }
    await board.shows(positions[i]!);
  }
  await expect(status).toHaveText('Solved');
}
