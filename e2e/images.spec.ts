import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { INITIAL_FEN, makeBoardFen } from 'chessops/fen';
import { play as playLine } from '../src/why/play.test-support';
import { best } from './support/analysis';
import { ScreenBoard } from './support/board';
import { replaceEngine } from './support/engine';
import { beginGame, findingsFor, goodMoves, sensible } from './support/game';
import { openHome } from './support/home';
import { servePacks, type TestPuzzle } from './support/packs';
import { progressAfter } from './support/profile';
import { lastingStorage } from './support/progress';
import { reveal } from './support/puzzle';
import { openGame, reviewedGame } from './support/review';
import { tab } from './support/tabs';

/** All pictures together may take this many bytes, because the repository keeps them for good. */
const LIMIT = 500_000;

// On the README there are three of them side by side, in two rows.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, locale: 'en-US' });

/** Made up for this. Black's queen steps onto a square where a knight can fork it. */
const fork: TestPuzzle = {
  id: 'fork',
  fen: 'r4rk1/1b1q1ppp/p2p4/np1Np3/4P3/1B5P/PPP2PP1/R2QR1K1 b - - 0 1',
  moves: 'd7c6 d5e7 g8h8 e7c6',
  rating: 1200,
  deviation: 80,
  themes: 'advantage fork middlegame short',
  area: 'tactics',
};

/** White brings the queen out early, and then does not see that a knight attacks it. */
const beforeBlunder = 'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6';
/** What the real engine finds before this blunder and after it. */
const found = {
  [beforeBlunder]: { mate: 1, moves: 'h5f7' },
  [`${beforeBlunder} d2d3`]: { cp: 835, moves: 'f6h5 g1f3 h7h6 c4d5 d8e7 d5c6' },
};

/** An opening in which both sides still have everything to play for. */
const italian = '#analysis/r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/2P2N2/PP1P1PPP/RNBQK2R_b_KQkq_-_0_4';

// One after the other, so that the last one sees all pictures.
test.describe.configure({ mode: 'default' });
mkdirSync('docs/images', { recursive: true });

test('takes the pictures of practice for the README', async ({ page }) => {
  // It waits for the engine.
  test.slow();
  // Without a reminder
  await lastingStorage(page, true);
  const strengths = { tactics: 1560, calculation: 1490, endgame: 1360, strategy: 1470 };
  // After every third round, there would be a game.
  await openHome(page, progressAfter(15, strengths, 502));
  await expect(page.getByText('Endgame is probably your weakest area.')).toBeVisible();
  await photograph(page, 'next');

  await tab(page, 'Profile').click();
  await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible();
  await photograph(page, 'profile');

  await servePacks(page, () => [fork]);
  await page.clock.install();
  await page.goto('./#puzzle');
  const board = new ScreenBoard(page);
  await board.shows('r4rk1/1b3ppp/p1qp4/np1Np3/4P3/1B5P/PPP2PP1/R2QR1K1');
  // It gives check as well, but only loses the knight.
  await board.drag('d5', 'f6');
  // The whole sentence, because the one next to the better move begins just like it.
  const reason = page.getByText('Fork: Your knight attacks the king and the queen.');
  await expect(page.getByRole('status')).toHaveText('Find a better move', { timeout: 30_000 });
  await reveal(page);
  await expect(reason).toBeVisible({ timeout: 30_000 });
  // Otherwise the solution goes on.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  await expect(reason).toBeVisible();
  await photograph(page, 'reason');
});

test('takes the picture of a stop at a blunder', async ({ page }) => {
  await page.clock.install();
  const game = `${beforeBlunder} h5f7`;
  await replaceEngine(page, goodMoves([game], found), ...findingsFor(game, 'black'));
  const { board, play } = await beginGame(page, sensible, 'white', { halts: true });
  await play(beforeBlunder);
  await board.play('d2d3');
  await expect(page.getByRole('status')).toHaveText('That was a blunder');
  await page.clock.runFor(2200);
  await board.shows(
    makeBoardFen(playLine(INITIAL_FEN, `${beforeBlunder} d2d3 f6h5`).last().position.board),
  );
  await expect(page.getByText('That was already a threat: Your queen falls.')).toBeVisible();
  await photograph(page, 'halt');
});

test('takes the picture of a review', async ({ page }) => {
  await openGame(page, reviewedGame('white'));
  await page.locator('.blunders').getByRole('button').first().waitFor();
  // The curve falls there, so the board shows where the game has turned.
  const { x, y, width, height } = (await page.getByRole('slider').boundingBox())!;
  await page.mouse.click(x + 0.77 * width, y + height / 2);
  await page.mouse.move(0, 0);
  await expect(page.locator('.caption')).not.toContainText('Start of the game');
  await page.clock.runFor(1000);
  await photograph(page, 'review');
});

test('takes the picture of the analysis board', async ({ page }) => {
  // The engine looks at three million positions.
  test.slow();
  await page.goto(`./${italian}`);
  await expect(best(page)).toHaveCount(3, { timeout: 30_000 });
  const status = page.getByRole('status');
  await expect(status).not.toHaveAttribute('aria-busy', 'true', { timeout: 30_000 });
  await photograph(page, 'analysis');
});

test.afterAll(() => {
  const all = readdirSync('docs/images').filter((name) => name.endsWith('.webp'));
  const sizes = all.map((name) => statSync(`docs/images/${name}`).size);
  expect(sizes.reduce((sum, size) => sum + size)).toBeLessThanOrEqual(LIMIT);
});

/** Takes a picture of the window in light and in dark colours. */
async function photograph(page: Page, name: string): Promise<void> {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    const picture = await webp(page);
    writeFileSync(`docs/images/${name}-${colorScheme}.webp`, picture);
    console.log(`${(picture.length / 1000).toFixed(0).padStart(4)} kB  ${name}, ${colorScheme}`);
  }
}

/** A picture of the window in a format that Playwright itself cannot write, but that is much smaller. */
async function webp(page: Page): Promise<Buffer> {
  const session = await page.context().newCDPSession(page);
  const { data } = await session.send('Page.captureScreenshot', {
    format: 'webp',
    quality: 80,
    // Without this, it would be only half as fine.
    clip: { x: 0, y: 0, ...page.viewportSize()!, scale: 2 },
  });
  await session.detach();
  return Buffer.from(data, 'base64');
}
