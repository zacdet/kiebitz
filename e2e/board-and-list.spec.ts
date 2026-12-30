import { expect, test, type Locator } from '@playwright/test';
import { enlargeLetters, nothingOutside } from './support/window';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ deviceScaleFactor: 1 });

/**
 * Windows as in `board-width.spec.ts`, and how wide the boards of a review and of the analysis were
 * there before the app got its tabs, the larger one of them.
 */
const windows = [
  [360, 608, 328],
  [360, 640, 328],
  [480, 640, 360],
  [496, 720, 440],
  [500, 758, 464],
  [590, 758, 472],
  [800, 758, 472],
  [800, 960, 680],
  [1000, 668, 592],
  [1280, 688, 616],
  [1470, 891, 768],
] as const;

for (const kind of ['', '#bar']) {
  test(`only a long list scrolls, and the board is as large as ever ${kind}`, async ({ page }) => {
    await page.goto(`./e2e/pages/board-and-list.html${kind}`);
    const board = page.locator('cg-board');
    const list = page.getByRole('list');
    const status = page.getByRole('status');
    let clicks = 0;
    for (const [width, height, least] of windows) {
      await test.step(`${width} x ${height}`, async () => {
        await page.setViewportSize({ width, height });
        await expect(async () => {
          expect((await board.boundingBox())!.width).toBeGreaterThanOrEqual(least);
          await nothingOutside(page);
        }).toPass({ timeout: 2_000 });
        await expect(board).toBeInViewport({ ratio: 1 });
        const before = await board.boundingBox();
        // The first row and the last one can be clicked, so nothing lies on either of them.
        for (const name of ['Row 1', 'Row 200', 'A tool']) {
          await page.getByRole('button', { name, exact: true }).click();
          await expect(status).toHaveText(`Clicks: ${++clicks}`);
        }
        expect(await page.evaluate(() => scrollY)).toBe(0);
        expect(await board.boundingBox()).toEqual(before);
        await expect(list.getByRole('button').first()).not.toBeInViewport();
      });
    }
  });
}

test('where the tools and the list stand goes by the shape of the window', async ({ page }) => {
  await page.goto('./e2e/pages/board-and-list.html');
  const box = async (locator: Locator) => (await locator.boundingBox())!;
  for (const [width, height, toolsAre, listIs] of [
    [360, 640, 'below the board', 'below the tools'],
    [500, 758, 'below the board', 'below the tools'],
    [590, 758, 'below the board', 'beside the tools'],
    [800, 960, 'below the board', 'beside the tools'],
    [800, 758, 'below the board', 'beside the board'],
    [1000, 668, 'beside the board', 'below the tools'],
    [1470, 891, 'beside the board', 'below the tools'],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(async () => {
      const board = await box(page.locator('cg-board'));
      const tools = await box(page.getByRole('status'));
      const list = await box(page.getByRole('list').locator('..'));
      const [bottom, right] = [board.y + board.height, board.x + board.width];
      expect(tools.y >= bottom ? 'below the board' : 'beside the board').toBe(toolsAre);
      if (toolsAre === 'beside the board') expect(tools.x).toBeGreaterThan(right);
      const places = {
        'below the tools': list.y > tools.y && Math.abs(list.x - tools.x) < 1,
        'beside the tools': list.y >= bottom && list.x > tools.x,
        'beside the board': list.x > right && Math.abs(list.y - board.y) < 1,
      };
      expect(places[listIs], listIs).toBe(true);
    }, `${width} x ${height}`).toPass({ timeout: 2_000 });
  }
});

test('with large letters on a phone, the page scrolls as well, and everything is in reach', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('./e2e/pages/board-and-list.html');
  await enlargeLetters(page);
  for (const [i, name] of ['A tool', 'Row 200', 'Row 1'].entries()) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.getByRole('status')).toHaveText(`Clicks: ${i + 1}`);
  }
});
