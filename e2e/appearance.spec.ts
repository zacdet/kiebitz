import { expect, test, type Locator } from '@playwright/test';
import { openBoard, START } from './support/board';
import { brightness, contrast } from './support/colours';

const languages = [
  { locale: 'de-AT', lang: 'de', turn: 'Weiß am Zug', flip: 'Brett drehen' },
  { locale: 'en-GB', lang: 'en', turn: 'White to move', flip: 'Flip board' },
];

for (const { locale, lang, turn, flip } of languages) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`${lang}, ${colorScheme}`, () => {
      test.use({ locale, colorScheme });

      test('follows the language and the colours of the system', async ({ page }, testInfo) => {
        await openBoard(page);
        await expect(page.getByText(turn)).toBeVisible();
        await expect(page.getByRole('button', { name: flip })).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('lang', lang);

        await page.screenshot({ path: testInfo.outputPath(`${lang}-${colorScheme}.png`) });
        const ground = await brightness(page, { x: 0, y: 0 });
        if (colorScheme === 'light') expect(ground).toBeGreaterThan(0.85);
        else expect(ground).toBeLessThan(0.15);
        // The writing has to change with the ground.
        for (const writing of [
          page.getByRole('heading'),
          page.getByText(turn),
          page.getByRole('button', { name: flip }),
        ]) {
          expect(await contrast(page, (await writing.boundingBox())!)).toBeGreaterThan(4.5);
        }
      });
    });
  }
}

test('changes the language without touching the board', async ({ page }) => {
  const board = await openBoard(page);
  await board.drag('e2', 'e4');
  await board.click('e5', 'right');
  await expect(page.getByText('Black to move')).toBeVisible();

  await page.getByRole('button', { name: 'Deutsch' }).click();
  await expect(page.getByText('Schwarz am Zug')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
  expect(await board.drawings()).toEqual(['e5']);

  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByText('Black to move')).toBeVisible();
});

for (const [screen, deviceScaleFactor] of [
  ['an ordinary screen', 1],
  ['a screen that shows everything a quarter larger', 1.25],
] as const) {
  test.describe(`on ${screen}`, () => {
    test.use({ deviceScaleFactor });

    test('board, header and buttons end on the same line in every window', async ({ page }) => {
      await openBoard(page);
      const sides = async (element: Locator) => {
        const { x, width } = (await element.boundingBox())!;
        return { left: x, right: x + width };
      };
      // None of these leaves room for eight squares of whole pixels without a rest.
      for (const [width, height] of [
        [375, 667],
        [390, 844],
        [1000, 703],
        [1440, 791],
      ] as const) {
        await page.setViewportSize({ width, height });
        await expect(async () => {
          const board = await sides(page.locator('cg-board'));
          const header = await sides(page.getByRole('banner'));
          const icon = await sides(page.getByRole('button', { name: 'Flip board' }).locator('svg'));
          expect(Math.abs(header.left - board.left)).toBeLessThanOrEqual(1);
          expect(Math.abs(header.right - board.right)).toBeLessThanOrEqual(1);
          expect(Math.abs(icon.right - board.right)).toBeLessThanOrEqual(1);
          expect((board.right - board.left) % 8).toBe(0);
        }, `${width} pixels wide`).toPass({ timeout: 2_000 });
      }
    });
  });
}

test('the board also fits in browsers that cannot round lengths', async ({ page }) => {
  // Chrome has done so since version 125.
  let rounds = 0;
  await page.route('**/*.css', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replaceAll('round(', () => (rounds++, 'unknown('));
    await route.fulfill({ response, body });
  });
  await openBoard(page);
  expect(rounds).toBeGreaterThan(0);
  await expect(page.locator('cg-board')).toBeInViewport({ ratio: 1 });
});

test.describe('on a screen 360 pixels wide', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true });

  test('everything fits and moves can be tapped', async ({ page }, testInfo) => {
    const board = await openBoard(page);
    await board.tap('e2');
    await board.tap('e4');
    await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
    await page.getByRole('button', { name: 'Back' }).tap();
    await board.shows(START);

    for (const element of [page.locator('cg-board'), ...(await page.getByRole('button').all())]) {
      await expect(element).toBeInViewport({ ratio: 1 });
    }
    const scrollable = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(scrollable).toBe(false);
    await page.screenshot({ path: testInfo.outputPath('narrow.png') });
  });
});
