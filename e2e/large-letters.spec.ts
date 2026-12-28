import { expect, test, type Page } from '@playwright/test';
import { packs } from './support/packs';
import { reveal } from './support/puzzle';
import { answer, forTheTest, openFirstPuzzle, puzzlePages, servePuzzles } from './support/round';
import { enlargeLetters, largeLettersFit, usePhoneLetters, wideLetters } from './support/window';

// All of this is for players who have set larger letters. German has the longer words, and WebKit
// takes much longer to draw a large board.
test.use({ locale: 'de-DE', deviceScaleFactor: 1 });

for (const address of [
  '#practice',
  '#practice/mistakes',
  '#profile',
  '#progress',
  '#games',
  '#sources',
]) {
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

/**
 * Where the board and the last thing on the page are, on two phones and with larger letters. Also
 * how high a line of the message is.
 */
async function places(page: Page) {
  const message = page.getByRole('status');
  const found = [];
  for (const times of [1.25, 1.5, 2]) {
    const shrinkAgain = await enlargeLetters(page, times);
    for (const [width, height] of [
      [360, 640],
      [390, 844],
    ] as const) {
      await page.setViewportSize({ width, height });
      const board = (await page.locator('cg-board').boundingBox())!;
      expect(board.width).toBeGreaterThanOrEqual(width - 40);
      const flip = (await page.getByRole('button', { name: 'Brett drehen' }).boundingBox())!;
      const line = await message.evaluate((one) => parseFloat(getComputedStyle(one).lineHeight));
      found.push({ board, flip, line });
    }
    await shrinkAgain();
  }
  return found;
}

/** No message is longer than this one, in any language, and few reasons are. */
async function showLongTexts(page: Page) {
  await page.evaluate(() => {
    document.querySelector('[role=status]')!.textContent = 'Solution: The pawn becomes a queen';
    document.querySelector('p[aria-live]')!.textContent =
      'Gabel: Dein Springer greift König und Dame des Gegners an.';
  });
}

/** Makes a wrong move, and waits for the solution. Only in the test it comes by itself. */
async function failAndSeeSolution(page: Page, address: (typeof puzzlePages)[number]) {
  await answer(page, () => false);
  if (address !== '#test') await reveal(page);
  await expect(page.getByRole('status')).toHaveText('Lösung: Matt');
}

for (const address of puzzlePages) {
  test(`on a phone, nothing moves when a puzzle is over: ${address}`, async ({ page }) => {
    await servePuzzles(page, forTheTest);
    await openFirstPuzzle(page, address);
    await usePhoneLetters(page);
    const before = await places(page);
    await failAndSeeSolution(page, address);
    expect(await places(page)).toEqual(before);
    await showLongTexts(page);
    expect(await places(page)).toEqual(before);
  });

  test(`on a phone with wide letters, a long text takes one more line at most: ${address}`, async ({
    page,
  }) => {
    await servePuzzles(page, forTheTest);
    await openFirstPuzzle(page, address);
    await page.addStyleTag({ content: wideLetters });
    const before = await places(page);
    await failAndSeeSolution(page, address);
    expect(await places(page)).toEqual(before);
    await showLongTexts(page);
    for (const [i, { board, flip, line }] of (await places(page)).entries()) {
      expect(board).toEqual(before[i]!.board);
      expect(flip.y - before[i]!.flip.y).toBeLessThanOrEqual(line);
    }
  });

  test(`on an ordinary screen, nobody has to scroll to go on after a puzzle: ${address}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await servePuzzles(page, forTheTest);
    await openFirstPuzzle(page, address);
    await enlargeLetters(page);
    await page.addStyleTag({ content: wideLetters });
    const status = page.getByRole('status');
    const says = async (text: string) => {
      await expect(status).toHaveText(text);
      await expect(status).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole('button', { name: 'Nächste Aufgabe' })).toBeInViewport({
        ratio: 1,
      });
    };
    await answer(page, () => false);
    if (address !== '#test') {
      await says('Finde einen besseren Zug');
      // With the mouse, the page would scroll there.
      await page.getByRole('button', { name: 'Lösung zeigen' }).dispatchEvent('click');
    }
    await says('Lösung: Matt');
  });
}
