import { expect, test } from '@playwright/test';
import { forTheTest, openFirstPuzzle, puzzlePages, servePuzzles } from './support/round';
import { nothingOutside, wideLetters } from './support/window';

// German has the longer words, and WebKit takes much longer to draw a large board.
test.use({ locale: 'de-DE', deviceScaleFactor: 1 });

for (const address of ['a demo', ...puzzlePages] as const) {
  test(`however low the window is, all of the page fits into it: ${address}`, async ({ page }) => {
    await servePuzzles(page, forTheTest);
    if (address === 'a demo') await page.goto('./#practice/noHint');
    else await openFirstPuzzle(page, address);
    await expect(page.getByRole('status')).toBeVisible();
    await page.addStyleTag({ content: wideLetters });
    // In a higher window the board is larger, in steps of eight pixels. Where such a step begins,
    // there is the least room for everything else. Somewhere in between, the reason moves from above
    // the arrows to where it stands next to them.
    for (let height = 600; height <= 800; height += 8) {
      await page.setViewportSize({ width: 1280, height });
      await expect(() => nothingOutside(page), `${height} pixels`).toPass({ timeout: 2_000 });
    }
  });
}
