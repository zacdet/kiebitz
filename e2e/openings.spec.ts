import { setTimeout } from 'node:timers/promises';
import { expect, test, type Page } from '@playwright/test';
import { begin, play } from '../src/game/game.test-support';
import { replaceEngine } from './support/engine';
import { goodMoves } from './support/game';
import { bringGame, openGame } from './support/review';
import { everythingInReach } from './support/window';

test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

/** The file with the names of all openings. */
const names = /\/openings-[\w-]{8}\.json$/;

const najdorf = 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6';
/** No opening has a longer name. */
const longest = 'c2c4 e7e5 b1c3 g8f6 g2g3 b8c6 f1g2 d7d6 d2d3 f8e7 g1f3 e8g8';

/** A game with these moves, at the end of which White resigns. */
const lostGame = (moves: string) => play(begin('white'), moves).resign();

/** What stands between the last heading of a review and the moves. */
const opening = (page: Page) =>
  page.getByRole('heading', { name: /^(Moves|Züge)$/ }).locator('+ p');

test('the review names the opening above the moves, from its first moment on', async ({ page }) => {
  await replaceEngine(page, goodMoves([najdorf]));
  await bringGame(page, lostGame(najdorf));
  // The names are the last to arrive.
  await page.route(names, async (route) => {
    await setTimeout(500);
    await route.continue();
  });
  const first = page.evaluate(
    () =>
      new Promise<string>((done) => {
        const watch = () => {
          const list = document.querySelector<HTMLElement>('.list');
          if (list) done(list.innerText);
          else requestAnimationFrame(watch);
        };
        watch();
      }),
  );
  await page.goto('./#games/one');
  expect(await first).toContain('Sicilian Defense: Najdorf Variation');
  await expect(opening(page)).toHaveText('Sicilian Defense: Najdorf Variation');
  await page.getByRole('button', { name: 'Deutsch' }).click();
  await expect(opening(page)).toHaveText('Sizilianische Verteidigung: Najdorf-Variante');
});

test('if the names cannot be loaded, the review is there all the same', async ({ page }) => {
  await replaceEngine(page, goodMoves([najdorf]));
  await page.route(names, (route) => route.abort());
  await openGame(page, lostGame(najdorf));
  await expect(page.getByRole('button', { name: 'e4', exact: true })).toBeVisible();
  await expect(opening(page)).toBeHidden();
  await expect(page.getByRole('alert')).toBeHidden();
});

test('the review has room for the longest name', async ({ page }) => {
  test.slow();
  await replaceEngine(page, goodMoves([longest]));
  await openGame(page, lostGame(longest));
  const name = "King's English Variation, Four Knights Variation, Fianchetto Line, with .. d6, Be7";
  await expect(opening(page)).toHaveText(`English Opening: ${name}`);
  await everythingInReach(page);
});
