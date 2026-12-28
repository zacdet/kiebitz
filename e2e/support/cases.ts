import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { makeBoardFen } from 'chessops/fen';
import type { Line } from '../../src/board/line';
import { written } from '../../src/board/marks.test-support';
import texts from '../../src/i18n/en/aftermath';
import exercise from '../../src/i18n/en/exercise';
import reasons from '../../src/i18n/en/why';
import {
  gameUpTo,
  readFinding,
  saidAbout,
  saidAtReply,
  type Case,
} from '../../src/why/cases.test-support';
import { play } from '../../src/why/play.test-support';
import { sentence } from '../../src/why/sentence';
import { ScreenBoard } from './board';
import { replaceEngine, watchEngine } from './engine';
import { inOrder, servePacks } from './packs';
import { reveal, stopAfterWrongMove } from './puzzle';

/**
 * Wrong moves of which it is known what follows them. With the real engine, a browser takes about
 * six seconds for each. So it only plays the first ones, which have everything that the app says.
 * The others are there for the rules, and `pnpm test` looks at all of them.
 */
export const cases = (JSON.parse(readFileSync('src/why/cases.json', 'utf8')) as Case[]).slice(
  0,
  46,
);

/**
 * Opens the page for puzzles with only this one, and plays it up to where the player goes wrong. In
 * place of the engine, something else finds the same as the engine did.
 */
export async function openCase(page: Page, example: Case): Promise<ScreenBoard> {
  await servePacks(page, () => inOrder([example.puzzle]));
  await page.clock.install();
  await page.goto('./#puzzle');
  const found = [example.after, example.deeper].map(({ moves, ...score }) => {
    const [[kind, value]] = Object.entries(score) as [[string, number]];
    return `score ${kind} ${value} nodes 1 pv ${moves}`;
  });
  await replaceEngine(page, ...found);
  return playUpTo(page, example);
}

/** Plays the puzzle on the board up to where the player goes wrong. */
async function playUpTo(page: Page, example: Case): Promise<ScreenBoard> {
  const { puzzle, ply } = example;
  const board = new ScreenBoard(page);
  board.bottom = gameUpTo(example).back().position.turn;
  const solution = play(puzzle.fen, puzzle.moves);
  for (const [i, move] of puzzle.moves.split(' ').slice(0, ply).entries()) {
    // The opponent begins.
    if (i % 2 === 1) await board.play(move);
    else await page.clock.runFor(1000);
    await board.shows(positions(solution)[i + 1]!);
  }
  return board;
}

/**
 * Plays the wrong move with the puzzle on the board, and checks what the board shows and what the
 * app says from then on. The clock of the page stands still in the end. Returns how many moves the
 * board has shown after the wrong one.
 */
export async function showsWhatFollows(page: Page, example: Case): Promise<number> {
  const { puzzle, ply, wrong, cost } = example;
  const status = page.getByRole('status');
  const board = await playUpTo(page, example);
  const failed = gameUpTo(example);
  const solution = play(puzzle.fen, puzzle.moves);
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
  const lost = saidAtReply(example);
  if (lost) await expect(page.getByText(sentence(lost, reasons), { exact: true })).toBeVisible();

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
  if (said) await expect(page.getByText(sentence(said, reasons), { exact: true })).toBeVisible();
  // Next to the better move, it would sound as if that one were to blame.
  if (lost) await expect(page.getByText(sentence(lost, reasons), { exact: true })).toBeHidden();
  const better = puzzle.moves.split(' ')[ply]!.slice(0, 4);
  const marks = typeof said === 'object' ? written(said.marks) : [];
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
