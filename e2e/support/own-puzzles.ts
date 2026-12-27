import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { Chess } from 'chessops/chess';
import { makeBoardFen, parseFen } from 'chessops/fen';
import { parseUci } from 'chessops/util';
import type { Pack } from '../../src/exercise/puzzle';
import { ScreenBoard } from './board';

const folder = join(import.meta.dirname, '../../content/puzzles');

/** The puzzles that may come first when somebody just wants to solve some. That one is easy. */
const puzzles = readdirSync(folder)
  .filter((file) => file.endsWith('.json'))
  .flatMap((file) => (JSON.parse(readFileSync(join(folder, file), 'utf8')) as Pack).puzzles)
  .filter(({ rating }) => rating < 900);

const promotions: Record<string, string> = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' };

/** All positions of a puzzle after each of its moves. */
function positionsOf({ fen, moves }: (typeof puzzles)[number]): string[] {
  const position = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
  return moves.split(' ').map((move) => {
    position.play(parseUci(move)!);
    return makeBoardFen(position.board);
  });
}

/** Solves the first of the app's own puzzles on the page for them, whichever it is. */
export async function solveOwnPuzzle(page: Page): Promise<void> {
  const status = page.getByRole('status');
  const board = new ScreenBoard(page);
  await expect(status).toHaveText(/^Find the best move for (White|Black)$/);
  board.bottom = (await status.textContent())!.endsWith('White') ? 'white' : 'black';

  const known = new Map(puzzles.map((puzzle) => [positionsOf(puzzle)[0]!, puzzle]));
  const puzzle = known.get(await board.showsOneOf([...known.keys()]))!;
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
