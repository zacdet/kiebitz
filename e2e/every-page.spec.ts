import { globSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { progressAfter } from './support/profile';
import { blockStorage, keep, lastingStorage } from './support/progress';
import { pageFits } from './support/window';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ deviceScaleFactor: 1 });

/** All pages that the app has, from the same lists, and two of those that come after a slash. */
const addresses = [
  '#start',
  ...globSync('src/*/pages.ts').flatMap((file) => {
    const found = [...readFileSync(file, 'utf8').matchAll(/'(#\w+)':/g)];
    if (found.length === 0) throw new Error(`There is no page in ${file}`);
    return found.map(([, address]) => address!);
  }),
  '#practice/mistakes',
  '#practice/noHint',
];

const strengths = { tactics: 1560, calculation: 1380, endgame: 1540, strategy: 1450 };

/** What may take room besides the page itself: the start page reminds, or many pages warn. */
const players = {
  'for a player who is reminded': async (page: Page) => {
    await lastingStorage(page, false);
    await keep(page, progressAfter(12, strengths, 281));
  },
  'for a player who cannot save anything': (page: Page) => page.addInitScript(blockStorage),
};

for (const address of addresses) {
  for (const [player, prepare] of Object.entries(players)) {
    test(`everything is in reach ${player}: ${address}`, async ({ page }) => {
      await prepare(page);
      await page.goto('about:blank');
      await page.goto(`./${address}`, { waitUntil: 'networkidle' });
      await pageFits(page);
      // This has the longer words.
      await page.getByRole('button', { name: 'Deutsch' }).click();
      await pageFits(page);
    });
  }
}

test('the pages are found', () => {
  expect(addresses).toEqual(expect.arrayContaining(['#mixed', '#profile', '#sources', '#test']));
});
