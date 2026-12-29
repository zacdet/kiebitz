import { expect, test, type Page } from '@playwright/test';
import { INITIAL_FEN, makeBoardFen } from 'chessops/fen';
import type { WrittenFinding } from '../src/why/cases.test-support';
import { play as playLine } from '../src/why/play.test-support';
import { replaceEngine } from './support/engine';
import { beginGame, findingsFor, goodMoves, sensible } from './support/game';

// Most of this is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const DAY = 24 * 60 * 60_000;

const status = (page: Page) => page.getByRole('status');
const button = (page: Page, name: string) => page.getByRole('button', { name });
const title = (page: Page) => page.getByRole('heading', { level: 2 });
const repeat = (page: Page) => page.getByRole('link', { name: 'Repeat' });

/** The pieces after these moves. */
const after = (moves: string) => makeBoardFen(playLine(INITIAL_FEN, moves).last().position.board);

/** This is where the player makes their blunder, with the knight to g5. */
const before = 'e2e4 e7e5 g1f3 b8c6';

/** What the real engine finds there, and after some of the moves. */
const found: Record<string, WrittenFinding> = {
  [before]: { cp: 23, moves: 'd2d4 e5d4 f3d4 g8f6 d4c6 b7c6' },
  [`${before} f3g5`]: { cp: 593, moves: 'd8g5 b1c3 g5d8 c3d5 d7d6 f1c4 g8f6 d5f6' },
  [`${before} f3e5`]: { cp: 351, moves: 'c6e5 b1c3 e5g6 h2h4 h7h5 d2d4 c7c6 f1e2' },
  [`${before} f1b5`]: { cp: -25, moves: 'a7a6 b5a4 g8f6 d2d3' },
};

/** After this time in milliseconds, the player opens the list of what they can practise. */
async function later(page: Page, time: number): Promise<void> {
  await page.goto('./#start');
  await page.clock.fastForward(time);
  await page.goto('./#practice');
}

for (const { way, halts, moves } of [
  { way: 'played normally', halts: false, moves: `${before} f3g5 d8g5 d2d4 g5g6` },
  // Here the player finds something better at once.
  { way: 'that stopped there', halts: true, moves: `${before} f1b5 a7a6` },
]) {
  test(`a blunder from a game ${way} comes again after three days, until it is solved`, async ({
    page,
  }) => {
    await page.clock.install();
    await replaceEngine(page, goodMoves([moves], found), ...findingsFor(moves, 'black'));
    const { board, play } = await beginGame(page, sensible, 'white', { halts });
    if (halts) {
      await play(before);
      await board.play('f3g5');
      await board.watchUntil(async () => /Find a better move/.test(await status(page).innerText()));
      await board.play('f1b5');
      await board.shows(after(moves));
    } else {
      await play(moves);
    }

    // From now on, nobody plays against the engine any more.
    await replaceEngine(page, goodMoves([], found));
    await page.goto('./#practice');
    await page.reload();
    const nothingDue = page.getByText(
      'Mistakes from rounds and games come again after three days.',
    );
    await expect(nothingDue).toBeVisible();
    await expect(repeat(page)).toBeHidden();

    await later(page, 3 * DAY);
    await expect(page.getByText('Due: 1')).toBeVisible();
    await repeat(page).click();
    await expect(page.getByRole('banner')).toContainText('1 of 1');
    const origin = `From your game against opponent ${sensible}, 3 days ago`;
    await expect(page.getByText(origin)).toBeVisible();
    await expect(status(page)).toHaveText('Find a better move');
    await board.shows(after(before));
    await board.play('f3e5');
    await expect(status(page)).toHaveText('Not solved');
    await button(page, 'Outcome').click();
    await expect(title(page)).toHaveText('0 of 1 solved');
    await page.reload();
    await expect(title(page)).toHaveText('0 of 1 solved');
    await expect(nothingDue).toBeVisible();

    await later(page, 3 * DAY);
    await expect(page.getByText('Due: 1')).toBeVisible();
    await repeat(page).click();
    await board.shows(after(before));
    // It is not the best move, but nearly as good.
    await board.play('f1b5');
    await expect(status(page)).toHaveText('Solved');
    // Then the board shows the best one.
    await board.watchUntil((seen) => seen.includes(after(`${before} d2d4`)));
    await expect(status(page)).toHaveText('Solved');
    await button(page, 'Outcome').click();
    await expect(title(page)).toHaveText('1 of 1 solved');

    await later(page, 3 * DAY);
    await expect(nothingDue).toBeVisible();
    await expect(repeat(page)).toBeHidden();
  });
}
