import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { makeBoardFen } from 'chessops/fen';
import type { Line } from '../../src/board/line';
import { written } from '../../src/board/marks.test-support';
import texts from '../../src/i18n/en/aftermath';
import exercise from '../../src/i18n/en/exercise';
import reasons from '../../src/i18n/en/why';
import { gameUpTo, readFinding, saidAbout, type Case } from '../../src/why/cases.test-support';
import { play } from '../../src/why/play.test-support';
import { isMissed } from '../../src/why/reason';
import { sentence } from '../../src/why/sentence';
import { ScreenBoard } from './board';
import { watchEngine } from './engine';
import { reveal, stopAfterWrongMove } from './puzzle';

/** Wrong moves of which it is known what follows them. */
export const cases: Case[] = JSON.parse(readFileSync('src/why/cases.json', 'utf8'));

/**
 * Plays the wrong move with the puzzle on the board, and checks what the board shows and what the
 * app says from then on. The clock of the page stands still in the end. Returns how many moves the
 * board has shown after the wrong one.
 */
export async function showsWhatFollows(page: Page, example: Case): Promise<number> {
  const { puzzle, ply, wrong, cost } = example;
  const status = page.getByRole('status');
  const board = new ScreenBoard(page);
  const failed = gameUpTo(example);
  const solution = play(puzzle.fen, puzzle.moves);
  board.bottom = failed.back().position.turn;
  for (const [i, move] of puzzle.moves.split(' ').slice(0, ply).entries()) {
    // The opponent begins.
    if (i % 2 === 1) await board.play(move);
    else await page.clock.runFor(1000);
    await board.shows(positions(solution)[i + 1]!);
  }
  const isLooking = await watchEngine(page);
  await board.play(wrong);
  await expect(status).toHaveText('Not solved');

  // From now on the clock stands still, so that slow computers find the same as fast ones.
  await stopAfterWrongMove(page);
  const slowly = { timeout: 60_000 };
  await expect(page.getByText(texts.reply)).toBeVisible(slowly);
  await expect(status).toHaveText('Not solved');
  await page.clock.runFor(1200);
  await expect(status).not.toHaveText('Not solved', slowly);
  if (cost) await expect(status).toHaveText(texts[cost]);
  // Whether the reason is certain, it only knows once the engine has looked a second time.
  await expect.poll(isLooking, slowly).toBe(false);

  const before = positions(solution)[ply]!;
  // What follows may pass through that position as well.
  const isBack = async () => (await status.textContent()) === exercise.findBetter;
  const seen = await board.watchUntil(async (seen) => seen.at(-1) === before && (await isBack()));
  // First come the moves that the engine has found, the reply at least, and then the way back.
  const found = positions(failed.followedBy(readFinding(example.after).moves).last());
  const shown = Math.max(1, seen.length - 1);
  expect(seen).toEqual([...found.slice(failed.ply + 1).slice(0, shown), before]);

  // There the solution begins as soon as the player asks for it, with the better move and the reason.
  // Drawings wait for the next frame, and there is none as long as the clock stands still.
  const drawings = async () => (await Promise.all([board.drawings(), page.clock.runFor(100)]))[0];
  expect(await drawings()).toEqual([]);
  await reveal(page);
  await expect(status).toHaveText(/^Solution: /);
  const said = saidAbout(example);
  await expect(page.getByText(sentence(said, reasons), { exact: true })).toBeVisible();
  const better = puzzle.moves.split(' ')[ply]!.slice(0, 4);
  const marks = isMissed(said) ? written(said.marks) : [];
  expect(await drawings()).toEqual([better, ...marks].sort());
  const last = positions(solution).at(-1)!;
  const solved = await board.watchUntil((seen) => seen.at(-1) === last);
  expect(solved).toEqual(positions(solution).slice(ply));
  return shown;
}

/** The positions of a line, from its first one to that on the board. */
const positions = (line: Line): string[] => [
  ...(line === line.first() ? [] : positions(line.back())),
  makeBoardFen(line.position.board),
];
