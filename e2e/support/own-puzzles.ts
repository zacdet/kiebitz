import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { Chess } from 'chessops/chess';
import { makeBoardFen, parseFen } from 'chessops/fen';
import { makeSquare, parseUci } from 'chessops/util';
import type { Pack } from '../../src/exercise/puzzle';
import { choices } from '../../src/why/steps';
import { ScreenBoard } from './board';

type Puzzle = Pack['puzzles'][number];

const puzzles = ['puzzles', 'strategy'].flatMap((name): Puzzle[] => {
  const folder = join(import.meta.dirname, '../../content', name);
  const files = readdirSync(folder).filter((file) => file.endsWith('.json'));
  return files.flatMap((file) => JSON.parse(readFileSync(join(folder, file), 'utf8')).puzzles);
});

/** The buttons that ask what a pawn becomes, by the letter at the end of the move. */
const promotions: Record<string, string> = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' };

const startOf = ({ fen }: Puzzle) => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();

/** Whether the player makes this move. Both sides move in turn, and the player moves last. */
const isPlayers = (moves: string[], i: number) => (moves.length - i) % 2 === 1;

/** The app's own puzzles by the side of the player and by the position at their first turn. */
export const ownPuzzles = { white: new Map<string, Puzzle>(), black: new Map<string, Puzzle>() };
for (const puzzle of puzzles) {
  const position = startOf(puzzle);
  const moves = puzzle.moves.split(' ');
  if (!isPlayers(moves, 0)) position.play(parseUci(moves[0]!)!);
  ownPuzzles[position.turn].set(makeBoardFen(position.board), puzzle);
}

/** Solves the puzzle on the board, whichever of the app's own it is. */
export async function solveOwnPuzzle(page: Page): Promise<void> {
  const status = page.getByRole('status');
  const board = new ScreenBoard(page);
  await expect(status).toHaveText(/^Find the best move for (White|Black)$/);
  board.bottom = (await status.textContent())!.endsWith('White') ? 'white' : 'black';

  const known = ownPuzzles[board.bottom];
  const puzzle = known.get(await board.showsOneOf(known))!;
  await playSolution(puzzle, {
    sees: (position) => board.shows(position),
    async move(from, to, piece) {
      await board.drag(from, to);
      if (piece) await page.getByRole('button', { name: piece }).click();
    },
  });
  // The word “Solved” is only there for a second.
  await expect(status).toHaveClass(/\bright\b/);
}

/** Whoever solves a puzzle, in a browser or in the Mac app. */
export interface Player {
  /** Waits until the board shows this position. */
  sees(position: string): Promise<void>;
  /** If a pawn becomes another piece, the app asks which one. */
  move(from: string, to: string, piece?: string): Promise<void>;
}

/**
 * Plays the player's moves. The board waits for the player only before each of them. Every other
 * position is gone after a moment, and a busy computer could miss it.
 */
export async function playSolution(puzzle: Puzzle, player: Player): Promise<void> {
  const position = startOf(puzzle);
  const moves = puzzle.moves.split(' ');
  for (const [i, move] of moves.entries()) {
    if (isPlayers(moves, i)) {
      await player.sees(makeBoardFen(position.board));
      await player.move(move.slice(0, 2), move.slice(2, 4), promotions[move[4] ?? '']);
    }
    position.play(parseUci(move)!);
  }
}

/** Plays another move right away, one after which the game goes on. Every puzzle has one. */
export async function playWrongMove(puzzle: Puzzle, player: Player): Promise<void> {
  const position = startOf(puzzle);
  const moves = puzzle.moves.split(' ');
  if (!isPlayers(moves, 0)) position.play(parseUci(moves.shift()!)!);
  const wrong = choices(position)
    .filter(({ castles, promotion, after }) => !castles && !promotion && !after.isEnd())
    .map(({ from, to }) => [makeSquare(from), makeSquare(to)] as const)
    .find((squares) => squares.join('') !== moves[0]!.slice(0, 4))!;
  await player.sees(makeBoardFen(position.board));
  await player.move(...wrong);
}
