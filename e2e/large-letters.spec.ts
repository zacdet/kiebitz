import { expect, test, type Page } from '@playwright/test';
import { skipDemo } from './support/demo';
import { answer, forTheTest, servePuzzles } from './support/round';
import { enlargeLetters, largeLettersFit, wideLetters } from './support/window';

// All of this is for players who have set letters twice as large. German has the longer words, and
// WebKit takes much longer to draw a large board.
test.use({ locale: 'de-DE', deviceScaleFactor: 1 });

for (const address of ['#practice', '#practice/mistakes', '#profile', '#progress', '#sources']) {
  test(`on a phone, everything on this page is in reach: ${address}`, async ({ page }) => {
    await page.goto(`./${address}`);
    await expect(page.getByRole('heading', { level: 2 })).toBeVisible();
    await page.addStyleTag({ content: wideLetters });
    await largeLettersFit(page);
  });
}

const ways: Record<string, (page: Page) => Promise<void>> = {
  '#mixed': async () => {},
  '#practice/noHint': skipDemo,
  '#puzzle': async () => {},
  '#test': (page) => page.getByRole('button', { name: 'Weiß nicht' }).click(),
};

for (const [address, begin] of Object.entries(ways)) {
  test(`on an ordinary screen, nobody has to scroll to go on after a puzzle: ${address}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await servePuzzles(page, forTheTest);
    await page.goto(`./${address}`);
    await begin(page);
    await enlargeLetters(page);
    await page.addStyleTag({ content: wideLetters });
    await answer(page, () => false);
    await expect(page.getByRole('status')).toHaveText('Lösung: Matt');
    await expect(page.getByRole('status')).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'Nächste Aufgabe' })).toBeInViewport({
      ratio: 1,
    });
  });
}
