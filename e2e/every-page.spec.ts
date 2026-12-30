import { globSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { toFile } from '../src/progress/file';
import { firstFileWithGames } from '../src/progress/storage.checks';
import { replaceEngine } from './support/engine';
import { bishopLost, gamesOfEveryKind, stoppedGame } from './support/game';
import { manyGames } from './support/openings';
import { playerAfter } from './support/profile';
import { fillStorage, keep, lastingStorage, readIn } from './support/progress';
import { openGame, reviewedGame } from './support/review';
import { answer, forTheTest, servePuzzles } from './support/round';
import { everythingInReach, putIntoDock } from './support/window';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ deviceScaleFactor: 1 });

/** The pages of all folders. They come from the same files as in the app, so no new one is missing. */
const pages = globSync('src/*/pages.ts').flatMap((file) => {
  const found = [...readFileSync(file, 'utf8').matchAll(/'(#[^']+)':/g)];
  if (found.length === 0) throw new Error(`There are no pages in ${file}`);
  return found.map(([, address]) => address!);
});

/** All there is to see. Those files know neither the start page nor what may follow after a slash. */
const everywhere = ['#start', ...pages, '#practice/mistakes', '#practice/noHint'];

/** What the analysis board shows. The engine itself would take a long time to find them. */
const bestMoves = ['e2e4', 'd2d4', 'g1f3'].map((move) => `score cp 35 nodes 1 pv ${move}`);

interface Visitor {
  name: string;
  prepare?: (page: Page) => Promise<void>;
  visits: string[];
  /** What nobody but them sees on the first of these pages. */
  sees: string;
}

const visitors: Visitor[] = [
  { name: 'a new player', visits: everywhere, sees: 'Begin the test' },
  {
    name: 'a new player who has opened the app from the Dock',
    prepare: putIntoDock,
    // For the start page, e2e/home.spec.ts sees to it.
    visits: ['#test'],
    sees: 'Already practised in the browser?',
  },
  {
    name: 'a player who is reminded to save',
    prepare: async (page) => {
      await lastingStorage(page, false);
      await keep(page, playerAfter(12));
    },
    // Only the start page has this reminder.
    visits: ['#start'],
    sees: 'Your browser may delete your progress.',
  },
  {
    name: 'a player who has not finished a game yet',
    prepare: async (page) => {
      await page.goto('./#progress');
      // The last entry says that the second game was abandoned.
      const { entries } = JSON.parse(firstFileWithGames);
      await readIn(page, toFile([], entries.slice(0, -1)));
      await expect(page.getByRole('status')).toHaveText('New or continued games: 2');
    },
    // The first of these games is over, and the second one is not.
    visits: ['#play', '#games', '#games/g1', '#games/g2'],
    sees: 'is not over yet',
  },
  {
    name: 'a player with a blunder to repeat',
    prepare: (page) => keep(page, [], stoppedGame(4, bishopLost)),
    // For all the others, that would be the same.
    visits: ['#practice/mistakes'],
    sees: 'From your game against opponent 3',
  },
  {
    name: 'a player who looks back at a long game',
    prepare: (page) => openGame(page, reviewedGame('white')),
    visits: ['#games/one', '#analysis/game/one/0'],
    sees: 'Your blunders',
  },
  {
    name: 'a player with an Elo',
    prepare: async (page) => {
      await page.goto('./#progress');
      // There were twelve rounds since all of these games but the one from the future.
      const games = gamesOfEveryKind(Date.UTC(2025, 11, 31));
      await readIn(page, toFile(playerAfter(11), games));
      await expect(page.getByRole('status')).toHaveText(/New or continued games: 7$/);
    },
    visits: ['#start', '#play', '#games', '#profile'],
    sees: 'After three rounds, a game is due: opponent',
  },
  {
    name: 'a player with many openings',
    prepare: (page) => keep(page, [], manyGames),
    visits: ['#profile', '#profile/white/Blumenfeld%20Countergambit%20Accepted'],
    sees: 'Show all 7',
  },
  {
    name: 'a player whose last result could not be saved',
    prepare: async (page) => {
      await keep(page, playerAfter(12));
      await page.evaluateHandle(fillStorage);
      await page.goto('./#puzzle');
      await answer(page, () => true);
      await expect(page.getByRole('alert')).toBeVisible();
    },
    visits: everywhere,
    sees: 'Not saved',
  },
];

for (const { name, prepare, visits, sees } of visitors) {
  for (const address of visits) {
    test(`everything on the page is in reach for ${name}: ${address}`, async ({ page }) => {
      await servePuzzles(page, forTheTest);
      await replaceEngine(page, bestMoves);
      await prepare?.(page);
      // Whoever is there already stays. The warning would be gone if the page was loaded again.
      if (!page.url().endsWith(address)) await page.goto(`./${address}`);
      if (address === visits[0]) await expect(page.getByText(sees)).toBeVisible();
      // Every page has one of these, but not before it is there, and not if it cannot be loaded.
      const heading = page.getByRole('heading', { level: 2 });
      await expect(heading.or(page.locator('cg-board')).first()).toBeVisible();
      await everythingInReach(page);
    });
  }
}

test('the pages of the app are found', () => {
  expect(pages).toContain('#sources');
});
