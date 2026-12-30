import { expect, test, type Locator, type Page } from '@playwright/test';
import { INITIAL_FEN, makeBoardFen } from 'chessops/fen';
import type { WrittenFinding } from '../src/why/cases.test-support';
import { play as playLine } from '../src/why/play.test-support';
import type { ScreenBoard } from './support/board';
import { replaceEngine } from './support/engine';
import { beginGame, findingsFor, goodMoves, sensible } from './support/game';
import { stopAfterWrongMove } from './support/puzzle';
import { skipRest } from './support/review';
import { says } from './support/why';

// A blunder makes a mate possible. Wherever the board shows the opponent’s reply, the app says how.

// This is where a sentence has the least room.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const DAY = 24 * 60 * 60_000;

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** White opens the way to their king, and then moves the pawn that still protects g3. */
const before = 'f2f3 e7e5';
const blunder = `${before} h2h3`;
const reply = `${blunder} d8h4`;
/** What the real engine finds before and after that. */
const found: Record<string, WrittenFinding> = {
  [before]: { cp: -65, moves: 'e2e3 d7d5 d2d4 b8c6' },
  [blunder]: { mate: 2, moves: 'd8h4 g2g3 h4g3' },
};

const heldOff = {
  en: 'Before, your pawn held off the mate.',
  de: 'Dein Bauer hielt vorher das Matt auf.',
};

/** The pieces after these moves. */
const after = (moves: string) => makeBoardFen(playLine(INITIAL_FEN, moves).last().position.board);

/** After the blunder comes the reply, with the sentence next to it, and nothing drawn on the board. */
async function saysHow(page: Page, board: ScreenBoard, sentence: Locator): Promise<void> {
  // The clock only goes on step by step, so that nothing is over before it is seen.
  await stopAfterWrongMove(page);
  await board.watchUntil((seen) => seen.at(-1) === after(reply));
  await says(page, sentence, heldOff);
  expect(await board.drawingsAtStop('red')).toEqual([]);
  await page.clock.resume();
}

test('next to the reply it says what the mate comes from, at a halt and whenever it comes again', async ({
  page,
}) => {
  const game = `${before} e2e3 d7d5`;
  await page.clock.install();
  await replaceEngine(page, goodMoves([game], found), ...findingsFor(game, 'black'));
  const { board, play } = await beginGame(page, sensible, 'white', { halts: true });
  await play(before);
  await board.play('h2h3');
  await saysHow(page, board, page.locator('.why'));
  await button(page, 'Show solution').click();
  await button(page, 'Play on with it').click();
  await board.shows(after(game));
  await button(page, 'Resign').click();
  await button(page, 'Yes, resign').click();

  await page.getByRole('link', { name: 'Review' }).click();
  await skipRest(page);
  await expect(page.locator('.blunders').getByRole('button')).toHaveCount(1);
  await page.locator('.blunders').getByRole('button').click();
  await saysHow(page, board, page.locator('.blunders p'));

  await page.clock.fastForward(3 * DAY);
  await page.goto('./#practice/mistakes');
  await board.shows(after(before));
  await board.play('h2h3');
  await saysHow(page, board, page.locator('p[aria-live]'));
});
