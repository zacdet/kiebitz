import { expect, test, type Page } from '@playwright/test';
import { openBoard, START } from './support/board';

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

        const picture = await page.screenshot({
          path: testInfo.outputPath(`${lang}-${colorScheme}.png`),
        });
        const brightness = await cornerBrightness(page, picture);
        if (colorScheme === 'light') expect(brightness).toBeGreaterThan(0.85);
        else expect(brightness).toBeLessThan(0.15);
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

/** How bright the page is in its top left corner, from 0 (black) to 1 (white). */
async function cornerBrightness(page: Page, picture: Buffer): Promise<number> {
  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = new OffscreenCanvas(1, 1).getContext('2d')!;
    canvas.drawImage(image, 0, 0);
    const [red, green, blue] = canvas.getImageData(0, 0, 1, 1).data;
    return (red! + green! + blue!) / (3 * 255);
  }, picture.toString('base64'));
}
