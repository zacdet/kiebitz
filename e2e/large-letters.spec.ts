import { expect, test } from '@playwright/test';
import { packs } from './support/packs';
import { answer, forTheTest, openFirstPuzzle, puzzlePages, servePuzzles } from './support/round';
import { enlargeLetters, largeLettersFit, wideLetters } from './support/window';

// All of this is for players who have set larger letters. German has the longer words, and WebKit
// takes much longer to draw a large board.
test.use({ locale: 'de-DE', deviceScaleFactor: 1 });

for (const address of ['#practice', '#practice/mistakes', '#profile', '#progress', '#sources']) {
  test(`on a phone, everything on this page is in reach: ${address}`, async ({ page }) => {
    await page.goto(`./${address}`);
    await expect(page.getByRole('heading', { level: 2 })).toBeVisible();
    await page.addStyleTag({ content: wideLetters });
    await largeLettersFit(page);
  });
}

test('on a phone, whoever cannot load the puzzles can try it again', async ({ page }) => {
  await page.route(packs, (route) => route.abort());
  await page.goto('./#puzzle');
  await expect(page.getByRole('button', { name: 'Noch einmal versuchen' })).toBeVisible();
  await page.addStyleTag({ content: wideLetters });
  await largeLettersFit(page);
});

for (const address of puzzlePages) {
  test(`on a phone, nothing moves when a puzzle is over: ${address}`, async ({ page }) => {
    await servePuzzles(page, forTheTest);
    await openFirstPuzzle(page, address);
    /** Where the board and the last thing on the page are, on two phones and with larger letters. */
    const places = async () => {
      const found = [];
      for (const times of [1.25, 1.5, 2]) {
        const shrinkAgain = await enlargeLetters(page, times);
        for (const [width, height] of [
          [360, 640],
          [390, 844],
        ] as const) {
          await page.setViewportSize({ width, height });
          const board = await page.locator('cg-board').boundingBox();
          expect(board!.width).toBeGreaterThanOrEqual(width - 40);
          found.push(board, await page.getByRole('button', { name: 'Brett drehen' }).boundingBox());
        }
        await shrinkAgain();
      }
      return found;
    };
    const before = await places();
    await answer(page, () => false);
    await expect(page.getByRole('status')).toHaveText('Lösung: Matt');
    expect(await places()).toEqual(before);
    // No message is longer than this one, in any language, and few reasons are.
    await page.evaluate(() => {
      document.querySelector('[role=status]')!.textContent = 'Solution: The pawn becomes a queen';
      document.querySelector('p[aria-live]')!.textContent =
        'Gabel: Dein Springer greift König und Dame des Gegners an.';
    });
    expect(await places()).toEqual(before);
  });

  test(`on an ordinary screen, nobody has to scroll to go on after a puzzle: ${address}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await servePuzzles(page, forTheTest);
    await openFirstPuzzle(page, address);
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
