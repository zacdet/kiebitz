import { expect, test, type Page } from '@playwright/test';
import { firstFile } from '../src/progress/storage.checks';
import { lastingStorage, readIn } from './support/progress';
import { nothingOutside, wideLetters } from './support/window';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ deviceScaleFactor: 1 });

const links = (page: Page) => page.getByRole('navigation').getByRole('link');

/** Opens the start page after so many puzzles were solved. */
async function openHome(page: Page, solved: number, reminder: boolean): Promise<void> {
  await lastingStorage(page, !reminder);
  await page.goto('./#progress');
  const file = JSON.parse(firstFile);
  const results = Array.from({ length: solved }, (_, i) => ({
    ...file.results[0],
    id: `result-${i}`,
    solved: true,
  }));
  await readIn(page, JSON.stringify({ ...file, results }));
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await expect(links(page).filter({ hasText: `In total: ${solved}` })).toBeVisible();
  const text = page.getByText('Your browser may delete your progress.');
  await expect(text).toBeVisible({ visible: reminder });
}

/** Checks that nobody has to scroll on the start page, in all kinds of low and narrow windows. */
async function everythingFits(page: Page): Promise<void> {
  for (const [width, height] of [
    [1280, 720],
    [1280, 660],
    [1280, 600],
    [480, 640],
    [360, 640],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(() => nothingOutside(page), `${width} x ${height} pixels`).toPass({
      timeout: 2_000,
    });
  }
}

for (const solved of [4, 1234]) {
  for (const reminder of [false, true]) {
    test(`everything fits after ${solved} puzzles, ${reminder ? 'with' : 'without'} a reminder`, async ({
      page,
    }) => {
      await openHome(page, solved, reminder);
      await everythingFits(page);
      await page.getByRole('button', { name: 'Deutsch' }).click();
      await everythingFits(page);
      await page.addStyleTag({ content: wideLetters });
      await everythingFits(page);
    });
  }
}

test('everything fits with two more links', async ({ page }) => {
  await openHome(page, 1234, false);
  await page.evaluate(() => {
    const links = document.querySelector('nav')!;
    links.append(...[...links.children].slice(-2).map((link) => link.cloneNode(true)));
  });
  await everythingFits(page);
});

test('the board is as large as with a puzzle where the links fit into one line', async ({
  page,
}) => {
  const board = async () => (await page.locator('cg-board').boundingBox())!;
  await openHome(page, 4, false);
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect.poll(async () => (await board()).width).toBe(720);
  const before = await board();
  await links(page).filter({ hasText: 'Solve a puzzle' }).click();
  await expect(page.getByRole('status')).toContainText('Find the best move');
  expect(await board()).toEqual(before);
});

test('the board does not stay small when the window becomes larger again', async ({ page }) => {
  // It has to start with links in a single line, and in wide letters they need a large window.
  await page.setViewportSize({ width: 1280, height: 900 });
  await openHome(page, 4, false);
  /** How large the board is in each of these windows, one after the other */
  const boardIn = async (heights: number[]) => {
    const sizes: Record<number, number> = {};
    for (const height of heights) {
      await page.setViewportSize({ width: 1280, height });
      sizes[height] = await page.evaluate(async () => {
        // By the second frame, everything has found its place.
        for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
        return document.querySelector('cg-board')!.clientWidth;
      });
    }
    return sizes;
  };
  // Somewhere in between, the links begin to take a second line.
  const heights = Array.from({ length: 16 }, (_, i) => 600 + 20 * i);
  const before = await boardIn(heights.toReversed());
  expect(await boardIn(heights)).toEqual(before);
});

test('the browser finds nothing wrong with a board that changes its size', async ({ page }) => {
  await page.addInitScript(() => {
    const errors: string[] = [];
    Object.assign(globalThis, { errors });
    addEventListener('error', ({ message }) => errors.push(message));
  });
  await openHome(page, 1234, true);
  await everythingFits(page);
  const errors = await page.evaluate(() => (globalThis as unknown as { errors: string[] }).errors);
  expect(errors).toEqual([]);
});

test('a puzzle has the whole window, however much the start page needs', async ({ page }) => {
  const width = async () => (await page.locator('cg-board').boundingBox())!.width;
  await openHome(page, 1234, true);
  await page.setViewportSize({ width: 1280, height: 600 });
  await expect.poll(width).toBeLessThan(400);
  await links(page).filter({ hasText: 'Solve a puzzle' }).click();
  await expect(page.getByRole('status')).toContainText('Find the best move');
  expect(await width()).toBe(424);
});
