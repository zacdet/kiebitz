import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { ScreenBoard } from './support/board';
import { openHome } from './support/home';
import { servePacks, type TestPuzzle } from './support/packs';
import { progressAfter } from './support/profile';
import { lastingStorage } from './support/progress';
import { reveal } from './support/puzzle';
import { tab } from './support/tabs';

/** All pictures together may take this many bytes, because the repository keeps them for good. */
const LIMIT = 300_000;

// On the README there are three of them side by side.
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

test('takes the pictures for the README', async ({ page }) => {
  // It waits for the engine.
  test.slow();
  let total = 0;

  /** Takes a picture of the window in light and in dark colours. */
  const photograph = async (name: string) => {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      const picture = await webp(page);
      writeFileSync(`docs/images/${name}-${colorScheme}.webp`, picture);
      console.log(`${(picture.length / 1000).toFixed(0).padStart(4)} kB  ${name}, ${colorScheme}`);
      total += picture.length;
    }
  };
  mkdirSync('docs/images', { recursive: true });

  // Without a reminder
  await lastingStorage(page, true);
  const strengths = { tactics: 1560, calculation: 1490, endgame: 1360, strategy: 1470 };
  // After every third round, there would be a game.
  await openHome(page, progressAfter(15, strengths, 502));
  await expect(page.getByText('Endgame is probably your weakest area.')).toBeVisible();
  await photograph('next');

  await tab(page, 'Profile').click();
  await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible();
  await photograph('profile');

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
  await photograph('reason');

  expect(total).toBeLessThanOrEqual(LIMIT);
});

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
