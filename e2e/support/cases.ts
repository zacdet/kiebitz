import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { makeBoardFen } from 'chessops/fen';
import type { Line } from '../../src/board/line';
import { areaByThemes } from '../../src/exercise/puzzle';
import texts from '../../src/i18n/en/reply';
import { readFinding, wrongMove, type Case } from '../../src/why/cases.test-support';
import { play } from '../../src/why/play.test-support';
import { replyTo } from '../../src/why/reply';
import { ScreenBoard } from './board';
import type { TestPuzzle } from './packs';

/** Wrong moves of which it is known what follows them. */
export const cases: Case[] = JSON.parse(readFileSync('src/why/cases.json', 'utf8'));

/** The puzzles of these cases, rated so that the app shows them in this order. */
export const puzzlesOf = (some: Case[]) =>
  some.map(({ puzzle }, i): TestPuzzle => ({
    ...puzzle,
    area: areaByThemes(puzzle.themes.split(' ')),
    rating: 700 + 200 * i,
  }));

/**
 * Plays the wrong move with the puzzle on the board, and checks what the board shows and what the
 * app says from then on. The clock of the page stands still in the end.
 */
export async function showsWhatFollows(page: Page, example: Case): Promise<void> {
  const { puzzle, ply, wrong, cost } = example;
  const status = page.getByRole('status');
  const board = new ScreenBoard(page);
  const failed = wrongMove(example);
  const { line: reply } = replyTo(failed, readFinding(example.reply), readFinding(example.start));
  const solution = play(puzzle.fen, puzzle.moves);
  board.bottom = failed.back().position.turn;
  for (const [i, move] of puzzle.moves.split(' ').slice(0, ply).entries()) {
    // The opponent begins.
    if (i % 2 === 1) await board.play(move);
    else await page.clock.runFor(1000);
    await board.shows(positions(solution)[i + 1]!);
  }
  await board.play(wrong);
  await expect(status).toHaveText('Not solved');

  // From now on the clock stands still, so that slow computers find the same as fast ones.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  const slowly = { timeout: 60_000 };
  await expect(page.getByText(texts.reply)).toBeVisible(slowly);
  await expect(status).toHaveText('Not solved');
  await page.clock.runFor(1200);
  await expect(status).toHaveText(texts[cost], slowly);

  const isSolution = async () => /^Solution: /.test((await status.textContent())!);
  const before = positions(solution)[ply]!;
  const replied = positions(reply.last()).slice(failed.ply + 1);
  expect(await board.watchUntil(isSolution)).toEqual([...replied, before]);
  // The solution begins there, or at an earlier point that shows why it works.
  const last = positions(solution).at(-1)!;
  const solved = await board.watchUntil((seen) => seen.at(-1) === last);
  expect(solved).toEqual(positions(solution).slice(-solved.length));
  expect(solved).toContain(before);
}

/** The positions of a line, from its first one to that on the board. */
const positions = (line: Line): string[] => [
  ...(line === line.first() ? [] : positions(line.back())),
  makeBoardFen(line.position.board),
];
