import { globSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { progressAfter } from './support/profile';
import { fillStorage, keep, lastingStorage } from './support/progress';
import { answer, forTheTest, servePuzzles } from './support/round';
import { pageFits } from './support/window';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ deviceScaleFactor: 1 });

/** All pages of the app. They come from the same files as in the app, so no new one is missing. */
const pages = globSync('src/*/pages.ts').flatMap((file) => {
  const found = [...readFileSync(file, 'utf8').matchAll(/'(#[^']+)':/g)];
  if (found.length === 0) throw new Error(`There are no pages in ${file}`);
  return found.map(([, address]) => address!);
});

const practised = progressAfter(
  12,
  { tactics: 1560, calculation: 1380, endgame: 1540, strategy: 1450 },
  281,
);

interface Player {
  name: string;
  prepare?: (page: Page) => Promise<void>;
  /** What the start page tells them. It takes room besides the page itself. */
  sees: string;
}

const players: Player[] = [
  { name: 'a new player', sees: 'Begin the test' },
  {
    name: 'a player who is reminded to save',
    prepare: async (page) => {
      await lastingStorage(page, false);
      await keep(page, practised);
    },
    sees: 'Your browser may delete your progress.',
  },
  {
    name: 'a player whose last result could not be saved',
    prepare: async (page) => {
      await keep(page, practised);
      await page.evaluateHandle(fillStorage);
      await page.goto('./#puzzle');
      await answer(page, () => true);
      await expect(page.getByRole('alert')).toBeVisible();
    },
    sees: 'Not saved',
  },
];

for (const { name, prepare, sees } of players) {
  for (const address of ['#start', ...pages, '#practice/mistakes', '#practice/noHint']) {
    test(`everything on the page is in reach for ${name}: ${address}`, async ({ page }) => {
      await servePuzzles(page, forTheTest);
      await prepare?.(page);
      // Whoever is there already stays. The warning would be gone if the page was loaded again.
      if (!page.url().endsWith(address)) await page.goto(`./${address}`);
      if (address === '#start') await expect(page.getByText(sees)).toBeVisible();
      await expect(page.getByRole('main')).not.toBeEmpty();
      await pageFits(page);
    });
  }
}

test('the pages of the app are found', () => {
  expect(pages).toContain('#sources');
});
